begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- The disposable test connection owns the role, but PostgreSQL 17 grants the creator no SET option.
-- This grant is test-only and is rolled back with the fixture transaction.
do $$
begin
  execute format('grant leadforge_worker to %I with set true', current_user);
end;
$$;
grant usage on schema extensions to leadforge_worker;

insert into auth.users (id) values
  ('31000000-0000-4000-8000-000000000001'),
  ('31000000-0000-4000-8000-000000000002'),
  ('31000000-0000-4000-8000-000000000003');
insert into profiles (id, display_name, is_active) values
  ('31000000-0000-4000-8000-000000000001', 'Active fixture', true),
  ('31000000-0000-4000-8000-000000000002', 'Inactive fixture', false),
  ('31000000-0000-4000-8000-000000000003', 'Second fixture', true);
insert into businesses (id, name, source) values
  ('31000000-0000-4000-8000-000000000010', 'Fixture Books', 'fixture'),
  ('31000000-0000-4000-8000-000000000011', 'Second fixture', 'fixture');
insert into campaigns (id, name, niche, target_locations, discovery_source, maximum_leads, status)
values ('31000000-0000-4000-8000-000000000020', 'Fixture campaign', 'Books', array['Fixture City'], 'fixture', 5, 'active');
insert into leads (id, business_id, updated_at) values
  ('31000000-0000-4000-8000-000000000030', '31000000-0000-4000-8000-000000000010', '2026-11-29T00:00:00Z');
insert into lead_signals (lead_id, signal_type, description, evidence, source, detected_at)
values ('31000000-0000-4000-8000-000000000030', 'no_website', 'Fixture evidence', '{"observed":true}', 'fixture', now());

create temporary table phase2_test_refs (id uuid, lease_id uuid, attempt integer);
grant select, insert on phase2_test_refs to authenticated, leadforge_worker;

set local role anon;
select throws_ok($$select * from public.phase2_jobs$$, '42501', null, 'anonymous cannot read jobs directly');
select throws_ok($$select public.phase2_admit_lead('31000000-0000-4000-8000-000000000010')$$,
  '42501', null, 'anonymous cannot execute lead admission');

set local role authenticated;
set local request.jwt.claims = '{"sub":"31000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select public.phase2_admit_lead('31000000-0000-4000-8000-000000000011')$$,
  '42501', null, 'inactive member cannot admit leads');
select throws_ok($$select * from public.phase2_enqueue_job('intelligence.analyze',
  '31000000-0000-4000-8000-000000000030','inactive','31000000-0000-4000-8000-000000000040')$$,
  '42501', null, 'inactive member cannot enqueue');
select throws_ok($$update public.profiles set is_active = true where id = auth.uid()$$,
  '42501', null, 'inactive member cannot activate themself');

set local request.jwt.claims = '{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*) from public.leads), 1::bigint, 'active members retain lead reads');
select is((select count(*) from public.lead_signals), 1::bigint, 'active members retain evidence reads');
select throws_ok($$insert into public.leads(business_id,stage,score)
  values ('31000000-0000-4000-8000-000000000011','won',100)$$,
  '42501', null, 'direct insert cannot bypass lifecycle, admission, or scoring');
select throws_ok($$update public.leads set score = 100$$, '42501', null, 'direct score update denied');
select throws_ok($$update public.leads set stage = 'won'$$, '42501', null, 'direct stage update denied');
select throws_ok($$update public.leads set campaign_id = null$$, '42501', null, 'direct campaign provenance update denied');
select throws_ok($$update public.lead_signals set source = 'forged'$$,
  '42501', null, 'direct evidence provenance update denied');
select throws_ok($$insert into public.lead_signals (lead_id, signal_type, description, evidence, source, detected_at)
  values ('31000000-0000-4000-8000-000000000030','no_website','forged','{"fake":true}','forged',now())$$,
  '42501', null, 'direct evidence insertion denied');
select throws_ok($$insert into public.events(event_type,origin) values ('forged','security_audit')$$,
  '42501', null, 'audit event cannot be forged');
select throws_ok($$select leadforge_private.phase2_activity('forged',auth.uid(),null,null,null,'{}')$$,
  '42501', null, 'member cannot execute the event writer');
select throws_ok($$select * from leadforge_private.phase2_claim_job('intelligence.analyze')$$,
  '42501', null, 'member cannot claim jobs');
select throws_ok($$update public.phase2_jobs set status = 'succeeded'$$,
  '42501', null, 'member cannot change queue state');

select is((public.phase2_admit_lead('31000000-0000-4000-8000-000000000010')).id,
  '31000000-0000-4000-8000-000000000030'::uuid, 'admission reuses the existing open lead');
select is((public.phase2_admit_lead('31000000-0000-4000-8000-000000000011')).stage,
  'new'::public.lead_stage, 'admission creates a new unscored lead');
select is((select count(*) from public.leads), 2::bigint, 'admission adds one opportunity');
select throws_ok($$select public.phase2_transition_lead('31000000-0000-4000-8000-000000000030','won',
  '2026-11-29T00:00:00Z','31000000-0000-4000-8000-000000000040')$$,
  'P0001', null, 'invalid transition blocked');
select throws_ok($$select public.phase2_transition_lead('31000000-0000-4000-8000-000000000030','qualified',
  '2026-11-28T00:00:00Z','31000000-0000-4000-8000-000000000040')$$,
  '40001', null, 'stale transition blocked');
select is((public.phase2_transition_lead('31000000-0000-4000-8000-000000000030','qualified',
  '2026-11-29T00:00:00Z','31000000-0000-4000-8000-000000000040')).stage,
  'qualified'::public.lead_stage, 'allowed transition succeeds');
select is((select actor_id from public.events where event_type = 'lead.stage.changed'),
  auth.uid(), 'event actor is derived from the authenticated caller');
