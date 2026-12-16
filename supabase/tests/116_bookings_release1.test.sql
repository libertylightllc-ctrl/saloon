-- Release 1, bookings (owner's brief, 15 Dec 2026): every booking has a private link (staff-made ones too, older ones
-- when first messaged); booking messages carry what WhatsApp needs, in the customer's language when known, and only
-- for people who may see the phone number; who sent which message and when is kept; the Reminder Note; tomorrow's
-- bookings; moving a booking (front desk any, a stylist their own with themselves; free times only, never a taken
-- time, a past time or one outside the shift; walk-ins, cancelled and finished visits stay put; the deposit stays;
-- the audit trail and the staff alerts); the customer moving on their link under the Free Cancel rule, the salon
-- told; time zones; who may call what.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(70);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000116' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'release-one-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(),
       '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000000116' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_visitor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Move Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_admin();
update branches set address = '214 Main Street' where id = current_setting('t.br')::uuid;
select set_config('t.today', branch_today(current_setting('t.br')::uuid)::text, false);
-- The shortest service, so bookings an hour or more apart never touch.
select set_config('t.svc', (select id::text from services where business_id = current_setting('t.b')::uuid
                            and status = 'active' order by coalesce(duration_min, 0) + buffer_min, name limit 1), false);
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000000116' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'onesixteen') returning id into v;
  perform set_config('t.m' || p_user, v::text, false);
  insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
  insert into employees (business_id, branch_id, member_id, full_name, role_title)
  values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, v, p_name,
          case p_role when 'cashier' then 'cashier' else 'staff' end)
  returning id into v;
  perform set_config('t.e' || p_user, v::text, false);
end $$;
-- Front desk Dina (b1), stylists Sami (b2) and Rami (b3).
select pg_temp.member('b1', 'cashier', 'Dina'), pg_temp.member('b2', 'staff', 'Sami'), pg_temp.member('b3', 'staff', 'Rami');
with c as (insert into customers (business_id, name, phone)
           values (current_setting('t.b')::uuid, 'Kenji Sato', '+971 50 111 2233') returning id)
select set_config('t.c1', id::text, false) from c;
with c as (insert into customers (business_id, name) values (current_setting('t.b')::uuid, 'Nadia Nophone') returning id)
select set_config('t.c2', id::text, false) from c;

-- A time in the salon's time zone, so many days from today.
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (current_setting('t.today')::date + p_days + p_time::time) at time zone 'Asia/Dubai'
$$;
-- A booking made in the app, for a customer, with a stylist (or Anyone when the setting is not there).
create function pg_temp.book(p_employee text, p_at timestamptz, p_customer text default 't.c1', p_deposit int default 0)
returns uuid language sql as $$
  select create_appointment(jsonb_build_object('branch_id', current_setting('t.br'), 'kind', 'booking',
    'customer_id', current_setting(p_customer), 'employee_id', current_setting(p_employee, true), 'scheduled_at', p_at,
    'service_ids', jsonb_build_array(current_setting('t.svc')), 'deposit_minor', p_deposit,
    'deposit_method', case when p_deposit > 0 then 'cash' end))
$$;
create function pg_temp.moved(p_id text) returns text language sql as $$
  select string_agg(summary, ' | ') from audit_log where entity_id = current_setting(p_id)::uuid and summary like 'Moved %'
$$;

-- ── Every booking has a private link ─────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select set_config('t.a1', pg_temp.book('t.eb2', pg_temp.at(2, '12:00'))::text, false);
select set_config('t.walk', create_appointment(jsonb_build_object('branch_id', current_setting('t.br'), 'kind', 'walk_in',
  'guest_name', 'Walk In', 'service_ids', jsonb_build_array(current_setting('t.svc'))))::text, false);
select pg_temp.as_admin();
select ok((select booking_token ~ '^[A-Za-z0-9_-]{24}$' from appointments where id = current_setting('t.a1')::uuid),
  'a booking made by the front desk gets a private link');
