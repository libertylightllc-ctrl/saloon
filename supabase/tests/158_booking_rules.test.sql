-- Release 7 A-1: Booking Rules and Approve Bookings First (migration 20261231000231).
-- 1. Nothing saved: today's rules. 2. The owner saves them. 3. The limits. 4. A request: who hears, what the customer sees.
-- 5. Confirm, decline, no answer. 6. Moving, cancelling and arriving. 7. Who may do what.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001580' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a-158-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001580' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 158","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Rules Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'rules-158', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001580' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '158') returning id into v;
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
create function pg_temp.slots(p_day int, p_who text default null) returns int language sql as $$
  select count(*)::int from public.public_booking_times('rules-158', pg_temp.today() + p_day, array[pg_temp.s('hc')], pg_temp.s(p_who)) $$;
create function pg_temp.ask(p_day int, p_time text, p_phone text, p_who text default null) returns text language plpgsql as $$
begin
  perform pg_temp.as_anon();
  return public_book(jsonb_build_object('slug', 'rules-158', 'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s(p_who),
    'starts_at', pg_temp.at(p_day, p_time), 'name', 'Guest', 'phone', p_phone, 'language', 'en')) ->> 'token';
end $$;
create function pg_temp.id_of(p_token text) returns uuid language sql security definer as $$ select id from appointments where booking_token = p_token $$;
create function pg_temp.alerts(p_type text, p_token text) returns text language sql security definer as $$
  select string_agg(m.display_name, ',' order by m.display_name) from notifications n join members m on m.id = n.member_id
  where n.type = p_type and n.entity_id = pg_temp.id_of(p_token) and (n.expires_at is null or n.expires_at > now()) $$;
create function pg_temp.appr(p_token text) returns text language sql security definer as $$
  select approval || '/' || status from appointments where booking_token = p_token $$;

-- 1. Nothing saved ----------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select ok(not (public_booking_page('rules-158') -> 'salon' ? 'days_ahead'), 'nothing saved: the page is told nothing new');
select ok(pg_temp.slots(30) > 0 and pg_temp.slots(31) = 0, 'and 30 days ahead can be booked, as before');
select ok((select min(starts_at) >= now() + interval '30 minutes' from public_booking_times('rules-158', pg_temp.today(), array[pg_temp.s('hc')])) is not false,
  'with 30 minutes of notice');
select pg_temp.put('t0', pg_temp.ask(3, '10:00', '+971501580001'));
select pg_temp.as_admin();
select is((select approval from appointments where booking_token = pg_temp.g('t0')), null, 'a booking is simply booked');
select is(pg_temp.alerts('online_booking', pg_temp.g('t0')), 'Dina,Mona,Owner', 'with the usual alert');
select pg_temp.as_anon();
select ok(not (public_booking(pg_temp.g('t0')) ? 'approval'), 'and the customer''s page as before');

-- 2. The owner saves the rules ------------------------------------------------------------------------------------------
select pg_temp.as_user('b1');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":0,"days_ahead":30}') $$, pg_temp.s('br')), '42501', 'not_allowed', 'not a manager');
select pg_temp.as_user('c0');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":0,"days_ahead":30}') $$, pg_temp.s('br')), '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":0,"days_ahead":181}') $$, pg_temp.s('br')), '22023', 'invalid_input', 'at most 180 days');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":0,"days_ahead":0}') $$, pg_temp.s('br')), '22023', 'invalid_input', 'at least a day');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":10081,"days_ahead":5}') $$, pg_temp.s('br')), '22023', 'invalid_input', 'at most 7 days of notice');
select throws_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":0,"days_ahead":5,"answer_hours":49}') $$, pg_temp.s('br')), '22023', 'invalid_input', 'at most 48 hours to answer');
select lives_ok(format($$ select save_booking_rules('%s', '{"min_notice_min":2880,"days_ahead":60}') $$, pg_temp.s('br')), 'two days of notice, 60 days ahead');
select is(pg_temp.cnt($$ audit_log where summary = 'Changed the booking rules' and business_id = '$$ || pg_temp.g('b') || $$'$$), 1, 'and it is in the history');

