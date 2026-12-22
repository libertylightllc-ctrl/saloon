-- Special Hours (owner's brief and answers of 22 Dec 2026; migrations 184 to 186). When a business day ends and each
-- branch's time zone, clock changes around the world, Special Hours and breaks in the booking times, who may set them,
-- bookings that no longer fit, leave days, closing alerts and the booking page.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001310' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'special-hours-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b0', 'c1', 'd1', 'e1', 'f1']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001310' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- The owner (a0), manager (d1), front desk (c1), stylist Sami (e1, works Monday to Friday 10:00 to 18:00), accountant
-- (f1), Karim with no roster; another salon (b0).
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Night Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select pg_temp.as_user('b0');
select set_config('t.b2', (create_business('{"business_name":"Other Salon","owner_name":"Other","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select pg_temp.as_admin();
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_config('t.br2', (select id::text from branches where business_id = current_setting('t.b2')::uuid), false);
select set_config('t.svc', (select id::text from services where business_id = current_setting('t.b')::uuid
                            and status = 'active' order by price_minor desc limit 1), false);
update services set duration_min = 30, buffer_min = 0, requires_room = false where id = current_setting('t.svc')::uuid;
update businesses set timezone = 'Asia/Dubai' where id = current_setting('t.b')::uuid;
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'night-salon-131',
  settings = settings || '{"online_booking":true}' where id = current_setting('t.br')::uuid;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001310' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'onethreeone') returning id into v;
  if p_role <> 'accountant' then
    insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
    insert into employees (business_id, branch_id, member_id, full_name, role_title, started_on)
    values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, v, p_name,
            case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end, '2026-01-01')
    returning id into v;
    perform set_config('t.e' || p_user, v::text, false);
  end if;
end $$;
select pg_temp.member('d1', 'manager', 'Mona'), pg_temp.member('c1', 'cashier', 'Dina'),
       pg_temp.member('e1', 'staff', 'Sami'), pg_temp.member('f1', 'accountant', 'Books');
with e as (insert into employees (business_id, branch_id, full_name, role_title, started_on)
           values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, 'Karim', 'staff', '2026-01-01') returning id)
select set_config('t.ek', id::text, false) from e;
insert into rosters (employee_id, business_id, weekday, start_time, end_time)
select current_setting('t.ee1')::uuid, current_setting('t.b')::uuid, d, '10:00', '18:00' from generate_series(1, 5) d;
create function pg_temp.br() returns uuid language sql as $$ select current_setting('t.br')::uuid $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;
-- The weekday (0 = Sunday) of the first full week, Monday to Sunday, from p_after days ahead.
create function pg_temp.next(p_dow int, p_after int default 30) returns date language sql as $$
  select date_trunc('week', pg_temp.today() + p_after + 6)::date + (p_dow + 6) % 7 $$;
create function pg_temp.slots(p_date date, p_emp uuid default null) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '-') from public.book_slots(pg_temp.br(), p_date, 30, p_emp) where available $$;

-- ── Nothing set: calendar days, as before ───────────────────────────────────────────────────────────────────────
select is(business_day(pg_temp.br(), '2027-02-10 00:30+04'), '2027-02-10', 'nothing set: a day starts at midnight');
select is(business_day(pg_temp.br(), '2027-02-09 23:59+04'), '2027-02-09', 'and runs until midnight');
select is(branch_today(pg_temp.br()), pg_temp.today(), 'today is the calendar day');
select is(branch_day_end(pg_temp.br(), '2027-02-10 12:00+04'), '2027-02-11 00:00+04'::timestamptz, 'it ends at midnight');
select is(branch_tz(pg_temp.br()), 'Asia/Dubai', 'the salon''s time zone');
select is(array_length(string_to_array(pg_temp.slots(pg_temp.next(1), current_setting('t.ek')::uuid), ' '), 1), 48,
  'no roster and nothing set: every half hour, as before');
select is(pg_temp.slots(pg_temp.next(1), current_setting('t.ee1')::uuid),
  '10:00 10:30 11:00 11:30 12:00 12:30 13:00 13:30 14:00 14:30 15:00 15:30 16:00 16:30 17:00 17:30', 'a roster, as before');
select is(pg_temp.slots(pg_temp.next(6), current_setting('t.ee1')::uuid), '-', 'and nothing on the Day Off');

-- ── A day that ends at 4 AM ─────────────────────────────────────────────────────────────────────────────────────
insert into branch_day_rules (branch_id, from_date, business_id, day_end_min)
values (pg_temp.br(), '2027-02-05', current_setting('t.b')::uuid, 240);
select is(business_day(pg_temp.br(), '2027-02-10 01:30+04'), '2027-02-09', '1:30 AM belongs to the night before');
select is(business_day(pg_temp.br(), '2027-02-10 03:59+04'), '2027-02-09', 'until 4 AM');
select is(business_day(pg_temp.br(), '2027-02-10 04:00+04'), '2027-02-10', 'and the new day starts at 4 AM');
select is(business_day(pg_temp.br(), '2027-02-05 01:00+04'), '2027-02-05', 'the day before the rule still ended at midnight');
select is(business_day(pg_temp.br(), '2027-03-01 01:30+04'), '2027-02-28', 'the last night of a month stays in its month');
select is(salon_month(current_setting('t.b')::uuid, '2027-03-01 01:30+04'), '2027-02', 'and the month is not over yet');
select is(salon_month(current_setting('t.b')::uuid, '2027-03-01 04:00+04'), '2027-03', 'it is at 4 AM');
select is(day_minute(pg_temp.br(), '2027-02-10 01:30+04'), 1530, '1:30 AM is minute 1530 of its day');
select is(branch_day_end(pg_temp.br(), '2027-02-10 01:30+04'), '2027-02-10 04:00+04'::timestamptz, 'that day ends at 4 AM');
delete from branch_day_rules where branch_id = pg_temp.br();

-- ── Around the world: every day of 2027 starts once, one after another, also when the clocks change ─────────────
create function pg_temp.year_ok(p_zone text, p_end int) returns text language plpgsql as $$
declare d date; s timestamptz; prev timestamptz; n int := 0; short int := 0; long int := 0;
begin
  delete from branch_day_rules where branch_id = pg_temp.br();
  insert into branch_day_rules (branch_id, from_date, business_id, timezone, day_end_min)
  values (pg_temp.br(), '2026-12-30', current_setting('t.b')::uuid, p_zone, p_end);
  for d in select generate_series('2027-01-01'::date, '2028-01-01', '1 day')::date loop
    s := day_starts_at(pg_temp.br(), d);
    if business_day(pg_temp.br(), s) <> d or business_day(pg_temp.br(), s - interval '1 second') <> d - 1 then
      return 'wrong on ' || d;
    end if;
    if prev is not null then
      n := n + 1;
      if s - prev = interval '23 hours' then short := short + 1;
      elsif s - prev = interval '25 hours' then long := long + 1;
      elsif s - prev <> interval '24 hours' then return 'odd length before ' || d; end if;
    end if;
    prev := s;
  end loop;
  return n || ' days, ' || short || ' short, ' || long || ' long';
end $$;
select is(pg_temp.year_ok(z, e), 365 || ' days, ' || c || ' short, ' || c || ' long', z || ', day ends at minute ' || e)
from (values ('Asia/Dubai', 0, 0), ('Asia/Riyadh', 240, 0), ('Asia/Kolkata', 240, 0), ('Europe/London', 240, 1),
             ('Europe/Madrid', 0, 1), ('Europe/Madrid', 150, 1), ('America/New_York', 240, 1), ('America/New_York', 120, 1),
             ('America/Sao_Paulo', 0, 0), ('Asia/Jakarta', 360, 0), ('Australia/Sydney', 240, 1),
             ('Africa/Casablanca', 240, 1)) v(z, e, c);

-- The night the clocks go forward in Madrid (28 Mar 2027): 2:30 does not exist and is not offered.
delete from branch_day_rules where branch_id = pg_temp.br();
insert into branch_day_rules (branch_id, from_date, business_id, timezone, day_end_min)
values (pg_temp.br(), '2026-12-30', current_setting('t.b')::uuid, 'Europe/Madrid', 240);
select is(pg_temp.slots('2027-03-27', current_setting('t.ek')::uuid) like '%00:00 00:30 01:00 01:30 03:00 03:30', true,
  'no times that do not exist when the clocks go forward');
select is((select count(*) from book_slots(pg_temp.br(), '2027-03-27', 30, current_setting('t.ek')::uuid)),
          (select count(distinct starts_at) from book_slots(pg_temp.br(), '2027-03-27', 30, current_setting('t.ek')::uuid)),
  'and no moment twice');
delete from branch_day_rules where branch_id = pg_temp.br();

-- ── Who may set the day, and how ────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('d1');
select throws_ok(format('select set_branch_day(%L, 240, null)', pg_temp.br()), '42501', 'not_allowed', 'not a manager');
select pg_temp.as_user('b0');
select throws_ok(format('select set_branch_day(%L, 240, null)', pg_temp.br()), '42501', 'not_allowed', 'not another salon');
select throws_ok(format('select branch_days(%L)', pg_temp.br()), '42501', 'not_allowed', 'who cannot read it either');
select pg_temp.as_user('a0');
select throws_ok(format('select set_branch_day(%L, 420, null)', pg_temp.br()), '22023', 'invalid_day_end', '6 AM at the latest');
select throws_ok(format('select set_branch_day(%L, 0, %L)', pg_temp.br(), 'Mars/Base'), '22023', 'invalid_timezone', 'a real time zone');
select throws_ok(format('select set_branch_day(%L, 0, null)', pg_temp.br()), '22023', 'nothing_changed', 'nothing to change');
select lives_ok(format('select set_branch_day(%L, 0, %L)', pg_temp.br(), 'Asia/Karachi'), 'another time zone, from tomorrow');
select isnt(branch_days(pg_temp.br()) -> 'next', 'null'::jsonb, 'it is waiting');
select lives_ok(format('select set_branch_day(%L, 0, null)', pg_temp.br()), 'the owner changes their mind the same day');
select is(branch_days(pg_temp.br()) -> 'next', 'null'::jsonb, 'and nothing starts tomorrow');
select lives_ok(format('select set_branch_day(%L, 240, null)', pg_temp.br()), 'the owner sets 4 AM');
select is(branch_days(pg_temp.br()) ->> 'today', pg_temp.today()::text, 'today does not move');
select is((branch_days(pg_temp.br()) ->> 'day_end_min')::int, 240, 'from today');
select lives_ok(format('select set_branch_day(%L, 240, %L)', pg_temp.br(), 'Asia/Karachi'), 'a time zone of its own');
select is(branch_days(pg_temp.br()) ->> 'timezone', 'Asia/Dubai', 'not today');
select is(branch_days(pg_temp.br()) #>> '{next,timezone}', 'Asia/Karachi', 'from the next day');
select is(jsonb_array_length(branch_days(pg_temp.br()) -> 'days'), 43, 'the app gets when each day starts');
select throws_ok(format('insert into branch_day_rules (branch_id, from_date, business_id) values (%L, %L, %L)',
  pg_temp.br(), '2027-01-01', current_setting('t.b')), '42501', null, 'nobody writes the table directly');
select pg_temp.as_admin();
delete from branch_day_rules where branch_id = pg_temp.br();

-- A night that relies on the branch's day end stays whole when the branch goes back to midnight.
insert into branch_day_rules (branch_id, from_date, business_id, day_end_min) values (pg_temp.br(), pg_temp.today() - 5, current_setting('t.b')::uuid, 240);
select pg_temp.as_user('a0');
select set_config('t.g0', save_special_hours(jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br()), 'kind', 'open',
  'from', pg_temp.next(1), 'hours', '[[1200,1560]]'::jsonb)) ->> 'group_id', false);
