begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id) values
  ('33000000-0000-4000-8000-000000000001'),
  ('33000000-0000-4000-8000-000000000002'),
  ('33000000-0000-4000-8000-000000000003');
insert into profiles (id, display_name, is_active) values
  ('33000000-0000-4000-8000-000000000001', 'Active runs fixture', true),
  ('33000000-0000-4000-8000-000000000002', 'Inactive runs fixture', false),
  ('33000000-0000-4000-8000-000000000003', 'Second active runs fixture', true);
insert into campaigns (id, name, niche, industry_key, target_locations, discovery_source, maximum_leads,
  status, updated_at) values
  ('33000000-0000-4000-8000-000000000020', 'Fixture run', 'Books', 'retail', array['Example City'],
    'fixture', 2, 'active', '2026-12-01T00:00:00Z'),
  ('33000000-0000-4000-8000-000000000021', 'CSV run', 'Books', 'retail', array['Example City'],
    'csv', 5, 'active', '2026-12-01T00:00:00Z'),
  ('33000000-0000-4000-8000-000000000022', 'Draft', 'Books', 'retail', array['Example City'],
    'fixture', 5, 'draft', '2026-12-01T00:00:00Z');
-- A business already known from another campaign, with an open lead.
insert into businesses (id, name, source, source_external_id, phone) values
  ('33000000-0000-4000-8000-000000000030', 'Known Books', 'fixture', 'known-1', '+14155550100');
insert into leads (business_id) values ('33000000-0000-4000-8000-000000000030');
insert into do_not_contact (contact_type, contact_identifier, reason)
  values ('phone', '+14155550199', 'Fixture opt-out');

create temporary table run_refs (name text primary key, id uuid);
grant select, insert on run_refs to authenticated;
create temporary table reviewed_rows (payload jsonb);
insert into reviewed_rows values ('[
  {"source":"csv","externalId":"x","name":"Reviewed Books","observedAt":"2026-12-01T00:00:00Z","phone":"+14155550123"},
  {"source":"csv","externalId":"x","name":"Repeated Books","observedAt":"2026-12-01T00:00:00Z"},
  {"source":"csv","externalId":"y","name":"Reviewed Desks","observedAt":"2026-12-01T00:00:00Z","phone":"+14155550123"}
]');
grant select on reviewed_rows to authenticated;

set local role anon;
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-12-01T00:00:00Z', array['books'], 'anon', '33000000-0000-4000-8000-000000000040')$$,
  '42501', null, 'anonymous cannot start runs');
select ok(not has_function_privilege('anon', 'public.discovery_complete_run(uuid,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.discovery_fail_run(uuid,text,boolean)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.discovery_pending_candidates(uuid)', 'EXECUTE'),
  'anonymous callers cannot use any executor function');

set local role authenticated;
set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-12-01T00:00:00Z', array['books'], 'inactive', '33000000-0000-4000-8000-000000000040')$$,
  '42501', null, 'inactive members cannot start runs');

set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$insert into public.discovery_runs (campaign_id, source, config, request_id)
  values ('33000000-0000-4000-8000-000000000020', 'fixture', '{}', gen_random_uuid())$$,
  '42501', null, 'members cannot write runs directly');
select throws_ok($$insert into public.business_source_identities (business_id, source, external_id)
  values ('33000000-0000-4000-8000-000000000030', 'fixture', 'forged')$$,
  '42501', null, 'members cannot forge identities');
select throws_ok($$select pending_candidates from public.discovery_runs$$,
  '42501', null, 'pending CSV rows are not directly readable');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000022',
  '2026-12-01T00:00:00Z', array['books'], 'draft-run', '33000000-0000-4000-8000-000000000040')$$,
  'P0001', 'Campaign is not active', 'draft campaigns cannot run');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-11-01T00:00:00Z', array['books'], 'stale-run', '33000000-0000-4000-8000-000000000040')$$,
  '40001', null, 'stale campaign versions are rejected');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array['books'], 'csv-missing', '33000000-0000-4000-8000-000000000040')$$,
  '22023', null, 'CSV campaigns require reviewed rows');

