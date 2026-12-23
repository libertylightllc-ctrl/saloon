-- Home Service (Release 4, owner, 23 Dec 2026; migrations 20261225000192–195). A UAE salon, VAT 5% on top of prices; a
-- haircut AED 100, at the salon or at home; an area of 10 km around the salon at AED 3 per km, minimum AED 50.
-- 1. Off: everything as before. 2. Areas and fees. 3. Booking: travel is busy time. 4. The booking page.
-- 5. The plan's own example: 123.90 in cash, with the stylist, then in the drawer. 6. Discounts, points, commission, tax.
-- 7. Refunds. 8. Packages at home. 9. Who sees what. 10. Merging, deleting, the backup. 11. Starter. 12. Help.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001360' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'home-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001360' || p)::uuid,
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

select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Elsewhere","owner_name":"Other","mode":"gents"}') ->> 'business_id'), false);
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Home Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"on","trn":"100000000000003"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select pg_temp.as_admin();
update branches set tax_inclusive = false, opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'home-salon-136',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001360' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'home') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role <> 'accountant' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, case p_role when 'staff' then 'staff' else p_role end, 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_cat text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
  values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1),
          p_name, p_price, 30, p_cat) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.service('hc', 'Haircut HM', 10000, 'hair_service'), pg_temp.service('sh', 'Shave HM', 4000, 'hair_service'),
       pg_temp.service('sp', 'Salon Only HM', 8000, 'hair_service');
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.customer('cr', 'Rania', '+971501360001'), pg_temp.customer('co', 'Omar', '+971501360002'),
       pg_temp.customer('cd', 'Rania Again', '+971501360003');
create function pg_temp.today() returns date language sql as $$ select branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
-- An address and a pin some km north of the salon's pin (25.0, 55.0); one degree of latitude is 111.195 km.
create function pg_temp.addr(p_km numeric) returns jsonb language sql as $$
  select jsonb_build_object('address', jsonb_build_object('country_code', 'AE', 'lines',
    jsonb_build_object('emirate', 'Dubai', 'area', 'Test Area', 'building', 'Villa ' || p_km), 'note', 'Ring twice')
    || case when p_km is null then '{"lines":{"area":"No Pin"}}'::jsonb
            else jsonb_build_object('lat', round(25 + p_km / 111.19493, 6), 'lng', 55) end)
$$;
create function pg_temp.book(p_user text, p_customer text, p_employee text, p_at timestamptz, p_home jsonb default null,
                             p_services text[] default '{hc}') returns uuid language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return create_appointment(jsonb_strip_nulls(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking',
    'customer_id', pg_temp.s(p_customer), 'employee_id', pg_temp.s(p_employee), 'scheduled_at', p_at, 'home', p_home,
    'service_ids', (select jsonb_agg(pg_temp.s(x)) from unnest(p_services) x))));
end $$;
create function pg_temp.free(p_employee text, p_day int, p_travel int) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '-')
  from available_slots(pg_temp.s('br'), pg_temp.today() + p_day, 30, pg_temp.s(p_employee), false, p_travel)
  where available and slot between '08:00' and '15:30' $$;
create function pg_temp.bal(p_key text) returns bigint language sql security definer as $$
  select coalesce(sum(l.debit_minor - l.credit_minor), 0)::bigint from journal_lines l join accounts a on a.id = l.account_id
  where a.business_id = pg_temp.s('b') and a.system_key = p_key $$;
create function pg_temp.balanced() returns boolean language sql security definer as $$
  select not exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = pg_temp.s('b')
                     group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) $$;
create function pg_temp.pay(p_user text, p_appointment uuid, p_lines jsonb, p_paid jsonb, p_more jsonb default '{}')
returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_id', p_appointment, 'lines', p_lines,
    'payments', p_paid) || p_more);
end $$;
create function pg_temp.cut(p_key text default 'hc') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s(p_key), 'booked', true)) $$;
create function pg_temp.cash(p bigint, p_method text default 'cash') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('method', p_method, 'amount_minor', p)) $$;
create function pg_temp.lines(p_sale uuid) returns text language sql security definer as $$
  select string_agg(kind || ' ' || net_minor || '/' || vat_minor, ', ' order by kind::text) from sale_lines where sale_id = p_sale $$;

-- 1. Off --------------------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select ok(not (public_booking_page('home-salon-136') ? 'home'), 'off: the booking page has nothing about home');
select ok(not (public_booking_page('home-salon-136') -> 'services' -> 0 ? 'place'), 'nor its services');
select is(public_home_quote('home-salon-136', 25.01, 55, array[pg_temp.s('hc')]), null, 'nor a fee');
select is((select count(*)::int from public_booking_slots('home-salon-136', pg_temp.today() + 3, array[pg_temp.s('hc')], null, true)), 0,
  'nor free times at home');