select is((select booking_token from appointments where id = current_setting('t.walk')::uuid), null, 'a walk-in gets none');
-- An older booking, from before links for staff-made bookings.
update appointments set booking_token = null where id = current_setting('t.a1')::uuid;
select pg_temp.as_user('b1');
select set_config('t.tok1', booking_message(current_setting('t.a1')::uuid) ->> 'token', false);
select ok(current_setting('t.tok1') ~ '^[A-Za-z0-9_-]{24}$', 'an older booking gets its link the first time it is messaged');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'token', current_setting('t.tok1'), 'and keeps the same link');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'phone', '+971 50 111 2233', 'the front desk gets the number');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'language', null, 'no language known for this customer yet');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'address', '214 Main Street', 'with the salon''s address');

-- ── Only people who may see the phone number send ────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'phone', null,
  'a stylist without the phone-numbers control does not get the number of their own client');
select is((booking_message(current_setting('t.a1')::uuid) ->> 'phone_hidden')::boolean, true, 'and is told it is hidden');
select throws_ok(format($$ select log_booking_message('%s', 'reminder', 'en') $$, current_setting('t.a1')), '42501', null,
  'nor can they send it');
select pg_temp.as_user('b3');
select throws_ok(format($$ select booking_message('%s') $$, current_setting('t.a1')), '42501', null,
  'another stylist cannot read someone else''s booking message');
select pg_temp.as_admin();
update branches set settings = settings || '{"staff_see_phones": true}' where id = current_setting('t.br')::uuid;
select pg_temp.as_user('b2');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'phone', '+971 50 111 2233',
  'with the control on, the stylist gets their own client''s number');

-- ── Who sent which message, and when ─────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select is(log_booking_message(current_setting('t.a1')::uuid, 'confirmed', 'en') ->> 'sent_by', 'Dina', 'who sent it is kept');
select is((select count(*)::int from booking_messages where appointment_id = current_setting('t.a1')::uuid), 1,
  'one message recorded, seen by the front desk');
select throws_ok(format($$ select log_booking_message('%s', 'offer', 'en') $$, current_setting('t.a1')), '22023',
  'invalid_input', 'only booking messages (no marketing)');
select throws_ok(format($$ select log_booking_message('%s', 'reminder', 'en') $$, current_setting('t.walk')), '22023',
  'invalid_status', 'only a booked visit is messaged');
select pg_temp.as_user('b3');
select is((select count(*)::int from booking_messages where appointment_id = current_setting('t.a1')::uuid), 0,
  'another stylist does not see them');
select pg_temp.as_visitor();
select throws_ok($$ select count(*) from booking_messages $$, '42501', null, 'a visitor sees none');

-- ── The Reminder Note ───────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select throws_ok(format($$ select set_reminder_note('%s', 'Park behind') $$, current_setting('t.br')), '42501', null,
  'only the owner sets the Reminder Note');
select pg_temp.as_user('a0');
select throws_ok(format($$ select set_reminder_note('%s', repeat('x', 201)) $$, current_setting('t.br')), '22023',
  'too_long', 'up to 200 characters');
select lives_ok(format($$ select set_reminder_note('%s', '  Free parking behind the building.  ') $$, current_setting('t.br')),
  'the owner saves it');
select pg_temp.as_user('b1');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'reminder_note', 'Free parking behind the building.',
  'it comes with every message, trimmed');
select pg_temp.as_user('a0');
select set_reminder_note(current_setting('t.br')::uuid, '');
select is(booking_message(current_setting('t.a1')::uuid) ->> 'reminder_note', null, 'an empty note removes it');

-- ── Tomorrow's bookings ─────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select set_config('t.a2', pg_temp.book('t.eb3', pg_temp.at(1, '10:00'))::text, false);
select set_config('t.a3', pg_temp.book('t.eb2', pg_temp.at(1, '11:00'), 't.c2')::text, false);
select log_booking_message(current_setting('t.a2')::uuid, 'reminder', 'en');
select is((select count(*)::int from tomorrow_bookings(current_setting('t.br')::uuid)), 2, 'tomorrow''s bookings, all of them');
select is((select row(has_phone, sent_by)::text from tomorrow_bookings(current_setting('t.br')::uuid)
           where id = current_setting('t.a2')::uuid), '(t,Dina)', 'sent, and by whom');