select lives_ok(format('select set_branch_day(%L, 0, null)', pg_temp.br()), 'the owner goes back to midnight');
select pg_temp.as_admin();
select is(day_end_on(pg_temp.br(), pg_temp.next(1)), 240, 'the night that needs 4 AM keeps it');
select is(day_end_on(pg_temp.br(), pg_temp.next(2)), 0, 'the next one ends at midnight');
select is(hours_json(open_hours(pg_temp.br(), pg_temp.next(1))), '[[1200, 1560]]'::jsonb, 'so its hours are whole');
delete from special_hours where group_id = current_setting('t.g0')::uuid;
delete from branch_day_rules where branch_id = pg_temp.br();

-- ── Special Hours: 8 PM to 2 AM for a month ─────────────────────────────────────────────────────────────────────
create function pg_temp.save(p jsonb) returns uuid language sql as $$
  select (public.save_special_hours(jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br())) || p) ->> 'group_id')::uuid $$;
select pg_temp.as_user('c1');
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'closed', 'from', pg_temp.next(1))),
  '42501', 'not_allowed', 'the front desk cannot add Special Hours');
select pg_temp.as_user('d1');
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'closed', 'from', pg_temp.today() - 1)),
  '22023', 'date_past', 'not for a day that is over');
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'closed', 'from', pg_temp.next(1), 'names', '{"xx":"No"}'::jsonb)),
  '22023', 'invalid_input', 'names only in the app''s languages');
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'open', 'from', pg_temp.next(1), 'hours', '[[1200,1100]]'::jsonb)),
  '22023', 'invalid_hours', 'the end comes after the start');