insert into run_refs select 'fixture', public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-12-01T00:00:00Z', array['books'], 'fixture-run', '33000000-0000-4000-8000-000000000041');
select is(public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-12-01T00:00:00Z', array['books'], 'fixture-run', '33000000-0000-4000-8000-000000000041'),
  (select id from run_refs where name = 'fixture'), 'replaying a key returns the same run');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000020',
  '2026-12-01T00:00:00Z', array['cafes'], 'fixture-run', '33000000-0000-4000-8000-000000000041')$$,
  '23505', null, 'reusing a key with different keywords conflicts');
reset role;
select is((select count(*) from public.phase2_jobs where kind = 'discovery.run'
  and resource_id = '33000000-0000-4000-8000-000000000020'), 1::bigint,
  'one durable job per run intent');
set local role authenticated;

select lives_ok(format($$select public.discovery_complete_run(%L, '[
  {"source":"fixture","externalId":"new-1","name":"New Books","city":"Example City","observedAt":"2026-12-01T00:00:00Z","occurrences":2,"hints":[]},
  {"source":"fixture","externalId":"known-1","name":"Known Books","observedAt":"2026-12-01T00:00:00Z","occurrences":1,"hints":[]},
  {"source":"fixture","externalId":"shared-1","name":"Shared Desk","phone":"+14155550100","observedAt":"2026-12-01T00:00:00Z","occurrences":1,"hints":[]},
  {"source":"fixture","externalId":"over-1","name":"Over Limit","observedAt":"2026-12-01T00:00:00Z","occurrences":1,"hints":[]},
  {"source":"fixture","externalId":"opted-out","name":"Opted Out","phone":"+14155550199","observedAt":"2026-12-01T00:00:00Z","occurrences":1,"hints":[]}
]')$$, (select id from run_refs where name = 'fixture')), 'a run admits candidates transactionally');

select results_eq(
  format($$select external_id, decision, review_hints from public.discovery_candidates
    where run_id = %L order by external_id$$, (select id from run_refs where name = 'fixture')),
  $$values ('known-1', 'existing_lead', '{}'::text[]),
    ('new-1', 'admitted', '{}'::text[]),
    ('opted-out', 'suppressed', '{}'::text[]),
    ('over-1', 'skipped_limit', '{}'::text[]),
    ('shared-1', 'admitted', array['shared_phone']::text[])$$,
  'decisions respect existing leads, suppression and the lead limit; shared phones only hint');
select is((select count(*) from public.businesses where phone = '+14155550100'), 2::bigint,
  'a shared phone never merges businesses');
select results_eq(
  format($$select status, discovered, admitted, existing, duplicates, suppressed, skipped
    from public.discovery_runs where id = %L$$, (select id from run_refs where name = 'fixture')),
  $$values ('succeeded'::text, 5, 2, 1, 1, 1, 1)$$, 'run counts are recorded');
reset role;
select is((select status from public.phase2_jobs where kind = 'discovery.run'
  and resource_id = '33000000-0000-4000-8000-000000000020'), 'succeeded',
  'completion closes the queued job');
set local role authenticated;
select is((select count(*) from public.events where event_type = 'discovery.run.finished'
  and actor_id = '33000000-0000-4000-8000-000000000001'), 1::bigint, 'completion appends one activity event');

select lives_ok(format($$select public.discovery_complete_run(%L, '[]')$$,
  (select id from run_refs where name = 'fixture')), 'replayed completion is a no-op');
select is((select count(*) from public.discovery_candidates
  where run_id = (select id from run_refs where name = 'fixture')), 5::bigint, 'replay adds no candidates');

-- Repeated discovery from another campaign keeps one open lead and records provenance.
insert into run_refs select 'csv', public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'csv-run', '33000000-0000-4000-8000-000000000042',
  (select payload from reviewed_rows));
select is(public.discovery_pending_candidates((select id from run_refs where name = 'csv')),
  (select payload from reviewed_rows), 'the run owner can read their staged rows');
select throws_ok($$select csv_payload_digest from public.discovery_runs$$,
  '42501', null, 'members cannot read private payload digests');
select is(public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'csv-run', '33000000-0000-4000-8000-000000000043',
  (select jsonb_set(payload, '{0,observedAt}', '"2026-12-02T00:00:00Z"') from reviewed_rows)),
  (select id from run_refs where name = 'csv'), 'identical reviewed data replays despite a new ingestion timestamp');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'csv-run', '33000000-0000-4000-8000-000000000043',
  (select jsonb_set(payload, '{0,name}', '"Changed Review"') from reviewed_rows))$$,
  '23505', null, 'changed reviewed CSV data is an idempotency conflict');