select is((select has_phone from tomorrow_bookings(current_setting('t.br')::uuid) where id = current_setting('t.a3')::uuid),
  false, 'a customer without a number shows as such');
select pg_temp.as_user('b2');
select is((select array_agg(id)::text from tomorrow_bookings(current_setting('t.br')::uuid)),
  array[current_setting('t.a3')::uuid]::text, 'a stylist sees only their own');

-- ── The customer's language ─────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select set_config('t.slug', set_online_booking(current_setting('t.br')::uuid, true), false);
select pg_temp.as_visitor();
select set_config('t.tok', public_book(jsonb_build_object('slug', current_setting('t.slug'),
  'service_ids', jsonb_build_array(current_setting('t.svc')), 'starts_at', pg_temp.at(3, '12:00'),
  'employee_id', current_setting('t.eb2'), 'name', 'Layla Online', 'phone', '050 222 3344', 'language', 'ar'))
  ->> 'token', false);
select public_book(jsonb_build_object('slug', current_setting('t.slug'), 'service_ids', jsonb_build_array(current_setting('t.svc')),
  'starts_at', pg_temp.at(4, '12:00'), 'name', 'Xavi Online', 'phone', '050 333 4455', 'language', 'xx'));
select pg_temp.as_admin();
select is((select language from appointments where booking_token = current_setting('t.tok')), 'ar',
  'the booking page''s language is kept on the booking');
select set_config('t.c3', (select id::text from customers where business_id = current_setting('t.b')::uuid
                           and name = 'Layla Online'), false);
select is((select language from customers where id = current_setting('t.c3')::uuid), 'ar', 'and on the customer');
select is((select language from customers where business_id = current_setting('t.b')::uuid and name = 'Xavi Online'), null,
  'an unknown language is not kept');
select pg_temp.as_user('b1');
select set_config('t.a4', pg_temp.book('t.eb2', pg_temp.at(6, '12:00'), 't.c3')::text, false);
select is(booking_message(current_setting('t.a4')::uuid) ->> 'language', 'ar',
  'a later booking made by staff for her uses her language');

-- ── Moving a booking: the front desk ────────────────────────────────────────────────────────────────────
select lives_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a1'),
  pg_temp.at(2, '14:00'), current_setting('t.eb3')), 'the front desk moves a booking to another time and person');
select is((select row(employee_id::text = current_setting('t.eb3'), business_date = current_setting('t.today')::date + 2,
                      scheduled_at = pg_temp.at(2, '14:00'))::text
           from appointments where id = current_setting('t.a1')::uuid), '(t,t,t)', 'the new time and person are saved');
select is((select bool_and(employee_id::text = current_setting('t.eb3')) from appointment_services
           where appointment_id = current_setting('t.a1')::uuid), true, 'its services go with it');
-- The activity trail is the owner's and the accountant's to read, so it is checked as the database itself.
select pg_temp.as_admin();
select matches(pg_temp.moved('t.a1'),
  '^Moved Kenji Sato from [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} \d{4} 12:00 \(Sami\) to [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} \d{4} 14:00 \(Rami\) by Dina$',
  'the audit trail: from, to, and who moved it');
select is((select count(*)::int from notifications where member_id = current_setting('t.mb2')::uuid and type = 'booking_moved'
           and entity_id = current_setting('t.a1')::uuid), 1, 'the stylist who had it is told');
select ok(exists (select 1 from notifications where member_id = current_setting('t.mb3')::uuid and type = 'new_booking'
                  and entity_id = current_setting('t.a1')::uuid), 'the stylist who has it now is told');

select pg_temp.as_user('b1');
select set_config('t.a5', pg_temp.book('t.eb3', pg_temp.at(2, '17:00'))::text, false);
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a1'),
  pg_temp.at(2, '17:00'), current_setting('t.eb3')), '23P01', 'slot_taken', 'never onto a taken time');
