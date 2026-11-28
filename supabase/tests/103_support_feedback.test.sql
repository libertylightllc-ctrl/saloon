-- Platform console, pending work of 28 Nov (migration 129), Part 1: 1.4 test conversations (marked with a reason, in
-- Changes; a test salon's count as tests) are left out of the waiting count, the alerts and the Overview; 1.3 "Did this
-- solve it?" after Solved, answered only by the person who asked, every answer kept, the last one counted; 1.1 Reply on
-- WhatsApp adds the note "Replied on WhatsApp by <name>", can open with only the greeting, and the console knows why
-- there is no button.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(39);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000103' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'feedback-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
       case when x = 'b1' then '{"language": "ar"}'::jsonb else '{}'::jsonb end
from unnest(array['a0', 'b1', 'b2', 'b3']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000103' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.th(p text) returns uuid language sql security definer as $$
  select id from support_threads where user_id = pg_temp.u(p) order by last_message_at desc limit 1
$$;
create function pg_temp.test_of(p text) returns boolean language sql as $$
  select t.test from admin_support_threads() t where t.id = pg_temp.th(p)
$$;
create function pg_temp.rating_of(p text) returns text language sql as $$
  select t.rating from admin_support_threads() t where t.id = pg_temp.th(p)
$$;

-- This file's conversations only (rolled back at the end); the assistant off, so each one waits for a person.
delete from support_threads;
delete from platform_admins;
update platform_settings set support_assistant = false;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
-- a0: a platform owner with a salon login (Sara). b1 Layla (Palm Salon, WhatsApp OK), b2 Omar (Cedar Cuts, a number
-- but no WhatsApp OK), b3 Rana (Blue Comb, a test salon).
select pg_temp.as_user('a0');
select create_business('{"business_name":"Admin Salon","owner_name":"Sara","mode":"gents","vat_mode":"off"}');
select pg_temp.as_user('b1');
select create_business('{"business_name":"Palm Salon","owner_name":"Layla","mode":"ladies","vat_mode":"off"}');
select pg_temp.as_user('b2');
select create_business('{"business_name":"Cedar Cuts","owner_name":"Omar","mode":"gents","vat_mode":"off"}');
select pg_temp.as_user('b3');
select create_business('{"business_name":"Blue Comb","owner_name":"Rana","mode":"gents","vat_mode":"off"}');
select pg_temp.as_admin();
insert into test_salons (business_id, test, changed_by)
select business_id, true, pg_temp.u('a0') from members where user_id = pg_temp.u('b3');
insert into owner_contacts (user_id, phone, whatsapp_ok, whatsapp_ok_at)
values (pg_temp.u('b1'), '+971501234567', true, now()), (pg_temp.u('b2'), '+97455123456', false, null);
select pg_temp.as_user('b1');
select support_send('{"body":"My receipts print blank."}');
select pg_temp.as_user('b2');
select support_send('{"body":"How do I add a barber?"}');
select pg_temp.as_user('b3');
select support_send('{"body":"Testing the chat"}');
select pg_temp.as_admin();

-- 1.4 A test salon's conversation is a test: not counted, no notice to the platform owners.
select is((select count(*)::int from support_threads where stage = 'waiting_team'), 3, 'all three wait for a person');
select pg_temp.as_user('a0');
select is(admin_support_waiting(), 2, 'the count leaves the test salon''s out');
select is(pg_temp.test_of('b3'), true, 'and the list marks it Test');
select pg_temp.as_admin();
select is((select count(*)::int from notifications n join members m on m.id = n.member_id
           where m.user_id = pg_temp.u('a0') and n.type = 'support_waiting'), 2, 'the platform owner is told about two');

-- Marking a conversation Test: platform owners only, with a reason, in Changes.
select pg_temp.as_user('b2');
select throws_ok(format($$ select admin_support_set_test(%L, true, 'Just a test') $$, pg_temp.th('b2')), '42501', 'not_allowed',
  'a salon owner cannot mark a conversation Test');
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_support_set_test(%L, true, ' ') $$, pg_temp.th('b2')), '22023', 'reason_required',
  'a reason is needed');
select lives_ok(format($$ select admin_support_set_test(%L, true, 'Our own test on 12 Oct') $$, pg_temp.th('b2')),
  'a platform owner marks it Test');
select throws_ok(format($$ select admin_support_set_test(%L, true, 'Again') $$, pg_temp.th('b2')), '22023', 'invalid_status',
  'not twice');
select is(admin_support_waiting(), 1, 'a conversation marked Test is not counted');
select is(pg_temp.test_of('b2'), true, 'the list says Test');
select is((admin_support_stats() ->> 'waiting')::int, 1, 'nor in the Overview');
select pg_temp.as_admin();
select is((select after ->> 'reason' from platform_audit where action = 'support:test' and subject = 'Omar'),
  'Our own test on 12 Oct', 'Changes says why');
select is((select (before ->> 'test') || ' → ' || (after ->> 'test') from platform_audit where action = 'support:test' and subject = 'Omar'),
  'false → true', 'and what changed');

