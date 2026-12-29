-- Release 7 B-1: Remind Me (migration 20261231000241).
-- 1. The two times and the night. 2. The button. 3. Sending: once, tried again, given up. 4. Moved, cancelled, not confirmed.
-- 5. Groups. 6. Forgetting. 7. Who may.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000001710a0', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'r7b1-171@test.local',
        crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');
create function pg_temp.as_owner() returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001710a0","role":"authenticated"}', true); perform set_config('role', 'authenticated', true); end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$ begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true); end $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
select pg_temp.as_owner();
select pg_temp.put('b', create_business('{"business_name":"Remind Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id');
select pg_temp.as_admin();
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.g('b')::uuid));

-- 1. The two times --------------------------------------------------------------------------------------------------------
create function pg_temp.times(p_local text, p_tz text default 'Asia/Dubai') returns text language sql as $$
  select to_char(day_at at time zone p_tz, 'DD HH24:MI') || ' / ' || to_char(hours_at at time zone p_tz, 'DD HH24:MI')
  from public.booking_reminder_times(p_local::timestamp at time zone p_tz, p_tz) $$;
select is(pg_temp.times('2027-01-14 16:30'), '13 16:30 / 14 14:30', 'one day and 2 hours before');
select is(pg_temp.times('2027-01-14 09:00'), '13 09:00 / 13 21:00', '7:00 in the morning is night: 21:00 the evening before');
select is(pg_temp.times('2027-01-14 10:00'), '13 10:00 / 14 08:00', '8:00 is not');
select is(pg_temp.times('2027-01-14 07:30'), '12 21:00 / 13 21:00', 'both moved, to two evenings');
select is(pg_temp.times('2027-01-14 23:30'), '13 21:00 / 14 21:00', 'a late visit: at 21:00');
select is(pg_temp.times('2027-01-14 00:30'), '12 21:00 / 13 21:00', 'and one after midnight');
select is(pg_temp.times('2027-01-14 23:00'), '13 21:00 / 14 21:00', '21:00 itself may ring');
select is(pg_temp.times('2027-03-28 16:00', 'Europe/Berlin'), '27 16:00 / 28 14:00', 'the clocks change: the same time of day');
select is((select count(*)::int from generate_series(0, 95) n, lateral public.booking_reminder_times(('2027-01-14'::timestamp + n * interval '15 minutes') at time zone 'Asia/Dubai', 'Asia/Dubai') r,
            lateral unnest(array[r.day_at, r.hours_at]) t where (t at time zone 'Asia/Dubai')::time > '21:00' or (t at time zone 'Asia/Dubai')::time < '08:00'), 0, 'never at night, whatever the visit''s time');
select is((select count(*)::int from generate_series(0, 95) n, lateral public.booking_reminder_times(('2027-01-14'::timestamp + n * interval '15 minutes') at time zone 'Asia/Dubai', 'Asia/Dubai') r
            where r.day_at >= r.hours_at), 0, 'and never both together');

-- 2. The button -----------------------------------------------------------------------------------------------------------
-- A salon whose clock says about noon now, so that the test runs the same at any hour.
create function pg_temp.noon() returns text language sql as $$
  select n from unnest(array['Etc/GMT-14','Etc/GMT-12','Etc/GMT-10','Etc/GMT-8','Etc/GMT-6','Etc/GMT-4','Etc/GMT-2','Etc/GMT','Etc/GMT+2','Etc/GMT+4','Etc/GMT+6','Etc/GMT+8','Etc/GMT+10','Etc/GMT+12']) n
  order by abs(extract(epoch from (now() at time zone n)::time - '12:00'::time)) limit 1 $$;
