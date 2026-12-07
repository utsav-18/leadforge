begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create temp table outreach_fixture (id uuid, handoff uuid, previous uuid, reported_at timestamptz);
grant select, insert, update, delete on outreach_fixture to authenticated;
insert into auth.users(id) values
  ('c7000000-0000-4000-8000-000000000001'), ('c7000000-0000-4000-8000-000000000002'),
  ('c7000000-0000-4000-8000-000000000003');
insert into profiles(id,display_name,is_active) values
  ('c7000000-0000-4000-8000-000000000001','Outreach fixture',true),
  ('c7000000-0000-4000-8000-000000000002','Inactive fixture',false),
  ('c7000000-0000-4000-8000-000000000003','Other active fixture',true);
insert into businesses(id,name,source) values ('c7000000-0000-4000-8000-000000000010','Outreach fixture business','fixture');
insert into leads(id,business_id) values ('c7000000-0000-4000-8000-000000000020','c7000000-0000-4000-8000-000000000010');

set local role anon;
select throws_ok($$select outreach_workspace()$$,'42501',null,'signed-out callers cannot read outreach');
set local role authenticated;
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select outreach_workspace()$$,'42501',null,'inactive members cannot read outreach');
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select * from leadforge_private.outreach_draft_versions$$,'42501',null,'raw version storage is private');
select throws_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020','email',
  'fixture@example.test','Subject','Message',array['c7000000-0000-4000-8000-000000000030']::uuid[])$$,
  '22023',null,'unknown evidence cannot be cited');
insert into outreach_fixture (id) select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','Fixture@Example.Test','Subject','Original message');
select throws_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'P0431',null,'consent is required');
select lives_ok($$select outreach_action(id,1,'consent','Permission granted in the synthetic fixture') from outreach_fixture$$,'explicit consent is retained');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,'P0001',null,'an unapproved version cannot be claimed');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'an active member can approve an exact version');
select lives_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture@example.test','Subject','Edited message','{}',id,1) from outreach_fixture$$,'editing creates a new version');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,'40001',null,'a stale approval cannot be used');
select throws_ok($$select outreach_action(id,2,'claim') from outreach_fixture$$,'P0001',null,'the edited version needs a new approval');
select lives_ok($$select outreach_action(id,2,'approve') from outreach_fixture$$,'the edited version may be approved');
select lives_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'whatsapp','+15550102030','Subject','Edited message','{}',id,2) from outreach_fixture$$,'changing channel and recipient creates a new version');
select throws_ok($$select outreach_action(id,3,'approve') from outreach_fixture$$,'P0431',null,'new recipient has no consent');
select lives_ok($$select outreach_action(id,3,'consent','Permission recorded for the synthetic phone') from outreach_fixture$$,'WhatsApp consent is separate');
select lives_ok($$select outreach_action(id,3,'approve') from outreach_fixture$$,'approve the new recipient and version');
select throws_ok($$select outreach_action(id,3,'sent') from outreach_fixture$$,'P0433',null,'mark sent requires a handoff');
update outreach_fixture set handoff = (outreach_action(id,3,'claim')->>'handoffId')::uuid;
select is((select outreach_action(id,3,'claim')->>'handoffId' from outreach_fixture),
  (select handoff::text from outreach_fixture),'the owner can replay the claim safely');
select throws_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020','whatsapp','+15550102030',
  'Subject','Changed message','{}',id,3) from outreach_fixture$$,'P0432',null,'claimed message cannot be edited');
select throws_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020','whatsapp','+15550102031',
  'Subject','Edited message','{}',id,3) from outreach_fixture$$,'P0432',null,'claimed recipient cannot be edited');
select throws_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020','whatsapp','+15550102030',
  'Subject','Regenerated message')$$,'P0432',null,'an unresolved handoff blocks regeneration');
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select outreach_action(id,3,'claim') from outreach_fixture$$,'P0433',null,'another member cannot claim');
select throws_ok($$select outreach_action(id,3,'copy',p_handoff=>handoff) from outreach_fixture$$,'P0433',null,'another member cannot copy');
select throws_ok($$select outreach_action(id,3,'sent',p_handoff=>handoff) from outreach_fixture$$,'P0433',null,'another member cannot mark sent');
select throws_ok($$select outreach_action(id,3,'release','Another member attempts release',p_handoff=>handoff) from outreach_fixture$$,
  'P0433',null,'another member cannot release or reassign');
