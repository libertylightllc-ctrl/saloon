-- The email before a plan ends (migration 256; owner, 1 and 2 Jan 2027): switched off by the file; 14 and 3 days before the
-- last day (up to 2 days later when it could not be sent), from 9 in the salon's time, free time and paid plans; once per step; the later last day counts; none for a
-- salon that paid for the time after, is closed, a demo, free for good or in the days after a disputed payment; one that is
-- no longer true is put aside when plan-alert takes the emails; only an active owner with a confirmed address.
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000183' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'pe-' || x || '@test.local', now(), now(), now(), '{}', '{}' from unnest(array['a0', 'b0', 'c0']) x;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000000183' || p)::uuid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
select is((select plan_emails_on from platform_settings), false, 'the file leaves the emails switched off');
select pg_temp.as_user('a0');
select set_config('t.b', create_business('{"business_name":"Ends Soon","owner_name":"Sara","mode":"gents","vat_mode":"off"}') ->> 'business_id', true);
select pg_temp.as_admin();
update platform_settings set billing_enabled = true where id;

-- The moment `d` days before the last day, at that time in the salon.
create function pg_temp.at(d int, t text) returns timestamptz language sql as $$
  select ((business_today(b.id) + 20 - d)::text || ' ' || t)::timestamp at time zone b.timezone from businesses b where b.id = current_setting('t.b')::uuid
$$;
create function pg_temp.due(d int, t text default '09:30') returns text language sql as $$
  select string_agg(kind || ' ' || step || case when days <> step then ' late ' || days else '' end, ',') from plan_end_emails_due(pg_temp.at(d, t)) where business_id = current_setting('t.b')::uuid
$$;
create function pg_temp.plan(p_free int, p_paid int, p_type text default 'paid') returns void language sql as $$
  update subscriptions set access_type = p_type, grace_until = null, free_until = business_today(business_id) + p_free, paid_until = business_today(business_id) + p_paid
  where business_id = current_setting('t.b')::uuid
$$;

-- Free time.
select pg_temp.plan(20, null, 'trial');
select is(pg_temp.due(15), null, 'free time: none 15 days before');
select is(pg_temp.due(14), 'free_ending 14', 'free time: 14 days before');
select is(pg_temp.due(14, '08:59'), null, 'not before 9 in the salon''s time');
select is(pg_temp.due(13), 'free_ending 14 late 13', 'a day late');
select is(pg_temp.due(12), 'free_ending 14 late 12', 'two days late');
select is(pg_temp.due(11), null, 'never three days late');
select is(pg_temp.due(4), null, 'none in between');
select is(pg_temp.due(3), 'free_ending 3', 'free time: 3 days before');
select is(pg_temp.due(1), 'free_ending 3 late 1', 'one day before the end, two days late');
select is(pg_temp.due(0), null, 'none on the last day (the app says it)');
-- Paid, and the later last day counts.
select pg_temp.plan(-60, 20);
select is(pg_temp.due(14), 'plan_ending 14', 'a paid plan: 14 days before');
select is(pg_temp.due(3), 'plan_ending 3', 'a paid plan: 3 days before');
select pg_temp.plan(20, 200);
select is(pg_temp.due(14), null, 'free time that ends while the time after is paid: none');
select pg_temp.plan(200, 20);
select is(pg_temp.due(14), null, 'a plan that ends while free time runs longer: none');
-- Not for these.
select pg_temp.plan(-60, 20, 'comp');
select is(pg_temp.due(14), null, 'free for good: none');
select pg_temp.plan(-60, 20);
update subscriptions set grace_until = business_today(business_id) + 20 where business_id = current_setting('t.b')::uuid;
select is(pg_temp.due(14), null, 'a disputed payment has its own email');
select pg_temp.plan(-60, 20);
update businesses set is_demo = true where id = current_setting('t.b')::uuid;
select is(pg_temp.due(14), null, 'a demo: none');
update businesses set is_demo = false, closed_at = now() where id = current_setting('t.b')::uuid;
select is(pg_temp.due(14), null, 'a closed salon: none');
update businesses set closed_at = null where id = current_setting('t.b')::uuid;
update auth.users set email_confirmed_at = null where email = 'pe-a0@test.local';
select is(pg_temp.due(14), null, 'an address nobody confirmed: none');
update auth.users set email_confirmed_at = now() where email = 'pe-a0@test.local';
-- A second person of the salon who is not an owner gets none; a second owner gets their own.
insert into members (business_id, user_id, role, display_name) values (current_setting('t.b')::uuid, '00000000-0000-0000-0000-0000000183b0', 'manager', 'Mona');
select is(pg_temp.due(14), 'plan_ending 14', 'a manager gets none');

