-- Release 7 A-1: The Waitlist (migration 20261231000234). One stylist works on the full day, so one booking fills a time.
-- 1. Joining on the page. 2. A time is free: one alert, to whom. 3. Offer, booked, left, over. 4. The team adds and removes.
-- 5. Who sees what. 6. Merge, delete, export, backup. 7. Moving a booking never fails because of the waitlist.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001610' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a-161-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001610' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 161","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Wait Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'wait-161', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001610' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '161') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501610001'), pg_temp.customer('co', 'Omar', '+971501610002');
create function pg_temp.join_it(p_phone text, p_day int, p_part text default 'any', p_who text default null) returns text language plpgsql as $$
begin
  perform pg_temp.as_anon();
  return public_waitlist_join(jsonb_strip_nulls(jsonb_build_object('page', 240, 'slug', 'wait-161', 'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s(p_who),
    'day', pg_temp.today() + p_day, 'part', p_part, 'name', 'Guest ' || right(p_phone, 2), 'phone', p_phone, 'language', 'es'))) ->> 'token';
end $$;
create function pg_temp.state(p_token text) returns text language sql security definer as $$ select status from waitlist where token = p_token $$;
create function pg_temp.told() returns text language sql security definer as $$
  select string_agg(m.display_name, ',' order by m.display_name, n.created_at) from notifications n join members m on m.id = n.member_id where n.type = 'waitlist_free' and n.business_id = pg_temp.s('b') $$;