update businesses set timezone = pg_temp.noon() where id = pg_temp.g('b')::uuid;
create function pg_temp.visit(p_key text, p_in interval, p_group uuid default null) returns void language plpgsql as $$ declare v uuid; begin
  perform pg_temp.as_admin();
  insert into appointments (business_id, branch_id, status, source, customer_name, scheduled_at, duration_min, business_date, booking_token, group_id)
  values (pg_temp.g('b')::uuid, pg_temp.g('br')::uuid, 'booked', 'phone', 'Omar Secret', now() + p_in, 30, (now() + p_in)::date, rpad('tok-' || p_key || '-', 24, 'x'), p_group) returning id into v;
  perform pg_temp.put(p_key, v::text); end $$;
create function pg_temp.tok(p_key text) returns text language sql as $$ select rpad('tok-' || p_key || '-', 24, 'x') $$;
create function pg_temp.remind(p_token text, p_device text, p_language text default 'en') returns int language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return jsonb_array_length(public_remind_me(p_token, 'https://fcm.googleapis.com/fcm/send/' || p_device, 'B' || repeat('A', 86), repeat('x', 22), p_language) -> 'times'); end $$;
create function pg_temp.rows(p_key text) returns int language sql security definer as $$ select count(*)::int from booking_push where appointment_id = pg_temp.g(p_key)::uuid $$;
create function pg_temp.age() returns void language sql security definer as $$ update booking_push set created_at = now() - interval '3 days' $$;
select pg_temp.visit('far', interval '3 days'), pg_temp.visit('soon', interval '3 hours'), pg_temp.visit('late', interval '1 hour');
select pg_temp.as_anon();
select is(jsonb_array_length(public_booking(pg_temp.tok('far')) -> 'remind'), 2, 'the page is told both times');
select is(jsonb_array_length(public_booking(pg_temp.tok('soon')) -> 'remind'), 1, 'or the one that is left');
select ok(not (public_booking(pg_temp.tok('late')) ? 'remind'), 'or nothing, when it is too late');
select is(pg_temp.remind(pg_temp.tok('far'), 'phone-a', 'ar'), 2, 'one tap');
select is(pg_temp.remind(pg_temp.tok('far'), 'phone-a', 'ar'), 2, 'a second tap');
select is(pg_temp.rows('far'), 1, 'keeps one row');
select throws_ok($$ select pg_temp.remind(pg_temp.tok('late'), 'phone-a') $$, '22023', 'remind_too_late', 'too late');
select throws_ok($$ select pg_temp.remind(repeat('z', 24), 'phone-a') $$, 'P0002', 'not_found', 'a wrong link');
select throws_ok($$ select public_remind_me(pg_temp.tok('far'), 'https://evil.example.com/' || repeat('a', 30), 'B' || repeat('A', 86), repeat('x', 22), 'en') $$, '22023', 'invalid_token', 'only the browsers'' own push services');
select pg_temp.remind(pg_temp.tok('far'), 'phone-b'), pg_temp.remind(pg_temp.tok('far'), 'phone-c'), pg_temp.remind(pg_temp.tok('far'), 'phone-d');
select is(pg_temp.rows('far'), 3, 'three devices at most');
select pg_temp.as_admin();
select ok(exists (select 1 from booking_push where endpoint like '%phone-d'), 'the newest is one of them');
select pg_temp.as_anon();
select public_remind_off(pg_temp.tok('soon'), 'https://fcm.googleapis.com/fcm/send/phone-d');
select is(pg_temp.rows('far'), 3, 'another booking''s link turns nothing off');
select public_remind_off(pg_temp.tok('far'), 'https://fcm.googleapis.com/fcm/send/phone-d');
select is(pg_temp.rows('far'), 2, 'its own does');

-- 3. Sending --------------------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
delete from booking_push;
create function pg_temp.take() returns text language sql as $$ select coalesce(string_agg(kind || ' ' || language, ',' order by kind), '-') from take_booking_reminders(10) $$;
create function pg_temp.result(p_key text, p_kind text, p_ok boolean, p_detail text default null, p_gone boolean default false) returns void language sql as $$
  select record_booking_reminders((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p_kind, 'start_at', a.scheduled_at, 'ok', p_ok, 'gone', p_gone, 'detail', p_detail))
                                   from booking_push p join appointments a on a.id = p.appointment_id where a.id = pg_temp.g(p_key)::uuid)) $$;
