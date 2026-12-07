create table leadforge_private.outreach_drafts (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  version integer not null default 1,
  created_at timestamptz not null default clock_timestamp()
);
create index outreach_drafts_lead on leadforge_private.outreach_drafts(lead_id, created_at desc);

create table leadforge_private.outreach_draft_versions (
  draft_id uuid not null references leadforge_private.outreach_drafts(id) on delete restrict,
  version integer not null check (version > 0),
  channel text not null check (channel in ('email', 'whatsapp')),
  address text not null,
  subject text not null,
  body text not null,
  evidence_ids uuid[] not null,
  created_by uuid not null,
  approved_by uuid,
  approved_at timestamptz,
  primary key (draft_id, version),
  check ((approved_by is null) = (approved_at is null))
);

create table leadforge_private.outreach_consent (
  channel text not null check (channel in ('email', 'whatsapp')),
  address text not null,
  basis text not null,
  actor_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (channel, address)
);

create table leadforge_private.outreach_deliveries (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null,
  version integer not null,
  prepared_by uuid not null,
  prepared_at timestamptz not null default clock_timestamp(),
  handoff_id uuid not null unique default gen_random_uuid(),
  handoff_state text not null default 'claimed'
    check (handoff_state in ('claimed','released','reconciliation_required','sent','reconciled')),
  sent_by uuid,
  sent_at timestamptz,
  response text check (response in ('replied', 'opted_out')),
  responded_by uuid,
  responded_at timestamptz,
  due_at timestamptz,
  unique (draft_id, version),
  foreign key (draft_id, version) references leadforge_private.outreach_draft_versions(draft_id, version),
  check ((sent_at is null) = (sent_by is null)),
  check (handoff_state = 'reconciled' or ((handoff_state = 'sent') = (sent_at is not null))),
  check ((response is null) = (responded_at is null) and (response is null) = (responded_by is null)),
  check (response is null or sent_at is not null)
);
create index outreach_due on leadforge_private.outreach_deliveries(due_at) where due_at is not null;

create table leadforge_private.outreach_handoff_events (
  delivery_id uuid not null references leadforge_private.outreach_deliveries(id) on delete restrict,
  handoff_id uuid not null,
  event text not null check (event in ('claimed','released','uncertain','suppressed','sent','reconciled_sent','reconciled_unsent')),
  actor_id uuid,
  occurred_at timestamptz not null default clock_timestamp(),
  reason text,
  reported_sent_at timestamptz,
  consent_granted boolean not null,
  suppressed boolean not null,
  primary key (handoff_id,event),
  check ((event = 'reconciled_sent') = (reported_sent_at is not null)),
  check (event not in ('released','uncertain','reconciled_sent','reconciled_unsent')
    or (reason is not null and actor_id is not null))
);

alter table leadforge_private.outreach_drafts enable row level security;
alter table leadforge_private.outreach_draft_versions enable row level security;
alter table leadforge_private.outreach_consent enable row level security;
alter table leadforge_private.outreach_deliveries enable row level security;
alter table leadforge_private.outreach_handoff_events enable row level security;
revoke all on leadforge_private.outreach_drafts, leadforge_private.outreach_draft_versions,
  leadforge_private.outreach_consent, leadforge_private.outreach_deliveries, leadforge_private.outreach_handoff_events
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;

create function leadforge_private.outreach_lock_destination(p_type public.contact_type, p_address text)
returns void language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('leadforge:outreach:' || p_type::text || ':' || p_address, 0))
$$;

create function leadforge_private.outreach_handoff_event(
  p_delivery leadforge_private.outreach_deliveries, p_actor uuid, p_event text,
  p_consent boolean, p_suppressed boolean, p_reason text default null,
  p_reported_at timestamptz default null
) returns void language sql set search_path = '' as $$
  insert into leadforge_private.outreach_handoff_events(
    delivery_id,handoff_id,event,actor_id,reason,reported_sent_at,consent_granted,suppressed)
  values (p_delivery.id,p_delivery.handoff_id,p_event,p_actor,p_reason,p_reported_at,p_consent,p_suppressed)
  on conflict (handoff_id,event) do nothing