do $$
declare
  v_version timestamptz;
begin
  select updated_at into v_version from public.leads where id = '31000000-0000-4000-8000-000000000030';
  perform set_config('leadforge.test_lead_version', v_version::text, true);
end;
$$;
update public.leads set notes = 'Fixture edit in the same transaction'
where id = '31000000-0000-4000-8000-000000000030';
select throws_ok($$select public.phase2_transition_lead('31000000-0000-4000-8000-000000000030','contacted',
  current_setting('leadforge.test_lead_version')::timestamptz,'31000000-0000-4000-8000-000000000040',true)$$,
  '40001', null, 'a same-transaction edit invalidates the previous lead version');
select throws_ok($$select public.phase2_transition_lead(id,'contacted',
  updated_at,'31000000-0000-4000-8000-000000000040') from public.leads
  where id = '31000000-0000-4000-8000-000000000030'$$,
  'P0001', null, 'contacted needs explicit manual history');
select is((select (public.phase2_transition_lead(id,'contacted',
  updated_at,'31000000-0000-4000-8000-000000000040',true)).stage from public.leads
  where id = '31000000-0000-4000-8000-000000000030'),
  'contacted'::public.lead_stage, 'manual contact is recorded without a delivery operation');

select throws_ok($$select * from public.phase2_enqueue_job('outreach.deliver',
  '31000000-0000-4000-8000-000000000030','delivery','31000000-0000-4000-8000-000000000040')$$,
  '22023', null, 'delivery is not an executable job kind');
select throws_ok($$select * from public.phase2_enqueue_job('discovery.run',
  '31000000-0000-4000-8000-000000000030','wrong-kind','31000000-0000-4000-8000-000000000040')$$,
  'P0002', null, 'job kind must match an eligible resource');
insert into phase2_test_refs (id)
select id from public.phase2_enqueue_job('intelligence.analyze',
  '31000000-0000-4000-8000-000000000030','job','31000000-0000-4000-8000-000000000040');
select is((select id from public.phase2_enqueue_job('intelligence.analyze',
  '31000000-0000-4000-8000-000000000030','job','31000000-0000-4000-8000-000000000040')),
  (select id from phase2_test_refs), 'duplicate enqueue returns the same job');
select throws_ok($$select * from public.phase2_enqueue_job('intelligence.analyze',
  '31000000-0000-4000-8000-000000000030','job','31000000-0000-4000-8000-000000000040','2026-12-01T00:00:00Z')$$,
  '23505', null, 'different inputs cannot reuse an idempotency key');
select is((select count(*) from public.phase2_get_job((select id from phase2_test_refs))),1::bigint,
  'enqueue actor can read their job status');
set local request.jwt.claims = '{"sub":"31000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(*) from public.phase2_get_job((select id from phase2_test_refs))),0::bigint,
  'another actor cannot read the job');

set local role leadforge_worker;
select throws_ok($$select * from public.phase2_jobs$$, '42501', null, 'worker has no raw job-table access');
select throws_ok($$select public.phase2_admit_lead('31000000-0000-4000-8000-000000000010')$$,
  '42501', null, 'worker has no team action access');
insert into phase2_test_refs (id, lease_id, attempt)
select id, lease_id, attempt from leadforge_private.phase2_claim_job('intelligence.analyze');
select is((select count(*) from leadforge_private.phase2_claim_job('intelligence.analyze')),0::bigint,
  'leased job cannot be claimed twice');
select throws_ok($$select leadforge_private.phase2_complete_job(id,lease_id,'discovery.run','succeeded')
  from phase2_test_refs where attempt = 1$$, '40001', null, 'worker cannot complete a lease under the wrong kind');

reset role;
update public.phase2_jobs set lease_expires_at = clock_timestamp() - interval '1 second'
where id = (select id from phase2_test_refs where attempt = 1);

set local role leadforge_worker;
select throws_ok($$select leadforge_private.phase2_complete_job(id,lease_id,'intelligence.analyze','succeeded')
  from phase2_test_refs where attempt = 1$$, '40001', null, 'expired lease completion denied');
insert into phase2_test_refs (id, lease_id, attempt)
select id, lease_id, attempt from leadforge_private.phase2_claim_job('intelligence.analyze');
select isnt((select lease_id from phase2_test_refs where attempt = 2),
  (select lease_id from phase2_test_refs where attempt = 1), 'reclaimed job receives a different lease');
select is((select leadforge_private.phase2_complete_job(id,lease_id,'intelligence.analyze','retry')
  from phase2_test_refs where attempt = 2),'queued','retry releases lease and schedules backoff');
select is((select count(*) from leadforge_private.phase2_claim_job('intelligence.analyze')),0::bigint,
  'backoff prevents immediate reclaim');

reset role;
update public.phase2_jobs set available_at = clock_timestamp() - interval '1 second'
where id = (select id from phase2_test_refs where attempt = 2);
set local role leadforge_worker;
insert into phase2_test_refs (id, lease_id, attempt)
select id, lease_id, attempt from leadforge_private.phase2_claim_job('intelligence.analyze');
select is((select leadforge_private.phase2_complete_job(id,lease_id,'intelligence.analyze','retry')
  from phase2_test_refs where attempt = 3),'failed','retry cap makes third attempt terminal');
select is((select count(*) from leadforge_private.phase2_claim_job('intelligence.analyze')),0::bigint,
  'terminal jobs never replay');

reset role;
select is((select count(*) from public.phase2_jobs), 1::bigint, 'idempotency stored one job');
select is((select count(*) from public.events where event_type = 'job.finished' and metadata->>'status' = 'failed'),
  1::bigint, 'terminal outcome has one trusted activity event');

select * from finish();
rollback;
