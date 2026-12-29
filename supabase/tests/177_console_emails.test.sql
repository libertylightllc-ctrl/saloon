-- Console emails (file 246): a platform owner writes to a salon owner. Who may, one press once, 20 a day, what the email function
-- takes and says back, what became of an email in whatever order the news comes, and what goes with a deleted account.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001770a' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mail177-' || n || '@test.local',
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}' from generate_series(0, 2) n;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001770a' || n)::uuid $$;
create function pg_temp.as_user(p_n int) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true); end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$ begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.m(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0177-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select current_setting('t.b')::uuid $$;
create function pg_temp.state(n int) returns text language sql as $$ select state from public.owner_messages where id = pg_temp.m(n) $$;
-- Only this file's own: 0 is the platform owner, 1 has the salon, 2 has another one.
delete from owner_messages;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u(0));
select pg_temp.as_user(1);
select set_config('t.b', create_business('{"business_name":"Mail Salon","owner_name":"Mona","mode":"ladies"}') ->> 'business_id', false);
select pg_temp.as_user(2);
select set_config('t.other', create_business('{"business_name":"Other Salon","owner_name":"Omar","mode":"gents"}') ->> 'business_id', false);

-- 1. Who may -------------------------------------------------------------------------------------------------------------
select pg_temp.as_user(1);
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(1), pg_temp.b(), 'mail177-1@test.local', 'Hi', 'Text'), '42501', 'not_allowed', 'a salon owner cannot send');
select throws_ok(format('select admin_owner_messages(%L)', pg_temp.b()), '42501', 'not_allowed', 'nor read what was sent');
select throws_ok('select * from owner_messages', '42501', null, 'the emails are not readable');
select throws_ok('select * from claim_owner_messages()', '42501', null, 'nor taken');
select throws_ok(format('select owner_message_event(%L, %L, now())', pg_temp.m(1), 'delivered'), '42501', null, 'nor told about');

-- 2. Sending -------------------------------------------------------------------------------------------------------------
select pg_temp.as_user(0);
select is(admin_owner_messages(pg_temp.b()), '{"to":"mail177-1@test.local","marketing_ok":false,"left":20,"messages":[]}'::jsonb, 'before the first one');
select is(admin_send_owner_message(pg_temp.m(1), pg_temp.b(), 'Mail177-1@test.local ', E' About\nyour  salon ', E'\nHello Mona,\n\nTeam Saloqo\n') ->> 'left', '19', 'one is sent, 19 are left');
select is(admin_send_owner_message(pg_temp.m(1), pg_temp.b(), 'mail177-1@test.local', 'Again', 'Again') ->> 'left', '19', 'the same press again changes nothing');
select is(admin_owner_messages(pg_temp.b()) -> 'messages' -> 0 ->> 'subject', 'About your salon', 'the subject is one line');
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(2), pg_temp.b(), 'mail177-2@test.local', 'Hi', 'Text'), '22023', 'owner_email_changed', 'only to this salon''s owner');
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(2), pg_temp.b(), 'mail177-1@test.local', ' ', 'Text'), '22023', 'invalid_setting', 'not without a subject');
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(2), pg_temp.b(), 'mail177-1@test.local', 'Hi', E' \n '), '22023', 'invalid_setting', 'nor without words');
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(2), gen_random_uuid(), 'mail177-1@test.local', 'Hi', 'Text'), 'P0002', 'not_found', 'nor to no salon');
select pg_temp.as_admin();
select is((select body from owner_messages where id = pg_temp.m(1)), E'Hello Mona,\n\nTeam Saloqo', 'the words as they were written');
select is((select count(*)::int from audit_log where business_id = pg_temp.b() and entity_type = 'owner_contact' and summary = 'The platform owner sent an email to the salon owner'), 1, 'one line in the salon''s history');
insert into consents (user_id, kind, granted, source) values (pg_temp.u(1), 'marketing', true, 'profile');
select pg_temp.as_user(0);
select is(admin_owner_messages(pg_temp.b()) ->> 'marketing_ok', 'true', 'a yes to marketing emails shows');

-- 3. The email function --------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
select ok(owner_message_ready(), 'one is waiting');
select is((select to_email || ' · ' || subject from claim_owner_messages()), 'mail177-1@test.local · About your salon', 'it is handed over');
select ok(not owner_message_ready(), 'and not twice at a time');
select is((select count(*)::int from claim_owner_messages()), 0, 'not twice');
select record_owner_message(pg_temp.m(1), 'again', 'answer_500');
select is(pg_temp.state(1), 'waiting', 'the service was busy: it waits');
update owner_messages set claimed_at = now() - interval '6 minutes';
select is((select count(*)::int from claim_owner_messages()), 1, 'and is tried again');
select record_owner_message(pg_temp.m(1), 'handed');
select is(pg_temp.state(1), 'handed', 'the service took it');
select is((select count(*)::int from claim_owner_messages()), 0, 'so it does not go again');
insert into owner_messages (id, business_id, user_id, to_email, subject, body, tries, claimed_at) values
  (pg_temp.m(3), pg_temp.b(), pg_temp.u(1), 'mail177-1@test.local', 'a', 'a', 0, null), (pg_temp.m(4), pg_temp.b(), pg_temp.u(1), 'mail177-1@test.local', 'b', 'b', 4, now());
