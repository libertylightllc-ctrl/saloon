-- The email before a plan ends (migration 256; owner, 1 and 2 Jan 2027): switched off by the file; 14 and 3 days before the
-- last day, from 9 in the salon's time, free time and paid plans; once per step; the later last day counts; none for a
-- salon that paid for the time after, is closed, a demo, free for good or in the days after a disputed payment; one that is
-- no longer true is put aside when plan-alert takes the emails; only an active owner with a confirmed address.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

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
  select string_agg(kind || ' ' || days, ',') from plan_end_emails_due(pg_temp.at(d, t)) where business_id = current_setting('t.b')::uuid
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
select is(pg_temp.due(13), null, 'none in between');
select is(pg_temp.due(3), 'free_ending 3', 'free time: 3 days before');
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
select is((select count(*) from claim_owner_emails() where kind in ('free_ending', 'plan_ending')), 0::bigint, 'no longer true: not given to the sender');
select is((select data ->> 'not_sent' from owner_emails where kind = 'plan_ending'), 'true', 'it is put aside, and says so');
-- A true one: 14 days before, now. (A time zone where it is after 9 in the morning, whenever this runs.)
update businesses set timezone = (select n from unnest(array['Asia/Dubai', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland', 'America/Los_Angeles']) n
                                  where (now() at time zone n)::time between '09:00' and '23:30' limit 1) where id = current_setting('t.b')::uuid;
select pg_temp.plan(-60, 14);
select is(queue_plan_end_emails(), 1, 'the true day: one is waiting');
select is((select kind || ' ' || (data ->> 'days') || ' ' || salon || ' ' || owner_name || ' ' || email from claim_owner_emails() where kind = 'plan_ending'),
          'plan_ending 14 Ends Soon Sara pe-a0@test.local', 'and given to the sender, with the salon and the owner');
select is((select count(*) from claim_owner_emails()), 0::bigint, 'once');
-- Waiting, then the owner pays: never sent.
select pg_temp.plan(-60, 3);
select queue_plan_end_emails();
select pg_temp.plan(-60, 100);
select is((select count(*) from claim_owner_emails()), 0::bigint, 'paid meanwhile: not sent');
-- Waiting, then switched off: never sent.
select pg_temp.plan(-60, 3);
update owner_emails set data = data || '{"until":"2020-01-01"}' where data ->> 'days' = '3';
select queue_plan_end_emails();
update platform_settings set plan_emails_on = false where id;
select is((select count(*) from claim_owner_emails()), 0::bigint, 'switched off meanwhile: not sent');
select ok(not has_function_privilege('authenticated', 'public.plan_end_emails_due(timestamptz)', 'execute')
          and not has_function_privilege('anon', 'public.queue_plan_end_emails(timestamptz)', 'execute'), 'no login can read the list or start it');
select is((select count(*) from cron.job where jobname = 'plan-end-emails'), 1::bigint, 'looked at once an hour');
select * from finish();
rollback;