select throws_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'open', 'from', pg_temp.next(1), 'hours', '[[1200,1560]]'::jsonb)),
  '22023', 'day_end_too_early', 'open until 2 AM needs a day that ends later');
select set_config('t.g', pg_temp.save(jsonb_build_object('kind', 'open', 'name', 'Ramadan Hours', 'holiday', 'ramadan',
  'from', pg_temp.next(1), 'to', pg_temp.next(1) + 29, 'hours', '[[1200,1560]]'::jsonb, 'friday_hours', '[[1260,1560]]'::jsonb,
  'day_end_min', 240, 'estimated', true,
  'staff', jsonb_build_array(jsonb_build_object('employee_id', current_setting('t.ek'), 'hours', '[[1200,1320]]'::jsonb))))::text, false);
select pg_temp.as_admin();
select is(pg_temp.slots(pg_temp.next(1), current_setting('t.ee1')::uuid),
  '20:00 20:30 21:00 21:30 22:00 22:30 23:00 23:30 00:00 00:30 01:00 01:30', 'the special hours take the place of the shift');
select is((select max(starts_at) from book_slots(pg_temp.br(), pg_temp.next(1), 30, current_setting('t.ee1')::uuid)),
  (pg_temp.next(1) + 1 + time '01:30') at time zone 'Asia/Dubai', 'and after midnight is really the next date');