create function pg_temp.free() returns void language sql as $$ update booking_push set next_try_at = now() where next_try_at is not null $$;
create function pg_temp.wants(p_key text, p_in interval) returns void language plpgsql as $$ begin
  perform pg_temp.visit(p_key, p_in); perform pg_temp.remind(pg_temp.tok(p_key), 'dev-' || p_key, 'es'); perform pg_temp.as_admin(); perform pg_temp.age(); end $$;
select pg_temp.wants('one', interval '1 day 1 minute');
select is(pg_temp.take(), '-', 'a minute too early: nothing');
update appointments set scheduled_at = now() + interval '1 day' where id = pg_temp.g('one')::uuid;
create temp table t1 as select * from take_booking_reminders(10);
select is((select kind || ' ' || language || ' ' || token || ' ' || timezone from t1), 'day es ' || pg_temp.tok('one') || ' ' || pg_temp.noon(), 'one day before, in the customer''s language, with the private link');
select ok((select ttl from t1) between 300 and 43200, 'a phone that is off gets it before 21:00 or not at all');
select ok((select t1::text from t1) not like '%Omar%', 'no name of the customer');
select is((select salon from t1), 'Remind Salon', 'the salon''s name, for the title (file 245)');
select is(pg_temp.take(), '-', 'an overlapping run gets nothing');
select pg_temp.result('one', 'day', true); select pg_temp.free();
select is(pg_temp.take(), '-', 'sent: never again');
update appointments set scheduled_at = now() + interval '2 hours' where id = pg_temp.g('one')::uuid;
select is(pg_temp.take(), 'hours es', 'and 2 hours before');
delete from health_log;
select pg_temp.result('one', 'hours', false, 'failed https://fcm.googleapis.com/fcm/send/secret');
select is((select next_try_at from booking_push where appointment_id = pg_temp.g('one')::uuid), now() + interval '45 seconds', 'no answer: tried again in a minute');
select pg_temp.free(); select pg_temp.take(); select pg_temp.result('one', 'hours', false, 'x'); select pg_temp.free(); select pg_temp.take(); select pg_temp.result('one', 'hours', false, 'x'); select pg_temp.free();
select is(pg_temp.take(), 'hours es', 'the fourth try');
select pg_temp.result('one', 'hours', false, 'failed https://fcm.googleapis.com/fcm/send/secret'); select pg_temp.free();
select is(pg_temp.take(), '-', 'is the last');
select is((select detail from health_log where kind = 'push'), '1 not sent (booking reminder): failed address', 'System Health is told, without the address');
select pg_temp.wants('gone', interval '1 day'); select pg_temp.take(); select pg_temp.result('gone', 'day', false, 'HTTP 410', true);
select is(pg_temp.rows('gone'), 0, 'a device that is gone is forgotten');
select pg_temp.wants('old', interval '22 hours 30 minutes');
select is(pg_temp.take(), '-', 'more than an hour late: not sent');
select pg_temp.visit('fresh', interval '23 hours 50 minutes'); select pg_temp.remind(pg_temp.tok('fresh'), 'dev-fresh'); select pg_temp.as_admin();
select is(pg_temp.take(), '-', 'a time that had passed before the tap: not sent');
select pg_temp.wants('dead', interval '1 day'); select pg_temp.take();
update booking_push set next_try_at = now() - interval '1 second' where appointment_id = pg_temp.g('dead')::uuid;
select isnt(pg_temp.take(), '-', 'a run that died: taken again after its 2 minutes');
delete from booking_push;
select pg_temp.wants('night', interval '1 day');
select is((select count(*)::int from booking_reminders_due()), 1, 'due at noon');