select throws_ok(format($$ select public_book(%L) $$, jsonb_build_object('slug', 'home-salon-136', 'service_ids',
  jsonb_build_array(pg_temp.s('hc')), 'starts_at', pg_temp.at(3, '10:00'), 'name', 'Guest', 'phone', '+971501369999', 'home', pg_temp.addr(6))),
  '22023', 'home_unavailable', 'nor a booking');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), pg_temp.addr(6)) $$, '22023', 'home_off', 'nor by the front desk');
select pg_temp.as_user('a0');
select ok(not (closing_preview(pg_temp.s('br')) ? 'with_stylists'), 'the closing is as before');
select pg_temp.as_admin();
select is((select count(*)::int from accounts where business_id = pg_temp.s('b') and system_key in ('stylist_cash', 'travel_fees')), 0,
  'and the books have no new account');

-- 2. The owner sets it up ---------------------------------------------------------------------------------------------
select pg_temp.as_user('b1');
select throws_ok(format($$ select save_home_service('%s', '{"home_service":true}') $$, pg_temp.s('br')), '42501', 'not_allowed', 'not a manager');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_home_service('%s', '{"travel_min":300}') $$, pg_temp.s('br')), '22023', 'invalid_setting: travel_min', 'at most four hours');
select throws_ok(format($$ select save_home_service('%s', '{"travel_tax":"free"}') $$, pg_temp.s('br')), '22023', 'invalid_setting: travel_tax', 'a known tax rule');
select throws_ok(format($$ select save_home_service('%s', '{"lat":25}') $$, pg_temp.s('br')), '22023', 'invalid_pin', 'a whole pin');
select throws_ok(format($$ select save_home_service('%s', '{"tax_inclusive":true}') $$, pg_temp.s('br')), '22023', 'unknown_setting: tax_inclusive', 'only its own settings');
create function pg_temp.area(p jsonb) returns uuid language sql as $$
  select save_area(jsonb_build_object('branch_id', pg_temp.s('br'), 'name', 'Ten km', 'shape', 'radius', 'radius_m', 10000,
    'fee_kind', 'per_km', 'fee_minor', 300, 'min_order_minor', 5000) || p) $$;
select throws_ok($$ select pg_temp.area('{}') $$, '22023', 'branch_pin_required', 'an area needs the salon''s pin');
select lives_ok(format($$ select save_home_service('%s', '{"home_service":true,"lat":25,"lng":55}') $$, pg_temp.s('br')), 'on, with the pin');
select is((select string_agg(code || ' ' || name, ', ' order by code) from accounts where business_id = pg_temp.s('b')
           and system_key in ('stylist_cash', 'travel_fees')), '1050 Cash with stylists, 4300 Travel fees', 'two accounts');
select lives_ok(format($$ select save_home_service('%s', '{"home_service":true}') $$, pg_temp.s('br')), 'again');
select is((select count(*)::int from accounts where business_id = pg_temp.s('b') and system_key in ('stylist_cash', 'travel_fees')), 2, 'still two');
select pg_temp.as_admin();
select is(help_setup_checks_for(pg_temp.s('br'), 'owner') @> array['home_no_area', 'home_no_service'], true, 'Help: no area and no service at home yet');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.area('{"shape":"drawn","points":[[25,55],[25.1,55]]}') $$, '22023', 'invalid_area', 'a shape has three corners');
select throws_ok($$ select pg_temp.area('{"shape":"drawn","points":[[25,55],[95,55],[25,56]]}') $$, '22023', 'invalid_area', 'on earth');
select throws_ok($$ select pg_temp.area('{"radius_m":50}') $$, '22023', 'invalid_area', 'a circle is at least 100 m');
select throws_ok($$ select pg_temp.area('{"fee_minor":-1}') $$, '22023', 'invalid_amount', 'no fee below zero');
select set_config('t.area', pg_temp.area('{}')::text, false);
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.area('{}') $$, '42501', 'not_allowed', 'a manager can''t add one');
select throws_ok(format($$ insert into service_areas (business_id, branch_id, name, shape, radius_m, fee_kind, fee_minor)
  values ('%s', '%s', 'x', 'radius', 1000, 'fixed', 0) $$, pg_temp.s('b'), pg_temp.s('br')), '42501', null, 'nor write the table');