set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(id) from public.discovery_runs where id = (select id from run_refs where name = 'csv')),
  1::bigint, 'a second active member can see shared run history');
select ok((select count(*) from public.campaigns) > 0 and (select count(*) from public.leads) > 0,
  'a second active member can see shared campaigns and leads');
select is(public.discovery_pending_candidates((select id from run_refs where name = 'csv')),
  null::jsonb, 'a second active member cannot read staged rows');
select throws_ok(format($$select public.discovery_complete_run(%L, null)$$,
  (select id from run_refs where name = 'csv')), 'P0002', null, 'a second active member cannot complete the run');
select throws_ok(format($$select public.discovery_fail_run(%L, 'INVALID_INPUT', false)$$,
  (select id from run_refs where name = 'csv')), 'P0002', null, 'a second active member cannot fail the run');
set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(format($$select public.discovery_pending_candidates(%L)$$,
  (select id from run_refs where name = 'csv')), '42501', null, 'an inactive member cannot read staged rows');
select throws_ok(format($$select public.discovery_complete_run(%L, null)$$,
  (select id from run_refs where name = 'csv')), '42501', null, 'an inactive member cannot complete a run');
select throws_ok(format($$select public.discovery_fail_run(%L, 'INVALID_INPUT', false)$$,
  (select id from run_refs where name = 'csv')), '42501', null, 'an inactive member cannot fail a run');
set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(format($$select public.discovery_fail_run(%L, 'PROVIDER_UNAVAILABLE', true)$$,
  (select id from run_refs where name = 'csv')), 'the owner can record a transient failure');
select is((select status from public.discovery_runs where id = (select id from run_refs where name = 'csv')),
  'queued', 'a retryable run remains queued');
select lives_ok(format($$select public.discovery_complete_run(%L, '[]')$$,
  (select id from run_refs where name = 'csv')), 'CSV completion uses the stored review even when another payload is passed');
select results_eq(format($$select name, occurrences, review_hints from public.discovery_candidates
  where run_id = %L order by name$$, (select id from run_refs where name = 'csv')),
  $$values ('Reviewed Books'::text, 2, array['shared_phone']::text[]),
           ('Reviewed Desks'::text, 1, array['shared_phone']::text[])$$,
  'the first reviewed observations, duplicates and hints are preserved');
select lives_ok(format($$select public.discovery_complete_run(%L, null)$$,
  (select id from run_refs where name = 'csv')), 'repeat completion is a no-op');
select is(public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'csv-run', '33000000-0000-4000-8000-000000000043',
  (select payload from reviewed_rows)), (select id from run_refs where name = 'csv'),
  'identical review returns the original run after staging is cleared');
select throws_ok($$select public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'csv-run', '33000000-0000-4000-8000-000000000043',
  (select jsonb_set(payload, '{0,name}', '"Changed Review"') from reviewed_rows))$$,
  '23505', null, 'changed review still conflicts after staging is cleared');
insert into run_refs select 'failed', public.discovery_start_run('33000000-0000-4000-8000-000000000021',
  '2026-12-01T00:00:00Z', array[]::text[], 'permanent-failure', '33000000-0000-4000-8000-000000000044',
  (select payload from reviewed_rows));
select lives_ok(format($$select public.discovery_fail_run(%L, 'INVALID_INPUT', false)$$,
  (select id from run_refs where name = 'failed')), 'the owner can close a permanently failed run');
reset role;
select results_eq(format($$select r.status, j.status from public.discovery_runs r
  join public.phase2_jobs j on j.id = r.job_id where r.id = %L$$, (select id from run_refs where name = 'csv')),
  $$values ('succeeded'::text, 'succeeded'::text)$$, 'the run and job complete together');
select results_eq(format($$select r.status, j.status from public.discovery_runs r
  join public.phase2_jobs j on j.id = r.job_id where r.id = %L$$, (select id from run_refs where name = 'failed')),
  $$values ('failed'::text, 'failed'::text)$$, 'the run and job fail together');
set local role authenticated;

set local request.jwt.claims = '{"sub":"33000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(id) from public.discovery_runs), 0::bigint, 'inactive members read no runs');
select is((select count(*) from public.discovery_candidates), 0::bigint, 'inactive members read no candidates');

select * from finish();
rollback;