select is(pg_temp.slots(pg_temp.next(5), current_setting('t.ee1')::uuid),
  '21:00 21:30 22:00 22:30 23:00 23:30 00:00 00:30 01:00 01:30', 'Friday has its own hours');
select is(pg_temp.slots(pg_temp.next(1) + 5, current_setting('t.ee1')::uuid), '-', 'a Day Off stays off');
select is(pg_temp.slots(pg_temp.next(1), current_setting('t.ek')::uuid), '20:00 20:30 21:00 21:30', 'one person''s own hours');
select is(business_day(pg_temp.br(), (pg_temp.next(1) + 1 + time '01:30') at time zone 'Asia/Dubai'), pg_temp.next(1),
  '1:30 AM belongs to that night');
select is(business_day(pg_temp.br(), (pg_temp.next(1) + time '01:30') at time zone 'Asia/Dubai'), pg_temp.next(1),
  'the first night before it is unchanged');
select is(business_day(pg_temp.br(), (pg_temp.next(1) + 30 + time '03:00') at time zone 'Asia/Dubai'), pg_temp.next(1) + 29,
  'the last night runs to 4 AM');
select is(business_day(pg_temp.br(), (pg_temp.next(1) + 31 + time '03:00') at time zone 'Asia/Dubai'), pg_temp.next(1) + 31,
  'and the days after end at midnight again');

-- ── A closed day inside it: the shorter one wins ────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select set_config('t.g2', pg_temp.save(jsonb_build_object('kind', 'closed', 'holiday', 'eid_al_fitr',
  'names', '{"en":"Eid al-Fitr","ar":"عيد الفطر"}'::jsonb, 'from', pg_temp.next(3)))::text, false);
select pg_temp.as_admin();
select is(pg_temp.slots(pg_temp.next(3)), '-', 'closed: no times');
select is((special_on(pg_temp.br(), pg_temp.next(3))).names ->> 'ar', 'عيد الفطر', 'its name is kept in each language');
select isnt(pg_temp.slots(pg_temp.next(3) + 1), '-', 'the day after is open');
select is(hours_problem(pg_temp.br(), null, (pg_temp.next(3) + time '21:00') at time zone 'Asia/Dubai', 30), 'closed', 'why: closed');
select is(hours_problem(pg_temp.br(), null, (pg_temp.next(1) + time '12:00') at time zone 'Asia/Dubai', 30), 'hours', 'why: other hours');
select is(hours_problem(pg_temp.br(), current_setting('t.ek')::uuid, (pg_temp.next(1) + time '23:00') at time zone 'Asia/Dubai', 30),
  'staff', 'why: that person is off then');
select is(hours_problem(pg_temp.br(), null, (pg_temp.next(1) + time '21:00') at time zone 'Asia/Dubai', 30), null, 'none when it fits');

-- ── Bookings ────────────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.book(p_at timestamptz, p_emp uuid default null) returns uuid language sql as $$
  select public.create_appointment(jsonb_build_object('branch_id', pg_temp.br(), 'kind', 'booking', 'guest_name', 'Guest',
    'scheduled_at', p_at, 'employee_id', p_emp, 'service_ids', jsonb_build_array(current_setting('t.svc')))) $$;
select pg_temp.as_user('c1');
select throws_ok(format('select pg_temp.book(%L)', (pg_temp.next(3) + time '21:00') at time zone 'Asia/Dubai'),
  '22023', 'salon_closed', 'no booking on a closed day');
