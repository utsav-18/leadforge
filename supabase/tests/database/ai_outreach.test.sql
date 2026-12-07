begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

create temp table outreach_fixture (id uuid);
grant select, insert, delete on outreach_fixture to authenticated;
insert into auth.users(id) values
  ('c7000000-0000-4000-8000-000000000001'), ('c7000000-0000-4000-8000-000000000002');
insert into profiles(id,display_name,is_active) values
  ('c7000000-0000-4000-8000-000000000001','Outreach fixture',true),
  ('c7000000-0000-4000-8000-000000000002','Inactive fixture',false);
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
insert into outreach_fixture select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','Fixture@Example.Test','Subject','Original message');
select throws_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'P0431',null,'consent is required');
select lives_ok($$select outreach_action(id,1,'consent','Permission granted in the synthetic fixture') from outreach_fixture$$,'explicit consent is retained');
select throws_ok($$select outreach_action(id,1,'copy') from outreach_fixture$$,'P0001',null,'an unapproved version cannot be copied');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'an active member can approve an exact version');
select lives_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture@example.test','Subject','Edited message','{}',id,1) from outreach_fixture$$,'editing creates a new version');
select throws_ok($$select outreach_action(id,1,'copy') from outreach_fixture$$,'40001',null,'a stale approval cannot be used');
select throws_ok($$select outreach_action(id,2,'copy') from outreach_fixture$$,'P0001',null,'the edited version needs a new approval');
select lives_ok($$select outreach_action(id,2,'approve') from outreach_fixture$$,'the edited version may be approved');
select lives_ok($$select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'whatsapp','+15550102030','Subject','Edited message','{}',id,2) from outreach_fixture$$,'changing channel and recipient creates a new version');
select throws_ok($$select outreach_action(id,3,'approve') from outreach_fixture$$,'P0431',null,'new recipient has no consent');
select lives_ok($$select outreach_action(id,3,'consent','Permission recorded for the synthetic phone') from outreach_fixture$$,'WhatsApp consent is separate');
select lives_ok($$select outreach_action(id,3,'approve') from outreach_fixture$$,'approve the new recipient and version');
select throws_ok($$select outreach_action(id,3,'sent') from outreach_fixture$$,'P0001',null,'mark sent requires a prepared version');
select is((select outreach_action(id,3,'copy')->>'body' from outreach_fixture),'Edited message','handoff returns the frozen content');
select lives_ok($$select outreach_action(id,3,'sent') from outreach_fixture$$,'explicit manual send is recorded');
select lives_ok($$select outreach_action(id,3,'sent') from outreach_fixture$$,'mark sent can be retried safely');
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
insert into outreach_fixture select outreach_save_draft('c7000000-0000-4000-8000-000000000020',
  'email','fixture@example.test','Subject','An independently reviewed message');
select lives_ok($$select outreach_action(id,1,'approve') from outreach_fixture$$,'approved consented email');
insert into do_not_contact(contact_type,contact_identifier,reason) values ('email','fixture@example.test','Synthetic direct suppression');
select throws_ok($$select outreach_action(id,1,'copy') from outreach_fixture$$,
  'P0430',null,'suppression after approval blocks handoff');
reset role;
select is((select count(*) from leadforge_private.outreach_consent),0::bigint,
  'suppression revokes recorded consent for both channels');
select is((select count(*) from events where event_type = 'outreach.delivery.recorded'),1::bigint,'one trusted event is emitted');
select is((select count(*) from leadforge_private.outreach_draft_versions where approved_at is not null),4::bigint,
  'prior immutable approvals remain recorded');
update public.leads set stage = 'won' where id = 'c7000000-0000-4000-8000-000000000020';
set local role authenticated;
select is((outreach_workspace()->>'won')::integer,1,'conversion counts use the existing CRM outcome');
select * from finish();
rollback;
