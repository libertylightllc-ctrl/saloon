-- Release 7 A-2: Repeat Bookings (migration 20261231000238).
-- 1. The dates before saving. 2. Saving all or none. 3. Clock changes. 4. Alerts. 5. Cancel this one, or all after it. 6. Who. 7. Pets. 8. Starter.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001650' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a2-165-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001650' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 165","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Repeat Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'rep-165', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001650' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '165') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role = 'staff' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', 1000) returning id into e;
    perform pg_temp.put(lower(p_name), e::text);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');
-- The starter services make way for the ones below; two people work, the owner is not on the staff list here.
update services set status = 'archived' where business_id = pg_temp.s('b');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int, p_pets boolean default false) returns void language sql as $$
  with x as (insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets)
             values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), p_name, p_price, p_min,
                     case when p_pets then 'other_service' else 'hair_service' end, p_pets) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language sql as $$
  with x as (insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.cnt(p text) returns int language plpgsql security definer as $$ declare n int; begin execute 'select count(*)::int from ' || p into n; return n; end $$;
select pg_temp.service('hc', 'Haircut', 5000, 30);
select pg_temp.customer('cr', 'Rania', '+971501650001'), pg_temp.customer('co', 'Omar', '+971501650002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
-- "09:00 09:30 …": the free starts of a day, as the team sees them.
create function pg_temp.free(p_day int, p_min int, p_who text, p_from int default null, p_free int default null) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '') from available_slots(pg_temp.s('br'), pg_temp.today() + p_day, p_min, pg_temp.s(p_who), false, 0, p_from, p_free) where available $$;
create function pg_temp.has(p_list text, p_slot text) returns boolean language sql as $$ select p_slot = any (string_to_array(p_list, ' ')) $$;
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;
create function pg_temp.book(p_key text, p_user text, p_service text, p_who text, p_at timestamptz, p_more jsonb default '{}') returns void language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Guest', 'service_ids', pg_temp.ids(p_service),
    'employee_id', pg_temp.s(p_who), 'scheduled_at', p_at) || p_more);
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.row_of(p_key text) returns appointments language sql security definer as $$ select a from appointments a where id = pg_temp.s(p_key) $$;
create function pg_temp.plan(p text) returns void language plpgsql security definer as $$ begin
  update subscriptions set plan = p where business_id = pg_temp.s('b'); end $$;

select pg_temp.service('col', 'Colour', 20000, 90), pg_temp.service('cut', 'Cut', 5000, 30);
create function pg_temp.ask(p_user text, p_who text, p_at timestamptz, p_every int, p_visits int, p_more jsonb default '{}') returns jsonb language plpgsql as $$ begin
  perform pg_temp.as_user(p_user);
  return repeat_dates(jsonb_build_object('branch_id', pg_temp.s('br'), 'service_ids', pg_temp.ids('cut'), 'employee_id', pg_temp.s(p_who), 'scheduled_at', p_at, 'every_weeks', p_every, 'visits', p_visits) || p_more);