$$;

-- Shared suppression inserts use the same lock as handoff, including direct active-member inserts.
create function leadforge_private.outreach_lock_suppression()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_channel text := case when new.contact_type = 'email' then 'email' else 'whatsapp' end;
  v_consented boolean;
  v_delivery leadforge_private.outreach_deliveries;
begin
  perform leadforge_private.outreach_lock_destination(new.contact_type, new.contact_identifier);
  select exists (select 1 from leadforge_private.outreach_consent
    where channel = v_channel and address = new.contact_identifier) into v_consented;
  delete from leadforge_private.outreach_consent
    where channel = v_channel and address = new.contact_identifier;
  update leadforge_private.outreach_deliveries t set due_at = null
    from leadforge_private.outreach_draft_versions v
    where v.draft_id = t.draft_id and v.version = t.version and t.due_at is not null
      and v.channel = v_channel and v.address = new.contact_identifier;
  for v_delivery in
    update leadforge_private.outreach_deliveries t set handoff_state = 'reconciliation_required'
    from leadforge_private.outreach_draft_versions v
    where v.draft_id = t.draft_id and v.version = t.version
      and t.handoff_state in ('claimed','reconciliation_required')
      and v.channel = v_channel and v.address = new.contact_identifier
    returning t.*
  loop
    perform leadforge_private.outreach_handoff_event(v_delivery,auth.uid(),'suppressed',v_consented,true);
  end loop;
  return new;
end;
$$;
create trigger outreach_lock_suppression before insert on public.do_not_contact
  for each row execute function leadforge_private.outreach_lock_suppression();

