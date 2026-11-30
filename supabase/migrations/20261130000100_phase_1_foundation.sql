create schema leadforge_private;
revoke all on schema leadforge_private from public;
grant usage on schema leadforge_private to authenticated;

create type public.website_status as enum ('unknown', 'missing', 'working', 'broken');
create type public.campaign_status as enum ('draft', 'active', 'paused', 'completed', 'archived');
create type public.lead_stage as enum (
  'new', 'qualified', 'contacted', 'replied', 'interested', 'proposal_sent', 'won', 'lost', 'archived'
);
create type public.signal_type as enum (
  'no_website', 'broken_website', 'poor_mobile_experience', 'slow_website',
  'recent_reviews', 'newly_registered_business', 'review_pain_point'
);
create type public.contact_type as enum ('email', 'phone');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (btrim(display_name) <> ''),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  category text,
  phone text,
  email text,
  website_url text,
  website_status public.website_status not null default 'unknown',
  address text,
  city text,
  state text,
  country text,
  postal_code text,
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180),
  rating numeric check (rating between 0 and 5),
  review_count integer check (review_count >= 0),
  source text not null check (source = lower(btrim(source)) and source <> ''),
  source_external_id text check (source_external_id = btrim(source_external_id) and source_external_id <> ''),
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_external_id)
);

create index businesses_email_lookup on public.businesses (lower(btrim(email))) where email is not null;
create index businesses_phone_lookup on public.businesses (phone) where phone is not null;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  niche text not null check (btrim(niche) <> ''),
  target_locations text[] not null check (cardinality(target_locations) > 0),
  discovery_source text not null check (btrim(discovery_source) <> ''),
  maximum_leads integer not null check (maximum_leads > 0),
  status public.campaign_status not null default 'draft',
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  campaign_id uuid references public.campaigns (id) on delete set null,
  assigned_to uuid references public.profiles (id) on delete set null,
  score integer check (score between 0 and 100),
  stage public.lead_stage not null default 'new',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index leads_one_open_per_business on public.leads (business_id)
  where stage not in ('won', 'lost', 'archived');
create index leads_business on public.leads (business_id);
create index leads_campaign on public.leads (campaign_id);
create index leads_assignee on public.leads (assigned_to);
create index campaigns_creator on public.campaigns (created_by);

create table public.lead_signals (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  signal_type public.signal_type not null,
  description text not null check (btrim(description) <> ''),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object' and evidence <> '{}'::jsonb),
  source text not null check (btrim(source) <> ''),
  detected_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index lead_signals_lead on public.lead_signals (lead_id);

create table public.do_not_contact (
  id uuid primary key default gen_random_uuid(),
  contact_type public.contact_type not null,
  contact_identifier text not null,
  reason text not null check (btrim(reason) <> ''),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (contact_type, contact_identifier),
  check (
    (contact_type = 'phone' and contact_identifier ~ '^\+[1-9][0-9]{1,14}$')
    or (contact_type = 'email' and contact_identifier = lower(contact_identifier)
        and contact_identifier ~ '^[^[:space:]@]+@[^[:space:]@]+$')
  )
);

create index do_not_contact_creator on public.do_not_contact (created_by);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  event_type text not null check (btrim(event_type) <> ''),
  origin text not null check (origin in ('activity', 'security_audit')),
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index events_actor on public.events (actor_id);
create index events_lead on public.events (lead_id, created_at);

create function leadforge_private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function leadforge_private.is_active_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and is_active
  );
$$;

revoke all on function leadforge_private.set_updated_at() from public, anon, authenticated;
revoke all on function leadforge_private.is_active_member() from public, anon, authenticated;
grant execute on function leadforge_private.is_active_member() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'businesses', 'campaigns', 'leads', 'lead_signals', 'do_not_contact', 'events'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
  end loop;

  foreach table_name in array array['profiles', 'businesses', 'campaigns', 'leads'] loop
    execute format(
      'create trigger set_updated_at before update on public.%I
       for each row execute function leadforge_private.set_updated_at()', table_name
    );
  end loop;

  foreach table_name in array array['businesses', 'campaigns', 'leads', 'lead_signals', 'do_not_contact'] loop
    execute format('grant select on public.%I to authenticated', table_name);
    execute format(
      'create policy member_read on public.%I for select to authenticated
       using ((select leadforge_private.is_active_member()))', table_name
    );
  end loop;

  foreach table_name in array array['businesses', 'campaigns', 'leads', 'lead_signals'] loop
    execute format(
      'create policy member_insert on public.%I for insert to authenticated
       with check ((select leadforge_private.is_active_member()))', table_name
    );
    execute format(
      'create policy member_update on public.%I for update to authenticated
       using ((select leadforge_private.is_active_member()))
       with check ((select leadforge_private.is_active_member()))', table_name
    );
  end loop;
end;
$$;

grant select on public.profiles, public.events to authenticated;
create policy member_profiles on public.profiles for select to authenticated
  using ((select leadforge_private.is_active_member()) and is_active);
create policy member_activity on public.events for select to authenticated
  using ((select leadforge_private.is_active_member()) and origin = 'activity');

grant insert (name, category, phone, email, website_url, website_status, address, city, state,
  country, postal_code, latitude, longitude, rating, review_count, source, source_external_id, source_url),
  update (name, category, phone, email, website_url, website_status, address, city, state, country,
  postal_code, latitude, longitude, rating, review_count, source, source_external_id, source_url)
  on public.businesses to authenticated;
grant insert (name, niche, target_locations, discovery_source, maximum_leads, status),
  update (name, niche, target_locations, discovery_source, maximum_leads, status)
  on public.campaigns to authenticated;
grant insert (business_id, campaign_id, assigned_to, score, stage, notes),
  update (campaign_id, assigned_to, score, stage, notes) on public.leads to authenticated;
grant insert (lead_id, signal_type, description, evidence, source, detected_at),
  update (signal_type, description, evidence, source, detected_at) on public.lead_signals to authenticated;
grant insert (contact_type, contact_identifier, reason) on public.do_not_contact to authenticated;

create policy member_suppress on public.do_not_contact for insert to authenticated
  with check ((select leadforge_private.is_active_member()) and created_by = (select auth.uid()));
