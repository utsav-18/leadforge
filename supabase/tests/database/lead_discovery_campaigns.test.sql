begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id) values
  ('32000000-0000-4000-8000-000000000001'),
  ('32000000-0000-4000-8000-000000000002');
insert into profiles (id, display_name, is_active) values
  ('32000000-0000-4000-8000-000000000001', 'Active discovery fixture', true),
  ('32000000-0000-4000-8000-000000000002', 'Inactive discovery fixture', false);

create temporary table campaign_refs (id uuid);
grant select, insert on campaign_refs to authenticated;

set local role anon;
select throws_ok($$insert into public.campaigns (name, niche, target_locations, discovery_source, maximum_leads)
  values ('Anon', 'Books', array['Fixture City'], 'fixture', 5)$$,
  '42501', null, 'anonymous cannot create campaigns');

set local role authenticated;
set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$insert into public.campaigns (name, niche, target_locations, discovery_source, maximum_leads)
  values ('Inactive', 'Books', array['Fixture City'], 'fixture', 5)$$,
  '42501', null, 'inactive member cannot create campaigns');

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$insert into public.campaigns (name, niche, target_locations, discovery_source, maximum_leads, status)
  values ('Skip draft', 'Books', array['Fixture City'], 'fixture', 5, 'active')$$,
  '42501', null, 'members cannot choose the initial campaign status');
select throws_ok($$insert into public.campaigns (name, niche, industry_key, target_locations, discovery_source, maximum_leads)
  values ('Bad key', 'Books', 'Not A Key', array['Fixture City'], 'fixture', 5)$$,
  '23514', null, 'industry keys must be lookup keys');

-- Members cannot choose IDs, so capture the generated one.
with created as (
  insert into public.campaigns (name, niche, industry_key, target_locations, discovery_source, maximum_leads)
  values ('Fixture campaign', 'Books', 'retail', array['Fixture City'], 'fixture', 5)
  returning id
)
insert into campaign_refs select id from created;
select is((select status from public.campaigns where id = (select id from campaign_refs)),
  'draft'::public.campaign_status, 'new campaigns start as drafts');
select is((select created_by from public.campaigns where id = (select id from campaign_refs)),
  '32000000-0000-4000-8000-000000000001'::uuid, 'creator is derived from the session');

select throws_ok($$update public.campaigns set status = 'completed'
  where id = (select id from campaign_refs)$$,
  'P0001', 'Invalid campaign transition', 'draft cannot skip to completed');
select lives_ok($$update public.campaigns set status = 'active'
  where id = (select id from campaign_refs)$$, 'draft can be activated');
select lives_ok($$update public.campaigns set status = 'paused'
  where id = (select id from campaign_refs)$$, 'active can be paused');
select lives_ok($$update public.campaigns set status = 'active', maximum_leads = 10
  where id = (select id from campaign_refs)$$, 'paused can resume with edits');
select lives_ok($$update public.campaigns set status = 'completed'
  where id = (select id from campaign_refs)$$, 'active can complete');
select throws_ok($$update public.campaigns set niche = 'Changed'
  where id = (select id from campaign_refs)$$,
  'P0001', 'Closed campaign configuration is read-only', 'completed configuration is frozen');
select throws_ok($$update public.campaigns set status = 'active'
  where id = (select id from campaign_refs)$$,
  'P0001', 'Invalid campaign transition', 'completed campaigns cannot reopen');
select lives_ok($$update public.campaigns set status = 'archived'
  where id = (select id from campaign_refs)$$, 'completed can be archived');
select throws_ok($$update public.campaigns set status = 'draft'
  where id = (select id from campaign_refs)$$,
  'P0001', 'Invalid campaign transition', 'archived is terminal');

set local request.jwt.claims = '{"sub":"32000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(*) from public.campaigns), 0::bigint, 'inactive members read no campaigns');

select * from finish();
rollback;
