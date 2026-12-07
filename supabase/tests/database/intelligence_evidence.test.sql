begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

do $$ begin
  execute format('grant leadforge_intelligence_worker to %I with set true', current_user);
end $$;
grant usage on schema extensions to leadforge_intelligence_worker;
create temp table evidence_state (name text primary key, id uuid, lease uuid);
grant select, insert on evidence_state to authenticated, leadforge_intelligence_worker;

insert into auth.users(id) values
  ('54000000-0000-4000-8000-000000000001'), ('54000000-0000-4000-8000-000000000002'),
  ('54000000-0000-4000-8000-000000000003');
insert into profiles (id, display_name, is_active) values
  ('54000000-0000-4000-8000-000000000001', 'Synthetic submitter', true),
  ('54000000-0000-4000-8000-000000000002', 'Synthetic approver', true),
  ('54000000-0000-4000-8000-000000000003', 'Synthetic inactive', false);
insert into leadforge_private.intelligence_approver (profile_id)
  values ('54000000-0000-4000-8000-000000000002');
insert into businesses (id, name, source)
  values ('54000000-0000-4000-8000-000000000010', 'Synthetic business', 'fixture');
insert into leads (id, business_id)
  values ('54000000-0000-4000-8000-000000000020', '54000000-0000-4000-8000-000000000010');

set local role anon;
select throws_ok($$select intelligence_evidence_inbox('54000000-0000-4000-8000-000000000020')$$,
  '42501', null, 'anonymous users cannot access the inbox');
set local role authenticated;
set local request.jwt.claims = '{"sub":"54000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
  'no_website','business_statement','https://directory.example/business','Fixture documents a confirmed absence of a website')$$,
  '42501', null, 'inactive members cannot submit evidence');
set local request.jwt.claims = '{"sub":"54000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select evidence from lead_signals$$, '42501', null, 'raw evidence is forbidden');
select lives_ok($$select id, signal_type, description, source, detected_at
  from lead_signals where lead_id = '54000000-0000-4000-8000-000000000020'$$,
  'safe columns and the lead filter remain accessible');
select throws_ok($$insert into leadforge_private.intelligence_approver(profile_id)
  values ('54000000-0000-4000-8000-000000000001')$$, '42501', null, 'members cannot assign approval authority');
select throws_ok($$select intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
  'no_website','business_directory','https://directory.example/business','Blank website')$$,
  '22023', null, 'blank website alone is insufficient documentation');
select throws_ok($$select intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
  'review_pain_point','business_directory','https://directory.example/business','Fixture has only an aggregate review count')$$,
  '22023', null, 'review evidence must refer to a customer review');
insert into evidence_state (name,id)
  select 'missing', intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
    'no_website','business_statement','https://directory.example/business','Fixture business explicitly states it has no website');
select throws_ok($$select intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
  'no_website','business_statement','https://directory.example/business/','Duplicate evidence with trailing slash')$$,
  '23505', null, 'canonical duplicate source is rejected');
insert into evidence_state (name,id)
  select 'review', intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
    'review_pain_point','customer_review','https://reviews.example/business/review-1',
    'Synthetic review reports difficulty requesting the service online');
select is((select score from leads where id = '54000000-0000-4000-8000-000000000020'), null::integer,
  'unverified submissions never score');
select throws_ok($$select intelligence_decide_evidence(id,true,'Fixture independently checked and source usage is permitted')
  from evidence_state where name = 'missing'$$, '42501', null, 'ordinary members cannot approve');
select throws_ok($$select * from leadforge_private.intelligence_evidence_submissions$$,
  '42501', null, 'submission storage is inaccessible to members');

set local request.jwt.claims = '{"sub":"54000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((intelligence_evidence_inbox('54000000-0000-4000-8000-000000000020')->>'canApprove')::boolean,
  true, 'maintainer inbox exposes permission from the database');
insert into evidence_state (name,id)
  select 'missing-analysis', intelligence_decide_evidence(id,true,'Fixture independently checked and source usage is permitted')
  from evidence_state where name = 'missing';
select is((select score from leads where id = '54000000-0000-4000-8000-000000000020'),65,
  'approved missing website publishes 65 points');
select is((select intelligence_decide_evidence(id,true,'Fixture independently checked and source usage is permitted')
  from evidence_state where name = 'missing'), (select id from evidence_state where name = 'missing-analysis'),
  'identical approval replay returns the existing revision');
select throws_ok($$select intelligence_decide_evidence(id,false,'A replay cannot replace a final evidence decision')
  from evidence_state where name = 'missing'$$, '23505', null, 'final decisions cannot be overwritten');
insert into evidence_state (name,id)
  select 'review-analysis', intelligence_decide_evidence(id,true,'Fixture review verified and use permitted by its source')
  from evidence_state where name = 'review';
