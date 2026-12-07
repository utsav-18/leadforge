begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

do $$
begin
  execute format('grant leadforge_intelligence_worker, leadforge_worker to %I with set true', current_user);
end;
$$;
grant usage on schema extensions to leadforge_intelligence_worker, leadforge_worker;
create temp table intelligence_test_state (name text primary key, id uuid, lease uuid);
grant select, insert on intelligence_test_state to authenticated, leadforge_intelligence_worker;

insert into auth.users (id) values
  ('53000000-0000-4000-8000-000000000001'), ('53000000-0000-4000-8000-000000000002');
insert into profiles (id, display_name, is_active) values
  ('53000000-0000-4000-8000-000000000001', 'Intelligence fixture', true),
  ('53000000-0000-4000-8000-000000000002', 'Inactive fixture', false);
insert into businesses (id, name, source, website_url)
values ('53000000-0000-4000-8000-000000000010', 'Intelligence example', 'fixture',
  'https://analysis-fixture.example.invalid/');
insert into leads (id, business_id, updated_at)
values ('53000000-0000-4000-8000-000000000020', '53000000-0000-4000-8000-000000000010', '2026-11-30T00:00:00Z');

set local role anon;
select throws_ok($$select * from intelligence_history('53000000-0000-4000-8000-000000000020',5)$$,
  '42501', null, 'anonymous history is denied');
set local role authenticated;
set local request.jwt.claims = '{"sub":"53000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select * from intelligence_history('53000000-0000-4000-8000-000000000020',5)$$,
  '42501', null, 'inactive member history is denied');
select is((select count(*) from lead_score_versions), 0::bigint, 'inactive score read returns nothing');
set local request.jwt.claims = '{"sub":"53000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select * from leadforge_private.intelligence_claim()$$,
  '42501', null, 'a member cannot claim jobs');
select throws_ok($$update leads set score = 100$$, '42501', null, 'a member cannot publish a score');
select throws_ok($$select * from intelligence_submit('53000000-0000-4000-8000-000000000020',
  '2026-11-30T00:00:00Z','manual-mode','53000000-0000-4000-8000-000000000030')$$,
  '42501', null, 'an active member cannot submit automated analysis');
select throws_ok($$select * from public.phase2_enqueue_job('intelligence.analyze',
  '53000000-0000-4000-8000-000000000020','manual-mode','53000000-0000-4000-8000-000000000030')$$,
  '42501', 'Automated analysis unavailable', 'the shared queue cannot bypass manual mode');
select throws_ok($$select * from leadforge_private.phase2_enqueue_job('intelligence.analyze',
  '53000000-0000-4000-8000-000000000020','manual-mode','53000000-0000-4000-8000-000000000030')$$,
  '42501', null, 'the shared queue implementation is private');
reset role;
select is((select count(*) from phase2_jobs), 0::bigint, 'blocked submissions create no jobs');

-- Restore the former grant only inside this rolled-back test to exercise the retained worker.
grant execute on function public.intelligence_submit(uuid,timestamptz,text,uuid) to authenticated;
set local role authenticated;
select throws_ok($$select * from intelligence_submit('53000000-0000-4000-8000-000000000020',
  '2026-11-29T00:00:00Z','stale','53000000-0000-4000-8000-000000000030')$$,
  '40001', null, 'submission rejects a stale revision');
insert into intelligence_test_state (name,id) select 'submitted',id
  from intelligence_submit('53000000-0000-4000-8000-000000000020','2026-11-30T00:00:00Z',
    'first','53000000-0000-4000-8000-000000000030');
select is((select id from intelligence_submit('53000000-0000-4000-8000-000000000020','2026-11-30T00:00:00Z',
    'first','53000000-0000-4000-8000-000000000031')),
  (select id from intelligence_test_state where name = 'submitted'), 'same payload reuses the job');