select pg_temp.as_admin();
select is((select distance_m || ' ' || fee_minor from area_for(pg_temp.s('br'), 25.053959, 55)), '6000 1800', '6 km × AED 3 = 18.00');
select is((select fee_minor from area_for(pg_temp.s('br'), 25.0555, 55)), 1860::bigint, '6.17 km is counted as 6.2');
select is((select area_id from area_for(pg_temp.s('br'), 25.2, 55)), null, '22 km: outside');
select is(travel_fee_for('per_mile', 500, 8047), 2500::bigint, '5 miles × 5.00');
select is(travel_fee_for('fixed', 2500, 8047), 2500::bigint, 'a fixed fee');
select pg_temp.as_user('a0');
select set_config('t.area2', pg_temp.area('{"name":"Near","shape":"drawn","points":[[24.95,54.95],[25.06,54.95],[25.06,55.05],[24.95,55.05]],"fee_kind":"fixed","fee_minor":1000}')::text, false);
select pg_temp.as_admin();
select is((select fee_minor from area_for(pg_temp.s('br'), 25.053959, 55)), 1000::bigint, 'inside two areas: the lower fee');
select is((select fee_minor from area_for(pg_temp.s('br'), 25.07, 55)), 2340::bigint, 'outside the shape: the circle');
select pg_temp.as_user('a0');
select lives_ok($$ select delete_area(pg_temp.s('area2')) $$, 'an area deleted');
select set_config('t.cat', (select category_id::text from services where id = pg_temp.s('hc')), false);
create function pg_temp.place(p_key text, p_name text, p_price bigint, p jsonb) returns uuid language sql as $$
  select save_service(jsonb_build_object('id', pg_temp.s(p_key), 'business_id', pg_temp.s('b'), 'category_id', pg_temp.s('cat'),
    'name', p_name, 'price_minor', p_price, 'duration_min', 30) || p) $$;
select lives_ok($$ select pg_temp.place('hc', 'Haircut HM', 10000, '{"place":"both"}') $$, 'a haircut, salon or home');
select lives_ok($$ select pg_temp.place('sh', 'Shave HM', 4000, '{"place":"home","home_price_minor":6000,"home_duration_min":45}') $$, 'a shave at home only, its own price and time');
select throws_ok($$ select pg_temp.place('sh', 'Shave HM', 4000, '{"place":"park"}') $$, '22023', 'invalid_place', 'a known place');
select lives_ok($$ select pg_temp.place('sh', 'Shave HM', 4000, '{}') $$, 'saved by an app that doesn''t know places');
select is((select place || ' ' || home_price_minor || ' ' || home_duration_min from services where id = pg_temp.s('sh')), 'home 6000 45', 'which changes nothing');
select pg_temp.as_admin();
select is(help_setup_checks_for(pg_temp.s('br'), 'owner') && array['home_no_pin', 'home_no_area', 'home_no_service'], false, 'Help: all set');

-- 3. Booking ----------------------------------------------------------------------------------------------------------
insert into rosters (employee_id, business_id, weekday, start_time, end_time)
select pg_temp.s('eb3'), pg_temp.s('b'), d, '09:00', '14:00' from generate_series(0, 6) d;
select pg_temp.as_user('b2');
select is(pg_temp.free('eb3', 3, 0), '09:00 09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00 13:30', 'at the salon: the whole shift');
select is(pg_temp.free('eb3', 3, 30), '09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00', 'at home: the way there and back fits in the shift');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '09:00'), pg_temp.addr(6)) $$, '22023', 'travel_outside_hours', 'not at 9, when the shift starts');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), pg_temp.addr(6), '{sp}') $$, '22023', 'service_place', 'a salon service can''t go home');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), null, '{sh}') $$, '22023', 'service_place', 'nor a home one be at the salon');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), pg_temp.addr(null)) $$, '22023', 'fee_required', 'no pin: the front desk types the fee');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), pg_temp.addr(22)) $$, '22023', 'fee_required', 'outside the areas too');
select throws_ok($$ select pg_temp.book('b3', 'cr', 'eb3', pg_temp.at(3, '10:00'), pg_temp.addr(6) || '{"fee_minor":0}') $$, '42501', 'not_allowed', 'a stylist can''t type one');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '10:00'), '{"address":{"lines":{}}}') $$, '22023', 'address_required', 'an address is needed');
select set_config('t.v1', pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(3, '11:00'), pg_temp.addr(6))::text, false);
select is((select fee_minor || ' ' || distance_m || ' ' || travel_before_min || ' ' || travel_after_min || ' ' || fee_by_hand
           from home_visits where appointment_id = pg_temp.s('v1')), '1800 6000 30 30 false', 'booked at 11: 18.00, 6 km, half an hour each way');