-- The alert email goes for Layla only; the test ones are taken so they do not wait in the queue.
select pg_temp.as_admin();
select is((select array_agg(thread_id) from claim_support_alerts()), array[pg_temp.th('b1')], 'only the real one is emailed');
select is((select count(*)::int from support_threads where alerted_at is null), 0, 'none is left waiting to be emailed');

-- Taking the mark off counts it again.
select pg_temp.as_user('a0');
select lives_ok(format($$ select admin_support_set_test(%L, false, 'Omar is a real salon') $$, pg_temp.th('b2')),
  'the mark is taken off, with a reason');
select is(admin_support_waiting(), 2, 'counted again');

-- 1.1 Reply on WhatsApp: the console knows why there is no button, and the greeting's language.
select is((admin_support_thread(pg_temp.th('b2')) ->> 'phone_no_ok')::boolean, true, 'Omar has a number but no WhatsApp OK');
select is(admin_support_thread(pg_temp.th('b2')) ->> 'whatsapp', null, 'so no WhatsApp number for the console');
select is((admin_support_thread(pg_temp.th('b1')) ->> 'phone_no_ok')::boolean, false, 'Layla said WhatsApp is OK');
select is(admin_support_thread(pg_temp.th('b1')) ->> 'language', 'ar', 'and is greeted in Arabic');
select is(admin_support_whatsapp(pg_temp.th('b1'), '  '), '+971501234567', 'WhatsApp opens with only the greeting');
select pg_temp.as_admin();
select is((select count(*)::int from support_messages where thread_id = pg_temp.th('b1')), 1,
  'nothing is added to the conversation then');
select pg_temp.as_user('a0');
select is(admin_support_whatsapp(pg_temp.th('b1'), 'Please send a photo of the receipt'), '+971501234567',
  'or with the answer typed');
select pg_temp.as_admin();
select is((select count(*)::int from support_messages where thread_id = pg_temp.th('b1') and channel = 'whatsapp'), 1,
  'which is kept, marked WhatsApp');
select is((select string_agg(body, ' | ' order by created_at) from support_notes where thread_id = pg_temp.th('b1')),
  'Replied on WhatsApp by Sara | Replied on WhatsApp by Sara', 'each one adds the note, with who');

-- 1.3 Solved: Layla is told and asked.
select pg_temp.as_user('a0');
select admin_support_set_stage(pg_temp.th('b1'), 'solved');
select pg_temp.as_admin();
select is((select count(*)::int from notifications n join members m on m.id = n.member_id
           where m.user_id = pg_temp.u('b1') and n.type = 'support_solved' and n.entity_type = 'support'), 1,
  'the person who asked is told it is solved');
select pg_temp.as_user('b1');
select is((support_mine() ->> 'ask_rating')::boolean, true, 'and asked "Did this solve it?"');

-- Only the person who asked, only 👍 or 👎, every answer kept, the last one counted.
select pg_temp.as_user('b2');
select throws_ok(format($$ select support_rate(%L, 'up') $$, pg_temp.th('b1')), 'P0002', 'not_found',
  'someone else cannot answer for Layla');
select pg_temp.as_user('b1');
select throws_ok(format($$ select support_rate(%L, 'meh') $$, pg_temp.th('b1')), '22023', 'invalid_setting', 'only 👍 or 👎');
select support_rate(pg_temp.th('b1'), 'down');
select is(support_mine() ->> 'rating', 'down', 'the answer is kept');
select support_rate(pg_temp.th('b1'), 'up');
select is((support_mine() ->> 'ask_rating')::boolean, false, 'and not asked again');
select throws_ok($$ select count(*) from support_ratings $$, '42501', null, 'the answers cannot be read directly');
select pg_temp.as_user('a0');
select is(pg_temp.rating_of('b1'), 'up', 'the console shows the last answer');
select is((admin_support_stats() ->> 'rated') || '/' || (admin_support_stats() ->> 'happy'), '1/1', 'solved and happy: 1 of 1');

-- A test salon's answer is not counted.
select admin_support_reply(pg_temp.th('b3'), 'Thanks for testing');
select admin_support_set_stage(pg_temp.th('b3'), 'solved');
select pg_temp.as_user('b3');
select support_rate(pg_temp.th('b3'), 'down');
select pg_temp.as_user('a0');
select is((admin_support_stats() ->> 'rated')::int, 1, 'a test conversation''s answer is left out of the score');

-- Writing again: no question until it is solved again; then asked again.
select pg_temp.as_user('b1');
select support_send('{"body":"It printed blank again."}');
select throws_ok(format($$ select support_rate(%L, 'up') $$, pg_temp.th('b1')), '22023', 'invalid_status',
  'not while it is not solved');
select pg_temp.as_user('a0');
select admin_support_set_stage(pg_temp.th('b1'), 'solved', 'Fixed the printer setting');
select pg_temp.as_user('b1');
select is((support_mine() ->> 'ask_rating')::boolean, true, 'solved again: asked again');
select pg_temp.as_admin();
select is((select count(*)::int from support_ratings where thread_id = pg_temp.th('b1')), 2, 'both earlier answers are kept');

select * from finish();
rollback;