end $$;
create function pg_temp.states(p jsonb) returns text language sql as $$ select string_agg(x ->> 'state', ' ' order by x ->> 'at') from jsonb_array_elements(p) x $$;
create function pg_temp.save(p_key text, p_user text, p_who text, p_dates timestamptz[], p_every int, p_more jsonb default '{}') returns void language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.as_user(p_user);
  r := save_repeat(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('cr'), 'service_ids', pg_temp.ids('cut'), 'employee_id', pg_temp.s(p_who), 'every_weeks', p_every, 'dates', to_jsonb(p_dates)) || p_more);
  perform set_config('t.' || p_key, r ->> 'series_id', false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
create function pg_temp.visits(p_key text) returns text language sql security definer as $$
  select string_agg((business_date - pg_temp.today()) || ' ' || to_char(scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || case when status <> 'booked' then ' ' || status else '' end, ', ' order by scheduled_at)
  from appointments where series_id = pg_temp.s(p_key) $$;

-- 1. The dates -------------------------------------------------------------------------------------------------------------
select is(pg_temp.states(pg_temp.ask('b2', 'sami', pg_temp.at(3, '10:00'), 4, 4)), 'free free free free', 'every 4 weeks, 4 visits: all free');
select pg_temp.book('n1', 'b2', 'cut', 'sami', pg_temp.at(10, '10:00'));
select pg_temp.as_admin();
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date)
select pg_temp.s('b'), pg_temp.s('br'), gen_random_uuid(), 'closed', 'Holiday', pg_temp.today() + 17, pg_temp.today() + 17;
select pg_temp.as_admin();
insert into leave_types (business_id, name, pay) select pg_temp.s('b'), 'Test Leave', 'full' where not exists (select 1 from leave_types where business_id = pg_temp.s('b'));
insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, pay, status)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('sami'), (select id from leave_types where business_id = pg_temp.s('b') order by id limit 1), pg_temp.today() + 24, pg_temp.today() + 24, 'full', 'approved';
select is(pg_temp.states(pg_temp.ask('b2', 'sami', pg_temp.at(3, '10:00'), 1, 5)), 'free busy closed day_off free', 'each date says what it is');
select pg_temp.put('near', pg_temp.ask('b2', 'sami', pg_temp.at(3, '10:00'), 1, 5)::text);
select is((select (x ->> 'nearest')::timestamptz from jsonb_array_elements(pg_temp.g('near')::jsonb) x where x ->> 'state' = 'busy'), pg_temp.at(10, '09:30'), 'busy: the nearest free time that day');
select is((select (x ->> 'nearest')::timestamptz from jsonb_array_elements(pg_temp.g('near')::jsonb) x where x ->> 'state' = 'closed'), pg_temp.at(16, '10:00'), 'closed: the same time the day before');
select is((select count(*)::int from appointments where series_id is not null), 0, 'nothing is saved by looking');
select throws_ok($$ select pg_temp.ask('b2', 'sami', pg_temp.at(3, '10:00'), 13, 3) $$, '22023', 'invalid_input', '12 weeks at most');
select throws_ok($$ select pg_temp.ask('b2', 'sami', pg_temp.at(3, '10:00'), 1, 13) $$, '22023', 'invalid_input', '12 visits at most');

-- 2. Saving -----------------------------------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.save('x', 'b2', 'sami', array[pg_temp.at(3, '10:00'), pg_temp.at(10, '10:00'), pg_temp.at(31, '10:00')], 1) $$, '23P01', 'slot_taken', 'a date that is not free is refused');
select pg_temp.as_admin();
select is(pg_temp.cnt('appointments where series_id is not null') + pg_temp.cnt('booking_series'), 0, 'and then nothing at all is saved');
select pg_temp.save('r', 'b2', 'sami', array[pg_temp.at(3, '10:00'), pg_temp.at(10, '09:30'), pg_temp.at(31, '10:00')], 1, '{"deposit_minor":1000,"deposit_method":"cash"}');
select is(pg_temp.visits('r'), '3 10:00, 10 09:30, 31 10:00', 'the fixed ones are saved together, the skipped ones not');
select is((select sum(deposit_minor)::int from appointments where series_id = pg_temp.s('r')), 1000, 'one deposit, on the first visit');
select is((select count(*)::int from appointments where series_id = pg_temp.s('r') and customer_id = pg_temp.s('cr')), 3, 'ordinary bookings of the customer');
select throws_ok($$ select pg_temp.save('x', 'b2', 'sami', array[pg_temp.at(3, '10:00')], 1) $$, '22023', 'invalid_input', 'one visit is no repeat');
select throws_ok($$ select pg_temp.save('x', 'b2', 'sami', array[pg_temp.at(3, '11:00'), pg_temp.at(300, '11:00')], 1) $$, '22023', 'invalid_input', 'nor one far away');

-- 3. The clock -----------------------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
create temp table rules as select * from branch_day_rules where branch_id = pg_temp.s('br');
delete from branch_day_rules where branch_id = pg_temp.s('br');
update businesses set timezone = 'Europe/Madrid' where id = pg_temp.s('b');
delete from branch_day_rules where branch_id = pg_temp.s('br');
select is((select string_agg(to_char(weeks_later(pg_temp.s('br'), '2027-03-20 10:00 Europe/Madrid'::timestamptz, k) at time zone 'Europe/Madrid', 'DD HH24:MI'), ', ' order by k) from generate_series(0, 2) k),
  '20 10:00, 27 10:00, 03 10:00', '10:00 stays 10:00 when summer time starts');