select record_owner_message(pg_temp.m(3), 'refused', 'answer_422');
select is(pg_temp.state(3), 'failed', 'refused for good: not sent');
select record_owner_message(pg_temp.m(4), 'again', 'not_reached');
select is(pg_temp.state(4), 'failed', 'nor after four tries');
select is(owner_messages_sent((now() at time zone 'Asia/Dubai')::date), 1, 'the two that never went do not count');

-- 4. What became of it ---------------------------------------------------------------------------------------------------
select ok(owner_message_event(pg_temp.m(1), 'delayed', now()), 'late');
select ok(owner_message_event(pg_temp.m(1), 'delivered', '2026-12-29 10:00+00'), 'delivered');
select ok(not owner_message_event(pg_temp.m(1), 'delayed', now()), 'older news coming late changes nothing');
select is(pg_temp.state(1), 'delivered', 'still delivered');
select ok(owner_message_event(pg_temp.m(1), 'bounced', now(), 'The mailbox does not exist'), 'it came back after all');
select ok(not owner_message_event(pg_temp.m(1), 'delivered', now()), 'and stays that way');
select ok(not owner_message_event(pg_temp.m(1), 'bounced', now()), 'told once');
select is((select count(*)::int from audit_log where business_id = pg_temp.b() and summary = 'An email from Saloqo to the salon owner came back'), 1, 'one line in the history');
insert into owner_emails (id, business_id, user_id, kind) values (pg_temp.m(9), pg_temp.b(), pg_temp.u(1), 'plan_offer');
select ok(not owner_message_event(pg_temp.m(9), 'delivered', now()), 'an automatic email: a good end is not told');
select ok(owner_message_event(pg_temp.m(9), 'bounced', now()), 'a returned one is');
select ok(not owner_message_event(pg_temp.m(9), 'bounced', now()), 'once');
select is((select count(*)::int from audit_log where business_id = pg_temp.b() and summary = 'An email from Saloqo to the salon owner came back'), 2, 'with its line');
select ok(not owner_message_event(gen_random_uuid(), 'bounced', now()), 'an unknown number is left alone');
select throws_ok(format('select owner_message_event(%L, %L, now())', pg_temp.m(1), 'opened'), '22023', 'invalid_setting', 'only the news we know');

-- 5. Twenty a day --------------------------------------------------------------------------------------------------------
insert into owner_messages (id, business_id, user_id, to_email, subject, body, state)
select pg_temp.m(100 + n), pg_temp.b(), pg_temp.u(1), 'mail177-1@test.local', 'x', 'x', 'handed' from generate_series(1, 18) n;
select pg_temp.as_user(0);
select is(admin_send_owner_message(pg_temp.m(20), current_setting('t.other')::uuid, 'mail177-2@test.local', 'Hi', 'Text') ->> 'left', '0', 'the 20th, to another salon');
select throws_ok(format('select admin_send_owner_message(%L, %L, %L, %L, %L)', pg_temp.m(21), pg_temp.b(), 'mail177-1@test.local', 'Hi', 'Text'), '22023', 'owner_messages_full', 'not a 21st');
select pg_temp.as_admin();
update owner_messages set created_at = (((now() at time zone 'Asia/Dubai')::date)::timestamp at time zone 'Asia/Dubai') - interval '1 minute' where id <> pg_temp.m(20);
select pg_temp.as_user(0);
select is(admin_owner_messages(pg_temp.b()) ->> 'left', '19', 'the next Dubai day starts again');

-- 6. A deleted account ---------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
select delete_account_data(pg_temp.u(1));
select is((select count(*)::int from owner_messages where user_id = pg_temp.u(1)), 0, 'the emails go with the owner''s account');
select is((select count(*)::int from owner_messages), 1, 'the other salon''s stays');

-- 7. Gone after 12 months ------------------------------------------------------------------------------------------------
create function pg_temp.others() returns text language plpgsql as $$ declare r record; v text; o text := ''; begin
  for r in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'owner_messages' order by 1 loop
    execute format('select count(*) || md5(coalesce(string_agg(t::text, '','' order by t::text), '''')) from public.%I t', r.relname) into v;
    o := o || r.relname || v;
  end loop; return md5(o); end $$;
insert into owner_messages (id, business_id, user_id, to_email, subject, body, state, created_at)
select pg_temp.m(n), current_setting('t.other')::uuid, pg_temp.u(2), 'mail177-2@test.local', 'x', 'x', 'delivered', x
from (values (201, now() - interval '12 months' + interval '1 minute'), (202, now() - interval '12 months' - interval '1 minute'), (203, now() - interval '3 years')) v(n, x);
select set_config('t.others', pg_temp.others(), false);
select is((select schedule from cron.job where jobname = 'owner-messages-12-months' and active), '50 3 * * *', 'every night');
do $$ begin execute (select command from cron.job where jobname = 'owner-messages-12-months'); end $$;
select is((select array_agg(id order by id) from owner_messages), array[pg_temp.m(20), pg_temp.m(201)], 'one minute under 12 months stays, one minute over goes; today''s stays');
select is(pg_temp.others(), current_setting('t.others'), 'and nothing in any other table changed');
select * from finish();
rollback;
