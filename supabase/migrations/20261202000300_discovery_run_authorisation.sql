-- A digest keeps idempotency verifiable after the staged CSV has been cleared.
alter table public.discovery_runs
  add column csv_payload_digest bytea check (octet_length(csv_payload_digest) = 32);

create function leadforge_private.discovery_csv_digest(p_rows jsonb)
returns bytea language sql immutable strict set search_path = '' as $$
  select sha256(convert_to(jsonb_agg(item - 'observedAt' order by ordinal)::text, 'UTF8'))
  from jsonb_array_elements(p_rows) with ordinality as rows(item, ordinal);
$$;

update public.discovery_runs
set csv_payload_digest = leadforge_private.discovery_csv_digest(pending_candidates)
where source = 'csv' and status = 'queued' and pending_candidates is not null;

-- Verify the run and the linked queue record under row locks before changing either.
create function leadforge_private.discovery_lock_execution(p_run_id uuid)
returns public.discovery_runs language plpgsql set search_path = '' as $$
declare
  v_run public.discovery_runs;
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  select * into v_run from public.discovery_runs
  where id = p_run_id and created_by = auth.uid() for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Run not found';
  end if;
  if v_run.status = 'queued' then
    perform 1 from public.phase2_jobs
    where id = v_run.job_id and actor_id = auth.uid() and kind = 'discovery.run'
      and resource_id = v_run.campaign_id and status = 'queued' for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'Run has no available execution job';
    end if;
  end if;
  return v_run;
end;
$$;

-- Retain the original row order for admission limits, collapse duplicate identities
-- using the first observation, and calculate hints from the remaining observations.
create function leadforge_private.discovery_group_reviewed_csv(p_rows jsonb)
returns jsonb language sql immutable strict set search_path = '' as $$
  with numbered as (
    select item, ordinal, btrim(item ->> 'externalId') as identity,
      count(*) over (partition by btrim(item ->> 'externalId')) as occurrences
    from jsonb_array_elements(p_rows) with ordinality as rows(item, ordinal)
  ), first_observations as (
    select distinct on (identity) item, ordinal, occurrences
    from numbered order by identity, ordinal
  ), review_hints as (
    select item, ordinal, occurrences,
      count(*) over (partition by nullif(item ->> 'phone', '')) as phone_count,
      count(*) over (partition by lower(btrim(regexp_replace(
        (item ->> 'name') || '|' || coalesce(item ->> 'city', ''), '\s+', ' ', 'g'
      )))) as name_count
    from first_observations
  )
  select jsonb_agg(item || jsonb_build_object(
    'occurrences', occurrences,
    'hints', to_jsonb(array_remove(array[
      case when nullif(item ->> 'phone', '') is not null and phone_count > 1 then 'shared_phone' end,
      case when name_count > 1 then 'similar_name' end
    ]::text[], null))
  ) order by ordinal)
  from review_hints;
$$;

revoke all on function leadforge_private.discovery_csv_digest(jsonb),
  leadforge_private.discovery_lock_execution(uuid),
  leadforge_private.discovery_group_reviewed_csv(jsonb)
  from public, anon, authenticated, service_role, leadforge_worker;

