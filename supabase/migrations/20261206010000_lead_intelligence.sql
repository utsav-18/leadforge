-- Module B allocation begins at 20261206010000.
create role leadforge_intelligence_worker nologin noinherit;
grant usage on schema leadforge_private to leadforge_intelligence_worker;

create table public.website_analyses (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  business_id uuid not null references public.businesses(id) on delete restrict,
  job_id uuid not null unique references public.phase2_jobs(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete set null,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{1,128}$'),
  expected_updated_at timestamptz not null,
  website_url text,
  observation_status text check (observation_status in ('reachable', 'broken', 'unavailable')),
  observation_reason text check (observation_reason in (
    'missing_url', 'unsafe_destination', 'redirect_limit', 'unsupported_response',
    'response_too_large', 'transport_failure', 'timeout', 'busy'
  )),
  observed_at timestamptz,
  opportunity_summary text check (char_length(btrim(opportunity_summary)) between 1 and 1000),
  recommendations jsonb not null default '[]'::jsonb check (jsonb_typeof(recommendations) = 'array'),
  created_at timestamptz not null default now(),
  unique (id, lead_id),
  unique (actor_id, idempotency_key),
  check ((observation_status is null) = (observed_at is null)),
  check ((observation_status = 'unavailable') is not distinct from
    (case when observation_status is null then null else observation_reason is not null end)),
  check (observation_reason is null or observation_status is not null)
);
create index website_analyses_history on public.website_analyses (lead_id, created_at desc, id desc);
create index website_analyses_business on public.website_analyses (business_id);

alter table public.lead_signals add column analysis_id uuid;
alter table public.lead_signals add constraint lead_signals_analysis_lead_fkey
  foreign key (analysis_id, lead_id) references public.website_analyses(id, lead_id) on delete restrict;
create index lead_signals_analysis on public.lead_signals (analysis_id, lead_id)
  where analysis_id is not null;

create table public.lead_score_versions (
  analysis_id uuid primary key,
  lead_id uuid not null,
  score integer not null check (score between 0 and 100),
  scorer_version text not null,
  scored_at timestamptz not null,
  factors jsonb not null check (jsonb_typeof(factors) = 'array'),
  foreign key (analysis_id, lead_id) references public.website_analyses(id, lead_id) on delete restrict
);
create index lead_score_versions_history on public.lead_score_versions (lead_id, scored_at desc, analysis_id desc);

alter table public.website_analyses enable row level security;
alter table public.lead_score_versions enable row level security;
revoke all on public.website_analyses, public.lead_score_versions
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
create policy member_read_intelligence on public.website_analyses for select to authenticated
  using ((select leadforge_private.is_active_member()));
create policy member_read_scores on public.lead_score_versions for select to authenticated
  using ((select leadforge_private.is_active_member()));
grant select on public.lead_score_versions to authenticated;

create function public.intelligence_submit(
  p_lead_id uuid, p_expected_updated_at timestamptz, p_idempotency_key text, p_request_id uuid
) returns table (id uuid, kind text, status text, resource_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_analysis public.website_analyses;
  v_job public.phase2_jobs;
  v_lead public.leads;
  v_url text;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_lead_id is null or p_expected_updated_at is null or p_request_id is null
      or p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9._:-]{1,128}$' then
    raise exception using errcode = '22023', message = 'Invalid analysis request';
  end if;

  -- Serialize submission and quota checks per actor, and concurrent intent creation per lead.
  perform pg_advisory_xact_lock(hashtextextended('leadforge:intelligence:' || v_actor::text, 0));
  select a.* into v_analysis from public.website_analyses a
    where a.actor_id = v_actor and a.idempotency_key = p_idempotency_key;
  if found then
    if v_analysis.lead_id <> p_lead_id or v_analysis.expected_updated_at <> p_expected_updated_at then
      raise exception using errcode = '23505', message = 'Idempotency key reused with different input';
    end if;
    return query select j.id, j.kind, j.status, j.resource_id from public.phase2_jobs j
      where j.id = v_analysis.job_id;
    return;
  end if;

  select l.* into v_lead from public.leads l where l.id = p_lead_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Lead not found';
  end if;
  if v_lead.updated_at <> p_expected_updated_at then
    raise exception using errcode = '40001', message = 'Stale lead version';
  end if;
  if v_lead.stage in ('won', 'lost', 'archived') or exists (
    select 1 from public.website_analyses a join public.phase2_jobs j on j.id = a.job_id
    where a.lead_id = p_lead_id and j.status in ('queued', 'running')
  ) then
    raise exception using errcode = 'P0001', message = 'Lead cannot accept a new analysis now';
  end if;
  if (select count(*) from public.website_analyses where actor_id = v_actor
      and created_at > clock_timestamp() - interval '1 minute') >= 10 then
    raise exception using errcode = 'P0429', message = 'Analysis rate limit';
  end if;

  select b.website_url into v_url from public.businesses b where b.id = v_lead.business_id;
  insert into public.phase2_jobs (kind, resource_id, actor_id, request_id, idempotency_key)
    values ('intelligence.analyze', p_lead_id, v_actor, p_request_id, gen_random_uuid()::text)
    returning * into v_job;
  insert into public.website_analyses (lead_id, business_id, job_id, actor_id,
      idempotency_key, expected_updated_at, website_url)
    values (p_lead_id, v_lead.business_id, v_job.id, v_actor, p_idempotency_key, p_expected_updated_at, v_url);
  return query select v_job.id, v_job.kind, v_job.status, v_job.resource_id;
end;
$$;

create function public.intelligence_history(
  p_lead_id uuid, p_limit integer, p_before timestamptz default null, p_before_id uuid default null
) returns table (
  id uuid, status text, observation_status text, observation_reason text, observed_at timestamptz,
  opportunity_summary text, score integer, scorer_version text, scored_at timestamptz, factors jsonb,
  evidence_ids uuid[], recommendations jsonb, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_lead_id is null or p_limit is null or p_limit not between 1 and 101
      or (p_before is null) <> (p_before_id is null) then
    raise exception using errcode = '22023', message = 'Invalid history request';
  end if;
  if not exists (select 1 from public.leads where leads.id = p_lead_id) then
    raise exception using errcode = 'P0002', message = 'Lead not found';
  end if;
  return query
    select a.id, j.status, a.observation_status, a.observation_reason, a.observed_at,
      a.opportunity_summary, s.score, s.scorer_version, s.scored_at, s.factors,
      array(select e.id from public.lead_signals e where e.analysis_id = a.id
        order by e.detected_at desc, e.id desc), a.recommendations, a.created_at
    from public.website_analyses a
    join public.phase2_jobs j on j.id = a.job_id
    left join public.lead_score_versions s on s.analysis_id = a.id
    where a.lead_id = p_lead_id and (p_before is null or (a.created_at, a.id) < (p_before, p_before_id))
    order by a.created_at desc, a.id desc limit p_limit;
end;
$$;

create function leadforge_private.intelligence_claim()
returns table (job_id uuid, lease_id uuid, analysis_id uuid, lead_id uuid, request_id uuid, website_url text)
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  with stale as (
    select j.id, j.attempt = 3 as exhausted
    from public.phase2_jobs j join public.website_analyses a on a.job_id = j.id
    join public.leads l on l.id = a.lead_id
    where (j.status = 'queued' or (j.status = 'running' and j.lease_expires_at <= v_now))
      and (j.attempt = 3 or l.updated_at <> a.expected_updated_at
        or l.stage in ('won', 'lost', 'archived')
        or not exists (select 1 from public.profiles p where p.id = j.actor_id and p.is_active))
    order by j.created_at, j.id limit 100 for update of j skip locked
  ), finished as (
    update public.phase2_jobs j set status = case when stale.exhausted then 'failed' else 'canceled' end,
      safe_error = case when stale.exhausted then 'LEASE_EXPIRED' else null end,
      finished_at = v_now, lease_id = null, lease_expires_at = null
    from stale where j.id = stale.id returning j.*
  )
  insert into public.events (event_type, origin, actor_id, resource_id, lead_id, request_id, metadata)
    select 'job.finished', 'activity', f.actor_id, f.id, f.resource_id, f.request_id,
      jsonb_build_object('kind', f.kind, 'status', f.status, 'attempt', f.attempt)
    from finished f;

  return query
    with ready as (
      select j.id, a.id as aid, a.lead_id as lid, a.website_url as url
      from public.phase2_jobs j join public.website_analyses a on a.job_id = j.id
      join public.leads l on l.id = a.lead_id
      where j.attempt < 3 and ((j.status = 'queued' and j.available_at <= v_now)
          or (j.status = 'running' and j.lease_expires_at <= v_now))
        and l.updated_at = a.expected_updated_at and l.stage not in ('won', 'lost', 'archived')
        and exists (select 1 from public.profiles p where p.id = j.actor_id and p.is_active)
      order by j.available_at, j.created_at, j.id limit 1 for update of j skip locked
    )
    update public.phase2_jobs j set status = 'running', lease_id = gen_random_uuid(),
      lease_expires_at = v_now + interval '5 minutes', attempt = j.attempt + 1
    from ready where j.id = ready.id
    returning j.id, j.lease_id, ready.aid, ready.lid, j.request_id, ready.url;
end;
$$;

create function leadforge_private.intelligence_complete(
  p_job_id uuid, p_lease_id uuid, p_outcome text, p_observation text default null,
  p_reason text default null, p_source_url text default null, p_http_status integer default null,
  p_evidence_id uuid default null, p_summary text default null, p_summary_evidence uuid[] default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_job public.phase2_jobs;
  v_analysis public.website_analyses;
  v_lead public.leads;
  v_status text;
  v_now timestamptz;
  v_scoring boolean;
begin
  if p_outcome is null or p_outcome not in ('succeeded', 'retry', 'failed') then
    raise exception using errcode = '22023', message = 'Invalid analysis outcome';
  end if;
  select j.* into v_job from public.phase2_jobs j join public.website_analyses a on a.job_id = j.id
    where j.id = p_job_id and j.lease_id = p_lease_id and j.kind = 'intelligence.analyze'
      and j.status = 'running' for update of j;
  if not found or v_job.lease_expires_at <= clock_timestamp() then
    raise exception using errcode = '40001', message = 'Stale analysis lease';
  end if;
  select a.* into strict v_analysis from public.website_analyses a where a.job_id = v_job.id;
  select l.* into strict v_lead from public.leads l where l.id = v_analysis.lead_id for update;
  v_now := clock_timestamp();
  if v_job.lease_expires_at <= v_now then
    raise exception using errcode = '40001', message = 'Stale analysis lease';
  end if;

  if v_lead.updated_at <> v_analysis.expected_updated_at or v_lead.stage in ('won', 'lost', 'archived')
      or not exists (select 1 from public.profiles where id = v_job.actor_id and is_active) then
    v_status := 'canceled';
  elsif p_outcome = 'succeeded' then
    if p_observation is null or p_observation not in ('reachable', 'broken', 'unavailable')
        or p_summary is null or char_length(btrim(p_summary)) not between 1 and 1000 then
      raise exception using errcode = '22023', message = 'Invalid observation payload';
    end if;
    v_scoring := p_observation = 'broken';
    if p_observation = 'unavailable' then
      if p_reason is null or p_source_url is not null or p_http_status is not null or p_evidence_id is not null then
        raise exception using errcode = '22023', message = 'Unavailable observations cannot publish evidence';
      end if;
    else
      if p_reason is not null or p_source_url is null or char_length(p_source_url) > 2048
          or p_source_url !~ '^https?://[^/?#@[:space:]]+(/[^?#[:space:]]*)?$'
          or p_http_status is null or (v_scoring and p_http_status not in (404, 410))
          or (not v_scoring and p_http_status <> 200) or p_evidence_id is null then
        raise exception using errcode = '22023', message = 'Invalid website evidence';
      end if;
    end if;
    if p_summary_evidence is distinct from (case when v_scoring then array[p_evidence_id] else array[]::uuid[] end) then
      raise exception using errcode = '22023', message = 'Unsupported opportunity evidence';
    end if;

    update public.website_analyses set observation_status = p_observation,
      observation_reason = p_reason, observed_at = v_now, opportunity_summary = btrim(p_summary),
      recommendations = case when v_scoring then jsonb_build_array(jsonb_build_object(
        'service', 'Diagnose and repair the existing website', 'evidenceIds', jsonb_build_array(p_evidence_id)))
        else '[]'::jsonb end
      where id = v_analysis.id;
    if p_evidence_id is not null then
      insert into public.lead_signals (id, analysis_id, lead_id, signal_type, description, evidence, source, detected_at)
        values (p_evidence_id, v_analysis.id, v_lead.id,
          (case when v_scoring then 'broken_website' else 'website_reachable' end)::public.signal_type,
          format('The public page returned HTTP %s.', p_http_status),
          jsonb_build_object('sourceUrl', p_source_url, 'httpStatus', p_http_status), 'website_observation', v_now);
    end if;
    if v_scoring then
      insert into public.lead_score_versions (analysis_id, lead_id, score, scorer_version, scored_at, factors)
        values (v_analysis.id, v_lead.id, 55, 'intelligence-v1', v_now,
          jsonb_build_array(jsonb_build_object('key', 'broken_website', 'points', 55,
            'rationale', 'Recorded evidence confirms the listed website is broken.',
            'evidenceIds', jsonb_build_array(p_evidence_id))));
      update public.leads set score = 55 where id = v_lead.id;
    end if;
    perform leadforge_private.phase2_activity('lead.analysis.finished', v_job.actor_id,
      v_analysis.id, v_lead.id, v_job.request_id,
      jsonb_build_object('analysisId', v_analysis.id, 'evidenceCount', case when p_evidence_id is null then 0 else 1 end,
        'scorerVersion', case when v_scoring then 'intelligence-v1' else null end));
    v_status := 'succeeded';
  elsif p_outcome = 'retry' and v_job.attempt < 3 then
    v_status := 'queued';
  else
    v_status := 'failed';
  end if;

  update public.phase2_jobs set status = v_status, lease_id = null, lease_expires_at = null,
    available_at = case when v_status = 'queued' then
      v_now + make_interval(secs => (5 * power(2, v_job.attempt - 1) + random())) else available_at end,
    finished_at = case when v_status = 'queued' then null else v_now end,
    safe_error = case when v_status = 'queued' then 'TRANSIENT'
      when v_status = 'failed' then 'REJECTED' else null end
    where id = v_job.id;
  if v_status <> 'queued' then
    perform leadforge_private.phase2_activity('job.finished', v_job.actor_id, v_job.id,
      v_lead.id, v_job.request_id,
      jsonb_build_object('kind', v_job.kind, 'status', v_status, 'attempt', v_job.attempt));
  end if;
  return v_status;
end;
$$;

-- The new enum value is consumed by runtime calls after this migration commits.
alter type public.signal_type add value 'website_reachable';

revoke all on function public.intelligence_submit(uuid,timestamptz,text,uuid),
  public.intelligence_history(uuid,integer,timestamptz,uuid)
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function public.intelligence_submit(uuid,timestamptz,text,uuid),
  public.intelligence_history(uuid,integer,timestamptz,uuid) to authenticated;

revoke all on function leadforge_private.intelligence_claim(),
  leadforge_private.intelligence_complete(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function leadforge_private.intelligence_claim(),
  leadforge_private.intelligence_complete(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  to leadforge_intelligence_worker;

-- Preserve legacy job behavior while reserving scoped jobs for the Intelligence role.
create or replace function leadforge_private.phase2_claim_job(p_kind text)
returns table (id uuid, resource_id uuid, request_id uuid, lease_id uuid, lease_expires_at timestamptz, attempt integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_kind is null or p_kind not in ('discovery.run', 'intelligence.analyze', 'outreach.remind') then
    raise exception using errcode = '22023', message = 'Invalid job kind';
  end if;
  -- Close expired exhausted jobs and cancel work whose actor or target is no longer eligible.
  with stale as (
    select j.id from public.phase2_jobs j
    where j.kind = p_kind and not exists (select 1 from public.website_analyses a where a.job_id = j.id) and (j.status = 'queued' or (j.status = 'running' and j.lease_expires_at <= v_now))
      and (j.attempt = 3 or not exists (select 1 from public.profiles p where p.id = j.actor_id and p.is_active)
        or (j.kind = 'discovery.run' and not exists (
          select 1 from public.campaigns c where c.id = j.resource_id and c.status = 'active'
        ))
        or (j.kind <> 'discovery.run' and not exists (
          select 1 from public.leads l where l.id = j.resource_id and l.stage not in ('won','lost','archived')
        )))
    order by j.created_at, j.id limit 100 for update skip locked
  )
  update public.phase2_jobs j set status = case when j.attempt = 3 then 'failed' else 'canceled' end,
    safe_error = case when j.attempt = 3 then 'LEASE_EXPIRED' else null end, finished_at = v_now,
    lease_id = null, lease_expires_at = null from stale where j.id = stale.id;

  return query
  with runnable as (
    select j.id from public.phase2_jobs j
    where j.kind = p_kind and not exists (select 1 from public.website_analyses a where a.job_id = j.id) and j.attempt < 3
      and ((j.status = 'queued' and j.available_at <= v_now)
        or (j.status = 'running' and j.lease_expires_at <= v_now))
      and exists (select 1 from public.profiles p where p.id = j.actor_id and p.is_active)
      and (case when p_kind = 'discovery.run' then exists (
        select 1 from public.campaigns c where c.id = j.resource_id and c.status = 'active'
      ) else exists (
        select 1 from public.leads l where l.id = j.resource_id and l.stage not in ('won','lost','archived')
      ) end)
    order by j.available_at, j.created_at, j.id limit 1 for update skip locked
  )
  update public.phase2_jobs j set status = 'running', lease_id = gen_random_uuid(),
    lease_expires_at = v_now + interval '5 minutes', attempt = j.attempt + 1
  from runnable where j.id = runnable.id
  returning j.id, j.resource_id, j.request_id, j.lease_id, j.lease_expires_at, j.attempt;
end;
$$;

create or replace function leadforge_private.phase2_complete_job(
  p_job_id uuid, p_lease_id uuid, p_kind text, p_outcome text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_job public.phase2_jobs;
  v_status text;
  v_now timestamptz := clock_timestamp();
begin
  if p_outcome is null or p_outcome not in ('succeeded', 'retry', 'failed') then
    raise exception using errcode = '22023', message = 'Invalid job outcome';
  end if;
  select j.* into v_job from public.phase2_jobs j
  where j.id = p_job_id and j.kind = p_kind and j.status = 'running'
    and j.lease_id = p_lease_id and not exists (select 1 from public.website_analyses a where a.job_id = j.id) for update;
  if not found or v_job.lease_expires_at <= clock_timestamp() then
    raise exception using errcode = '40001', message = 'Stale job lease';
  end if;
  if not exists (select 1 from public.profiles where id = v_job.actor_id and is_active) then
    v_status := 'canceled';
  elsif p_outcome = 'succeeded' then
    v_status := 'succeeded';
  elsif p_outcome = 'retry' and v_job.attempt < 3 then
    v_status := 'queued';
  else
    v_status := 'failed';
  end if;

  update public.phase2_jobs set status = v_status,
    available_at = case when v_status = 'queued' then v_now
      + make_interval(secs => (5 * power(2, v_job.attempt - 1) + random())) else available_at end,
    lease_id = null, lease_expires_at = null,
    finished_at = case when v_status = 'queued' then null else v_now end,
    safe_error = case when p_outcome = 'retry' and v_status <> 'canceled' then 'TRANSIENT'
      when v_status = 'failed' then 'REJECTED' else null end
  where id = p_job_id;

  if v_status <> 'queued' then
    perform leadforge_private.phase2_activity('job.finished', v_job.actor_id, v_job.id, null, v_job.request_id,
      jsonb_build_object('kind', v_job.kind, 'status', v_status, 'attempt', v_job.attempt));
  end if;
  return v_status;
end;
$$;
