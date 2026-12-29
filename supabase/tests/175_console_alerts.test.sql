-- New salon alert (migration 20261231000244).
-- 1. One line for each event. 2. Never in the way. 3. Payments started but not finished. 4. Phones. 5. Emails: 20 a day.
-- 6. The Console, and who may.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001750a' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alert175-' || n || '@test.local',
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}' from generate_series(0, 3) n;
create function pg_temp.as_user(p_n int) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-0000-0000-0000001750a' || p_n, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true); end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$ begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
-- Only this file's own events and platform owners: 0 is the platform owner, 1 and 2 have a salon, 3 has none.
delete from console_alerts;
delete from console_phones;
delete from platform_admins;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001750a0');
create function pg_temp.kinds() returns text language sql as $$ select string_agg(kind, ', ' order by created_at) from console_alerts $$;

-- 1. One line for each event ---------------------------------------------------------------------------------------------
select pg_temp.as_user(1);
select pg_temp.put('b', create_business('{"business_name":"Alert Salon","owner_name":"Private Name","mode":"unisex","country_code":"IN","currency":"INR","timezone":"Asia/Kolkata","phone":"+919876543210"}') ->> 'business_id');
select pg_temp.as_admin();
select is(pg_temp.kinds(), 'new_salon', 'a new salon leaves one line');
select is((select console_alert_facts(a) - 'id' - 'at' from console_alerts a),
          jsonb_build_object('kind', 'new_salon', 'salon', 'Alert Salon', 'country', 'IN', 'type', 'unisex',
                             'code', (select code from businesses where id = pg_temp.g('b')::uuid)), 'name, country and type; no person, phone or email');
insert into plan_events (business_id, kind, months, amount_minor, currency, plan) values (pg_temp.g('b')::uuid, 'request', 3, 5700, 'USD', 'starter');
select is(pg_temp.kinds(), 'new_salon, plan_chosen', 'a chosen plan');
select is((select console_alert_facts(a) ->> 'plan' || ' ' || (console_alert_facts(a) ->> 'months') from console_alerts a where kind = 'plan_chosen'), 'starter 3', 'with the plan and its months');
select isnt((select alerted_at from plan_events where business_id = pg_temp.g('b')::uuid and kind = 'request'), null, 'the email of before is marked as told');
select is((select count(*)::int from claim_plan_alerts()), 0, 'so it does not go too');
insert into plan_events (business_id, kind, months, amount_minor, currency) values (pg_temp.g('b')::uuid, 'activate', 3, 5700, 'USD');
select is(pg_temp.kinds(), 'new_salon, plan_chosen', 'a payment recorded by hand is not an event');
insert into card_payments (business_id, mode, months, amount_minor, plan, checkout_id) values (pg_temp.g('b')::uuid, 'live', 6, 11400, 'team', 'ch-1');
select is(pg_temp.kinds(), 'new_salon, plan_chosen', 'a payment that only started is not one yet');
update card_payments set status = 'paid', order_id = 'or-1' where checkout_id = 'ch-1';
update card_payments set status = 'paid', note = 'again' where checkout_id = 'ch-1';
select is(pg_temp.kinds(), 'new_salon, plan_chosen, card_paid', 'a card payment, once');
update card_payments set status = 'disputed' where checkout_id = 'ch-1';
select is(pg_temp.kinds(), 'new_salon, plan_chosen, card_paid, card_disputed', 'a disputed one');
update card_payments set status = 'refunded' where checkout_id = 'ch-1';
insert into card_payments (business_id, mode, months, amount_minor, status, order_id) values (null, 'test', 1, 1900, 'review', 'or-2');
select is(pg_temp.kinds(), 'new_salon, plan_chosen, card_paid, card_disputed, card_review', 'and one that matched no salon');
select is((select console_alert_facts(a) - 'id' - 'at' from console_alerts a where kind = 'card_review'), '{"kind":"card_review","months":1,"test":true}'::jsonb, 'marked as a test, without a salon');
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.175"}', true);
select is(apply_for_pilot('{"name":"Private Name","salon_name":"Pilot Pets","emirate":"dubai","salon_type":"barber","staff_count":4,"whatsapp":"+971501234567","language":"en","whatsapp_ok":true}'),
          '{"ok": true}'::jsonb, 'an application goes through');