reset role;
update leadforge_private.outreach_deliveries set prepared_at = clock_timestamp()-interval '2 days'
where handoff_id = (select handoff from outreach_fixture);
set local role authenticated;
select throws_ok($$select outreach_action(id,3,'claim') from outreach_fixture$$,'P0433',null,'a stale handoff does not expire or auto-reassign');
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$select outreach_action(id,3,'release','Verified nothing was sent',p_handoff=>handoff) from outreach_fixture$$,
  'the owner can explicitly release an unsent handoff');
update outreach_fixture set previous = handoff;
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000003","role":"authenticated"}';
update outreach_fixture set handoff = (outreach_action(id,3,'claim')->>'handoffId')::uuid;
select isnt((select handoff from outreach_fixture),(select previous from outreach_fixture),'a subsequent valid claim gets a fresh identity');
select throws_ok($$select outreach_action(id,3,'copy',p_handoff=>previous) from outreach_fixture$$,
  'P0433',null,'stale tokens cannot authorize copying');
select is((select outreach_action(id,3,'copy',p_handoff=>handoff)->>'body' from outreach_fixture),
  'Edited message','the current owner receives the frozen content');
select lives_ok($$select outreach_action(id,3,'sent',p_handoff=>handoff) from outreach_fixture$$,'explicit manual send is recorded');
select lives_ok($$select outreach_action(id,3,'sent',p_handoff=>handoff) from outreach_fixture$$,'owner completion is idempotent');
select is((outreach_workspace()->>'sent')::integer,1,'one manual send is counted under retries');
select lives_ok($$select outreach_action(id,3,'remind',null,clock_timestamp()+interval '1 day') from outreach_fixture$$,'record an in-app reminder');
select is(jsonb_array_length(outreach_workspace()->'reminders'),1,'reminder is visible');
select lives_ok($$select outreach_action(id,3,'replied') from outreach_fixture$$,'record reply history');
select is(jsonb_array_length(outreach_workspace()->'reminders'),0,'reply stops follow-ups');
select throws_ok($$select outreach_action(id,3,'remind',null,clock_timestamp()+interval '1 day') from outreach_fixture$$,
  '22023',null,'a reminder cannot be rescheduled after a reply');
select lives_ok($$select outreach_action(id,3,'opted_out') from outreach_fixture$$,'opt-out updates the shared registry');
select is((select count(*) from do_not_contact where contact_identifier = '+15550102030'),1::bigint,'opt-out is normalized');
select is((outreach_workspace()->>'responded')::integer,1,'a later opt-out preserves the earlier recorded reply');

delete from outreach_fixture;
insert into outreach_fixture (id) select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture@example.test','Subject','An independently reviewed message');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'approved consented email');
insert into do_not_contact(contact_type,contact_identifier,reason) values ('email','fixture@example.test','Synthetic direct suppression');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,
  'P0430',null,'suppression before acquisition blocks handoff');
delete from outreach_fixture;
insert into outreach_fixture (id) select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture-late@example.test','Subject','Another fixture');
select lives_ok($$select outreach_action(id,1,'consent','Documented consent for the fixture') from outreach_fixture$$,'late opt-out fixture has consent');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'late opt-out fixture is approved');
update outreach_fixture set handoff = (outreach_action(id,1,'claim')->>'handoffId')::uuid;
update outreach_fixture set reported_at = clock_timestamp();
select lives_ok($$select outreach_action(id,1,'uncertain','The sending status cannot be verified yet',p_handoff=>handoff)
  from outreach_fixture$$,'the owner can report uncertainty');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,
  'P0433',null,'uncertainty blocks reacquisition');