-- Switched off: nothing is written.
select is(queue_plan_end_emails(pg_temp.at(14, '09:30')), 0, 'switched off: none');
select is((select count(*) from owner_emails where kind in ('free_ending', 'plan_ending')), 0::bigint, 'and none is waiting');
update platform_settings set plan_emails_on = true where id;
select is(queue_plan_end_emails(pg_temp.at(14, '09:30')), 1, 'switched on: one');
select is(queue_plan_end_emails(pg_temp.at(14, '10:30')), 0, 'an hour later: not twice');
select is((select data ->> 'until' from owner_emails where kind = 'plan_ending'), (select paid_until::text from subscriptions where business_id = current_setting('t.b')::uuid), 'with the last day');

-- Taken by plan-alert: today is 20 days before the end, so this one is not true now.
select is((select count(*) from claim_owner_emails(true) where kind in ('free_ending', 'plan_ending')), 0::bigint, 'no longer true: not given to the sender');
select is((select stopped from owner_emails where kind = 'plan_ending'), 'changed', 'it is put aside, and says why');
-- A true one: 14 days before, now. (A time zone where it is after 9 in the morning, whenever this runs.)
update businesses set timezone = (select n from unnest(array['Asia/Dubai', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland', 'America/Los_Angeles']) n
                                  where (now() at time zone n)::time between '09:00' and '23:00' limit 1) where id = current_setting('t.b')::uuid;
select pg_temp.plan(-60, 14);
select is(queue_plan_end_emails(), 1, 'the true day: one is waiting');
select is((select kind || ' ' || (data ->> 'days') || ' ' || salon || ' ' || owner_name || ' ' || email from claim_owner_emails(true) where kind = 'plan_ending'),
          'plan_ending 14 Ends Soon Sara pe-a0@test.local', 'and given to the sender, with the salon and the owner');
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'once');
-- The sender says what became of it. Sent: never again.
create temp table e as select id from owner_emails where kind = 'plan_ending' and sent_at is null and stopped is null;
select is((select count(*) from e), 1::bigint, 'one is on its way');
select owner_email_result((select id from e), 'failed', 'the email service answered 503');
select is((select tries || ' ' || why from owner_emails where id = (select id from e)), '1 the email service answered 503', 'a failed try is counted, with the reason');
select ok((select next_try_at between now() + interval '25 minutes' and now() + interval '35 minutes' from owner_emails where id = (select id from e)), 'the next try is half an hour later');
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'nobody takes it before that');
select is(array[owner_email_wait(1), owner_email_wait(2), owner_email_wait(3), owner_email_wait(9)],
          array['30 minutes', '1 hour', '3 hours', '3 hours']::interval[], 'then 1 hour, then every 3 hours');
create function pg_temp.wait() returns void language sql as $$ update owner_emails set next_try_at = null where id = (select id from e) $$;
-- As the Console shows it.
create temp table look (n int, v jsonb);
grant all on look to authenticated;
create function pg_temp.look(p int) returns void language plpgsql as $$
begin
  perform pg_temp.as_user('c0'); insert into look values (p, admin_owner_emails()); perform pg_temp.as_admin();