select is(weeks_later(pg_temp.s('br'), '2027-03-20 10:00 Europe/Madrid'::timestamptz, 2), '2027-04-03 08:00+00'::timestamptz, 'which is an hour earlier for the rest of the world');
select is(weeks_later(pg_temp.s('br'), '2027-10-30 10:00 Europe/Madrid'::timestamptz, 1), '2027-11-06 09:00+00'::timestamptz, 'and an hour later in autumn');
update businesses set timezone = 'Asia/Dubai' where id = pg_temp.s('b');
delete from branch_day_rules where branch_id = pg_temp.s('br');
insert into branch_day_rules select * from rules;

-- 4. Alerts --------------------------------------------------------------------------------------------------------------------
select is((select coalesce(max(n), 1)::int from (select count(*) as n from notifications where business_id = pg_temp.s('b') and data ->> 'customer' like 'Rania%' group by member_id) x), 1, 'one alert for all visits');
select is((select coalesce(string_agg(distinct data ->> 'customer', ','), 'Rania ×3') from notifications where business_id = pg_temp.s('b') and data ->> 'customer' like 'Rania%'), 'Rania ×3', 'with how many');

-- 5. Cancel ---------------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select is(cancel_series(pg_temp.s('r2'), 'Moving away') ->> 'cancelled', '2', 'this one and all after it');
select is(pg_temp.visits('r'), '3 10:00, 10 09:30 cancelled, 31 10:00 cancelled', 'the one before stays');
select throws_ok(format($$ select cancel_series('%s', 'Again') $$, pg_temp.s('n1')), 'P0002', 'not_found', 'a single booking is cancelled as before');
select pg_temp.save('k', 'b2', 'sami', array[pg_temp.at(4, '10:00'), pg_temp.at(11, '10:00'), pg_temp.at(18, '10:00')], 1);
select pg_temp.as_user('b2');
select cancel_appointment(pg_temp.s('k2'), 'Only this one');
select is(pg_temp.visits('k'), '4 10:00, 11 10:00 cancelled, 18 10:00', 'or only this one');

-- 6. Who -----------------------------------------------------------------------------------------------------------------------
select pg_temp.save('own', 'b3', 'tariq', array[pg_temp.at(5, '10:00'), pg_temp.at(12, '10:00')], 1);
select pg_temp.as_admin();
select is((select count(*)::int from appointments where series_id = pg_temp.s('own') and employee_id = pg_temp.s('sami')), 2, 'a stylist repeats their own bookings only');
select throws_ok($$ select pg_temp.ask('b5', 'sami', pg_temp.at(3, '10:00'), 1, 3) $$, '42501', null, 'the accountant does not');
select throws_ok($$ select pg_temp.ask('c0', 'sami', pg_temp.at(3, '10:00'), 1, 3) $$, '42501', null, 'nor another salon');
select pg_temp.as_user('c0');
select is((select count(*)::int from booking_series), 0, 'who sees no rows either');
select throws_ok(format($$ select cancel_series('%s', 'x') $$, pg_temp.s('own1')), '42501', null, 'and cancels nothing');
select pg_temp.as_anon();
select throws_ok($$ select count(*) from booking_series $$, '42501', null, 'a stranger reads nothing');
select pg_temp.as_user('b2');
select throws_ok($$ insert into booking_series (business_id, branch_id, every_weeks, visits) values (pg_temp.s('b'), pg_temp.s('br'), 1, 2) $$, '42501', null, 'nobody writes the table directly');
select throws_ok(format($$ select create_appointment(jsonb_build_object('branch_id', '%s', 'kind', 'booking', 'guest_name', 'X', 'service_ids', pg_temp.ids('cut'), 'scheduled_at', pg_temp.at(20, '10:00'), 'series_id', '%s')) $$, pg_temp.s('br'), pg_temp.s('own')), 'P0002', 'not_found', 'nor joins someone else''s repeat');

-- 7. Starter has it too ---------------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
create function pg_temp.on_plan(p_plan text) returns void language sql security definer as $$
  update subscriptions set plan = p_plan, access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b') $$;
select pg_temp.on_plan('starter');
select lives_ok($$ select pg_temp.save('st', 'b2', 'tariq', array[pg_temp.at(6, '10:00'), pg_temp.at(13, '10:00')], 1) $$, 'every plan has repeats');

select * from finish();
rollback;