select is((select count(*)::int from move_slots(current_setting('t.a1')::uuid, current_setting('t.today')::date + 2,
           current_setting('t.eb3')::uuid) where slot = '17:00' and available), 0, 'the free times leave the taken one out');
select is((select available from move_slots(current_setting('t.a1')::uuid, current_setting('t.today')::date + 2,
           current_setting('t.eb3')::uuid) where slot = '14:00'), true, 'a booking does not block itself');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a1'),
  pg_temp.at(2, '14:00'), current_setting('t.eb3')), '22023', 'nothing_changed', 'nothing to move');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a1'),
  pg_temp.at(-1, '12:00'), current_setting('t.eb3')), '23P01', 'slot_taken', 'never into the past');
select throws_ok(format($$ select move_appointment('%s', '%s', null, null) $$, current_setting('t.walk'),
  pg_temp.at(2, '15:00')), '22023', 'invalid_status', 'a walk-in is not moved');
select set_config('t.a6', pg_temp.book('t.eb2', pg_temp.at(5, '12:00'))::text, false);
select cancel_appointment(current_setting('t.a6')::uuid, 'Customer asked');
select throws_ok(format($$ select move_appointment('%s', '%s', null, null) $$, current_setting('t.a6'),
  pg_temp.at(5, '13:00')), '22023', 'invalid_status', 'nor a cancelled one');
select set_config('t.a7', pg_temp.book('t.eb2', pg_temp.at(2, '10:00'), 't.c1', 5000)::text, false);
select move_appointment(current_setting('t.a7')::uuid, pg_temp.at(2, '11:00'), current_setting('t.eb2')::uuid, null);
select is((select row(deposit_minor, deposit_status)::text from appointments where id = current_setting('t.a7')::uuid),
  '(5000,held)', 'the deposit stays with the booking');
select pg_temp.as_admin();
insert into rosters (employee_id, business_id, weekday, start_time, end_time)
values (current_setting('t.eb3')::uuid, current_setting('t.b')::uuid,
        extract(dow from current_setting('t.today')::date + 2)::int, '09:00', '17:00');
select pg_temp.as_user('b1');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a7'),
  pg_temp.at(2, '18:00'), current_setting('t.eb3')), '23P01', 'slot_taken', 'never outside the person''s shift');

-- ── Moving a booking: a stylist ─────────────────────────────────────────────────────────────────────────
select set_config('t.a8', pg_temp.book('t.eb2', pg_temp.at(4, '15:00'))::text, false);
select pg_temp.as_user('b2');
select lives_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a8'),
  pg_temp.at(4, '16:00'), current_setting('t.eb2')), 'a stylist moves their own booking to another time');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a8'),
  pg_temp.at(4, '18:00'), current_setting('t.eb3')), '42501', null, 'but not to someone else');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a1'),
  pg_temp.at(2, '15:00'), current_setting('t.eb2')), '42501', null, 'nor someone else''s booking');
select pg_temp.as_admin();
update branches set settings = settings || '{"staff_book_self": false}' where id = current_setting('t.br')::uuid;
select pg_temp.as_user('b2');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a8'),
  pg_temp.at(4, '19:00'), current_setting('t.eb2')), '42501', null, 'nor while stylists may not add bookings');
select pg_temp.as_admin();
update branches set settings = settings || '{"staff_book_self": true}' where id = current_setting('t.br')::uuid;

-- ── Time zones ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select lives_ok(format($$ select move_appointment('%s', '%s', '%s', null) $$, current_setting('t.a8'),
  pg_temp.at(5, '01:00'), current_setting('t.eb2')), 'moved to 1 am in Dubai (the evening before in UTC)');
select is((select business_date from appointments where id = current_setting('t.a8')::uuid),
  current_setting('t.today')::date + 5, 'the business day follows the salon''s time zone');