end $$;
select pg_temp.as_user('a0');
select throws_ok('select admin_owner_emails()', '42501', 'not_allowed', 'a salon owner cannot read the list');
select pg_temp.as_admin();
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000000183c0');
update owner_emails set sent_at = now() - interval '3 years' where id <> (select id from e) and kind = 'plan_ending' and stopped is null;
select pg_temp.look(1);
select is((select x ->> 'status' from look, jsonb_array_elements(v) x where n = 1 and x ->> 'id' = (select id::text from e)), 'trying', 'the Console: Trying Again');
select ok((select v::text not like '%@test.local%' and v::text like '%Ends Soon%' from look where n = 1), 'with the salon, without the address');
select is((select x ->> 'status' from look, jsonb_array_elements(v) x where n = 1 and x ->> 'reason' = 'changed'), 'not_needed', 'one that was no longer true: Not Needed');
-- The next day: 13 days are left. Same email, the right days, still one.
select pg_temp.plan(-60, 14);
update owner_emails set data = data || '{"days":14}' where id = (select id from e);
update subscriptions set paid_until = paid_until - 1 where business_id = current_setting('t.b')::uuid;
update owner_emails set data = data || jsonb_build_object('until', (select paid_until::text from subscriptions where business_id = current_setting('t.b')::uuid)) where id = (select id from e);
select is(queue_plan_end_emails(), 0, 'a day later no second one is written');
select pg_temp.wait();
select is((select data ->> 'days' from claim_owner_emails(true) where kind = 'plan_ending'), '13', 'it goes out with 13 days');
select owner_email_result((select id from e), 'sent');
select ok((select sent_at is not null and why is null and tries = 2 from owner_emails where id = (select id from e)), 'sent, at the second try');
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'never again');
select owner_email_result((select id from e), 'failed', 'late answer');
select ok((select sent_at is not null and claimed_at is not null from owner_emails where id = (select id from e)), 'a late answer does not put a sent one back');
select pg_temp.look(2);
select is((select x ->> 'status' from look, jsonb_array_elements(v) x where n = 2 and x ->> 'id' = (select id::text from e)), 'sent', 'the Console: Sent');
-- Not clear whether it arrived: again on the same day only (the same number, so the service sends it once), then no more.
update owner_emails set sent_at = null, claimed_at = clock_timestamp() where id = (select id from e);
select owner_email_result((select id from e), 'unclear', 'the email service could not be reached');
select pg_temp.wait();
select is((select count(*) from claim_owner_emails(true)), 1::bigint, 'not clear: again on the same day');
select owner_email_result((select id from e), 'unclear', 'the email service could not be reached');
update owner_emails set next_try_at = null, unclear_on = unclear_on - 1 where id = (select id from e);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'not clear: never on another day');
select pg_temp.look(3);
select is((select (x ->> 'status') || ' ' || (x ->> 'reason') from look, jsonb_array_elements(v) x where n = 3 and x ->> 'id' = (select id::text from e)), 'not_sent unclear', 'the Console: Not Sent, and why');
-- The sender was cut off: after 15 minutes it counts as not clear.
update owner_emails set stopped = null, unclear_on = null, claimed_at = clock_timestamp() - interval '5 minutes' where id = (select id from e);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'on its way for 5 minutes: nobody takes it a second time');
update owner_emails set claimed_at = clock_timestamp() - interval '16 minutes' where id = (select id from e);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'no answer after 15 minutes: it waits for the next try');
select pg_temp.wait();
select is((select count(*) from claim_owner_emails(true)), 1::bigint, 'and is then tried again, as not clear');
select ok((select unclear_on is not null from owner_emails where id = (select id from e)), 'and it is written down');
-- Too late: three days after the step.
select owner_email_result((select id from e), 'failed', 'x');
update owner_emails set unclear_on = null, next_try_at = null where id = (select id from e);
update subscriptions set paid_until = paid_until - 2 where business_id = current_setting('t.b')::uuid;
update owner_emails set data = data || jsonb_build_object('until', (select paid_until::text from subscriptions where business_id = current_setting('t.b')::uuid)) where id = (select id from e);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'three days late: not sent');
select is((select stopped from owner_emails where id = (select id from e)), 'too_late', 'and it says too late');
-- No address: never tried again.
update owner_emails set stopped = null, claimed_at = clock_timestamp() where id = (select id from e);
select owner_email_result((select id from e), 'no_address');
select is((select stopped || ' ' || (claimed_at is not null)::text from owner_emails where id = (select id from e)), 'no_address true', 'no address: put aside');
select throws_ok($$ select owner_email_result(gen_random_uuid(), 'maybe') $$, '22023', 'invalid_result', 'only the four answers');
update owner_emails set sent_at = now() where id = (select id from e);
-- Waiting, then the owner pays: never sent.
select pg_temp.plan(-60, 3);
select queue_plan_end_emails();
select pg_temp.plan(-60, 100);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'paid meanwhile: not sent');
select is((select stopped from owner_emails where data ->> 'step' = '3'), 'changed', 'and it says that something changed');
-- Waiting, then switched off: never sent.
select pg_temp.plan(-60, 3);
update owner_emails set data = data || '{"until":"2020-01-01"}' where data ->> 'step' = '3';
select queue_plan_end_emails();
update platform_settings set plan_emails_on = false where id;
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'switched off meanwhile: not sent');
select ok(not has_function_privilege('authenticated', 'public.owner_email_result(uuid, text, text)', 'execute'), 'nobody but the sender says what became of one');
select ok(not has_function_privilege('authenticated', 'public.plan_end_emails_due(timestamptz, boolean)', 'execute')
          and not has_function_privilege('anon', 'public.queue_plan_end_emails(timestamptz)', 'execute'), 'no login can read the list or start it');