select is((select count(*)::int from customer_addresses where customer_id = pg_temp.s('cr')), 1, 'the address is kept');
select is(pg_temp.free('eb3', 3, 0), '09:00 09:30 10:00 12:00 12:30 13:00 13:30', 'busy from 10:30 to 12:00 for the salon');
select is(pg_temp.free('eb3', 3, 30), '09:30 10:00 12:00 12:30 13:00', 'for another home visit too: travel between two is counted once');
select throws_ok($$ select pg_temp.book('b2', 'co', 'eb3', pg_temp.at(3, '11:30')) $$, '23P01', 'slot_taken', 'nothing at the salon on the way back');
select set_config('t.v2', pg_temp.book('b2', 'co', 'eb3', pg_temp.at(3, '12:00'), pg_temp.addr(null) || '{"fee_minor":2500,"travel_min":15}')::text, false);
select is((select fee_minor || ' ' || fee_by_hand || ' ' || coalesce(distance_m::text, '-') || ' ' || travel_before_min from home_visits
           where appointment_id = pg_temp.s('v2')), '2500 true - 15', 'an address without a pin, a typed fee, its own travel time');
select is((select string_agg(to_char(scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || travel_before_min, ', ' order by scheduled_at)
           from busy_times(pg_temp.s('br'), pg_temp.today() + 3)), '11:00 30, 12:00 15', 'the calendar has the travel');
select throws_ok($$ select move_appointment(pg_temp.s('v2'), pg_temp.at(3, '10:30'), pg_temp.s('eb3')) $$, null, null, 'can''t move into the travel');
select lives_ok($$ select move_appointment(pg_temp.s('v2'), pg_temp.at(4, '12:00'), pg_temp.s('eb3')) $$, 'another day is fine');
select is((select fee_minor from home_visits where appointment_id = pg_temp.s('v2')), 2500::bigint, 'and keeps its fee');
select lives_ok($$ select set_visit_address(pg_temp.s('v2'), pg_temp.addr(8)) $$, 'a new address');
select is((select fee_minor || ' ' || fee_by_hand || ' ' || travel_before_min from home_visits where appointment_id = pg_temp.s('v2')), '2400 false 15', 'the fee is worked out again');
select pg_temp.as_user('b3');
select throws_ok($$ select set_visit_address(pg_temp.s('v1'), pg_temp.addr(1)) $$, '42501', 'not_allowed', 'not by a stylist');
select pg_temp.as_user('a0');
select lives_ok($$ select pg_temp.area(jsonb_build_object('id', pg_temp.s('area'), 'fee_minor', 900)) $$, 'the owner raises the fee');
select is((select fee_minor from home_visits where appointment_id = pg_temp.s('v1')), 1800::bigint, 'a booked visit keeps its own');
select pg_temp.area(jsonb_build_object('id', pg_temp.s('area')));

-- 4. The booking page -------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select is(public_booking_page('home-salon-136') -> 'home' -> 'areas' -> 0 ->> 'fee_minor', '300', 'the page has the areas');
select is((select x ->> 'home_price_minor' from jsonb_array_elements(public_booking_page('home-salon-136') -> 'services') x where x ->> 'name' = 'Shave HM'), '6000', 'and the price at home');
select is(public_home_quote('home-salon-136', 25.053959, 55, array[pg_temp.s('hc')]),
  '{"inside":true,"distance_m":6000,"fee_minor":1800,"min_order_minor":5000,"order_minor":10000,"enough":true}'::jsonb, 'the fee before the time');
select is(public_home_quote('home-salon-136', 25.2, 55, array[pg_temp.s('hc')]), '{"inside":false}'::jsonb, 'outside: said so');
select ok((select min(starts_at) >= now() + interval '60 minutes' from public_booking_slots('home-salon-136', pg_temp.today(), array[pg_temp.s('hc')], null, true)) is not false,
  'today: time to travel first');
create function pg_temp.web(p_time text, p_home jsonb, p_service text default 'hc', p_phone text default '+971501369001') returns jsonb language sql as $$
  select public_book(jsonb_build_object('slug', 'home-salon-136', 'service_ids', jsonb_build_array(pg_temp.s(p_service)),
    'employee_id', pg_temp.s('eb3'), 'starts_at', pg_temp.at(5, p_time), 'name', 'Web Guest', 'phone', p_phone, 'home', p_home)) $$;
select throws_ok($$ select pg_temp.web('10:00', pg_temp.addr(22)) $$, '22023', 'outside_area', 'no booking outside the areas');
select throws_ok($$ select pg_temp.web('10:00', pg_temp.addr(null)) $$, '22023', 'pin_required', 'nor without a pin');
select throws_ok($$ select pg_temp.web('10:00', pg_temp.addr(6) || '{"fee_minor":1700}') $$, '22023', 'fee_changed', 'nor at a fee that changed');
select throws_ok($$ select pg_temp.web('09:00', pg_temp.addr(6)) $$, null, null, 'nor at 9, before the travel');
select pg_temp.as_admin();
update service_areas set min_order_minor = 12000 where id = pg_temp.s('area');
select pg_temp.as_anon();
select throws_ok($$ select pg_temp.web('10:00', pg_temp.addr(6)) $$, '22023', 'min_order: 12000', 'nor under the minimum');
select pg_temp.as_admin();
update service_areas set min_order_minor = 5000 where id = pg_temp.s('area');
select pg_temp.as_anon();
select set_config('t.web', pg_temp.web('10:00', pg_temp.addr(6) || '{"fee_minor":1800,"travel_min":0}')::text, false);
select pg_temp.as_admin();
select set_config('t.vw', (select a.id::text from appointments a join home_visits h on h.appointment_id = a.id
                           where a.branch_id = pg_temp.s('br') and a.source = 'app'), false);
select is((select a.status || ' ' || h.fee_minor || ' ' || h.travel_before_min from appointments a join home_visits h on h.appointment_id = a.id
           where a.id = pg_temp.s('vw')), 'booked 1800 30', 'booked straight away; the travel time is the salon''s');
select set_config('t.tok', (select booking_token from appointments where id = pg_temp.s('vw')), false);
select pg_temp.as_anon();
select is(public_booking(current_setting('t.tok')) -> 'home' ->> 'fee_minor', '1800', 'the customer''s link has the fee and address');
select ok(not exists (select 1 from public_booking_move_slots(current_setting('t.tok'), pg_temp.today() + 3) where slot in ('09:00', '10:30', '11:00', '11:30')),
  'Change Time keeps clear of the other visit and the travel');

-- 5. The plan's example -----------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select set_config('t.drawer', (closing_preview(pg_temp.s('br')) ->> 'expected_cash_minor'), false);
select pg_temp.as_user('b3');
select throws_ok($$ select pg_temp.pay('b3', pg_temp.s('v1'), pg_temp.cut(), pg_temp.cash(12390)) $$, '42501', 'not_allowed', 'a stylist takes no payment until allowed');
select pg_temp.as_user('a0');
select save_home_service(pg_temp.s('br'), '{"staff_home_pay":true}');
select throws_ok($$ select pg_temp.pay('b4', pg_temp.s('v1'), pg_temp.cut(), pg_temp.cash(12390)) $$, '42501', 'not_allowed', 'only at their own visit');
select pg_temp.as_user('b4');
select throws_ok(format($$ select create_sale('{"branch_id":"%s","lines":[{"kind":"service","service_id":"%s"}],"payments":[{"method":"cash","amount_minor":10500}]}') $$,
  pg_temp.s('br'), pg_temp.s('hc')), '42501', 'not_allowed', 'and nothing else');
select pg_temp.as_user('b3');
select is(visit_step(pg_temp.s('v1'), 'on_my_way') ->> 'status', 'booked', 'On My Way');
select is(visit_step(pg_temp.s('v1'), 'arrived') ->> 'status', 'in_progress', 'Arrived');
select pg_temp.as_user('b4');
select throws_ok($$ select visit_step(pg_temp.s('v1'), 'done') $$, '42501', 'not_allowed', 'not someone else''s');
select set_config('t.s1', pg_temp.pay('b3', pg_temp.s('v1'), pg_temp.cut(), pg_temp.cash(12390))::text, false);
create function pg_temp.sale(p text) returns uuid language sql as $$ select (current_setting('t.' || p)::jsonb ->> 'sale_id')::uuid $$;
select is(current_setting('t.s1')::jsonb ->> 'stylist_cash_minor', '12390', 'paid 123.90, with the stylist');
select pg_temp.as_admin();
select is((select subtotal_minor || ' ' || vat_minor || ' ' || total_minor from sales where id = pg_temp.sale('s1')), '11800 590 12390', '100 + 18, VAT 5.90, 123.90');
select is(pg_temp.lines(pg_temp.sale('s1')), 'service 10500/500, travel_fee 1890/90', 'the travel fee is its own line');
select is(pg_temp.bal('stylist_cash') || ' ' || pg_temp.bal('travel_fees'), '12390 -1800', 'the books: with stylists 123.90, travel fees 18.00');
select ok((select done_at is not null from home_visits where appointment_id = pg_temp.s('v1')), 'the visit is done');
select pg_temp.as_user('a0');
select is(closing_preview(pg_temp.s('br')) ->> 'expected_cash_minor', current_setting('t.drawer'), 'the drawer is unchanged');
select is((closing_preview(pg_temp.s('br')) -> 'with_stylists' -> 0 ->> 'full_name') || ' ' || (closing_preview(pg_temp.s('br')) -> 'with_stylists' -> 0 ->> 'amount_minor'),
  'Sami 12390', 'With Sami: AED 123.90');
select set_config('t.k1', (select id::text from stylist_cash where sale_id = pg_temp.sale('s1')), false);
select pg_temp.as_user('b3');
select is((select count(*)::int from stylist_cash), 1, 'the stylist sees what they hold');
select throws_ok($$ select hand_in_cash(pg_temp.s('br'), array[pg_temp.s('k1')]) $$, '42501', 'not_allowed', 'but doesn''t take it in');
select pg_temp.as_user('b4');
select is((select count(*)::int from stylist_cash), 0, 'another stylist sees none of it');
select pg_temp.as_user('b2');
select is(hand_in_cash(pg_temp.s('br'), array[pg_temp.s('k1')]), '{"amount_minor":12390,"visits":1}'::jsonb, 'Cash Handed In, by the front desk');
select throws_ok($$ select hand_in_cash(pg_temp.s('br'), array[pg_temp.s('k1')]) $$, '22023', 'already_handed_in', 'once');
select pg_temp.as_user('a0');
select is((closing_preview(pg_temp.s('br')) ->> 'expected_cash_minor')::bigint, current_setting('t.drawer')::bigint + 12390, 'the drawer goes up 123.90');
select ok(not (closing_preview(pg_temp.s('br')) ? 'with_stylists'), 'nobody holds cash');
select is(pg_temp.bal('stylist_cash'), 0::bigint, 'the account is empty');
select ok(exists (select 1 from audit_log where entity_type = 'stylist_cash' and entity_id = pg_temp.s('k1')), 'written in the activity log');

-- 6. Discounts, points, commission, tax -------------------------------------------------------------------------------
select pg_temp.as_admin();
insert into loyalty_settings (business_id, points_on, all_branches) values (pg_temp.s('b'), true, true)
on conflict (business_id) do update set points_on = true, all_branches = true;
select set_config('t.v3', pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(6, '10:00'), pg_temp.addr(6), '{hc,sh}')::text, false);
select is((select string_agg(price_minor || ' ' || duration_min, ', ' order by price_minor) from appointment_services where appointment_id = pg_temp.s('v3')),
  '6000 45, 10000 30', 'home prices and times');
