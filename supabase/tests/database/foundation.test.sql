begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(34);

insert into auth.users (id) values
  ('10000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003');

insert into profiles (id, display_name, is_active) values
  ('10000000-0000-0000-0000-000000000001', 'Active', true),
  ('10000000-0000-0000-0000-000000000002', 'Inactive', false);

insert into businesses (id, name, source, source_external_id, phone)
values ('20000000-0000-0000-0000-000000000001', 'Fixture', 'fixture', 'one', '+12025550100');

insert into leads (id, business_id, score)
values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 0);

insert into events (event_type, origin, lead_id)
values ('fixture', 'activity', '30000000-0000-0000-0000-000000000001'),
       ('fixture', 'security_audit', null);

select throws_ok($$insert into businesses (source) values ('fixture')$$, '23502', null, 'name is required');
select throws_ok($$insert into businesses (name, source, latitude) values ('Fixture', 'fixture', 91)$$,
  '23514', null, 'latitude is bounded');
select throws_ok($$insert into businesses (name, source, source_external_id) values ('Fixture', 'fixture', 'one')$$,
  '23505', null, 'provider identity is unique');
select lives_ok($$insert into businesses (name, source, phone) values ('Another', 'fixture', '+12025550100')$$,
  'businesses can share a number');
select throws_ok($$insert into leads (business_id) values ('20000000-0000-0000-0000-000000000002')$$,
  '23503', null, 'lead needs a business');
select throws_ok($$update leads set score = 101$$, '23514', null, 'lead score is bounded');
select is((select score from leads), 0, 'zero is a valid score');
select throws_ok($$insert into leads (business_id) select id from businesses where source_external_id = 'one'$$,
  '23505', null, 'only one open lead per business');
select lives_ok($$insert into leads (business_id, stage) select id, 'archived' from businesses where source_external_id = 'one'$$,
  'archived lead can coexist with an open lead');
select is((select score from leads where stage = 'archived'), null::integer, 'unscored lead has null score');
select throws_ok($$delete from businesses where source_external_id = 'one'$$, '23503', null, 'business deletion is restricted');

set local role anon;
select throws_ok($$select * from businesses$$, '42501', null, 'anon cannot read businesses');
select throws_ok($$select * from profiles$$, '42501', null, 'anon cannot read profiles');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from businesses), 0::bigint, 'unapproved user sees no businesses');
select throws_ok($$insert into leads (business_id) values ('20000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'unapproved user cannot insert');
select throws_ok($$insert into profiles (id, display_name, is_active) values (auth.uid(), 'Self', true)$$,
  '42501', null, 'unapproved user cannot self-enrol');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from leads), 0::bigint, 'inactive member sees no leads');
select throws_ok($$update profiles set is_active = true where id = auth.uid()$$,
  '42501', null, 'inactive member cannot self-activate');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from leads), 2::bigint, 'active member sees shared leads');
select throws_ok($$update leads set score = 95 where stage = 'new'$$,
  '42501', null, 'direct score writes require an approved scoring operation');
select is((select score from leads where stage = 'new'), 0, 'protected score is unchanged');
select lives_ok($$insert into do_not_contact (contact_type, contact_identifier, reason)
  values ('email', 'fixture@example.invalid', 'Opted out')$$, 'active member may suppress a contact');
select throws_ok($$delete from do_not_contact$$, '42501', null, 'suppression is protected from deletion');
select throws_ok(format('delete from public.%I', table_name), '42501', null,
  format('active member cannot delete from %I', table_name))
from unnest(array['profiles', 'businesses', 'campaigns', 'leads', 'lead_signals', 'events']) as denied(table_name);
select throws_ok($$update do_not_contact set reason = 'Edited'$$, '42501', null, 'suppression is protected from edits');
select is((select count(*) from events), 1::bigint, 'security audit rows are hidden');
select throws_ok($$insert into events (event_type, origin) values ('forged', 'security_audit')$$,
  '42501', null, 'active member cannot forge audit events');
select throws_ok($$update profiles set is_active = false$$, '42501', null, 'member cannot manage membership');

reset role;
update profiles set is_active = false where id = '10000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((select count(*) from leads), 0::bigint, 'revocation takes effect even with existing claims');

select * from finish();
rollback;