select throws_ok(format('select pg_temp.book(%L)', (pg_temp.next(1) + time '12:00') at time zone 'Asia/Dubai'),
  '22023', 'outside_hours', 'nor outside the hours');
select set_config('t.a1', pg_temp.book((pg_temp.next(1) + 1 + time '01:00') at time zone 'Asia/Dubai', current_setting('t.ee1')::uuid)::text, false);
select set_config('t.a2', pg_temp.book((pg_temp.next(1) + 40 + time '12:30') at time zone 'Asia/Dubai')::text, false);
select pg_temp.as_admin();
select is((select business_date from appointments where id = current_setting('t.a1')::uuid), pg_temp.next(1),
  'a booking at 1 AM is on that night');
select is((select scheduled_at from appointments where id = current_setting('t.a1')::uuid),
  (pg_temp.next(1) + 1 + time '01:00') at time zone 'Asia/Dubai', 'at its real time');

-- ── Bookings that no longer fit are listed, never cancelled ─────────────────────────────────────────────────────
select pg_temp.as_user('d1');
select is((select count(*) from hours_bookings(pg_temp.br())), 0::bigint, 'nothing to move yet');
select lives_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'closed', 'name', 'Paint', 'from', pg_temp.next(1) + 40)),
  'closing a day with a booking');
select results_eq(format('select id, reason from hours_bookings(%L)', pg_temp.br()),
  format('values (%L::uuid, %L::text)', current_setting('t.a2'), 'closed'), 'the booking is listed with the reason');
select is((select status::text from appointments where id = current_setting('t.a2')::uuid), 'booked', 'and still booked');
select is(booking_message(current_setting('t.a2')::uuid) ->> 'hours_problem', 'closed', 'its message knows why');
select lives_ok(format('select log_booking_message(%L, %L, %L)', current_setting('t.a2'), 'hours', 'ar'), 'told on WhatsApp');
select isnt((select told_at from hours_bookings(pg_temp.br())), null, 'and the list shows it');
select throws_ok(format('select log_booking_message(%L, %L, %L)', current_setting('t.a2'), 'cancelled', 'ar'), '22023', 'invalid_input',
  'no "cancelled" message for a booking that is not');
select pg_temp.as_user('e1');
select throws_ok(format('select * from hours_bookings(%L)', pg_temp.br()), '42501', 'not_allowed', 'a stylist has no such list');

-- ── A late cancellation: the deposit goes back only when the salon changed its hours ────────────────────────────
select pg_temp.as_user('d1');
create function pg_temp.soon(p_name text) returns uuid language sql as $$
  select public.create_appointment(jsonb_build_object('branch_id', pg_temp.br(), 'kind', 'booking', 'guest_name', p_name,
    'scheduled_at', now() + interval '3 hours', 'deposit_minor', 1000, 'deposit_method', 'cash',
    'service_ids', jsonb_build_array(current_setting('t.svc')))) $$;
select set_config('t.s1', pg_temp.soon('First')::text, false), set_config('t.s2', pg_temp.soon('Second')::text, false),
       set_config('t.s3', pg_temp.soon('Third')::text, false);
select is(cancel_appointment(current_setting('t.s1')::uuid, 'Changed plans'), 'forfeit', 'three hours before: the salon keeps the deposit');
select pg_temp.as_admin();
select is(customer_may_change(a), false, 'and the customer can no longer change it') from appointments a where id = current_setting('t.s2')::uuid;
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date)
select current_setting('t.b')::uuid, pg_temp.br(), '00000000-0000-0000-0000-000000131009', 'closed', 'Power cut', d, d
from (select business_day(pg_temp.br(), now() + interval '3 hours') as d) x;
select is(customer_may_change(a), true, 'closed that day: the customer may still change it') from appointments a where id = current_setting('t.s2')::uuid;
select pg_temp.as_user('d1');
select is(cancel_appointment(current_setting('t.s2')::uuid, 'Closed that day'), 'refund', 'and the deposit goes back');
select pg_temp.as_admin();
update appointments set booking_token = 'hours131hours131hours131' where id = current_setting('t.s3')::uuid;
select is((public_booking('hours131hours131hours131') ->> 'can_cancel')::boolean, true, 'their page still offers to cancel');
select lives_ok($$ select public_booking_cancel('hours131hours131hours131') $$, 'and it works');
select is((select deposit_status::text from appointments where id = current_setting('t.s2')::uuid), 'refunded', 'the books say refunded');
delete from special_hours where group_id = '00000000-0000-0000-0000-000000131009';