select is((select count(*)::int from customer_addresses where customer_id = pg_temp.s('cr')), 1, 'the same address is not kept twice');
-- 160.00 less 16.00 = 144.00, plus 18.00 travel = 162.00, VAT 8.10: 170.10.
select set_config('t.s3', pg_temp.pay('a0', pg_temp.s('v3'), pg_temp.cut() || pg_temp.cut('sh'), pg_temp.cash(17010, 'card'),
  '{"discount_minor":1600}')::text, false);
select pg_temp.as_admin();
select is(pg_temp.lines(pg_temp.sale('s3')), 'service 9450/450, service 5670/270, travel_fee 1890/90', 'a discount of 16.00 leaves the travel fee alone');
select is((select count(*)::int from stylist_cash where sale_id = pg_temp.sale('s3')), 0, 'a card payment is with nobody');
select is((select employee_id from sale_lines where sale_id = pg_temp.sale('s3') and kind = 'travel_fee'), null, 'no commission on the travel fee');
select pg_temp.as_user('a0');
select save_home_service(pg_temp.s('br'), '{"travel_commission":true,"travel_tax":"none"}');
select set_config('t.v4', pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(7, '10:00'), pg_temp.addr(6))::text, false);
select throws_ok($$ select pg_temp.pay('b2', pg_temp.s('v4'), pg_temp.cut(), pg_temp.cash(12390)) $$, '22023', null, 'no tax on the travel: 123.00, not 123.90');
select set_config('t.s4', pg_temp.pay('b2', pg_temp.s('v4'), pg_temp.cut(), pg_temp.cash(12300), '{"cash_in_drawer":true}')::text, false);
select pg_temp.as_admin();
select is(pg_temp.lines(pg_temp.sale('s4')), 'service 10500/500, travel_fee 1800/0', '105.00 and 18.00 without tax');
select is((select employee_id from sale_lines where sale_id = pg_temp.sale('s4') and kind = 'travel_fee'), pg_temp.s('eb3'), 'it counts for commission when the owner says so');
select is((select count(*)::int from stylist_cash where sale_id = pg_temp.sale('s4')), 0, 'the front desk said the cash is in the drawer');
select pg_temp.as_user('a0');
select save_home_service(pg_temp.s('br'), '{"travel_commission":false,"travel_tax":"as_services"}');

