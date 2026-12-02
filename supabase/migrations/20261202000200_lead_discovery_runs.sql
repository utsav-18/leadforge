-- Lead Discovery sequence 2b: runs, candidate decisions, source identities and transactional admission.
-- Runs execute in-process from the member request until a runner ADR is approved. Completing a run
-- also closes its queued phase2 job so a future worker cannot execute it twice (shared-review item).

-- Idempotent campaign creation, scoped to the creating member.
alter table public.campaigns
  add column create_key text check (create_key ~ '^[A-Za-z0-9._:-]{1,128}$');
create unique index campaigns_create_key on public.campaigns (created_by, create_key)
  where create_key is not null;
grant insert (create_key) on public.campaigns to authenticated;

create table public.discovery_runs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  job_id uuid unique references public.phase2_jobs (id) on delete set null,
  source text not null check (source ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  keywords text[] not null default '{}' check (cardinality(keywords) <= 10),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  status text not null default 'queued' check (status in ('queued', 'succeeded', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 3),
  safe_error text check (safe_error ~ '^[A-Z_]{1,40}$'),
  -- Reviewed CSV rows awaiting admission; cleared when the run finishes.
  pending_candidates jsonb check (
    pending_candidates is null
    or (jsonb_typeof(pending_candidates) = 'array' and jsonb_array_length(pending_candidates) <= 200)
  ),
  discovered integer not null default 0 check (discovered >= 0),
  admitted integer not null default 0 check (admitted >= 0),
  existing integer not null default 0 check (existing >= 0),
  duplicates integer not null default 0 check (duplicates >= 0),
  suppressed integer not null default 0 check (suppressed >= 0),
  skipped integer not null default 0 check (skipped >= 0),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  check ((status = 'queued') = (finished_at is null))
);
create index discovery_runs_campaign on public.discovery_runs (campaign_id, created_at desc, id desc);
create index discovery_runs_creator on public.discovery_runs (created_by);

create table public.business_source_identities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  source text not null check (source ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  external_id text not null check (external_id = btrim(external_id) and external_id <> '' and length(external_id) <= 200),
  first_run_id uuid references public.discovery_runs (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source, external_id)
);
create index business_source_identities_business on public.business_source_identities (business_id);
create index business_source_identities_run on public.business_source_identities (first_run_id);

create table public.discovery_candidates (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.discovery_runs (id) on delete cascade,
  source text not null,
  external_id text not null,
  name text not null check (btrim(name) <> '' and length(name) <= 120),
  city text check (length(city) <= 120),
  category text check (length(category) <= 120),
  occurrences integer not null default 1 check (occurrences > 0),
  decision text not null check (decision in ('admitted', 'existing_lead', 'suppressed', 'skipped_limit')),
  review_hints text[] not null default '{}'
    check (review_hints <@ array['shared_phone', 'similar_name']::text[]),
  business_id uuid references public.businesses (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (run_id, source, external_id)
);
create index discovery_candidates_run_order on public.discovery_candidates (run_id, created_at, id);
create index discovery_candidates_business on public.discovery_candidates (business_id);
create index discovery_candidates_lead on public.discovery_candidates (lead_id);

create trigger set_updated_at before update on public.discovery_runs
  for each row execute function leadforge_private.set_updated_at();

do $$
declare
  table_name text;
begin
  foreach table_name in array array['discovery_runs', 'business_source_identities', 'discovery_candidates'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', table_name);
    execute format('grant select on public.%I to authenticated', table_name);
    execute format(
      'create policy member_read on public.%I for select to authenticated
       using ((select leadforge_private.is_active_member()))', table_name
    );
  end loop;
end;
$$;
-- Pending CSV rows are only read by the trusted completion function.
revoke select on public.discovery_runs from authenticated;
grant select (id, campaign_id, job_id, source, keywords, config, status, attempts, safe_error,
  discovered, admitted, existing, duplicates, suppressed, skipped, created_by, request_id,
  created_at, updated_at, finished_at) on public.discovery_runs to authenticated;

create function public.discovery_start_run(
  p_campaign_id uuid, p_expected_updated_at timestamptz, p_keywords text[],
  p_idempotency_key text, p_request_id uuid, p_candidates jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_existing public.discovery_runs;
  v_job_id uuid;
  v_run_id uuid;
  v_keyword text;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_campaign_id is null or p_expected_updated_at is null or p_keywords is null
      or p_request_id is null or cardinality(p_keywords) > 10
      or (p_candidates is not null and (jsonb_typeof(p_candidates) <> 'array'
        or jsonb_array_length(p_candidates) not between 1 and 200)) then
    raise exception using errcode = '22023', message = 'Invalid run request';
  end if;
  foreach v_keyword in array p_keywords loop
    if v_keyword is null or btrim(v_keyword) = '' or length(v_keyword) > 120 then
      raise exception using errcode = '22023', message = 'Invalid keyword';
    end if;
  end loop;

  -- The campaign lock serializes concurrent starts, including replays of the same key.
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Campaign not found';
  end if;

  -- Replaying a key returns the original run; a different payload is a conflict.
  select r.* into v_existing from public.discovery_runs r
    join public.phase2_jobs j on j.id = r.job_id
    where j.actor_id = v_actor and j.kind = 'discovery.run' and j.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.campaign_id <> p_campaign_id or v_existing.keywords <> p_keywords then
      raise exception using errcode = '23505', message = 'Idempotency key already used with different input';
    end if;
    return v_existing.id;
  end if;

  if v_campaign.updated_at is distinct from p_expected_updated_at then
    raise exception using errcode = '40001', message = 'Stale campaign version';
  end if;
  if v_campaign.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'Campaign is not active';
  end if;
  if v_campaign.industry_key is null
      or (v_campaign.discovery_source = 'csv') <> (p_candidates is not null)
      or (p_candidates is null and cardinality(p_keywords) = 0) then
    raise exception using errcode = '22023', message = 'Run input does not match the campaign source';
  end if;

  select e.id into v_job_id
    from public.phase2_enqueue_job('discovery.run', p_campaign_id, p_idempotency_key, p_request_id) e;

  insert into public.discovery_runs (campaign_id, job_id, source, keywords, config, pending_candidates,
    created_by, request_id)
  values (p_campaign_id, v_job_id, v_campaign.discovery_source, p_keywords,
    jsonb_build_object('niche', v_campaign.niche, 'industryKey', v_campaign.industry_key,
      'targetLocations', to_jsonb(v_campaign.target_locations), 'maximumLeads', v_campaign.maximum_leads),
    p_candidates, v_actor, p_request_id)
  returning id into v_run_id;
  return v_run_id;
end;
$$;

create function public.discovery_complete_run(p_run_id uuid, p_candidates jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_run public.discovery_runs;
  v_campaign public.campaigns;
  v_item jsonb;
  v_source text;
  v_external text;
  v_name text;
  v_phone text;
  v_website text;
  v_business public.businesses;
  v_lead_id uuid;
  v_decision text;
  v_hints text[];
  v_max integer;
  v_admitted integer := 0;
  v_existing integer := 0;
  v_suppressed integer := 0;
  v_skipped integer := 0;
  v_duplicates integer := 0;
  v_discovered integer := 0;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_candidates is null or jsonb_typeof(p_candidates) <> 'array' or jsonb_array_length(p_candidates) > 200 then
    raise exception using errcode = '22023', message = 'Invalid candidates';
  end if;

  select * into v_run from public.discovery_runs where id = p_run_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Run not found';
  end if;
  if v_run.status <> 'queued' then
    return; -- Replayed completion after the run already finished.
  end if;

  select * into v_campaign from public.campaigns where id = v_run.campaign_id for share;
  if v_campaign.status <> 'active' then
    update public.discovery_runs set status = 'failed', safe_error = 'CAMPAIGN_INACTIVE',
      pending_candidates = null, finished_at = now() where id = v_run.id;
    update public.phase2_jobs set status = 'canceled', finished_at = now()
      where id = v_run.job_id and status = 'queued';
    return;
  end if;
  v_max := (v_run.config ->> 'maximumLeads')::integer;

  for v_item in select value from jsonb_array_elements(p_candidates) loop
    v_source := v_item ->> 'source';
    v_external := btrim(v_item ->> 'externalId');
    v_name := btrim(v_item ->> 'name');
    v_phone := nullif(v_item ->> 'phone', '');
    v_website := nullif(v_item ->> 'website', '');
    if v_source is distinct from v_run.source or coalesce(v_external, '') = '' or length(v_external) > 200
        or coalesce(v_name, '') = '' or length(v_name) > 120
        or (v_phone is not null and v_phone !~ '^\+[1-9][0-9]{1,14}$')
        or (v_website is not null and v_website !~* '^https?://')
        or jsonb_typeof(v_item -> 'occurrences') is distinct from 'number'
        or (v_item ->> 'occurrences')::integer < 1 then
      raise exception using errcode = '22023', message = 'Invalid candidate';
    end if;
    v_discovered := v_discovered + 1;
    v_duplicates := v_duplicates + (v_item ->> 'occurrences')::integer - 1;

    -- Resolve identity only by source and external ID; never by phone or similar names.
    select b.* into v_business from public.business_source_identities i
      join public.businesses b on b.id = i.business_id
      where i.source = v_source and i.external_id = v_external;
    if not found then
      select * into v_business from public.businesses
        where source = v_source and source_external_id = v_external;
      if not found then
        insert into public.businesses (name, category, city, phone, website_url, source, source_external_id)
        values (v_name, nullif(btrim(v_item ->> 'category'), ''), nullif(btrim(v_item ->> 'city'), ''),
          v_phone, v_website, v_source, v_external)
        on conflict (source, source_external_id) do nothing
        returning * into v_business;
        if v_business.id is null then
          select * into v_business from public.businesses
            where source = v_source and source_external_id = v_external;
        end if;
      end if;
      insert into public.business_source_identities (business_id, source, external_id, first_run_id)
      values (v_business.id, v_source, v_external, v_run.id)
      on conflict (source, external_id) do nothing;
    end if;

    -- Serialize admission decisions per business, matching phase2_admit_lead.
    perform 1 from public.businesses where id = v_business.id for update;

    v_hints := array(select jsonb_array_elements_text(coalesce(v_item -> 'hints', '[]'::jsonb)));
    if coalesce(v_phone, v_business.phone) is not null and exists (
      select 1 from public.businesses o
      where o.phone = coalesce(v_phone, v_business.phone) and o.id <> v_business.id
    ) and not ('shared_phone' = any (v_hints)) then
      v_hints := array_append(v_hints, 'shared_phone');
    end if;

    v_lead_id := null;
    if exists (
      select 1 from public.do_not_contact d
      where (d.contact_type = 'phone' and d.contact_identifier in (v_phone, v_business.phone))
        or (d.contact_type = 'email' and d.contact_identifier = lower(btrim(v_business.email)))
    ) then
      v_decision := 'suppressed';
      v_suppressed := v_suppressed + 1;
    else
      select id into v_lead_id from public.leads
        where business_id = v_business.id and stage not in ('won', 'lost', 'archived');
      if found then
        v_decision := 'existing_lead';
        v_existing := v_existing + 1;
      elsif v_admitted >= v_max then
        v_decision := 'skipped_limit';
        v_skipped := v_skipped + 1;
      else
        v_lead_id := (public.phase2_admit_lead(v_business.id, v_run.campaign_id)).id;
        v_decision := 'admitted';
        v_admitted := v_admitted + 1;
      end if;
    end if;

    insert into public.discovery_candidates (run_id, source, external_id, name, city, category,
      occurrences, decision, review_hints, business_id, lead_id, observed_at)
    values (v_run.id, v_source, v_external, v_name, nullif(btrim(v_item ->> 'city'), ''),
      nullif(btrim(v_item ->> 'category'), ''), (v_item ->> 'occurrences')::integer, v_decision,
      v_hints, v_business.id, v_lead_id, (v_item ->> 'observedAt')::timestamptz)
    on conflict (run_id, source, external_id) do nothing;
  end loop;

  update public.discovery_runs set status = 'succeeded', safe_error = null, pending_candidates = null,
    attempts = attempts + 1, finished_at = now(), discovered = v_discovered, admitted = v_admitted,
    existing = v_existing, duplicates = v_duplicates, suppressed = v_suppressed,
    skipped = v_skipped
  where id = v_run.id;
  update public.phase2_jobs set status = 'succeeded', finished_at = now()
    where id = v_run.job_id and status = 'queued';
  perform leadforge_private.phase2_activity('discovery.run.finished', auth.uid(), v_run.id, null,
    v_run.request_id, jsonb_build_object('discovered', v_discovered, 'admitted', v_admitted,
      'duplicates', v_duplicates + v_existing));
end;
$$;

create function public.discovery_fail_run(p_run_id uuid, p_safe_error text, p_retryable boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_run public.discovery_runs;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  if p_safe_error is null or p_safe_error !~ '^[A-Z_]{1,40}$' or p_retryable is null then
    raise exception using errcode = '22023', message = 'Invalid failure';
  end if;
  select * into v_run from public.discovery_runs where id = p_run_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Run not found';
  end if;
  if v_run.status <> 'queued' then
    return;
  end if;
  if p_retryable and v_run.attempts + 1 < 3 then
    update public.discovery_runs set attempts = attempts + 1, safe_error = p_safe_error where id = v_run.id;
  else
    update public.discovery_runs set attempts = least(attempts + 1, 3), safe_error = p_safe_error,
      status = 'failed', pending_candidates = null, finished_at = now() where id = v_run.id;
    update public.phase2_jobs set status = 'failed', safe_error = 'REJECTED', finished_at = now()
      where id = v_run.job_id and status = 'queued';
  end if;
end;
$$;

-- Trusted read of a queued run's reviewed CSV rows for in-process execution.
create function public.discovery_pending_candidates(p_run_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  return (select pending_candidates from public.discovery_runs where id = p_run_id and status = 'queued');
end;
$$;

revoke all on function public.discovery_start_run(uuid, timestamptz, text[], text, uuid, jsonb),
  public.discovery_complete_run(uuid, jsonb), public.discovery_fail_run(uuid, text, boolean),
  public.discovery_pending_candidates(uuid)
  from public, anon, authenticated, service_role, leadforge_worker;
grant execute on function public.discovery_start_run(uuid, timestamptz, text[], text, uuid, jsonb),
  public.discovery_complete_run(uuid, jsonb), public.discovery_fail_run(uuid, text, boolean),
  public.discovery_pending_candidates(uuid) to authenticated;
