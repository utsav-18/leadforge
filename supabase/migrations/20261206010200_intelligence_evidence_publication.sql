-- The operator assigns the single approver by verified Auth UUID after rollout.
create table leadforge_private.intelligence_approver (
  singleton boolean primary key default true check (singleton),
  profile_id uuid not null references public.profiles(id) on delete cascade
);

create table leadforge_private.intelligence_evidence_submissions (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  submitted_by uuid not null,
  factor text not null check (factor in ('no_website', 'review_pain_point')),
  source_kind text not null,
  source_reference text not null,
  verification_note text not null,
  submitted_at timestamptz not null default clock_timestamp(),
  decision text check (decision in ('approved', 'rejected')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  analysis_id uuid references public.website_analyses(id) on delete restrict,
  check (case factor when 'no_website' then source_kind in ('business_statement', 'business_directory')
    else source_kind = 'customer_review' end),
  check ((decision is null and decided_by is null and decided_at is null and decision_note is null
          and analysis_id is null) or
         (decision is not null and decided_by is not null and decided_at is not null and decision_note is not null
          and ((decision = 'approved') = (analysis_id is not null))))
);

create unique index intelligence_evidence_source on leadforge_private.intelligence_evidence_submissions
  (lead_id, factor, source_reference) where decision is distinct from 'rejected';
create index intelligence_evidence_lead on leadforge_private.intelligence_evidence_submissions
  (lead_id, submitted_at desc, id desc);
create index intelligence_evidence_actor on leadforge_private.intelligence_evidence_submissions
  (submitted_by, submitted_at desc);

alter table leadforge_private.intelligence_approver enable row level security;
alter table leadforge_private.intelligence_evidence_submissions enable row level security;
revoke all on leadforge_private.intelligence_approver, leadforge_private.intelligence_evidence_submissions
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;

create function leadforge_private.is_intelligence_approver()
returns boolean language sql stable set search_path = '' as $$
  select leadforge_private.is_active_member() and exists (
    select 1 from leadforge_private.intelligence_approver where profile_id = auth.uid()
  );
$$;

create function public.intelligence_submit_evidence(
  p_lead_id uuid, p_factor text, p_source_kind text, p_source_reference text, p_verification_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_lead_id is null or p_factor is null or p_source_kind is null
      or not (p_factor = 'no_website' and p_source_kind in ('business_statement', 'business_directory')
        or p_factor = 'review_pain_point' and p_source_kind = 'customer_review')
      or p_source_reference is null or char_length(p_source_reference) > 1024
      or p_source_reference !~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}(/[^?#@[:space:][:cntrl:]]*)?$'
      or strpos(p_source_reference, chr(92)) > 0
      or p_verification_note is null or char_length(btrim(p_verification_note)) not between 25 and 1000
      or p_verification_note ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'Invalid evidence or provenance';
  end if;
  perform 1 from public.leads where id = p_lead_id and stage not in ('won','lost','archived') for share;
  if not found then
    raise exception using errcode = 'P0002', message = 'Open lead not found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('leadforge:manual-evidence:' || v_actor::text, 0));
  if (select count(*) from leadforge_private.intelligence_evidence_submissions
      where submitted_by = v_actor and submitted_at > v_now - interval '1 minute') >= 10 then
    raise exception using errcode = 'P0429', message = 'Evidence submission rate limit';
  end if;
  insert into leadforge_private.intelligence_evidence_submissions
    (lead_id, submitted_by, factor, source_kind, source_reference, verification_note, submitted_at)
    values (p_lead_id, v_actor, p_factor, p_source_kind, rtrim(p_source_reference, '/'), btrim(p_verification_note), v_now)
    returning id into v_id;
  return v_id;
end;
$$;

create function public.intelligence_evidence_inbox(p_lead_id uuid, p_before uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_can_approve boolean := leadforge_private.is_intelligence_approver();
  v_before timestamptz;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_before is not null then
    select submitted_at into v_before from leadforge_private.intelligence_evidence_submissions
      where id = p_before and lead_id = p_lead_id and (v_can_approve or submitted_by = auth.uid());
    if not found then
      raise exception using errcode = '22023', message = 'Invalid evidence cursor';
    end if;
  end if;
  return jsonb_build_object('canApprove', v_can_approve, 'items', coalesce((
    select jsonb_agg(to_jsonb(s) order by s.submitted_at desc, s.id desc) from (
      select id, factor, source_kind, source_reference, verification_note, submitted_at,
        decision, decided_at, decision_note
      from leadforge_private.intelligence_evidence_submissions
      where lead_id = p_lead_id and (v_can_approve or submitted_by = auth.uid())
        and (p_before is null or (submitted_at, id) < (v_before, p_before))
      order by submitted_at desc, id desc limit 21
    ) s
  ), '[]'::jsonb));
end;
$$;

-- One materialized signal per factor per snapshot. Only the private owner calls this helper.
create function leadforge_private.intelligence_materialize_manual(
  p_submission uuid, p_analysis uuid
) returns uuid language sql set search_path = '' as $$
  insert into public.lead_signals (lead_id, analysis_id, signal_type, description, evidence, source, detected_at)
  select s.lead_id, p_analysis, s.factor::public.signal_type,
    case s.factor when 'no_website' then 'A maintainer verified that the business has no website.'
      else 'A maintainer verified a relevant customer review pain point.' end,
    jsonb_build_object('submissionId', s.id), 'maintainer_verified', s.decided_at
  from leadforge_private.intelligence_evidence_submissions s where s.id = p_submission and s.decision = 'approved'
  returning id
$$;

create function leadforge_private.intelligence_write_revision(p_analysis uuid, p_now timestamptz)
returns integer language plpgsql set search_path = '' as $$
declare
  v_factors jsonb;
  v_recommendations jsonb;
  v_score integer;
begin
  select coalesce(sum(f.points), 0),
    jsonb_agg(jsonb_build_object('key', s.signal_type, 'points', f.points, 'rationale', s.description,
      'evidenceIds', jsonb_build_array(s.id)) order by f.points desc, s.id),
    jsonb_agg(jsonb_build_object('service', f.service, 'evidenceIds', jsonb_build_array(s.id))
      order by f.points desc, s.id)
  into v_score, v_factors, v_recommendations
  from public.lead_signals s join (values
    ('no_website', 65, 'Plan a first business website'),
    ('broken_website', 55, 'Diagnose and repair the existing website'),
    ('review_pain_point', 25, 'Review the customer feedback and scope a digital improvement')
  ) f(key, points, service) on f.key = s.signal_type::text
  where s.analysis_id = p_analysis;
  if v_score = 0 then return null; end if;
  insert into public.lead_score_versions (analysis_id, lead_id, score, scorer_version, scored_at, factors)
    select id, lead_id, v_score, 'intelligence-v1', p_now, v_factors
    from public.website_analyses where id = p_analysis
    on conflict (analysis_id) do update set score = excluded.score, factors = excluded.factors;
  update public.website_analyses set recommendations = v_recommendations where id = p_analysis;
  update public.leads l set score = v_score from public.website_analyses a
    where a.id = p_analysis and a.lead_id = l.id and l.score is distinct from v_score;
  return v_score;
end;
$$;

create function public.intelligence_decide_evidence(p_id uuid, p_approve boolean, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_submission leadforge_private.intelligence_evidence_submissions;
  v_lead public.leads;
  v_analysis uuid;
  v_job uuid;
  v_source public.lead_signals;
  v_business_id uuid;
  v_website text;
  v_missing uuid;
  v_review uuid;
  v_now timestamptz;
begin
  if not leadforge_private.is_intelligence_approver() then
    raise exception using errcode = '42501', message = 'Maintainer approval required';
  end if;
  -- Hold the assignment through the decision so removal cannot race publication.
  perform 1 from leadforge_private.intelligence_approver a join public.profiles p on p.id = a.profile_id
    where a.profile_id = v_actor and p.is_active for share of a, p;
  if not found then
    raise exception using errcode = '42501', message = 'Maintainer approval required';
  end if;
  if p_id is null or p_approve is null or p_note is null
      or char_length(btrim(p_note)) not between 25 and 1000 or p_note ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'A documented decision is required';
  end if;
  select * into v_submission from leadforge_private.intelligence_evidence_submissions where id = p_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Evidence submission not found';
  end if;
  if v_submission.decision = (case when p_approve then 'approved' else 'rejected' end)
      and v_submission.decision_note = btrim(p_note) then return v_submission.analysis_id; end if;
  if v_submission.decision is not null then
    raise exception using errcode = '23505', message = 'Evidence decision is already final';
  end if;
  if p_approve then
    select business_id into strict v_business_id from public.leads where id = v_submission.lead_id;
    -- Discovery takes the business lock before the lead lock.
    select nullif(btrim(website_url), '') into strict v_website from public.businesses
      where id = v_business_id for share;
  end if;
  select * into strict v_lead from public.leads where id = v_submission.lead_id for update;
  v_now := clock_timestamp();
  if p_approve then
    if v_lead.stage in ('won','lost','archived') then
      raise exception using errcode = 'P0001', message = 'Closed lead cannot accept a score revision';
    end if;
    if v_lead.business_id <> v_business_id then
      raise exception using errcode = '40001', message = 'Stale lead business';
    end if;
    select s.* into v_source from public.lead_signals s
      join public.website_analyses a on a.id = s.analysis_id
      where s.lead_id = v_lead.id and s.source = 'website_observation'
        and s.signal_type in ('broken_website', 'website_reachable')
      order by s.detected_at desc, s.id desc limit 1;
    if v_submission.factor = 'no_website' and
      (v_website is not null or v_source.detected_at >= v_submission.submitted_at) then
      raise exception using errcode = '22023', message = 'Missing website evidence conflicts with a known website';
    end if;
    insert into public.phase2_jobs (kind, resource_id, actor_id, request_id, idempotency_key, status, finished_at)
      values ('intelligence.analyze', v_lead.id, v_actor, p_id, gen_random_uuid()::text, 'succeeded', v_now)
      returning id into v_job;
    insert into public.website_analyses (lead_id, business_id, job_id, actor_id, idempotency_key,
        expected_updated_at, opportunity_summary, created_at)
      values (v_lead.id, v_lead.business_id, v_job, v_actor, gen_random_uuid()::text, v_lead.updated_at,
        'A maintainer verified and approved submitted evidence.', v_now)
      returning id into v_analysis;
  end if;
  update leadforge_private.intelligence_evidence_submissions set
    decision = case when p_approve then 'approved' else 'rejected' end, decided_by = v_actor,
    decided_at = v_now, decision_note = btrim(p_note), analysis_id = v_analysis where id = p_id;
  if p_approve then
    select id into v_review from leadforge_private.intelligence_evidence_submissions
      where lead_id = v_lead.id and factor = 'review_pain_point' and decision = 'approved'
      order by decided_at desc, id desc limit 1;
    perform leadforge_private.intelligence_materialize_manual(v_review, v_analysis);
    if v_website is null then
      select id into v_missing from leadforge_private.intelligence_evidence_submissions
        where lead_id = v_lead.id and factor = 'no_website' and decision = 'approved'
          and (v_source.id is null or submitted_at > v_source.detected_at)
        order by decided_at desc, id desc limit 1;
      perform leadforge_private.intelligence_materialize_manual(v_missing, v_analysis);
    elsif v_source.signal_type = 'broken_website' and exists (
        select 1 from public.website_analyses a where a.id = v_source.analysis_id
          and a.website_url = v_website
          and not exists (select 1 from public.website_analyses newer
            where newer.lead_id = v_lead.id and newer.observation_status = 'reachable'
              and newer.observed_at > v_source.detected_at)
      ) then
      insert into public.lead_signals (lead_id, analysis_id, signal_type, description, evidence, source, detected_at)
        values (v_lead.id, v_analysis, v_source.signal_type, v_source.description,
          jsonb_build_object('originalEvidenceId', v_source.id), 'website_observation_citation', v_source.detected_at);
    end if;
    perform leadforge_private.intelligence_write_revision(v_analysis, v_now);
    -- Invalidate an older in-flight website job even if the new revision has the same numeric score.
    update public.leads set score = score where id = v_lead.id and updated_at = v_lead.updated_at;
  end if;
  insert into public.events (event_type, origin, actor_id, lead_id, resource_id, request_id, metadata)
    values (case when p_approve then 'intelligence.evidence.approved' else 'intelligence.evidence.rejected' end,
      'security_audit', v_actor, v_lead.id, p_id, p_id,
      jsonb_build_object('factor', v_submission.factor, 'analysisId', v_analysis));
  return v_analysis;
end;
$$;

revoke all on function leadforge_private.is_intelligence_approver(),
  leadforge_private.intelligence_materialize_manual(uuid,uuid),
  leadforge_private.intelligence_write_revision(uuid,timestamptz),
  public.intelligence_submit_evidence(uuid,text,text,text,text),
  public.intelligence_evidence_inbox(uuid,uuid),
  public.intelligence_decide_evidence(uuid,boolean,text)
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function public.intelligence_submit_evidence(uuid,text,text,text,text),
  public.intelligence_evidence_inbox(uuid,uuid), public.intelligence_decide_evidence(uuid,boolean,text)
  to authenticated;

-- Keep the reviewed lease, outcome and HTTP validation in the existing implementation.
alter function leadforge_private.intelligence_complete(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  rename to intelligence_complete_observation;
revoke execute on function
  leadforge_private.intelligence_complete_observation(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  from leadforge_intelligence_worker;

create function leadforge_private.intelligence_complete(
  p_job_id uuid, p_lease_id uuid, p_outcome text, p_observation text default null,
  p_reason text default null, p_source_url text default null, p_http_status integer default null,
  p_evidence_id uuid default null, p_summary text default null, p_summary_evidence uuid[] default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_job public.phase2_jobs;
  v_analysis public.website_analyses;
  v_website text;
  v_now timestamptz;
  v_review uuid;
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
  select * into strict v_analysis from public.website_analyses where job_id = v_job.id;
  -- Serialize against website edits through publication and keep Discovery's lock order.
  select website_url into strict v_website from public.businesses where id = v_analysis.business_id for share;
  v_now := clock_timestamp();
  if v_job.lease_expires_at <= v_now then
    raise exception using errcode = '40001', message = 'Stale analysis lease';
  end if;
  if v_website is distinct from v_analysis.website_url then
    update public.phase2_jobs set status = 'canceled', lease_id = null, lease_expires_at = null,
      finished_at = v_now, safe_error = null where id = v_job.id;
    perform leadforge_private.phase2_activity('job.finished', v_job.actor_id, v_job.id,
      v_analysis.lead_id, v_job.request_id,
      jsonb_build_object('kind', v_job.kind, 'status', 'canceled', 'attempt', v_job.attempt));
    return 'canceled';
  end if;

  v_status := leadforge_private.intelligence_complete_observation(p_job_id, p_lease_id, p_outcome,
    p_observation, p_reason, p_source_url, p_http_status, p_evidence_id, p_summary, p_summary_evidence);
  if v_status <> 'succeeded' or p_observation not in ('reachable', 'broken') then return v_status; end if;

  select * into strict v_analysis from public.website_analyses where job_id = p_job_id;
  select s.id into v_review from leadforge_private.intelligence_evidence_submissions s
    where s.lead_id = v_analysis.lead_id and s.factor = 'review_pain_point' and s.decision = 'approved'
    order by s.decided_at desc, s.id desc limit 1;
  if v_review is not null then
    perform leadforge_private.intelligence_materialize_manual(v_review, v_analysis.id);
    perform leadforge_private.intelligence_write_revision(v_analysis.id, v_analysis.observed_at);
  elsif p_observation = 'reachable' and exists (
    select 1 from (
      select factors from public.lead_score_versions where lead_id = v_analysis.lead_id
        order by scored_at desc, analysis_id desc limit 1
    ) last_score where last_score.factors @> '[{"key":"no_website"}]'::jsonb
      or last_score.factors @> '[{"key":"broken_website"}]'::jsonb
  ) then
    update public.leads set score = null where id = v_analysis.lead_id and score is not null;
  end if;
  return v_status;
end;
$$;

revoke all on function leadforge_private.intelligence_complete(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function leadforge_private.intelligence_complete(uuid,uuid,text,text,text,text,integer,uuid,text,uuid[])
  to leadforge_intelligence_worker;