-- 3. The limits -------------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select is((public_booking_page('rules-158') #>> '{salon,days_ahead}')::int, 60, 'the page knows how far ahead');
select ok(jsonb_array_length(public_booking_page('rules-158') #> '{salon,open_dates}') > 31, 'and which of those days are open');
select ok(pg_temp.slots(60) > 0 and pg_temp.slots(61) = 0, '60 days, not 61');
select is(pg_temp.slots(1), 0, 'tomorrow is too soon');
select ok(pg_temp.slots(3) > 0, 'in three days is fine');
select throws_ok($$ select pg_temp.ask(1, '10:00', '+971501580002') $$, '23P01', 'slot_taken', 'the server refuses it too');
select is((select count(*)::int from public_booking_move_slots(pg_temp.g('t0'), pg_temp.today() + 1)), 0, 'Change Time follows the same notice');
select ok((select count(*) > 0 from public_booking_move_slots(pg_temp.g('t0'), pg_temp.today() + 45)), 'and the same days ahead');
select pg_temp.as_user('b2');
select lives_ok(format($$ select create_appointment(%L) $$, jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Tomorrow',
  'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s('sami'), 'scheduled_at', pg_temp.at(1, '10:00'))), 'the team books any time');

-- 4. Approve first ----------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12}');
select pg_temp.put('t1', pg_temp.ask(4, '10:00', '+971501580003', 'sami'));
select pg_temp.as_admin();
select is(pg_temp.appr(pg_temp.g('t1')), 'waiting/booked', 'the booking waits for the salon');
select ok((select approval_until between now() + interval '11 hours 59 minutes' and now() + interval '12 hours 1 minute' from appointments where booking_token = pg_temp.g('t1')), 'for 12 hours');
select is(pg_temp.alerts('booking_request', pg_temp.g('t1')), 'Dina,Mona,Owner,Sami', 'the front desk, the manager, the owner and the stylist hear of it');
select is(pg_temp.alerts('online_booking', pg_temp.g('t1')), null, 'and not twice');
select pg_temp.as_anon();
select is(public_booking(pg_temp.g('t1')) ->> 'approval', 'waiting', 'the customer sees that it waits');
select ok(not exists (select 1 from public_booking_times('rules-158', pg_temp.today() + 4, array[pg_temp.s('hc')], pg_temp.s('sami')) where slot = '10:00'), 'nobody else can take the time');
select throws_ok($$ select pg_temp.ask(4, '10:00', '+971501580004', 'sami') $$, '23P01', 'slot_taken', 'two people, one last time: only one gets it');
select pg_temp.as_admin();
select is(public.approval_deadline(now() + interval '5 hours', 12), now() + interval '4 hours', 'never past one hour before the visit');
select is(public.approval_deadline(now() + interval '40 minutes', 12), now() + interval '15 minutes', 'but at least 15 minutes to answer');

-- 5. The answers ------------------------------------------------------------------------------------------------------
select pg_temp.put('i1', pg_temp.id_of(pg_temp.g('t1'))::text);
select pg_temp.as_user('b3');
select throws_ok(format($$ select answer_booking('%s', true) $$, pg_temp.s('i1')), '42501', 'not_allowed', 'a stylist does not answer');
select pg_temp.as_user('b5');
select throws_ok(format($$ select answer_booking('%s', true) $$, pg_temp.s('i1')), '42501', 'not_allowed', 'nor the accountant');
select pg_temp.as_user('c0');
select throws_ok(format($$ select answer_booking('%s', true) $$, pg_temp.s('i1')), '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_anon();
select throws_ok(format($$ select answer_booking('%s', true) $$, pg_temp.s('i1')), '42501', null, 'nor the customer');
select pg_temp.as_user('b2');
select lives_ok(format($$ select answer_booking('%s', true) $$, pg_temp.s('i1')), 'the front desk confirms');
select throws_ok(format($$ select answer_booking('%s', false) $$, pg_temp.s('i1')), '22023', 'already_answered', 'once');
select is(booking_message(pg_temp.s('i1')) ->> 'approval', 'approved', 'and can send the message');
select pg_temp.as_admin();
select is(pg_temp.appr(pg_temp.g('t1')), 'approved/booked', 'it is booked');
select is(pg_temp.alerts('booking_request', pg_temp.g('t1')), null, 'the request alert is over');
select is(pg_temp.alerts('new_booking', pg_temp.g('t1')), 'Owner,Sami', 'and the stylist has a booking, and the owner knows');

select pg_temp.put('t2', pg_temp.ask(5, '10:00', '+971501580005', 'sami'));
select pg_temp.put('i2', pg_temp.id_of(pg_temp.g('t2'))::text);
select pg_temp.as_user('b1');
select lives_ok(format($$ select answer_booking('%s', false, 'Fully booked') $$, pg_temp.s('i2')), 'the manager declines');
select is(log_booking_message(pg_temp.s('i2'), 'declined', 'en') ->> 'kind', 'declined', 'and can send that message');
select throws_ok(format($$ select log_booking_message('%s', 'declined', 'en') $$, pg_temp.s('i1')), '22023', null, 'not for a booking that was confirmed');
select pg_temp.as_admin();
select is(pg_temp.appr(pg_temp.g('t2')), 'declined/cancelled', 'it is off');
select is(pg_temp.alerts('online_cancelled', pg_temp.g('t2')), null, 'with no "cancelled" alert to the team');
select pg_temp.as_anon();
select is(public_booking(pg_temp.g('t2')) ->> 'approval', 'declined', 'the customer is told');
select ok(exists (select 1 from public_booking_times('rules-158', pg_temp.today() + 5, array[pg_temp.s('hc')], pg_temp.s('sami')) where slot = '10:00'), 'the time is free again');

select pg_temp.put('t3', pg_temp.ask(6, '10:00', '+971501580006', 'sami'));
select pg_temp.as_admin();
select is(end_late_requests(), 0, 'nothing ends early');
update appointments set approval_until = now() - interval '1 minute' where booking_token = pg_temp.g('t3');
select is(end_late_requests(), 1, 'not answered in time: it ends');
select is(pg_temp.appr(pg_temp.g('t3')), 'timed_out/cancelled', 'the time is free');
select is(pg_temp.alerts('request_ended', pg_temp.g('t3')), 'Dina,Mona,Owner,Sami', 'and the team is told, once');
select is(pg_temp.alerts('online_cancelled', pg_temp.g('t3')), null, 'not as a cancelled booking');
select is(end_late_requests(), 0, 'a second run changes nothing');
select ok(exists (select 1 from cron.job where jobname = 'late-requests' and schedule = '*/5 * * * *'), 'looked at every 5 minutes');

-- 6. Moving, cancelling, arriving ---------------------------------------------------------------------------------------
select pg_temp.put('t4', pg_temp.ask(7, '10:00', '+971501580007', 'sami'));
select public_booking_move(pg_temp.g('t4'), pg_temp.at(7, '12:00'));
select pg_temp.as_admin();
select is(pg_temp.appr(pg_temp.g('t4')), 'waiting/booked', 'moved by the customer: it still waits');
select ok(pg_temp.alerts('booking_request', pg_temp.g('t4')) is not null, 'and the team still sees the request');
select pg_temp.as_anon();
select public_booking_cancel(pg_temp.g('t4'));
select pg_temp.as_admin();
select is((select status::text from appointments where booking_token = pg_temp.g('t4')), 'cancelled', 'taken back by the customer');
select pg_temp.put('t5', pg_temp.ask(8, '10:00', '+971501580008', 'sami'));
select pg_temp.as_admin();
select is((select count(*)::int from (select set_config('request.jwt.claims', '', true)) x), 1, 'ready');
select pg_temp.put('i5', pg_temp.id_of(pg_temp.g('t5'))::text);
select pg_temp.as_user('b2');
select check_in(pg_temp.s('i5'));
select pg_temp.as_admin();
select is(pg_temp.appr(pg_temp.g('t5')), 'approved/waiting', 'someone who has arrived needs no answer');
update appointments set approval_until = now() - interval '1 day' where booking_token = pg_temp.g('t5');
select is(end_late_requests(), 0, 'and is never sent away');
select pg_temp.as_user('b2');
select pg_temp.put('i6', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'By Phone',
  'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s('tariq'), 'scheduled_at', pg_temp.at(1, '15:00')))::text);
select is((select approval from appointments where id = pg_temp.s('i6')), null, 'what the team books is never a request');

-- 7. Reading ----------------------------------------------------------------------------------------------------------
select is((select count(*)::int from booking_rules), 1, 'the team reads its own rules');
select throws_ok(format($$ update booking_rules set days_ahead = 5 $$), '42501', null, 'and changes them only through the function');
select pg_temp.as_user('c0');
select is((select count(*)::int from booking_rules), 0, 'another salon reads none');
select pg_temp.as_anon();
select throws_ok('select * from booking_rules', '42501', null, 'nor a visitor');
select * from finish();
rollback;