select is((select count(*) from cron.job where jobname = 'plan-end-emails'), 1::bigint, 'looked at once an hour');
-- Every other kind follows the same rule (owner, 2 Jan 2027): "Plan switched on", tried again on another day.
update owner_emails set claimed_at = coalesce(claimed_at, now());
insert into owner_emails (business_id, user_id, kind, data, language) values
  (current_setting('t.b')::uuid, '00000000-0000-0000-0000-0000000183a0', 'plan_activated', '{"until":"2030-01-01"}', 'en');
create temp table k as select id from owner_emails where kind = 'plan_activated';
select is((select count(*) from claim_owner_emails(true)), 1::bigint, 'another kind is taken');
select owner_email_result((select id from k), 'unclear', 'x');
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'not clear: not at once');
update owner_emails set next_try_at = null where id = (select id from k);
select is((select count(*) from claim_owner_emails(true)), 1::bigint, 'again on the same day');
select owner_email_result((select id from k), 'failed', 'x');
update owner_emails set next_try_at = null, unclear_on = unclear_on - 1 where id = (select id from k);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'never on another day');
select is((select stopped from owner_emails where id = (select id from k)), 'unclear', 'and it says why');
-- The daily limit of the email service: not counted as a try, and 3 hours of quiet.
update owner_emails set stopped = null, unclear_on = null, tries = 0, claimed_at = clock_timestamp() where id = (select id from k);
select owner_email_result((select id from k), 'limit', 'the daily limit of the email service is reached');
select ok((select tries = 0 and claimed_at is null and next_try_at > now() + interval '170 minutes' from owner_emails where id = (select id from k)), 'the daily limit: 3 hours of quiet');
-- The sender from before this file says nothing afterwards: its silence is not "not clear".
update owner_emails set next_try_at = null where id = (select id from k);
select is((select count(*) from claim_owner_emails()), 1::bigint, 'the older sender takes it');
update owner_emails set claimed_at = clock_timestamp() - interval '2 hours' where id = (select id from k);
select is((select count(*) from claim_owner_emails(true)), 0::bigint, 'and it is never sent a second time');
select ok(not has_function_privilege('authenticated', 'public.claim_owner_emails(boolean)', 'execute'), 'no login can take the emails');
select * from finish();
rollback;