select throws_ok($$select * from intelligence_submit('53000000-0000-4000-8000-000000000020',
  '2026-11-29T00:00:00Z','first','53000000-0000-4000-8000-000000000030')$$,
  '23505', null, 'reusing a key with another revision is rejected');
select throws_ok($$select * from intelligence_submit('53000000-0000-4000-8000-000000000020',
  '2026-11-30T00:00:00Z','second','53000000-0000-4000-8000-000000000030')$$,
  'P0001', null, 'a lead cannot have two active analysis intents');

set local role leadforge_worker;
select is((select count(*) from leadforge_private.phase2_claim_job('intelligence.analyze')),
  0::bigint, 'legacy worker cannot claim an analysis intent');
select throws_ok($$select * from leadforge_private.intelligence_claim()$$,
  '42501', null, 'legacy worker lacks the scoped function');
set local role leadforge_intelligence_worker;
select throws_ok($$select * from phase2_jobs$$, '42501', null, 'worker cannot read the queue directly');
select throws_ok($$update lead_score_versions set score = 100$$, '42501', null, 'worker has no raw score grant');
insert into intelligence_test_state select 'first-lease',job_id,lease_id
  from leadforge_private.intelligence_claim();
select is((select count(*) from leadforge_private.intelligence_claim()), 0::bigint, 'lease protects duplicate execution');
select throws_ok($$select leadforge_private.intelligence_complete(id,gen_random_uuid(),'failed')
  from intelligence_test_state where name = 'first-lease'$$,
  '40001', null, 'a forged lease is rejected');

reset role;
update phase2_jobs set lease_expires_at = clock_timestamp() - interval '1 second'
  where id = (select id from intelligence_test_state where name = 'first-lease');
set local role leadforge_intelligence_worker;
select throws_ok($$select leadforge_private.intelligence_complete(id,lease,'failed')
  from intelligence_test_state where name = 'first-lease'$$, '40001', null, 'expired leases cannot publish');
insert into intelligence_test_state select 'claim',job_id,lease_id from leadforge_private.intelligence_claim();
select throws_ok($$select leadforge_private.intelligence_complete(id,lease,'succeeded','broken',null,
  'https://analysis-fixture.example.invalid/',404,'53000000-0000-4000-8000-000000000040','Fixture opportunity',
  array['53000000-0000-4000-8000-000000000041']::uuid[])
  from intelligence_test_state where name = 'claim'$$,
  '22023', null, 'foreign evidence references are rejected');
reset role;
select is((select count(*) from lead_score_versions), 0::bigint, 'rejected completion did not persist a score');
select is((select count(*) from lead_signals), 0::bigint, 'rejected completion did not persist evidence');
select is((select status from phase2_jobs where id = (select id from intelligence_test_state where name = 'claim')),
  'running', 'a failed transaction preserved the lease');
insert into lead_signals (id, lead_id, signal_type, description, evidence, source, detected_at)
values ('53000000-0000-4000-8000-000000000041','53000000-0000-4000-8000-000000000020',
  'broken_website','Existing synthetic evidence','{"fixture":true}','fixture',now());
set local role leadforge_intelligence_worker;
select throws_ok($$select leadforge_private.intelligence_complete(id,lease,'succeeded','broken',null,
  'https://analysis-fixture.example.invalid/',404,'53000000-0000-4000-8000-000000000041','Fixture opportunity',
  array['53000000-0000-4000-8000-000000000041']::uuid[])
  from intelligence_test_state where name = 'claim'$$,
  '23505', null, 'existing evidence cannot be reused to publish a different revision');
reset role;
select is((select observation_status from website_analyses where job_id =
    (select id from intelligence_test_state where name = 'claim')),
  null::text, 'late evidence failure rolls back the earlier analysis update');
select is((select count(*) from events where event_type = 'lead.analysis.finished'),0::bigint,
  'failed publication leaves no analysis activity');