select is((select console_alert_facts(a) - 'id' - 'at' from console_alerts a where kind = 'pilot'), '{"kind":"pilot","salon":"Pilot Pets","country":"AE","type":"gents"}'::jsonb, 'and leaves a line without the person');
select is((select count(*)::int from claim_pilot_alerts()), 0, 'its old email does not go too');
insert into businesses (name, code, is_demo) values ('Demo', 'demo-175', true);
select is((select count(*)::int from console_alerts where kind = 'new_salon'), 1, 'a demo salon is not an event');

-- 2. Never in the way ----------------------------------------------------------------------------------------------------
alter table console_alerts add constraint broken check (false) not valid;
select pg_temp.as_user(2);
select lives_ok($$ select pg_temp.put('b2', create_business('{"business_name":"Second Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id') $$, 'the list is broken: a salon still signs up');
select pg_temp.as_admin();
select lives_ok($$ insert into plan_events (business_id, kind, months, amount_minor, currency) values (pg_temp.g('b2')::uuid, 'request', 1, 1900, 'USD') $$, 'and still asks for a plan');
select is((select count(*)::int from claim_plan_alerts()), 1, 'whose email of before then goes');
select lives_ok($$ insert into card_payments (business_id, mode, months, amount_minor, status, order_id) values (pg_temp.g('b2')::uuid, 'live', 1, 1900, 'paid', 'or-3') $$, 'and still pays');
select lives_ok($$ select note_unfinished_payments() $$, 'and the job of every minute goes on');
select is((select count(*)::int from console_alerts where business_id = pg_temp.g('b2')::uuid), 0, 'nothing was written');
alter table console_alerts drop constraint broken;

-- 3. Started but not finished --------------------------------------------------------------------------------------------
create function pg_temp.pay(p_ago interval, p_status text default 'pending') returns void language sql as $$
  insert into card_payments (business_id, mode, months, amount_minor, plan, status, created_at) values (pg_temp.g('b2')::uuid, 'live', 12, 22800, 'advanced', p_status, now() - p_ago) $$;
create function pg_temp.unfinished() returns int language plpgsql as $$ begin
  perform note_unfinished_payments(); return (select count(*)::int from console_alerts where kind = 'card_unfinished'); end $$;
delete from card_payments where business_id = pg_temp.g('b2')::uuid;
select pg_temp.pay('59 minutes');
select is(pg_temp.unfinished(), 0, 'before an hour nothing is said');
delete from card_payments where business_id = pg_temp.g('b2')::uuid;
select pg_temp.pay('2 hours'), pg_temp.pay('30 minutes');
select is(pg_temp.unfinished(), 0, 'nor while a newer try is still open');
update card_payments set created_at = now() - interval '61 minutes' where business_id = pg_temp.g('b2')::uuid and created_at > now() - interval '1 hour';
select is(pg_temp.unfinished(), 1, 'after an hour: once, for the last try');
select is((select console_alert_facts(a) ->> 'plan' from console_alerts a where kind = 'card_unfinished'), 'advanced', 'with the plan');
select is((select happened_at from console_alerts where kind = 'card_unfinished'), now() - interval '61 minutes', 'and the time it started');
select is(pg_temp.unfinished(), 1, 'not again');
select pg_temp.pay('60 minutes');
select is(pg_temp.unfinished(), 1, 'one a day for a salon');
delete from console_alerts where kind = 'card_unfinished';
delete from card_payments where business_id = pg_temp.g('b2')::uuid;
select pg_temp.pay('3 hours'), pg_temp.pay('2 hours', 'paid');
select is(pg_temp.unfinished(), 0, 'nothing when a later try was paid');
delete from card_payments where business_id = pg_temp.g('b2')::uuid;
select pg_temp.pay('25 hours');
select is(pg_temp.unfinished(), 0, 'nothing old');

-- 4. Phones --------------------------------------------------------------------------------------------------------------
create function pg_temp.on(p_user int, p_device text) returns void language plpgsql as $$ begin
  perform pg_temp.as_user(p_user);
  perform admin_console_phone_on('https://fcm.googleapis.com/fcm/send/' || p_device, 'B' || repeat('A', 86), repeat('x', 22), 'ar', 'iPhone');
  perform pg_temp.as_admin(); end $$;
create function pg_temp.phone(p_device text) returns uuid language sql as $$ select id from console_phones where endpoint like '%/' || p_device $$;
create function pg_temp.event() returns uuid language sql as $$
  insert into console_alerts (kind, ref, business_id) values ('card_paid', gen_random_uuid(), pg_temp.g('b')::uuid) returning id $$;
select throws_ok($$ select pg_temp.on(1, 'owner-phone') $$, '42501', 'not_allowed', 'a salon owner cannot sign a phone up');
select pg_temp.as_admin();
select pg_temp.on(0, 'one');
select ok(console_push_waiting(), 'a phone signed up: its first alert waits');
select pg_temp.put('take', take_console_alerts()::text);
select is(jsonb_array_length(pg_temp.g('take')::jsonb -> 'tests'), 1, 'it goes');
select is(jsonb_array_length(pg_temp.g('take')::jsonb -> 'alerts'), 0, 'and nothing that happened before');
select ok(not console_push_waiting(), 'once');
select pg_temp.on(0, 'one');
select is((select count(*)::int from console_phones), 1, 'the same phone again is the same phone');
select ok(not console_push_waiting(), 'and gets no new first alert');
select pg_temp.on(0, 'two');
update console_phones set test_at = null;
select pg_temp.put('e', pg_temp.event()::text);
select ok(console_push_waiting(), 'an event waits');
select pg_temp.put('take', take_console_alerts()::text);
select is(jsonb_array_length(pg_temp.g('take')::jsonb -> 'alerts' -> 0 -> 'phones'), 2, 'for both phones');
select is(pg_temp.g('take')::jsonb #>> '{alerts,0,phones,0,language}', 'ar', 'in the phone''s language');
select is(take_console_alerts() -> 'alerts', '[]'::jsonb, 'a second run at the same time gets nothing');
select record_console_alerts(jsonb_build_array(
  jsonb_build_object('alert', pg_temp.g('e'), 'phone', pg_temp.phone('one'), 'ok', true),
  jsonb_build_object('alert', pg_temp.g('e'), 'phone', pg_temp.phone('two'), 'ok', false, 'detail', 'HTTP 500 https://secret.example/x')));
select ok(not console_push_waiting(), 'the other phone waits a moment');
update console_alerts set next_push_at = now() - interval '1 second' where id = pg_temp.g('e')::uuid;
select pg_temp.put('take', take_console_alerts()::text);
select is(pg_temp.g('take')::jsonb #>> '{alerts,0,phones,0,id}', pg_temp.phone('two')::text, 'then only that one is tried again');
select is(jsonb_array_length(pg_temp.g('take')::jsonb #> '{alerts,0,phones}'), 1, 'the first never twice');
update console_alerts set push_tries = 4 where id = pg_temp.g('e')::uuid;
select record_console_alerts(jsonb_build_array(jsonb_build_object('alert', pg_temp.g('e'), 'phone', pg_temp.phone('two'), 'ok', false, 'detail', 'HTTP 500 https://secret.example/x')));
update console_alerts set next_push_at = null where id = pg_temp.g('e')::uuid;
select ok(not console_push_waiting(), 'after four tries it is given up');
select is((select detail from health_log where kind = 'push' and detail like '%Console alert%' limit 1), '1 not sent (Console alert): HTTP 500 address', 'and System Health says so, without the address');
select record_console_alerts(jsonb_build_array(jsonb_build_object('alert', pg_temp.g('e'), 'phone', pg_temp.phone('two'), 'ok', false, 'gone', true, 'detail', 'HTTP 410')));
select is(pg_temp.phone('two'), null, 'a phone that is gone is forgotten');
delete from platform_admins;
select pg_temp.event();
select ok(not console_push_waiting(), 'someone who is no longer a platform owner gets nothing');
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001750a0');

-- 5. Emails --------------------------------------------------------------------------------------------------------------
delete from console_alerts;
select pg_temp.event(), pg_temp.event();
select ok(console_email_ready(), 'two events wait for an email');
create temp table got as select * from claim_console_emails();
select is((select count(*)::int from got where not summary and jsonb_array_length(alerts) = 1), 2, 'one email for each');
select is((select count(*)::int from claim_console_emails()), 0, 'never twice');
select unclaim_console_email((select email_id from got limit 1));
select is((select array_agg(email_id) from claim_console_emails()), (select array[email_id] from got limit 1), 'one that failed goes again under the same number');
select pg_temp.event() from generate_series(1, 25);
select is((select count(*)::int from claim_console_emails()), 18, 'at most 20 on a day');
select ok(not console_email_ready(), 'the other 7 wait');
select is((select count(*)::int from claim_console_emails()), 0, 'whatever is asked');
update console_alerts set created_at = created_at - interval '1 day', emailed_at = emailed_at - interval '1 day';
select pg_temp.event();
drop table got;
create temp table got as select * from claim_console_emails();
select is((select array_agg(jsonb_array_length(alerts) order by summary desc) from got), array[7, 1], 'the next day: one summary with the 7, and the new one by itself');
select is((select day from got where summary), (now() at time zone 'Asia/Dubai')::date - 1, 'the summary names its day');
select is((select count(*)::int from console_alerts where emailed_at is null), 0, 'and none is left');
select is((select count(*)::int from (select 1 from console_alerts group by email_id having count(*) > 1) x), 1, 'no event is in two emails');

-- 6. The Console ---------------------------------------------------------------------------------------------------------
delete from console_alerts;
update platform_admins set alerts_seen_at = clock_timestamp();
select pg_temp.event();
insert into console_alerts (kind, ref, pilot_id) select 'pilot', gen_random_uuid(), id from pilot_applications where salon_name = 'Pilot Pets';
select pg_temp.as_user(0);
select is(admin_console_news(), 1, 'the bell counts what is new; the Pilot page counts the application');
select is(jsonb_array_length(admin_console_alerts() -> 'alerts'), 2, 'the list has both');
select is(admin_console_alerts() #>> '{alerts,0,new}', 'true', 'as new');
select is(admin_console_alerts() #>> '{phones,0,label}', 'iPhone', 'and this login''s phones');
select admin_console_seen();
select is(admin_console_news(), 0, 'after looking the number goes');
select is(admin_console_alerts() #>> '{alerts,0,new}', 'false', 'the list stays');
select lives_ok($$ select admin_console_phone_test('https://fcm.googleapis.com/fcm/send/one') $$, 'Send Me A Test');
select admin_console_phone_off('https://fcm.googleapis.com/fcm/send/one');
select is(admin_console_alerts() -> 'phones', '[]'::jsonb, 'turned off');
select pg_temp.as_user(1);
select throws_ok($$ select admin_console_alerts() $$, '42501', 'not_allowed', 'a salon owner cannot read the list');
select is(admin_console_news(), 0, 'nor its number');
select throws_ok($$ select admin_console_phone_off('x') $$, '42501', 'not_allowed', 'nor turn a phone off');
select throws_ok($$ select admin_console_phone_test('x') $$, '42501', 'not_allowed', 'nor send a test');
select throws_ok($$ select * from console_alerts $$, '42501', null, 'nor read the table');
select throws_ok($$ select * from console_phones $$, '42501', null, 'nor the phones');
select throws_ok($$ select take_console_alerts() $$, '42501', null, 'nor take what waits');
select throws_ok($$ select claim_console_emails() $$, '42501', null, 'nor the emails');
select pg_temp.as_admin();
delete from pilot_applications where salon_name = 'Pilot Pets';
select is((select count(*)::int from console_alerts where kind = 'pilot'), 0, 'a deleted application takes its alert along');
select * from finish();
rollback;