-- ── Changing and removing: days that are over stay ──────────────────────────────────────────────────────────────
select pg_temp.as_user('d1');
select lives_ok(format('select pg_temp.save(%L)', jsonb_build_object('group_id', current_setting('t.g2'), 'kind', 'closed',
  'holiday', 'eid_al_fitr', 'from', pg_temp.next(4), 'to', pg_temp.next(4) + 1)), 'the moon was seen a day later');
select pg_temp.as_admin();
select is((select count(*) from special_hours where group_id = current_setting('t.g2')::uuid), 1::bigint, 'the same entry moves');
select isnt(pg_temp.slots(pg_temp.next(3)), '-', 'the old day is open again');
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date, hours)
values (current_setting('t.b')::uuid, pg_temp.br(), '00000000-0000-0000-0000-000000131001', 'open', 'Summer',
        pg_temp.today() - 5, pg_temp.today() + 5, '[[600,1200]]');
select pg_temp.as_user('a0');
select lives_ok(format('select pg_temp.save(%L)', jsonb_build_object('group_id', '00000000-0000-0000-0000-000000131001',
  'kind', 'open', 'name', 'Summer', 'from', pg_temp.today() - 5, 'to', pg_temp.today() + 8, 'hours', '[[660,1200]]'::jsonb)),
  'changing one already running');
select pg_temp.as_admin();
select results_eq($q$select from_date - pg_temp.today(), to_date - pg_temp.today(), hours::text from special_hours
  where group_id = '00000000-0000-0000-0000-000000131001' order by from_date$q$,
  $q$values (-5, -1, '[[600, 1200]]'::text), (0, 8, '[[660, 1200]]')$q$, 'the days before today keep their hours');
select pg_temp.as_user('a0');
select lives_ok(format('select remove_special_hours(%L, array[%L]::uuid[])', '00000000-0000-0000-0000-000000131001', pg_temp.br()), 'removing it');
select throws_ok(format('select remove_special_hours(%L, array[%L]::uuid[])', '00000000-0000-0000-0000-000000131001', pg_temp.br()),
  'P0002', 'not_found', 'only once');
select pg_temp.as_admin();
select is((special_on(pg_temp.br(), pg_temp.today() - 1)).name, 'Summer', 'yesterday keeps it');
select is((special_on(pg_temp.br(), pg_temp.today())).id, null, 'today does not');

-- Every year: the same dates in later years.
select pg_temp.as_user('a0');
select lives_ok(format('select pg_temp.save(%L)', jsonb_build_object('kind', 'closed', 'holiday', 'christmas_day',
  'from', '2028-12-25', 'repeats', true)), 'Christmas Day every year');
select pg_temp.as_admin();
select is((special_on(pg_temp.br(), '2031-12-25')).holiday, 'christmas_day', 'also in 2031');
select is((special_on(pg_temp.br(), '2027-12-25')).id, null, 'not before the first');
select is((special_on(pg_temp.br(), '2031-12-26')).id, null, 'not the day after');

-- ── Breaks ──────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('d1');
select lives_ok(format('select save_break(%L)', jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br()), 'key', 'friday_prayer',
  'weekdays', '[5]'::jsonb, 'from_min', 735, 'to_min', 810)), 'Friday Prayer Break');
select lives_ok(format('select save_break(%L)', jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br()), 'key', 'lunch',
  'employee_id', current_setting('t.ee1'), 'weekdays', '[1,2,3,4,5]'::jsonb, 'from_min', 840, 'to_min', 900)), 'one person''s lunch');
select throws_ok(format('select save_break(%L)', jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br()), 'key', 'own',
  'weekdays', '[1]'::jsonb, 'from_min', 600, 'to_min', 630)), '22023', 'name_required', 'an own break needs a name');
select throws_ok(format('select save_break(%L)', jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.br()), 'key', 'lunch',
  'weekdays', '[1]'::jsonb, 'from_min', 600, 'to_min', 600)), '22023', 'invalid_break', 'and a length');
select pg_temp.as_admin();
select is((select count(*) from audit_log l join branch_breaks k on k.id = l.entity_id and k.branch_id = l.branch_id
           where l.entity_type = 'break' and l.action = 'create' and l.branch_id = pg_temp.br()), 2::bigint,
  'each new break''s activity line carries its id');
select is(pg_temp.slots(pg_temp.next(5, 80), current_setting('t.ee1')::uuid),
  '10:00 10:30 11:00 11:30 13:30 15:00 15:30 16:00 16:30 17:00 17:30', 'no times in the Friday break or the lunch');