delete from lead_signals where id = '53000000-0000-4000-8000-000000000041';
set local role leadforge_intelligence_worker;
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','broken',null,
  'https://analysis-fixture.example.invalid/',404,'53000000-0000-4000-8000-000000000040','Fixture opportunity',
  array['53000000-0000-4000-8000-000000000040']::uuid[])
  from intelligence_test_state where name = 'claim'), 'succeeded', 'the valid lease publishes the result');

set local role authenticated;
select is((select score from leads where id = '53000000-0000-4000-8000-000000000020'),55,'published score projects to the lead');
select is((select opportunity_summary from intelligence_history('53000000-0000-4000-8000-000000000020',5)),
  'Fixture opportunity', 'history returns the persisted mock result');
select is((select recommendations->0->>'service' from intelligence_history('53000000-0000-4000-8000-000000000020',5)),
  'Diagnose and repair the existing website', 'history returns validated recommendations');
select is((select count(*) from events where event_type = 'lead.analysis.finished'),1::bigint,'completion published the activity event');
insert into intelligence_test_state (name,id) select 'reanalysis',j.id
  from leads l cross join lateral intelligence_submit(l.id,l.updated_at,'second','53000000-0000-4000-8000-000000000031') j
  where l.id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'second-lease',job_id,lease_id from leadforge_private.intelligence_claim();
set local role authenticated;
update leads set notes = 'Concurrent CRM edit' where id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
select is((select leadforge_private.intelligence_complete(id,lease,'failed') from intelligence_test_state where name = 'second-lease'),
  'canceled','stale lead revisions close the job without publication');
reset role;
select is((select count(*) from lead_score_versions),1::bigint,'prior score history survives stale re-analysis');
select is((select count(*) from lead_signals),1::bigint,'stale re-analysis did not publish evidence');

set local role authenticated;
insert into intelligence_test_state (name,id) select 'retry-job',j.id
  from leads l cross join lateral intelligence_submit(l.id,l.updated_at,'retry-test','53000000-0000-4000-8000-000000000031') j
  where l.id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'retry-1',job_id,lease_id from leadforge_private.intelligence_claim();
select is((select leadforge_private.intelligence_complete(id,lease,'retry')
  from intelligence_test_state where name = 'retry-1'), 'queued', 'the first transient failure requeues the job');
select is((select count(*) from leadforge_private.intelligence_claim()),0::bigint,'retry cannot be claimed before backoff');
reset role;
select is((select safe_error from phase2_jobs where id = (select id from intelligence_test_state where name = 'retry-job')),
  'TRANSIENT','retry records the approved safe error');
update phase2_jobs set available_at = clock_timestamp() - interval '1 second'
  where id = (select id from intelligence_test_state where name = 'retry-job');
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'retry-2',job_id,lease_id from leadforge_private.intelligence_claim();
select isnt((select lease from intelligence_test_state where name = 'retry-1'),
  (select lease from intelligence_test_state where name = 'retry-2'), 'a retry gets a different lease');
select is((select leadforge_private.intelligence_complete(id,lease,'retry')
  from intelligence_test_state where name = 'retry-2'), 'queued', 'the second transient failure requeues the job');
reset role;
update phase2_jobs set available_at = clock_timestamp() - interval '1 second'
  where id = (select id from intelligence_test_state where name = 'retry-job');
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'retry-3',job_id,lease_id from leadforge_private.intelligence_claim();
select is((select leadforge_private.intelligence_complete(id,lease,'retry')
  from intelligence_test_state where name = 'retry-3'), 'failed', 'the third failure finishes the exhausted job');
select is((select count(*) from leadforge_private.intelligence_claim()),0::bigint,'exhausted jobs cannot be reclaimed');
reset role;
select is((select count(*) from lead_score_versions),1::bigint,'exhausted retries leave score history intact');

