-- Phase 2B narrows the Phase 1 write surface and introduces locally testable jobs.
revoke insert (business_id, campaign_id, assigned_to, score, stage, notes),
  update (campaign_id, score, stage) on public.leads from authenticated;
revoke insert (lead_id, signal_type, description, evidence, source, detected_at),
  update (signal_type, description, evidence, source, detected_at)
  on public.lead_signals from authenticated;

drop policy member_insert on public.leads;
drop policy member_insert on public.lead_signals;
drop policy member_update on public.lead_signals;

-- The transition token must advance for every lead edit, even within one transaction.
create function leadforge_private.phase2_set_lead_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function leadforge_private.phase2_set_lead_updated_at()
  from public, anon, authenticated, service_role;

create or replace trigger set_updated_at before update on public.leads
  for each row execute function leadforge_private.phase2_set_lead_updated_at();

alter table public.events
  add column resource_id uuid,
  add column request_id uuid,
  add column version integer not null default 1 check (version > 0);

create role leadforge_worker nologin noinherit;
grant usage on schema leadforge_private to leadforge_worker;

create table public.phase2_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('discovery.run', 'intelligence.analyze', 'outreach.remind')),
  resource_id uuid not null,
  actor_id uuid references public.profiles (id) on delete set null,
  request_id uuid not null,
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{1,128}$'),
  requested_start timestamptz,
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed', 'canceled')),
  available_at timestamptz not null default now(),
  attempt integer not null default 0 check (attempt between 0 and 3),
  lease_id uuid,
  lease_expires_at timestamptz,
  safe_error text check (safe_error in ('TRANSIENT', 'REJECTED', 'LEASE_EXPIRED')),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (actor_id, kind, idempotency_key),
  check ((status = 'running') = (lease_id is not null and lease_expires_at is not null)),
  check ((lease_id is null) = (lease_expires_at is null)),
  check ((status in ('succeeded', 'failed', 'canceled')) = (finished_at is not null))
);

create index phase2_jobs_available on public.phase2_jobs (available_at, created_at, id) where status = 'queued';
create index phase2_jobs_lease_expiry on public.phase2_jobs (lease_expires_at) where status = 'running';
alter table public.phase2_jobs enable row level security;
revoke all on public.phase2_jobs from public, anon, authenticated, service_role, leadforge_worker;

-- All actor identity comes from the verified caller, never from an RPC argument.
create function leadforge_private.phase2_activity(
  p_type text, p_actor uuid, p_resource uuid, p_lead uuid, p_request uuid, p_metadata jsonb
) returns void
language sql set search_path = '' as $$
  insert into public.events (event_type, origin, actor_id, resource_id, lead_id, request_id, metadata)
  values (p_type, 'activity', p_actor, p_resource, p_lead, p_request, p_metadata);
$$;

create function public.phase2_admit_lead(p_business_id uuid, p_campaign_id uuid default null)
returns public.leads
language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;

  -- Serialize admissions for the same business without overwriting existing provenance.
  perform 1 from public.businesses where id = p_business_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Business not found';
  end if;
  if p_campaign_id is not null and not exists (
    select 1 from public.campaigns where id = p_campaign_id
  ) then
    raise exception using errcode = 'P0002', message = 'Campaign not found';
  end if;

  select * into v_lead from public.leads
    where business_id = p_business_id and stage not in ('won', 'lost', 'archived')
    for update;
  if not found then
    insert into public.leads (business_id, campaign_id) values (p_business_id, p_campaign_id)
    returning * into v_lead;
  end if;
  return v_lead;
end;
$$;

create function public.phase2_transition_lead(
  p_lead_id uuid, p_stage public.lead_stage, p_expected_updated_at timestamptz,
  p_request_id uuid, p_manual_contact boolean default false
) returns public.leads
language plpgsql security definer set search_path = '' as $$
declare
  v_lead public.leads;
  v_previous public.lead_stage;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_stage is null or p_expected_updated_at is null or p_request_id is null or p_manual_contact is null then
    raise exception using errcode = '22023', message = 'Invalid transition request';
  end if;
  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Lead not found';
  end if;
  if v_lead.updated_at is distinct from p_expected_updated_at then
    raise exception using errcode = '40001', message = 'Stale lead version';
  end if;

  v_previous := v_lead.stage;
  if not (case v_previous
    when 'new' then p_stage in ('qualified', 'archived')
    when 'qualified' then p_stage in ('contacted', 'lost', 'archived')
    when 'contacted' then p_stage in ('replied', 'interested', 'lost', 'archived')
    when 'replied' then p_stage in ('interested', 'lost', 'archived')
    when 'interested' then p_stage in ('proposal_sent', 'won', 'lost', 'archived')
    when 'proposal_sent' then p_stage in ('won', 'lost', 'archived')
    else false
  end) or p_manual_contact <> (p_stage = 'contacted') then
    raise exception using errcode = 'P0001', message = 'Invalid lead transition';
  end if;

  update public.leads set stage = p_stage where id = p_lead_id returning * into v_lead;
  perform leadforge_private.phase2_activity('lead.stage.changed', auth.uid(), p_lead_id, p_lead_id,
    p_request_id, jsonb_build_object('from', v_previous, 'to', p_stage, 'manualContact', p_manual_contact));
  return v_lead;