-- 7. Refunds ----------------------------------------------------------------------------------------------------------
select set_config('t.fees', pg_temp.bal('travel_fees')::text, false);
select refund_sale(jsonb_build_object('sale_id', pg_temp.sale('s1'), 'amount_minor', 6195, 'method', 'cash', 'reason', 'Half back'));
select is(pg_temp.bal('travel_fees') - current_setting('t.fees')::bigint, 900::bigint, 'half back: half the travel fee');
select refund_sale(jsonb_build_object('sale_id', pg_temp.sale('s1'), 'amount_minor', 6195, 'method', 'cash', 'reason', 'The rest'));
select is(pg_temp.bal('travel_fees') - current_setting('t.fees')::bigint, 1800::bigint, 'all of it with the rest');
select ok(pg_temp.balanced(), 'every entry balances');

-- 8. Packages ---------------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
update loyalty_settings set points_on = false where business_id = pg_temp.s('b');
select pg_temp.as_user('a0');
create function pg_temp.pack(p_id text, p_home boolean) returns text language sql as $$
  select save_package(jsonb_strip_nulls(jsonb_build_object('id', p_id, 'business_id', pg_temp.s('b'), 'name', 'Ten Cuts', 'price_minor', 80000,
    'valid_months', 3, 'shareable', true, 'all_branches', true, 'at_home', p_home,
    'items', jsonb_build_array(jsonb_build_object('service_id', pg_temp.s('hc'), 'sessions', 10)))))::text $$;