select is((select score from leads where id = '54000000-0000-4000-8000-000000000020'),90,
  'verified reviews contribute 25 points once');
select is((select count(*) from lead_score_versions),2::bigint, 'both immutable revisions are retained');
select is((select cardinality(evidence_ids) from intelligence_history('54000000-0000-4000-8000-000000000020',5)
  where id = (select id from evidence_state where name = 'review-analysis')),2,
  'published factors cite evidence in their own revision');

reset role;
select is((select count(*) from events where origin = 'security_audit' and event_type = 'intelligence.evidence.approved'
  and actor_id = '54000000-0000-4000-8000-000000000002'),2::bigint,'approval audit events identify the maintainer');
update businesses set website_url = 'https://fixture.example/' where id = '54000000-0000-4000-8000-000000000010';
set local role authenticated;
insert into evidence_state (name,id)
  select 'conflicting', intelligence_submit_evidence('54000000-0000-4000-8000-000000000020',
    'no_website','business_directory','https://directory.example/other','Synthetic directory does not list a website');
select throws_ok($$select intelligence_decide_evidence(id,true,'A known website conflicts with this submission')
  from evidence_state where name = 'conflicting'$$, '22023', null, 'known website blocks conflicting no-website publication');
select is((select intelligence_decide_evidence(id,false,'A known website contradicts the directory listing')
  from evidence_state where name = 'conflicting'), null::uuid, 'maintainer rejection creates no score revision');
-- Manual publication above runs with the deployed grant. This rollback-only grant
-- lets the rest of the test cover historical worker evidence and score transitions.
reset role;
grant execute on function public.intelligence_submit(uuid,timestamptz,text,uuid) to authenticated;
set local role authenticated;
insert into evidence_state (name,id)
  select 'website-job', j.id from leads l cross join lateral intelligence_submit(
    l.id,l.updated_at,'website-job','54000000-0000-4000-8000-000000000030') j
  where l.id = '54000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
select throws_ok($$select leadforge_private.intelligence_complete_observation(null,null,'failed')$$, '42501', null,
  'worker cannot bypass the publication wrapper');
insert into evidence_state select 'lease', job_id, lease_id from leadforge_private.intelligence_claim();
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','broken',null,
  'https://fixture.example/',410,'54000000-0000-4000-8000-000000000040','Synthetic mock analysis',
  array['54000000-0000-4000-8000-000000000040']::uuid[]) from evidence_state where name = 'lease'),
  'succeeded', 'leased verified HTTP observation publishes successfully');
set local role authenticated;
select is((select score from leads where id = '54000000-0000-4000-8000-000000000020'),80,
  'broken website replaces missing website and retains the approved review');
select ok((select factors @> '[{"key":"broken_website"},{"key":"review_pain_point"}]'::jsonb
    and not factors @> '[{"key":"no_website"}]'::jsonb
  from lead_score_versions order by scored_at desc limit 1),'website factors are mutually exclusive');
select throws_ok($$select evidence from lead_signals where signal_type = 'broken_website'$$,
  '42501', null, 'the raw HTTP evidence remains inaccessible after publishing');
insert into evidence_state (name,id)
  select 'reachable-job', j.id from leads l cross join lateral intelligence_submit(
    l.id,l.updated_at,'reachable-job','54000000-0000-4000-8000-000000000031') j
  where l.id = '54000000-0000-4000-8000-000000000020';
set local role leadforge_intelligence_worker;
insert into evidence_state select 'reachable-lease', job_id, lease_id from leadforge_private.intelligence_claim();
select is((select leadforge_private.intelligence_complete(id,lease,'succeeded','reachable',null,
  'https://fixture.example/',200,'54000000-0000-4000-8000-000000000041','The fixture website is reachable',
  array[]::uuid[]) from evidence_state where name = 'reachable-lease'),
  'succeeded','a reachable observation supersedes the prior broken observation for the same website');
set local role authenticated;
select is((select score from leads where id = '54000000-0000-4000-8000-000000000020'),25,
  'reachable website preserves the approved review and removes the 55-point contribution');
select is((select array_agg(score order by scored_at, analysis_id) from lead_score_versions),
  array[65,90,80,25], 'the earlier immutable score revisions remain in history');
select is((select factors->0->>'key' from lead_score_versions order by scored_at desc limit 1),
  'review_pain_point', 'the current revision cites the unrelated approved factor');
set local request.jwt.claims = '{"sub":"54000000-0000-4000-8000-000000000002","role":"authenticated"}';
reset role;
update profiles set is_active = false where id = '54000000-0000-4000-8000-000000000002';
set local role authenticated;
select throws_ok($$select intelligence_decide_evidence(id,true,'Inactive maintainers cannot approve pending evidence')
  from evidence_state where name = 'conflicting'$$, '42501', null, 'inactive maintainer loses authority');

select * from finish();
rollback;