create or replace function public.discovery_start_run(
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
  v_csv_digest bytea;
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

  if p_candidates is not null then
    if octet_length(p_candidates::text) > 1048576 or exists (
      select 1 from jsonb_array_elements(p_candidates) as rows(item)
      where case when jsonb_typeof(item) <> 'object' then true
        else item ->> 'source' is distinct from 'csv'
        or (item - array['source', 'externalId', 'name', 'observedAt', 'city', 'category',
                         'industryKey', 'website', 'phone']) <> '{}'::jsonb
        or coalesce(btrim(item ->> 'externalId'), '') = ''
        or length(item ->> 'externalId') > 200
        or coalesce(btrim(item ->> 'name'), '') = ''
        or length(item ->> 'name') > 120
        or length(item ->> 'city') > 120 or length(item ->> 'category') > 120
        or not coalesce(pg_input_is_valid(item ->> 'observedAt', 'timestamp with time zone'), false)
        or (item ? 'phone' and coalesce(item ->> 'phone', '') !~ '^\+[1-9][0-9]{1,14}$')
        or (item ? 'website' and coalesce(item ->> 'website', '') !~* '^https?://')
        end
    ) then
      raise exception using errcode = '22023', message = 'Invalid reviewed CSV rows';
    end if;
    v_csv_digest := leadforge_private.discovery_csv_digest(p_candidates);
  end if;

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
    if v_existing.campaign_id <> p_campaign_id or v_existing.keywords <> p_keywords
        or (v_existing.source = 'csv' and (v_csv_digest is null or
          v_existing.csv_payload_digest is distinct from v_csv_digest))
        or (v_existing.source <> 'csv' and p_candidates is not null) then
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

  perform 1 from public.phase2_jobs where id = v_job_id and actor_id = v_actor
    and kind = 'discovery.run' and resource_id = p_campaign_id and status = 'queued' for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'Run has no available execution job';
  end if;

  insert into public.discovery_runs (campaign_id, job_id, source, keywords, config, pending_candidates,
    csv_payload_digest, created_by, request_id)
  values (p_campaign_id, v_job_id, v_campaign.discovery_source, p_keywords,
    jsonb_build_object('niche', v_campaign.niche, 'industryKey', v_campaign.industry_key,
      'targetLocations', to_jsonb(v_campaign.target_locations), 'maximumLeads', v_campaign.maximum_leads),
    p_candidates, v_csv_digest, v_actor, p_request_id)
  returning id into v_run_id;
  return v_run_id;
end;
$$;

create or replace function public.discovery_complete_run(p_run_id uuid, p_candidates jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_run public.discovery_runs;
  v_campaign public.campaigns;
  v_item jsonb;
  v_candidates jsonb;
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
  -- The provider runs outside this transaction. Serialize admission to avoid different
  -- runs locking the same set of businesses in opposite orders.
  perform pg_advisory_xact_lock(52551, 1);
  v_run := leadforge_private.discovery_lock_execution(p_run_id);
  if v_run.status <> 'queued' then
    return;
  end if;

  if v_run.source = 'csv' then
    if v_run.csv_payload_digest is null or v_run.pending_candidates is null
       or v_run.csv_payload_digest is distinct from
          leadforge_private.discovery_csv_digest(v_run.pending_candidates) then
      raise exception using errcode = '22023', message = 'Reviewed CSV payload is unavailable';
    end if;
    v_candidates := leadforge_private.discovery_group_reviewed_csv(v_run.pending_candidates);
  elsif v_run.source = 'fixture' then
    v_candidates := p_candidates;
  else
    raise exception using errcode = '22023', message = 'Unsupported discovery source';
  end if;
  if v_candidates is null or jsonb_typeof(v_candidates) <> 'array'
      or jsonb_array_length(v_candidates) > 200 or octet_length(v_candidates::text) > 1048576 then
    raise exception using errcode = '22023', message = 'Invalid candidates';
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

  for v_item in select value from jsonb_array_elements(v_candidates) loop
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

create or replace function public.discovery_fail_run(p_run_id uuid, p_safe_error text, p_retryable boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_run public.discovery_runs;
begin
  v_run := leadforge_private.discovery_lock_execution(p_run_id);
  if p_safe_error is null or p_safe_error !~ '^[A-Z_]{1,40}$' or p_retryable is null then
    raise exception using errcode = '22023', message = 'Invalid failure';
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
create or replace function public.discovery_pending_candidates(p_run_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not leadforge_private.is_active_member() then
    raise exception using errcode = '42501', message = 'Active membership required';
  end if;
  return (select r.pending_candidates
    from public.discovery_runs r join public.phase2_jobs j on j.id = r.job_id
    where r.id = p_run_id and r.created_by = auth.uid() and r.source = 'csv' and r.status = 'queued'
      and j.actor_id = auth.uid() and j.kind = 'discovery.run' and j.resource_id = r.campaign_id
      and j.status = 'queued');
end;
$$;

revoke all on function public.discovery_start_run(uuid, timestamptz, text[], text, uuid, jsonb),
  public.discovery_complete_run(uuid, jsonb), public.discovery_fail_run(uuid, text, boolean),
  public.discovery_pending_candidates(uuid)
  from public, anon, authenticated, service_role, leadforge_worker;
grant execute on function public.discovery_start_run(uuid, timestamptz, text[], text, uuid, jsonb),
  public.discovery_complete_run(uuid, jsonb), public.discovery_fail_run(uuid, text, boolean),
  public.discovery_pending_candidates(uuid) to authenticated;

-- Reopen only the gate installed by the pre-rollout migration.
do $guard$
begin
  if (select btrim(prosrc, E' \n\r\t') from pg_proc
      where oid = 'leadforge_private.is_active_member()'::regprocedure)
      = 'select false /* Discovery rollout guard */;' then
    create or replace function leadforge_private.is_active_member()
    returns boolean language sql stable security definer set search_path = '' as $$
      select exists (
        select 1 from public.profiles where id = (select auth.uid()) and is_active
      );
    $$;
  end if;
end
$guard$;