select set_config('t.pno', pg_temp.pack(null, false), false);
select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'payments', pg_temp.cash(84000, 'card'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', pg_temp.s('pno')))));
select pg_temp.pack(current_setting('t.pno'), true);
select pg_temp.as_admin();
select is((select at_home from customer_packages where customer_id = pg_temp.s('co')), false, 'a package keeps the rule it was sold with');
select set_config('t.item', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id
                             where k.customer_id = pg_temp.s('co')), false);
create function pg_temp.use_it() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', pg_temp.s('item'), 'service_id', pg_temp.s('hc'))) $$;
select set_config('t.v5', pg_temp.book('b2', 'co', 'eb3', pg_temp.at(8, '10:00'), pg_temp.addr(6))::text, false);
select throws_ok($$ select pg_temp.pay('b2', pg_temp.s('v5'), pg_temp.use_it(), pg_temp.cash(1890)) $$, '22023', 'package_not_at_home', 'not at home');
select pg_temp.as_admin();
update customer_packages set at_home = true where customer_id = pg_temp.s('co');
select set_config('t.s5', pg_temp.pay('b2', pg_temp.s('v5'), pg_temp.use_it(), pg_temp.cash(1890))::text, false);
select is(current_setting('t.s5')::jsonb ->> 'stylist_cash_minor', '1890', 'allowed: the customer pays only the travel fee');
select ok(pg_temp.balanced(), 'and the books balance');

-- 9. Who sees what ----------------------------------------------------------------------------------------------------
select pg_temp.as_user('b3');
select ok((select count(*) from home_visits) >= 5, 'a stylist sees their own visits');
select is(home_visits_on(pg_temp.s('br'), pg_temp.today() + 4) -> 0 ->> 'can_take_payment', 'true', 'the day''s list, with payment allowed');
select is((select count(*)::int from customer_addresses), 0, 'never the address book');
select throws_ok(format($$ select save_address('{"branch_id":"%s","customer_id":"%s","lines":{"area":"x"}}') $$, pg_temp.s('br'), pg_temp.s('cr')),
  '42501', 'not_allowed', 'nor changes it');
select is((report_home_visits(pg_temp.s('br'), pg_temp.today(), pg_temp.today()) -> 'staff' -> 0 ->> 'visits') || ' ' ||
          jsonb_array_length(report_home_visits(pg_temp.s('br'), pg_temp.today(), pg_temp.today()) -> 'staff'), '4 1', 'the report: only their own line');
select pg_temp.as_user('b4');
select is((select count(*)::int from home_visits), 0, 'another stylist sees none');
select is(home_visits_on(pg_temp.s('br'), pg_temp.today() + 4), '[]'::jsonb, 'nor in the day''s list');
select pg_temp.as_user('b5');
select is((select count(*)::int from home_visits) + (select count(*)::int from customer_addresses), 0, 'an accountant sees no address');
select is((select count(*)::int from stylist_cash), 2, 'but sees the cash');
select pg_temp.as_user('c0');
select is((select count(*)::int from home_visits) + (select count(*)::int from customer_addresses) + (select count(*)::int from service_areas)
          + (select count(*)::int from stylist_cash), 0, 'another salon sees nothing');