-- 4. Moved, cancelled, not confirmed ---------------------------------------------------------------------------------------
select pg_temp.take(); select pg_temp.result('night', 'day', true);
update appointments set scheduled_at = scheduled_at + interval '1 day' where id = pg_temp.g('night')::uuid;
select is(pg_temp.take(), '-', 'moved a day later: not yet');
update appointments set scheduled_at = now() + interval '1 day' - interval '1 minute' where id = pg_temp.g('night')::uuid;
select is(pg_temp.take(), 'day es', 'its new time is reminded of again');
delete from booking_push;
select pg_temp.wants('off', interval '1 day');
update appointments set status = 'cancelled' where id = pg_temp.g('off')::uuid;
select is(pg_temp.take(), '-', 'cancelled: never');
select pg_temp.as_anon();
select ok(not (public_booking(pg_temp.tok('off')) ? 'remind'), 'and no button');
select pg_temp.as_admin();
select pg_temp.wants('ask', interval '1 day');
update appointments set approval = 'waiting', approval_until = now() + interval '1 hour' where id = pg_temp.g('ask')::uuid;
select is(pg_temp.take(), '-', 'not confirmed by the salon yet: not sent');
select throws_ok($$ select pg_temp.remind(pg_temp.tok('ask'), 'phone-z') $$, '22023', 'remind_too_late', 'nor offered');
select pg_temp.as_admin();
delete from booking_push;

-- 5. A group -----------------------------------------------------------------------------------------------------------------
with x as (insert into booking_groups (business_id, branch_id, token, how) values (pg_temp.g('b')::uuid, pg_temp.g('br')::uuid, rpad('group-', 24, 'g'), 'after') returning id)
select pg_temp.put('grp', x.id::text) from x;
select pg_temp.visit('g1', interval '1 day', pg_temp.g('grp')::uuid), pg_temp.visit('g2', interval '1 day 30 minutes', pg_temp.g('grp')::uuid);
select pg_temp.as_anon();
select ok(jsonb_array_length(public_group(rpad('group-', 24, 'g')) -> 'remind') >= 1, 'the group''s page is told its times');
select is(pg_temp.remind(rpad('group-', 24, 'g'), 'phone-g') >= 1, true, 'one tap for the whole group');
select pg_temp.as_admin(); select pg_temp.age();
select is((select count(*) || ' ' || min(token) from take_booking_reminders(10)), '1 ' || rpad('group-', 24, 'g'), 'one reminder, for the first guest''s time, with the group''s link');

-- 6. Forgetting --------------------------------------------------------------------------------------------------------------
delete from booking_push;
select pg_temp.wants('past', interval '1 day'); select pg_temp.wants('keep', interval '1 day');
update appointments set scheduled_at = now() - interval '25 hours', status = 'completed' where id = pg_temp.g('past')::uuid;
select is(end_booking_push(), 1, 'one day after the visit the device is forgotten');
select is(pg_temp.rows('keep'), 1, 'not before');
select ok(exists (select 1 from cron.job where jobname = 'booking-push-end'), 'every hour');
with c as (insert into customers (business_id, name, phone) values (pg_temp.g('b')::uuid, 'Omar Secret', '+971501710001') returning id) select pg_temp.put('cust', c.id::text) from c;
update appointments set customer_id = pg_temp.g('cust')::uuid where id = pg_temp.g('keep')::uuid;
select pg_temp.as_owner();
select delete_customer(pg_temp.g('br')::uuid, pg_temp.g('cust')::uuid, 'Asked for it');
select pg_temp.as_admin();
select is(pg_temp.rows('keep'), 0, 'a deleted customer''s devices go at once');

-- 7. Who may -----------------------------------------------------------------------------------------------------------------
select pg_temp.as_owner();
select throws_ok($$ select count(*) from booking_push $$, '42501', null, 'the salon cannot read the devices');
select throws_ok($$ select * from take_booking_reminders(1) $$, '42501', null, 'nor take reminders');
select throws_ok($$ select record_booking_reminders('[]') $$, '42501', null, 'nor write a result');
select pg_temp.as_anon();
select throws_ok($$ select count(*) from booking_push $$, '42501', null, 'nor can a visitor');
select throws_ok($$ select * from booking_reminders_due() $$, '42501', null, 'or see what is due');

select * from finish();
rollback;