set local role authenticated;
insert into intelligence_test_state (name,id) select 'unavailable-job', j.id
  from leads l cross join lateral intelligence_submit(l.id,l.updated_at,'unavailable-test','53000000-0000-4000-8000-000000000031') j
  where l.id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'unavailable-lease',job_id,lease_id from leadforge_private.intelligence_claim();
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','unavailable',
  'unsupported_response',null,null,null,'Information is insufficient',array[]::uuid[])
  from intelligence_test_state where name = 'unavailable-lease'),
  'succeeded','an unavailable observation can be recorded without evidence');
reset role;
select is((select observation_reason from website_analyses where job_id =
  (select id from intelligence_test_state where name = 'unavailable-job')),
  'unsupported_response','history preserves the safe observation reason');
select is((select score from leads where id = '53000000-0000-4000-8000-000000000020'),
  55,'an unavailable observation preserves the previous score');
select is((select count(*) from lead_signals),1::bigint,'unavailability produces no new evidence');

set local role authenticated;
insert into intelligence_test_state (name,id) select 'stale-website-job',j.id
  from leads l cross join lateral intelligence_submit(l.id,l.updated_at,'stale-website','53000000-0000-4000-8000-000000000031') j
  where l.id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'stale-website-lease',job_id,lease_id from leadforge_private.intelligence_claim();
reset role;
update businesses set website_url = 'https://replacement.example.invalid/'
  where id = '53000000-0000-4000-8000-000000000010';
set local role leadforge_intelligence_worker;
select throws_ok($$select leadforge_private.intelligence_complete(id,gen_random_uuid(),'retry')
  from intelligence_test_state where name = 'stale-website-lease'$$,
  '40001', null, 'a website change does not authorize a foreign lease');
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','broken',null,
  'https://analysis-fixture.example.invalid/',410,'53000000-0000-4000-8000-000000000042','Outdated fixture',
  array['53000000-0000-4000-8000-000000000042']::uuid[])
  from intelligence_test_state where name = 'stale-website-lease'),
  'canceled','a changed website cancels an active leased analysis without publication');
reset role;
select ok((select status = 'canceled' and lease_id is null and lease_expires_at is null and finished_at is not null
  from phase2_jobs where id = (select id from intelligence_test_state where name = 'stale-website-job')),
  'stale website cancellation is terminal and clears the lease');
select is((select metadata->>'status' from events where event_type = 'job.finished' and resource_id =
  (select id from intelligence_test_state where name = 'stale-website-job')),
  'canceled','stale website cancellation records the terminal job event');
select is((select count(*) from lead_signals),1::bigint,'a stale website cannot create evidence');
select is((select count(*) from lead_score_versions),1::bigint,'a stale website cannot create a score revision');
select is((select score from leads where id = '53000000-0000-4000-8000-000000000020'),
  55,'a canceled result leaves the score projection intact');

set local role authenticated;
insert into intelligence_test_state (name,id) select 'reachable-job',j.id
  from leads l cross join lateral intelligence_submit(l.id,l.updated_at,'reachable','53000000-0000-4000-8000-000000000031') j
  where l.id = '53000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into intelligence_test_state select 'reachable-lease',job_id,lease_id
  from leadforge_private.intelligence_claim() where website_url = 'https://replacement.example.invalid/';
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','reachable',null,
  'https://replacement.example.invalid/',200,'53000000-0000-4000-8000-000000000043','Replacement is reachable',
  array[]::uuid[]) from intelligence_test_state where name = 'reachable-lease'),
  'succeeded','a new job can publish a reachable observation for the replacement website');
reset role;
select is((select score from leads where id = '53000000-0000-4000-8000-000000000020'),
  null::integer,'reachable website removes the 55-point projection with no approved review');
select is((select array_agg(score) from lead_score_versions), array[55],
  'losing the last valid factor preserves the prior score revision');
select is((select observation_status from website_analyses where job_id =
  (select id from intelligence_test_state where name = 'reachable-job')),
  'reachable','history still records why the website factor was superseded');
select * from finish();
rollback;