select throws_ok($$ select home_visits_on(pg_temp.s('br')) $$, '42501', 'not_allowed', 'by any way');
select pg_temp.as_anon();
select throws_ok($$ select count(*) from home_visits $$, '42501', null, 'a visitor neither');
select pg_temp.as_admin();
update appointments set business_date = pg_temp.today() - 31 where id = pg_temp.s('v3');
update appointments set status = 'cancelled' where id = pg_temp.s('v2');
select pg_temp.as_user('b3');
select is((select count(*)::int from home_visits where appointment_id in (pg_temp.s('v2'), pg_temp.s('v3'))), 0, 'not after 30 days, nor a cancelled one');
select pg_temp.as_user('a0');
select is((report_home_visits(pg_temp.s('br'), pg_temp.today(), pg_temp.today()) ->> 'charged_minor')::bigint
          - (report_home_visits(pg_temp.s('br'), pg_temp.today(), pg_temp.today()) ->> 'refunded_minor')::bigint,
  -pg_temp.bal('travel_fees'), 'the report''s travel fees are the books''');
select is((select sum((x ->> 'not_handed_in_minor')::bigint) from jsonb_array_elements(report_home_visits(pg_temp.s('br'), pg_temp.today(), pg_temp.today()) -> 'staff') x),
  pg_temp.bal('stylist_cash')::numeric, 'and so is the cash not handed in');
select ok(not exists (select 1 from audit_log where business_id = pg_temp.s('b') and (summary ilike '%Villa%' or after::text ilike '%Villa%')), 'no address in the activity log');

-- 10. Merging, deleting, the backup -----------------------------------------------------------------------------------
select lives_ok(format($$ select save_address('{"branch_id":"%s","customer_id":"%s","label":"office","lines":{"area":"Office"}}') $$, pg_temp.s('br'), pg_temp.s('cd')), 'an address by hand');
select merge_customers(pg_temp.s('br'), pg_temp.s('cr'), pg_temp.s('cd'));
select is((select count(*)::int from customer_addresses where customer_id = pg_temp.s('cr')), 2, 'merged: both addresses');
select pg_temp.as_admin();
select is((select count(*)::int from export_files() where file in ('service_areas', 'customer_addresses', 'home_visits', 'stylist_cash')), 4, 'in the backup');
select forget_addresses(pg_temp.s('cr'));
select is((select count(*)::int from customer_addresses where customer_id = pg_temp.s('cr'))
          + (select count(*)::int from home_visits h join appointments a on a.id = h.appointment_id
             where a.customer_id = pg_temp.s('cr') and (h.address <> '{}' or h.lat is not null)), 0, 'forgotten: no address left');

-- 11. Starter ---------------------------------------------------------------------------------------------------------
select set_config('t.v6', pg_temp.book('b2', 'co', 'eb3', pg_temp.at(9, '10:00'), pg_temp.addr(6))::text, false);
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
update subscriptions set plan = 'starter', access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60
where business_id = pg_temp.s('b');
select ok('home_service' = any (plan_locked(pg_temp.s('b'))), 'Starter: Home Service is locked');
select ok('home_service' = any (plan_features_used(pg_temp.s('b'))), 'and known to be in use');
select throws_ok($$ select pg_temp.book('b2', 'cr', 'eb3', pg_temp.at(10, '10:00'), pg_temp.addr(6)) $$, 'PT402', 'plan_feature: home_service', 'no new home visit');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.area('{"name":"New"}') $$, 'PT402', 'plan_feature: home_service', 'no new area');
select throws_ok(format($$ select save_home_service('%s', '{"home_service":true}') $$, pg_temp.s('br')), 'PT402', 'plan_feature: home_service', 'nor the switch');
select pg_temp.as_anon();
select ok(not (public_booking_page('home-salon-136') ? 'home'), 'the booking page is the salon''s only');
select lives_ok($$ select set_config('t.s6', pg_temp.pay('b2', pg_temp.s('v6'), pg_temp.cut(), pg_temp.cash(12390))::text, false) $$, 'a visit already booked is finished and paid');
select pg_temp.as_user('b2');
select lives_ok($$ select hand_in_cash(pg_temp.s('br'), (select array_agg(id) from stylist_cash where handed_in_on is null)) $$, 'and its cash handed in');
select is(pg_temp.bal('stylist_cash'), 0::bigint, 'nothing left with the stylists');
select pg_temp.as_admin();
select ok(pg_temp.balanced(), 'the books balance');

-- 12. Closed for good -------------------------------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('service_areas'::regclass, 'customer_addresses'::regclass,
  'home_visits'::regclass, 'stylist_cash'::regclass)), 'every new table has row level security');

select * from finish();
rollback;