end;
$$;

create function public.phase2_enqueue_job(
  p_kind text, p_resource_id uuid, p_idempotency_key text, p_request_id uuid,
  p_not_before timestamptz default null
) returns table (id uuid, kind text, status text, resource_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_job public.phase2_jobs;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  -- Delivery requires the future approval and suppression transaction.
  if p_kind is null or p_kind not in ('discovery.run', 'intelligence.analyze', 'outreach.remind')
      or p_resource_id is null or p_request_id is null or p_idempotency_key is null
      or p_idempotency_key !~ '^[A-Za-z0-9._:-]{1,128}$' then
    raise exception using errcode = '22023', message = 'Invalid job request';
  end if;

  select j.* into v_job from public.phase2_jobs j
  where j.actor_id = v_actor and j.kind = p_kind and j.idempotency_key = p_idempotency_key;
  if not found then
    if p_kind = 'discovery.run' then
      perform 1 from public.campaigns where campaigns.id = p_resource_id and campaigns.status = 'active' for share;
    else
      perform 1 from public.leads where leads.id = p_resource_id and leads.stage not in ('won','lost','archived') for share;
    end if;
    if not found then
      raise exception using errcode = 'P0002', message = 'Eligible job resource not found';
    end if;

    insert into public.phase2_jobs as j
      (kind, resource_id, actor_id, request_id, idempotency_key, requested_start, available_at)
    values (p_kind, p_resource_id, v_actor, p_request_id, p_idempotency_key,
      p_not_before, greatest(now(), p_not_before))
    on conflict on constraint phase2_jobs_actor_id_kind_idempotency_key_key
      do update set idempotency_key = excluded.idempotency_key
    returning j.* into v_job;
  end if;

  if v_job.resource_id is distinct from p_resource_id or v_job.requested_start is distinct from p_not_before then
    raise exception using errcode = '23505', message = 'Idempotency key already used with different input';
  end if;
  return query select v_job.id, v_job.kind, v_job.status, v_job.resource_id;
end;
$$;

create function public.phase2_get_job(p_job_id uuid)
returns table (id uuid, kind text, status text, resource_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  return query select j.id, j.kind, j.status, j.resource_id from public.phase2_jobs j
    where j.id = p_job_id and j.actor_id = auth.uid();
end;
$$;

create function leadforge_private.phase2_claim_job(p_kind text)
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
    where j.kind = p_kind and (j.status = 'queued' or (j.status = 'running' and j.lease_expires_at <= v_now))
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
    where j.kind = p_kind and j.attempt < 3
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

create function leadforge_private.phase2_complete_job(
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
    and j.lease_id = p_lease_id for update;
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

revoke all on function leadforge_private.phase2_activity(text,uuid,uuid,uuid,uuid,jsonb)
  from public, anon, authenticated, service_role, leadforge_worker;
revoke all on function leadforge_private.phase2_claim_job(text),
  leadforge_private.phase2_complete_job(uuid,uuid,text,text)
  from public, anon, authenticated, service_role, leadforge_worker;
grant execute on function leadforge_private.phase2_claim_job(text),
  leadforge_private.phase2_complete_job(uuid,uuid,text,text) to leadforge_worker;

revoke all on function public.phase2_admit_lead(uuid,uuid),
  public.phase2_transition_lead(uuid,public.lead_stage,timestamptz,uuid,boolean),
  public.phase2_enqueue_job(text,uuid,text,uuid,timestamptz), public.phase2_get_job(uuid)
  from public, anon, authenticated, service_role, leadforge_worker;
grant execute on function public.phase2_admit_lead(uuid,uuid),
  public.phase2_transition_lead(uuid,public.lead_stage,timestamptz,uuid,boolean),
  public.phase2_enqueue_job(text,uuid,text,uuid,timestamptz), public.phase2_get_job(uuid) to authenticated;