create function public.outreach_save_draft(
  p_lead uuid, p_channel text, p_address text, p_subject text, p_body text,
  p_evidence uuid[] default '{}', p_draft uuid default null, p_version integer default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_draft leadforge_private.outreach_drafts;
  v_address text := btrim(p_address);
  v_actor uuid := auth.uid();
begin
  if not leadforge_private.is_active_member() then raise insufficient_privilege; end if;
  if p_channel is null or p_channel not in ('email', 'whatsapp') or v_address is null
    or length(v_address) > 254
    or (p_channel = 'email' and v_address !~ '^[^[:space:]@]+@[^[:space:]@.]+(\.[^[:space:]@.]+)+$')
    or (p_channel = 'whatsapp' and v_address !~ '^\+[1-9][0-9]{1,14}$')
    or p_subject is null or length(btrim(p_subject)) not between 1 and 150
    or p_subject ~ '[[:cntrl:]]'
    or p_body is null or length(btrim(p_body)) not between 1 and 3000
    or p_evidence is null or cardinality(p_evidence) > 10
    or (p_draft is null) <> (p_version is null) then
    raise exception using errcode = '22023', message = 'Invalid outreach draft';
  end if;
  if p_channel = 'email' then v_address := lower(v_address); end if;
  perform pg_advisory_xact_lock(hashtextextended('leadforge:outreach-lead:' || p_lead::text, 0));
  perform 1 from public.leads where id = p_lead and stage not in ('won','lost','archived') for share;
  if not found then raise no_data_found; end if;
  if exists (select 1 from leadforge_private.outreach_deliveries t
    join leadforge_private.outreach_drafts d on d.id = t.draft_id
    where d.lead_id = p_lead and t.handoff_state in ('claimed','reconciliation_required')) then
    raise exception using errcode = 'P0432', message = 'Resolve the outstanding handoff before editing or generating';
  end if;
  if cardinality(p_evidence) <> (select count(*) from public.lead_signals s
    where s.id = any(p_evidence) and s.lead_id = p_lead and s.analysis_id is not null
      and s.source in ('maintainer_verified','website_observation','website_observation_citation')
      and s.signal_type in ('no_website','broken_website','review_pain_point')) then
    raise exception using errcode = '22023', message = 'Invalid evidence references';
  end if;
  if p_draft is null then
    insert into leadforge_private.outreach_drafts(lead_id) values(p_lead) returning * into v_draft;
  else
    select * into v_draft from leadforge_private.outreach_drafts where id = p_draft and lead_id = p_lead for update;
    if not found then raise no_data_found; end if;
    if v_draft.version <> p_version then raise serialization_failure; end if;
    if exists (select 1 from leadforge_private.outreach_deliveries
        where draft_id = p_draft and version = p_version and handoff_state in ('sent','reconciled')) then
      raise exception using errcode = 'P0001', message = 'Create a new draft for another message';
    end if;
    update leadforge_private.outreach_drafts set version = version + 1 where id = p_draft returning * into v_draft;
  end if;
  insert into leadforge_private.outreach_draft_versions(draft_id, version, channel, address, subject, body, evidence_ids, created_by)
    values(v_draft.id, v_draft.version, p_channel, v_address, btrim(p_subject), btrim(p_body), p_evidence, v_actor);
  return v_draft.id;
end;
$$;

create function public.outreach_action(
  p_draft uuid, p_version integer, p_action text, p_note text default null, p_due timestamptz default null,
  p_handoff uuid default null, p_reported_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_draft leadforge_private.outreach_drafts;
  v_content leadforge_private.outreach_draft_versions;
  v_delivery leadforge_private.outreach_deliveries;
  v_type public.contact_type;
  v_suppression uuid;
  v_suppressed boolean;
  v_consented boolean;
  v_lead_id uuid;
  v_event text;
begin
  if not leadforge_private.is_active_member() then raise insufficient_privilege; end if;
  if p_version is null or p_action is null or p_action not in
    ('consent','approve','claim','copy','sent','release','uncertain','reconcile_sent','reconcile_unsent',
      'remind','dismiss','replied','opted_out') then
    raise invalid_parameter_value;
  end if;
  select lead_id into v_lead_id from leadforge_private.outreach_drafts where id = p_draft;
  if not found then raise no_data_found; end if;
  perform pg_advisory_xact_lock(hashtextextended('leadforge:outreach-lead:' || v_lead_id::text, 0));
  select * into strict v_draft from leadforge_private.outreach_drafts where id = p_draft for update;
  if v_draft.version <> p_version then raise serialization_failure; end if;
  select * into strict v_content from leadforge_private.outreach_draft_versions
    where draft_id = p_draft and version = p_version;
  v_type := (case when v_content.channel = 'email' then 'email' else 'phone' end)::public.contact_type;
  perform leadforge_private.outreach_lock_destination(v_type, v_content.address);
  select * into v_delivery from leadforge_private.outreach_deliveries where draft_id = p_draft and version = p_version;
  select exists (select 1 from public.do_not_contact where contact_type = v_type and contact_identifier = v_content.address),
    exists (select 1 from leadforge_private.outreach_consent where channel = v_content.channel and address = v_content.address)
    into v_suppressed, v_consented;
  if p_action in ('copy','sent','release','uncertain','reconcile_sent','reconcile_unsent') and
     (v_delivery.prepared_by is distinct from v_actor or p_handoff is null
       or v_delivery.handoff_id is distinct from p_handoff) then
    raise exception using errcode = 'P0433', message = 'Only the current handoff owner may perform this action';
  end if;
  if p_action in ('consent','approve','claim','copy','remind') or (p_action = 'sent' and v_delivery.handoff_state is distinct from 'sent') then
    if v_suppressed then raise exception using errcode = 'P0430', message = 'Recipient suppressed'; end if;
    perform 1 from public.leads where id = v_draft.lead_id and stage not in ('won','lost','archived') for share;
    if not found then raise no_data_found; end if;
  end if;
  if p_action in ('approve','claim','copy','remind') or (p_action = 'sent' and v_delivery.handoff_state is distinct from 'sent') then
    if not v_consented then raise exception using errcode = 'P0431', message = 'Consent is required'; end if;
  end if;
  if p_action = 'consent' then
    if p_note is null or length(btrim(p_note)) not between 10 and 500 then raise invalid_parameter_value; end if;
    insert into leadforge_private.outreach_consent(channel,address,basis,actor_id)
      values(v_content.channel,v_content.address,btrim(p_note),v_actor)
      on conflict (channel,address) do nothing;
  elsif p_action = 'approve' then
    if v_content.approved_at is null then
      update leadforge_private.outreach_draft_versions set approved_by = v_actor, approved_at = clock_timestamp()
        where draft_id = p_draft and version = p_version;
      perform leadforge_private.phase2_activity('outreach.draft.approved',v_actor,p_draft,v_draft.lead_id,
        gen_random_uuid(),jsonb_build_object('draftId',p_draft,'version',p_version,'channel',v_content.channel));
    end if;
  elsif p_action = 'claim' then
    if v_content.approved_at is null then
      raise exception using errcode = 'P0001', message = 'Approval required';
    end if;
    if v_delivery.handoff_state = 'claimed' and v_delivery.prepared_by = v_actor then
      return jsonb_build_object('handoffId',v_delivery.handoff_id);
    end if;
    if v_delivery.id is not null and v_delivery.handoff_state <> 'released' then
      raise exception using errcode = 'P0433', message = 'Handoff is already owned or resolved';
    end if;
    if exists (
      select 1 from leadforge_private.outreach_deliveries t
      join leadforge_private.outreach_drafts d on d.id = t.draft_id
      join leadforge_private.outreach_draft_versions v on v.draft_id = t.draft_id and v.version = t.version
      where t.handoff_state in ('claimed','reconciliation_required') and
        (d.lead_id = v_lead_id or (v.channel = v_content.channel and v.address = v_content.address))
    ) then
      raise exception using errcode = 'P0432', message = 'Another handoff remains unresolved';
    end if;
    if v_delivery.id is null then
      insert into leadforge_private.outreach_deliveries(draft_id,version,prepared_by)
        values(p_draft,p_version,v_actor) returning * into v_delivery;
    else
      update leadforge_private.outreach_deliveries
        set prepared_by = v_actor, prepared_at = clock_timestamp(), handoff_id = gen_random_uuid(), handoff_state = 'claimed'
        where id = v_delivery.id returning * into v_delivery;
    end if;
    perform leadforge_private.outreach_handoff_event(v_delivery,v_actor,'claimed',v_consented,v_suppressed);
    return jsonb_build_object('handoffId',v_delivery.handoff_id);
  elsif p_action = 'copy' then
    if v_delivery.handoff_state <> 'claimed' or v_content.approved_at is null then
      raise exception using errcode = 'P0001', message = 'An active approved handoff is required';
    end if;
    return jsonb_build_object('subject',v_content.subject,'body',v_content.body,
      'address',v_content.address,'channel',v_content.channel);
  elsif p_action in ('release','uncertain','reconcile_sent','reconcile_unsent') then
    if p_note is null or length(btrim(p_note)) not between 10 and 500 then raise invalid_parameter_value; end if;
    v_event := case p_action when 'release' then 'released' when 'uncertain' then 'uncertain'
      when 'reconcile_sent' then 'reconciled_sent' else 'reconciled_unsent' end;
    if exists (select 1 from leadforge_private.outreach_handoff_events e where e.handoff_id = p_handoff
        and e.event = v_event and e.reason = btrim(p_note) and e.reported_sent_at is not distinct from p_reported_at) then
      return '{}'::jsonb;
    end if;
    if (p_action in ('release','uncertain') and v_delivery.handoff_state <> 'claimed')
       or (p_action in ('reconcile_sent','reconcile_unsent') and v_delivery.handoff_state <> 'reconciliation_required') then
      raise exception using errcode = 'P0432', message = 'Handoff state changed';
    end if;
    if p_action = 'reconcile_sent' then
      if p_reported_at is null or not isfinite(p_reported_at) or p_reported_at > clock_timestamp()
        or p_reported_at < date_trunc('second',v_delivery.prepared_at) or exists (
          select 1 from leadforge_private.outreach_handoff_events e where e.handoff_id = p_handoff
            and e.event = 'suppressed' and p_reported_at > e.occurred_at
        ) then raise invalid_parameter_value; end if;
    elsif p_reported_at is not null then
      raise invalid_parameter_value;
    end if;
    update leadforge_private.outreach_deliveries set
      handoff_state = case p_action when 'release' then 'released' when 'uncertain' then 'reconciliation_required' else 'reconciled' end,
      sent_at = p_reported_at, sent_by = case when p_reported_at is not null then v_actor end, due_at = null
      where id = v_delivery.id;
    perform leadforge_private.outreach_handoff_event(v_delivery,v_actor,v_event,v_consented,v_suppressed,btrim(p_note),p_reported_at);
  elsif p_action = 'opted_out' then
    insert into public.do_not_contact(contact_type,contact_identifier,reason,created_by)
      values(v_type,v_content.address,'Recipient opted out',v_actor)
      on conflict(contact_type,contact_identifier) do nothing returning id into v_suppression;
    if v_suppression is not null then
      perform leadforge_private.phase2_activity('outreach.suppression.recorded',v_actor,v_suppression,
        v_draft.lead_id,gen_random_uuid(),jsonb_build_object('suppressionId',v_suppression,'channel',v_content.channel));
    end if;
    if v_delivery.sent_at is not null then
      update leadforge_private.outreach_deliveries set response = 'opted_out', responded_at = clock_timestamp(),
        responded_by = v_actor, due_at = null where id = v_delivery.id and response is null;
    end if;
  elsif v_delivery.id is null then
    raise exception using errcode = 'P0001', message = 'Prepare the approved draft first';
  elsif p_action = 'sent' then
    if v_delivery.handoff_state <> 'sent' then
      if v_delivery.handoff_state <> 'claimed' or v_content.approved_at is null then
        raise exception using errcode = 'P0432', message = 'An active approved handoff is required';
      end if;
      update leadforge_private.outreach_deliveries set handoff_state = 'sent', sent_at = clock_timestamp(), sent_by = v_actor where id = v_delivery.id;
      perform leadforge_private.outreach_handoff_event(v_delivery,v_actor,'sent',v_consented,v_suppressed);
      perform leadforge_private.phase2_activity('outreach.delivery.recorded',v_actor,v_delivery.id,v_draft.lead_id,
        gen_random_uuid(),jsonb_build_object('attemptId',v_delivery.id,'channel',v_content.channel,'outcome','accepted'));
    end if;
  elsif v_delivery.sent_at is null then
    raise exception using errcode = 'P0001', message = 'Record the manual send first';
  elsif p_action = 'replied' then
    update leadforge_private.outreach_deliveries set response = 'replied', responded_by = v_actor,
      responded_at = clock_timestamp(), due_at = null where id = v_delivery.id and response is null;
    update leadforge_private.outreach_deliveries as t set due_at = null
      from leadforge_private.outreach_drafts d where d.id = t.draft_id and d.lead_id = v_draft.lead_id and t.due_at is not null;
  elsif p_action = 'dismiss' then
    update leadforge_private.outreach_deliveries set due_at = null where id = v_delivery.id;
  elsif p_action = 'remind' then
    if v_delivery.handoff_state <> 'sent' or p_due is null or not isfinite(p_due) or p_due <= clock_timestamp() or exists (
      select 1 from leadforge_private.outreach_deliveries t join leadforge_private.outreach_drafts d on d.id = t.draft_id
      where d.lead_id = v_draft.lead_id and t.response is not null
    ) then raise invalid_parameter_value; end if;
    update leadforge_private.outreach_deliveries set due_at = p_due where id = v_delivery.id;
  end if;
  return '{}'::jsonb;
end;
$$;

create function public.outreach_workspace(p_lead uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not leadforge_private.is_active_member() then raise insufficient_privilege; end if;
  return (with delivery as (
    select t.*, d.lead_id, b.name as business_name, v.channel,
      t.due_at is not null and l.stage not in ('won','lost','archived')
        and not exists (select 1 from public.do_not_contact s where s.contact_identifier = v.address
          and s.contact_type::text = case when v.channel = 'email' then 'email' else 'phone' end)
        and not exists (select 1 from leadforge_private.outreach_deliveries r
          join leadforge_private.outreach_drafts rd on rd.id = r.draft_id
          where rd.lead_id = d.lead_id and r.response is not null) as reminder_active,
      l.stage
    from leadforge_private.outreach_deliveries t
    join leadforge_private.outreach_drafts d on d.id = t.draft_id
    join leadforge_private.outreach_draft_versions v on v.draft_id = t.draft_id and v.version = t.version
    join public.leads l on l.id = d.lead_id join public.businesses b on b.id = l.business_id
  )
  select jsonb_build_object(
    'sent', (select count(*) from delivery where sent_at is not null),
    'responded', (select count(distinct lead_id) from delivery where response = 'replied'),
    'won', (select count(distinct lead_id) from delivery where sent_at is not null and stage = 'won'),
    'reminders', coalesce((select jsonb_agg(to_jsonb(r) order by r.due_at) from (
      select lead_id, business_name, due_at from delivery where reminder_active order by due_at, id limit 25
    ) r), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(to_jsonb(h) order by h.sent_at desc) from (
      select lead_id,business_name,channel,sent_at,response,responded_at,handoff_state from delivery
      where sent_at is not null and (p_lead is null or lead_id = p_lead) order by sent_at desc, id limit 25
    ) h),'[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
      select d.id,d.lead_id,d.version,d.created_at,b.name as business_name,v.channel,v.address,v.subject,v.body,
        v.evidence_ids,v.approved_at,t.prepared_at,t.sent_at,t.response,t.handoff_id,
        coalesce(t.handoff_state,'available') as handoff_state, coalesce(t.prepared_by = auth.uid(),false) as owns_handoff,
        (select p.display_name from public.profiles p where p.id = t.prepared_by) as handoff_owner,
        exists (select 1 from leadforge_private.outreach_consent c where c.channel=v.channel and c.address=v.address) as consent,
        exists (select 1 from public.do_not_contact s where s.contact_identifier=v.address
          and s.contact_type::text = case when v.channel='email' then 'email' else 'phone' end) as suppressed
      from leadforge_private.outreach_drafts d
      join leadforge_private.outreach_draft_versions v on v.draft_id=d.id and v.version=d.version
      join public.leads l on l.id=d.lead_id join public.businesses b on b.id=l.business_id
      left join delivery t on t.draft_id=d.id and t.version=d.version
      where p_lead is null or d.lead_id=p_lead order by d.created_at desc, d.id limit 25
    ) q),'[]'::jsonb)
  ));
end;
$$;

revoke all on function leadforge_private.outreach_lock_destination(public.contact_type,text),
  leadforge_private.outreach_handoff_event(leadforge_private.outreach_deliveries,uuid,text,boolean,boolean,text,timestamptz),
  leadforge_private.outreach_lock_suppression(), public.outreach_workspace(uuid),
  public.outreach_save_draft(uuid,text,text,text,text,uuid[],uuid,integer),
  public.outreach_action(uuid,integer,text,text,timestamptz,uuid,timestamptz)
  from public, anon, authenticated, service_role, leadforge_worker, leadforge_intelligence_worker;
grant execute on function public.outreach_workspace(uuid),
  public.outreach_save_draft(uuid,text,text,text,text,uuid[],uuid,integer),
  public.outreach_action(uuid,integer,text,text,timestamptz,uuid,timestamptz) to authenticated;