select is(pg_temp.slots(pg_temp.next(5, 80), current_setting('t.ek')::uuid) like '%11:30 13:30 14:00 14:30 15:00%', true,
  'someone else has no lunch break');
select is(hours_problem(pg_temp.br(), null, (pg_temp.next(5, 80) + time '12:30') at time zone 'Asia/Dubai', 30), 'break', 'why: break');
select is(on_break_now(pg_temp.br(), (pg_temp.next(5, 80) + time '12:30') at time zone 'Asia/Dubai'), true, 'on a break then');
select is(on_break_now(pg_temp.br(), (pg_temp.next(5, 80) + time '13:30') at time zone 'Asia/Dubai'), false, 'back at 1:30 PM');
update rosters set start_time = '12:30' where employee_id = current_setting('t.ee1')::uuid and weekday = 5;
select is((select shift_start from shift_at(current_setting('t.ee1')::uuid, pg_temp.next(5, 80) + time '12:40')),
  pg_temp.next(5, 80) + time '13:30', 'a shift that starts in a break starts after it');
update rosters set start_time = '10:00' where employee_id = current_setting('t.ee1')::uuid and weekday = 5;

-- ── Shifts, attendance and leave on special days ────────────────────────────────────────────────────────────────
select is((select shift_end from shift_at(current_setting('t.ee1')::uuid, pg_temp.next(1) + 1 + time '01:00')),
  pg_temp.next(1) + 1 + time '02:00', 'at 1 AM the night''s shift is still running');
select is((select shift_start from shift_at(current_setting('t.ee1')::uuid, pg_temp.next(4) + time '12:00')), null,
  'no shift on a closed day');
insert into special_hours (business_id, branch_id, group_id, kind, from_date, to_date)
values (current_setting('t.b')::uuid, pg_temp.br(), '00000000-0000-0000-0000-000000131002', 'closed', pg_temp.today() - 1, pg_temp.today());
select pg_temp.as_user('a0');
select is((select count(*) from attendance_day(pg_temp.br(), pg_temp.today() - 1) where status <> 'off'), 0::bigint,
  'nobody is absent on a closed day');
select is((select count(*) from attendance_day(pg_temp.br()) where status <> 'off'), 0::bigint, 'nor late today');
select lives_ok(format('select create_appointment(%L)', jsonb_build_object('branch_id', pg_temp.br(), 'kind', 'walk_in',
  'guest_name', 'Walk', 'service_ids', jsonb_build_array(current_setting('t.svc')))), 'a walk-in is always taken');
select pg_temp.as_admin();
select is((select leave_days(row(l.*)::leaves, 'working_days', '2020-01-01', '2100-01-01') from (
  select * from jsonb_populate_record(null::leaves, jsonb_build_object('employee_id', current_setting('t.ee1'), 'branch_id', pg_temp.br(),
    'start_date', pg_temp.next(1), 'end_date', pg_temp.next(1) + 6))) l), 3.0, 'five working days less the two closed ones');
select is((select leave_days(row(l.*)::leaves, 'every_day', '2020-01-01', '2100-01-01') from (
  select * from jsonb_populate_record(null::leaves, jsonb_build_object('employee_id', current_setting('t.ee1'), 'branch_id', pg_temp.br(),
    'start_date', pg_temp.next(1), 'end_date', pg_temp.next(1) + 6))) l), 7.0, 'Every Day counts all seven');

-- ── Closing a closed day ────────────────────────────────────────────────────────────────────────────────────────
select post_journal(current_setting('t.b')::uuid, pg_temp.br(), pg_temp.today() - 1, 'deposit', gen_random_uuid(), 'Cash in',
  (select id from members where business_id = current_setting('t.b')::uuid and role = 'owner'),
  jsonb_build_array(jsonb_build_object('account', 'cash', 'debit', 500), jsonb_build_object('account', 'deposits_held', 'credit', 500)));