insert into do_not_contact(contact_type,contact_identifier,reason) values
  ('email','fixture-late@example.test','Synthetic late opt-out');
select throws_ok($$select outreach_action(id,1,'copy',p_handoff=>handoff) from outreach_fixture$$,
  'P0430',null,'late opt-out immediately blocks a fresh copy');
select throws_ok($$select outreach_action(id,1,'sent',p_handoff=>handoff) from outreach_fixture$$,
  'P0430',null,'late opt-out blocks normal completion');
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select outreach_action(id,1,'reconcile_sent','Another member cannot confirm the send',
  p_handoff=>handoff,p_reported_at=>reported_at) from outreach_fixture$$,'P0433',null,'another member cannot reconcile');
set local request.jwt.claims = '{"sub":"c7000000-0000-4000-8000-000000000003","role":"authenticated"}';
select lives_ok($$select outreach_action(id,1,'reconcile_sent','Verified earlier message in sent items',
  p_handoff=>handoff,p_reported_at=>reported_at) from outreach_fixture$$,'owner can record a send before suppression');
select lives_ok($$select outreach_action(id,1,'reconcile_sent','Verified earlier message in sent items',
  p_handoff=>handoff,p_reported_at=>reported_at) from outreach_fixture$$,'identical reconciliation is idempotent');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,
  'P0430',null,'reconciliation does not authorize another send');
select is(jsonb_array_length(outreach_workspace()->'reminders'),0,'historical reconciliation creates no reminders');
select is((select count(*) from do_not_contact where contact_identifier='fixture-late@example.test'),1::bigint,
  'reconciliation preserves the suppression record');
reset role;
select is((select count(*) from leadforge_private.outreach_consent),0::bigint,
  'suppression revokes recorded consent for both channels');
select is((select count(*) from events where event_type = 'outreach.delivery.recorded'),1::bigint,'one trusted event is emitted');
select is((select count(*) from leadforge_private.outreach_draft_versions where approved_at is not null),5::bigint,
  'prior immutable approvals remain recorded');
select is((select count(*) from leadforge_private.outreach_handoff_events e join outreach_fixture f on f.handoff=e.handoff_id
  where e.event='reconciled_sent' and e.actor_id='c7000000-0000-4000-8000-000000000003'
  and e.reason='Verified earlier message in sent items' and e.reported_sent_at=f.reported_at
  and e.occurred_at > e.reported_sent_at and e.suppressed and not e.consent_granted),
  1::bigint,'one immutable reconciliation records actor, reason, times and consent context');
select is((select count(*) from leadforge_private.outreach_deliveries where sent_at is not null),2::bigint,
  'normal and reconciled versions each retain one record');
select is((select count(*) from leadforge_private.outreach_handoff_events where event = 'sent'),
  1::bigint,'normal completion appends one audit event under retries');
set local role authenticated;
delete from outreach_fixture;
insert into outreach_fixture (id) select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture-unsent@example.test','Subject','An unsent fixture message');
select lives_ok($$select outreach_action(id,1,'consent','Documented consent for the unsent fixture') from outreach_fixture$$,
  'unsent fixture has consent');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'unsent fixture is approved');
update outreach_fixture set handoff = (outreach_action(id,1,'claim')->>'handoffId')::uuid;
select lives_ok($$select outreach_action(id,1,'uncertain','The fixture needs an explicit check',p_handoff=>handoff)
  from outreach_fixture$$,'unsent fixture is suspended pending reconciliation');
select lives_ok($$select outreach_action(id,1,'reconcile_unsent','Checked and confirmed no message was sent',
  p_handoff=>handoff) from outreach_fixture$$,'owner can reconcile a confirmed unsent outcome');
select throws_ok($$select outreach_action(id,1,'claim') from outreach_fixture$$,
  'P0433',null,'a reconciled unsent version cannot be claimed again');
reset role;
update public.leads set stage = 'won' where id = 'c7000000-0000-4000-8000-000000000020';
set local role authenticated;
select is((outreach_workspace()->>'won')::integer,1,'conversion counts use the existing CRM outcome');
select * from finish();
rollback;