select pg_temp.as_admin();
select matches(pg_temp.moved('t.a8'), ' to [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} \d{4} 01:00 \(Sami\) by Dina',
  'the audit trail writes the salon''s local time');
select pg_temp.as_user('b1');

-- ── Moving a booking: the customer, on their link ──────────────────────────────────────────────────────
select pg_temp.as_visitor();
select is((public_booking(current_setting('t.tok')) ->> 'can_change')::boolean, true, 'the customer may change the time');
select is((select jsonb_build_array(x -> 'salon' -> 'open_days', x -> 'salon' ->> 'today')
           from (select public_booking(current_setting('t.tok')) x) q),
  jsonb_build_array('[0,1,2,3,4,5,6]'::jsonb, current_setting('t.today')),
  'their page knows the open days and the salon''s today, to offer days to move to');
select ok((select count(*) from public_booking_move_slots(current_setting('t.tok'), current_setting('t.today')::date + 3)) > 0,
  'free times are offered');
select is((select count(*)::int from public_booking_move_slots(current_setting('t.tok'), current_setting('t.today')::date + 3)
           where slot = '12:00'), 0, 'not the time already booked');
select lives_ok(format($$ select public_booking_move('%s', '%s') $$, current_setting('t.tok'), pg_temp.at(3, '15:00')),
  'the customer moves to another free time');
select pg_temp.as_admin();
select is((select scheduled_at from appointments where booking_token = current_setting('t.tok')), pg_temp.at(3, '15:00'),
  'the new time is saved');
select ok(exists (select 1 from notifications where member_id = current_setting('t.mb1')::uuid and type = 'online_moved'),
  'the front desk is told: moved by the customer online');
select is((select string_agg(type, ',') from notifications where member_id = current_setting('t.mb2')::uuid
           and entity_id = (select id from appointments where booking_token = current_setting('t.tok'))
           and type in ('online_moved', 'booking_moved')), 'online_moved',
  'Sami, whose booking it is, is told once, with the online alert (16 Dec 2026)');
select matches((select summary from audit_log where entity_id = (select id from appointments
                where booking_token = current_setting('t.tok')) and summary like 'Moved online%'),
  '^Moved online by Layla Online from [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} \d{4} 12:00 to [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2} \d{4} 15:00$',
  'the audit trail');
select pg_temp.as_user('b1');
select pg_temp.book('t.eb2', pg_temp.at(3, '17:00'));
select pg_temp.as_visitor();
select throws_ok(format($$ select public_booking_move('%s', '%s') $$, current_setting('t.tok'), pg_temp.at(3, '17:00')),
  '23P01', 'slot_taken', 'never onto a taken time');
select pg_temp.as_admin();
update branches set settings = settings || '{"cancel_cutoff_hours": 168}' where id = current_setting('t.br')::uuid;
select pg_temp.as_visitor();
select is((public_booking(current_setting('t.tok')) ->> 'can_change')::boolean, false,
  'within the Free Cancel hours: no change online');
select is((select count(*)::int from public_booking_move_slots(current_setting('t.tok'), current_setting('t.today')::date + 3)),
  0, 'and no times are offered');
select throws_ok(format($$ select public_booking_move('%s', '%s') $$, current_setting('t.tok'), pg_temp.at(3, '18:00')),
  '22023', 'too_late_to_change', 'too late to change online');
select throws_ok($$ select public_booking_move('short', now() + interval '3 days') $$, '22023', 'invalid_token',
  'a made-up link is refused');

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────
select throws_ok(format($$ select move_appointment('%s', '%s', null, null) $$, current_setting('t.a8'), pg_temp.at(6, '12:00')),
  '42501', null, 'a visitor cannot move a booking');
select pg_temp.as_user('b1');
select throws_ok(format($$ select book_slots('%s', current_date + 2, 30, null, null) $$, current_setting('t.br')), '42501', null,
  'nobody reads the schedule directly');
select ok((select count(*) from available_slots(current_setting('t.br')::uuid, current_setting('t.today')::date + 2, 30)) > 0,
  'the new booking form''s free times work as before');

select * from finish();
rollback;