create function pg_temp.book(p_who text, p_day int, p_time text, p_customer text default null) returns text language plpgsql as $$
begin
  perform pg_temp.as_user('b2');
  return create_appointment(jsonb_strip_nulls(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', case when p_customer is null then 'Guest' end, 'customer_id', pg_temp.s(p_customer),
    'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s(p_who), 'scheduled_at', pg_temp.at(p_day, p_time))));
end $$;
-- A day with every hour taken: one long break for both, but the bookings made here.
create function pg_temp.fill(p_day int) returns void language plpgsql security definer as $$
begin
  insert into appointments (business_id, branch_id, source, status, customer_name, employee_id, scheduled_at, duration_min, business_date)
  select pg_temp.s('b'), pg_temp.s('br'), 'staff', 'booked', 'Full', e, x, 30, pg_temp.today() + p_day
  from unnest(array[pg_temp.s('sami'), pg_temp.s('tariq')]) e, generate_series(pg_temp.at(p_day, '00:00'), pg_temp.at(p_day, '23:30'), interval '30 minutes') x;
end $$;
create function pg_temp.off(p_day int, p_time text, p_who text default 'sami') returns void language plpgsql as $$
begin
  perform pg_temp.as_admin();
  perform set_config('t.x', (select id::text from appointments where customer_name = 'Full' and scheduled_at = pg_temp.at(p_day, p_time) and employee_id = pg_temp.s(p_who)), false);
  perform pg_temp.as_user('b2');
  perform cancel_appointment(pg_temp.s('x'), 'Sick');
end $$;

select pg_temp.fill(4), pg_temp.fill(5);
-- 1. Joining ----------------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select throws_ok($$ select pg_temp.join_it('+971501610011', 4) $$, 'P0002', 'booking_unavailable', 'off until the owner turns it on');
select ok(not coalesce((public_booking_page('wait-161') #>> '{salon,waitlist}')::boolean, false), 'and the page does not offer it');
select pg_temp.as_user('a0');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":30,"waitlist_on":true}');
select pg_temp.as_anon();
select is(public_booking_page('wait-161') #>> '{salon,waitlist}', 'true', 'now it does');
select is((select count(*)::int from public_booking_times('wait-161', pg_temp.today() + 4, array[pg_temp.s('hc')])), 0, 'the day is full');
select pg_temp.put('w1', pg_temp.join_it('+971501610011', 4, 'morning'));
select is(pg_temp.state(pg_temp.g('w1')), 'waiting', 'a customer joins for the morning');
select pg_temp.put('w1b', pg_temp.join_it('+971501610011', 4, 'morning'));
select is(pg_temp.cnt('waitlist'), 1, 'joining twice keeps one place');
select throws_ok($$ select pg_temp.join_it('+971501610011', 40) $$, '22023', 'invalid_input', 'only days that can be booked');
select throws_ok($$ select pg_temp.join_it('123', 4) $$, '22023', 'invalid_phone', 'with a real phone number');
select pg_temp.join_it('+971501610011', 5), pg_temp.join_it('+971501610011', 6);
select throws_ok($$ select pg_temp.join_it('+971501610011', 7) $$, '22023', 'please_call', 'three days at most');

-- 2. A time is free ---------------------------------------------------------------------------------------------------
select pg_temp.off(4, '18:00');
select is(pg_temp.told(), null, 'a free evening is nothing for someone who waits for the morning');
select pg_temp.off(4, '10:00');
select is(pg_temp.told(), 'Dina,Mona,Owner', 'a free morning: one alert each for the front desk, the manager and the owner');
select pg_temp.as_admin();
select is((select data ->> 'count' from notifications where type = 'waitlist_free' limit 1), '1', 'one person fits');
select pg_temp.as_user('b2');
select is((select string_agg((x ->> 'customer_name') || ' ' || (x ->> 'fits'), ', ' order by x ->> 'day') from jsonb_array_elements(waitlist_open(pg_temp.s('br'))) x),
  'Guest 11 true, Guest 11 false, Guest 11 true', 'the list says who fits now');
select pg_temp.put('i1', (select x ->> 'id' from jsonb_array_elements(waitlist_open(pg_temp.s('br'))) x order by x ->> 'day' limit 1));
select is((select string_agg(slot, ' ') from waitlist_free(pg_temp.s('i1'))), '10:00', 'and which times');

-- 3. Offer, booked, left, over ------------------------------------------------------------------------------------------
select throws_ok(format($$ select waitlist_offer('%s', '%s') $$, pg_temp.s('i1'), pg_temp.at(4, '09:00')), '23P01', 'slot_taken', 'only a time that is free');
select lives_ok(format($$ select waitlist_offer('%s', '%s') $$, pg_temp.s('i1'), pg_temp.at(4, '10:00')), 'the front desk offers 10:00');
select is(pg_temp.state(pg_temp.g('w1b')), 'offered', 'it is marked');
select pg_temp.as_admin();
select pg_temp.put('cg', (select customer_id::text from waitlist where id = pg_temp.s('i1')));
select pg_temp.book('sami', 4, '10:00', 'cg');
select is(pg_temp.state(pg_temp.g('w1b')), 'booked', 'booked: off the list by itself');
select throws_ok(format($$ select waitlist_offer('%s', '%s') $$, pg_temp.s('i1'), pg_temp.at(4, '10:00')), '22023', 'invalid_status', 'and not offered again');
select pg_temp.put('w2', pg_temp.join_it('+971501610012', 5, 'evening', 'tariq'));
select pg_temp.off(5, '18:00', 'sami');
select pg_temp.as_user('b2');
select is((select x ->> 'fits' from jsonb_array_elements(waitlist_open(pg_temp.s('br'))) x where x ->> 'customer_name' = 'Guest 12'), 'false', 'waiting for Tariq, not for Sami');
select pg_temp.as_anon();
select public_waitlist_leave(pg_temp.g('w2'));
select is(pg_temp.state(pg_temp.g('w2')), 'left', 'they leave by their own link');
select throws_ok($$ select public_waitlist_leave('nonsense') $$, '22023', 'invalid_token', 'no other way');
select pg_temp.as_admin();
insert into waitlist (business_id, branch_id, customer_id, service_ids, day) values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('co'), array[pg_temp.s('hc')], pg_temp.today() - 1);
select is(end_old_waitlist(), 1, 'a day that is over ends its entries');
select is(end_old_waitlist(), 0, 'once');

-- 4. The team ---------------------------------------------------------------------------------------------------------
create function pg_temp.add_it(p_user text, p_more jsonb default '{}') returns uuid language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return waitlist_add(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('cr'), 'service_ids', jsonb_build_array(pg_temp.s('hc')), 'day', pg_temp.today() + 5, 'note', 'After work') || p_more);
end $$;
select throws_ok($$ select pg_temp.add_it('b3') $$, '42501', 'not_allowed', 'a stylist does not run the list');
select throws_ok($$ select pg_temp.add_it('b5') $$, '42501', 'not_allowed', 'nor the accountant');
select throws_ok($$ select pg_temp.add_it('c0') $$, '42501', 'not_allowed', 'nor another salon');
select throws_ok($$ select pg_temp.add_it('b2', '{"service_ids":[]}') $$, '22023', 'services_required', 'for something');
select throws_ok($$ select pg_temp.add_it('b2', '{"day":"2020-01-01"}') $$, '22023', 'invalid_input', 'on a day to come');
select pg_temp.put('i3', pg_temp.add_it('b2')::text);
select is((select x ->> 'note' from jsonb_array_elements(waitlist_open(pg_temp.s('br'))) x where x ->> 'id' = pg_temp.g('i3')), 'After work', 'the front desk adds Rania');
select waitlist_remove(pg_temp.s('i3'));
select is((select status from waitlist where id = pg_temp.s('i3')), 'left', 'and takes her off');
select pg_temp.put('i4', pg_temp.add_it('b1')::text);

-- 5. Who sees what ----------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select throws_ok('select token from waitlist', '42501', null, 'the private link stays with the customer');
select throws_ok($$ update waitlist set status = 'left' $$, '42501', null, 'and nobody writes past the functions');
select pg_temp.as_user('b3');
select is((select count(*)::int from (select id from waitlist) x), 0, 'a stylist reads none');
select throws_ok(format($$ select waitlist_open('%s') $$, pg_temp.s('br')), '42501', 'not_allowed', 'nor the list');
select pg_temp.as_user('c0');
select is((select count(*)::int from (select id from waitlist) x), 0, 'nor another salon');
select throws_ok(format($$ select waitlist_free('%s') $$, pg_temp.s('i4')), '42501', 'not_allowed', 'nor its times');
select pg_temp.as_anon();
select throws_ok('select id from waitlist', '42501', null, 'nor a visitor');

-- 6. Records ----------------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select merge_customers(pg_temp.s('br'), pg_temp.s('co'), pg_temp.s('cr'));
select pg_temp.as_admin();
select ok((select customer_id in (pg_temp.s('co'), pg_temp.s('cr')) and customer_id = customer_now(pg_temp.s('b'), pg_temp.s('cr')) from waitlist where id = pg_temp.s('i4')), 'a merge takes the waitlist along');
select is((select count(*)::int from unnest(array['booking_rules', 'service_option_groups', 'service_options', 'appointment_options', 'service_staff_prices', 'waitlist']) x
           where not exists (select 1 from export_files() f where f::text like '(' || x || ',%')), 0, 'the salon''s backup has the six new lists');

-- 7. The waitlist never stands in the way -----------------------------------------------------------------------------------
create or replace function public.waitlist_wake(p_branch uuid, p_day date, p_key text) returns void language plpgsql set search_path = public as $$ begin raise exception 'broken'; end $$;
select lives_ok($$ select pg_temp.off(5, '12:00') $$, 'a booking is cancelled even if the waitlist breaks');
select * from finish();
rollback;