select pg_temp.as_user('a0');
select is(owner_control(pg_temp.br()) -> 'unclosed_days', '[]'::jsonb, 'a closed day is not "not closed"');
select is(dashboard_today(pg_temp.br()) #> '{closing,unclosed_days}', '[]'::jsonb, 'nor on Home');
select pg_temp.as_admin();
update special_hours set removed_at = now() where group_id = '00000000-0000-0000-0000-000000131002';
select pg_temp.as_user('a0');
select is(owner_control(pg_temp.br()) -> 'unclosed_days', jsonb_build_array(pg_temp.today() - 1), 'an open day is');
select is(jsonb_array_length(dashboard_today(pg_temp.br()) #> '{closing,unclosed_days}'), 1, 'on Home too');

-- ── The usual hours ─────────────────────────────────────────────────────────────────────────────────────────────
select throws_ok(format('select set_week_hours(%L, %L)', pg_temp.br(), '[{"weekday":2,"hours":[[1080,1560]]}]'),
  '22023', 'day_end_too_early', 'usual hours past midnight need a later day end');
select lives_ok(format('select set_week_hours(%L, %L)', pg_temp.br(), '[{"weekday":2,"hours":[[600,720],[960,1080]]}]'), 'two parts of a day');
select pg_temp.as_admin();
select is(pg_temp.slots(pg_temp.next(2, 80), current_setting('t.ek')::uuid),
  '10:00 10:30 11:00 11:30 16:00 16:30 17:00 17:30', 'times only while open');
select is(array_length(string_to_array(pg_temp.slots(pg_temp.next(3, 80), current_setting('t.ek')::uuid), ' '), 1), 48,
  'a weekday left out is as before');

-- ── The booking page ────────────────────────────────────────────────────────────────────────────────────────────
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date)
values (current_setting('t.b')::uuid, pg_temp.br(), '00000000-0000-0000-0000-000000131003', 'closed', 'Holiday', pg_temp.today() + 10, pg_temp.today() + 10),
       (current_setting('t.b')::uuid, pg_temp.br(), '00000000-0000-0000-0000-000000131004', 'closed', 'Later', pg_temp.today() + 20, pg_temp.today() + 20);
select set_config('role', 'anon', true);
select is(jsonb_array_length(public_booking_page('night-salon-131') #> '{salon,notices}'), 1, 'the notice shows 14 days before');
select is(public_booking_page('night-salon-131') #>> '{salon,notices,0,name}', 'Holiday', 'with its name');
select is((public_booking_page('night-salon-131') #> '{salon,open_dates}') ? (pg_temp.today() + 10)::text, false, 'the day cannot be picked');
select is((public_booking_page('night-salon-131') #> '{salon,open_dates}') ? (pg_temp.today() + 11)::text, true, 'the next one can');
select is((select count(*) from public_booking_slots('night-salon-131', pg_temp.today() + 10, array[current_setting('t.svc')::uuid])), 0::bigint,
  'and has no times');
select throws_ok('select * from special_hours', '42501', null, 'a visitor cannot read the table');

-- ── What everyone in the branch sees ────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('e1');
select is(jsonb_array_length(branch_hours_list(pg_temp.br()) -> 'breaks'), 2, 'a stylist sees the breaks');
select is(jsonb_array_length(branch_hours(pg_temp.br(), pg_temp.next(1), pg_temp.next(1) + 6)), 7, 'and a week''s hours');
select is(branch_hours(pg_temp.br(), pg_temp.next(1), pg_temp.next(1)) #> array['0', 'staff', current_setting('t.ee1')], '[[1200, 1560]]'::jsonb,
  'with their own times on a special day');
select is((branch_hours(pg_temp.br(), pg_temp.next(1), pg_temp.next(1)) #>> '{0,end_min}')::int, 1680, 'and when the day ends');
select pg_temp.as_user('b0');
select throws_ok(format('select branch_hours_list(%L)', pg_temp.br()), '42501', 'not_allowed', 'another salon sees nothing');
select is((select count(*) from special_hours), 0::bigint, 'not in the table either');
select throws_ok(format('select save_special_hours(%L)', jsonb_build_object('branch_ids', jsonb_build_array(current_setting('t.br2'), pg_temp.br()),
  'kind', 'closed', 'from', pg_temp.next(1))), '42501', 'not_allowed', 'nor can it add to a branch that is not its own');

-- ── A long wait during a break ──────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
update branch_breaks set removed_at = now() where branch_id = pg_temp.br();
insert into branch_breaks (business_id, branch_id, key, weekdays, from_min, to_min)
values (current_setting('t.b')::uuid, pg_temp.br(), 'friday_prayer', array[5], 735, 810);
-- The walk-in added above waits too: told already, so only this one counts.
update appointments set wait_notified_at = now() where branch_id = pg_temp.br() and status = 'waiting';
update appointments set status = 'waiting', wait_notified_at = null,
  checked_in_at = (pg_temp.next(5, 60) + time '12:00') at time zone 'Asia/Dubai' where id = current_setting('t.a1')::uuid;
select is(notify_long_waits((pg_temp.next(5, 60) + time '12:30') at time zone 'Asia/Dubai'), 0, 'no long-wait alert during a break');
select is(notify_long_waits((pg_temp.next(5, 60) + time '13:31') at time zone 'Asia/Dubai'), 1, 'it comes when the break ends');

select * from finish();
rollback;
