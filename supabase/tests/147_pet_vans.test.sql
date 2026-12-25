-- Home Service for pet salons (Release 6B-1; migration 20261230000218). One person drives; several pets at one address are one
-- visit: one after the other, one travel fee, travel before the first and after the last. Salon pin 25, 55; travel 30 min;
-- one area of 10 km, AED 30, minimum order AED 150.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001470' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pairs147-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001470' || p)::uuid,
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
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, v, false) $$;
create function pg_temp.day(p_days int default 2) returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date + p_days $$;
create function pg_temp.at(p_hour text, p_days int default 2) returns timestamptz language sql as $$
  select (pg_temp.day(p_days)::text || ' ' || p_hour)::timestamp at time zone 'Asia/Dubai' $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 147","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Vans","owner_name":"Owner","mode":"pets"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'vans-147',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d on conflict do nothing;
create function pg_temp.member(p_user text, p_role text, p_name text, p_title text default null, p_rate int default 0) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001470' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'p147') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_title is not null then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, p_title, p_rate) returning id into e;
    perform set_config('t.' || lower(p_name), e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sami', 'staff', 2000), pg_temp.member('b4', 'staff', 'Bina', 'bather', 1000),
       pg_temp.member('b6', 'staff', 'Tariq', 'staff', 1500), pg_temp.member('b5', 'accountant', 'Amal');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('bina'), pg_temp.s('tariq'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int, p_time int default null, p_share int default null)
returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets, bath_time_bps, bath_price_bps)
  values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1),
          p_name, p_price, p_min, 'other_service', true, p_time, p_share) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.pet(p_key text, p_customer text, p jsonb) returns void language sql as $$
  select pg_temp.put(p_key, save_pet(p || jsonb_build_object('customer_id', pg_temp.s(p_customer)))::text) $$;
-- "pet:service:groomer:bather", more services with +
create function pg_temp.pets_in(variadic p text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('pet_id', pg_temp.s(split_part(x, ':', 1)),
    'service_ids', (select jsonb_agg(pg_temp.s(y)) from unnest(string_to_array(split_part(x, ':', 2), '+')) y),
    'employee_id', pg_temp.s(nullif(split_part(x, ':', 3), '')), 'bather_id', pg_temp.s(nullif(split_part(x, ':', 4), ''))) order by o)
  from unnest(p) with ordinality u(x, o) $$;
create function pg_temp.book(p_key text, p_customer text, p_pet text, p_at timestamptz, p_more jsonb default '{}') returns void language sql as $$
  select pg_temp.put(p_key, create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', case when p_at is null then 'walk_in' else 'booking' end,
    'customer_id', pg_temp.s(p_customer), 'scheduled_at', p_at) || (pg_temp.pets_in(p_pet) -> 0) || p_more)::text) $$;
create function pg_temp.group_of(p_key text, p jsonb) returns void language plpgsql as $$
declare r jsonb := save_group_booking(p || jsonb_build_object('branch_id', pg_temp.s('br')));
begin
  perform set_config('t.' || p_key, coalesce(r ->> 'group_id', ''), false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
-- "bather>groomer 10:00 90/35" of a booking
create function pg_temp.who(p_key text) returns text language sql security definer as $$
  select coalesce((select full_name from employees where id = a.bather_id) || '>', '') || coalesce((select full_name from employees where id = a.employee_id), '-')
         || ' ' || to_char(a.scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || a.duration_min || coalesce('/' || a.bath_min, '')
  from appointments a where a.id = pg_temp.s(p_key) $$;
create function pg_temp.cash(p bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p)) $$;
select pg_temp.service('groom', 'Whole Groom', 20000, 90, 4000, 4000), pg_temp.service('nail', 'Nails', 3000, 15);
select pg_temp.customer('cr', 'Rania Haddad', '+97150147001'), pg_temp.customer('co', 'Omar', '+97150147002');
select pg_temp.as_user('b2');
select pg_temp.pet('max', 'cr', '{"name":"Max","kind":"dog","size":"large","warnings":["bites"],"notes":"Hates the dryer"}'),
       pg_temp.pet('bella', 'cr', '{"name":"Bella","kind":"dog","size":"small"}'), pg_temp.pet('rex', 'co', '{"name":"Rex","kind":"dog","size":"small"}');

select pg_temp.as_admin();
update services set place = 'both' where business_id = pg_temp.s('b');
create function pg_temp.addr(p_km numeric) returns jsonb language sql as $$
  select jsonb_build_object('address', jsonb_build_object('country_code', 'AE', 'lines', jsonb_build_object('emirate', 'Dubai', 'area', 'Test Area', 'building', 'Villa ' || p_km))
    || jsonb_build_object('lat', round(25 + p_km / 111.19493, 6), 'lng', 55)) $$;
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.book('no', 'cr', 'max:groom:sami', pg_temp.at('10:00'), jsonb_build_object('home', pg_temp.addr(6))) $$, '22023', 'home_off', 'off until the owner turns it on');
select pg_temp.as_user('a0');
select lives_ok(format($$ select save_home_service('%s', '{"home_service":true,"lat":25,"lng":55,"travel_min":30}') $$, pg_temp.s('br')), 'a pet branch turns Home Service on');
select save_area(jsonb_build_object('branch_id', pg_temp.s('br'), 'name', 'Ten km', 'shape', 'radius', 'radius_m', 10000, 'fee_kind', 'fixed', 'fee_minor', 3000, 'min_order_minor', 15000));
select save_size_prices(jsonb_build_object('service_id', pg_temp.s('groom'), 'sizes',
  '[{"size":"small","price_minor":10000,"duration_min":60},{"size":"large","price_minor":20000,"duration_min":90,"home_price_minor":25000,"home_duration_min":100}]'::jsonb));
select is((select q ->> 'minutes' from pet_quote(pg_temp.s('br'), array[pg_temp.s('groom')], 'large', null, true) q), '100', 'a size''s own time at home');
select is((select q #>> '{services,0,price_minor}' from pet_quote(pg_temp.s('br'), array[pg_temp.s('groom')], 'small', null, true) q), '10000', 'empty: the salon price');
select ok(not pet_quote(pg_temp.s('br'), array[pg_temp.s('groom')], 'large', null, true) ? 'bath_min', 'no bather in a van');

-- One visit, two pets.
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.group_of('no', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('10:00'), 'home', pg_temp.addr(6),
  'pets', pg_temp.pets_in('max:groom:sami', 'bella:groom:tariq'))) $$, '22023', 'one_person_van', 'one person drives');
select pg_temp.group_of('g', jsonb_build_object('customer_id', pg_temp.s('cr'), 'how', 'together', 'scheduled_at', pg_temp.at('10:00'), 'home', pg_temp.addr(6),
  'pets', pg_temp.pets_in('max:groom:sami', 'bella:groom')));
select is(pg_temp.who('g1') || ', ' || pg_temp.who('g2'), 'Sami 10:00 100, Sami 11:40 60', 'one after the other, one person, no bather');
select pg_temp.as_admin();
create function pg_temp.fees(p_key text) returns text language sql security definer as $$
  select string_agg(h.fee_minor || '/' || h.travel_before_min || '/' || h.travel_after_min, ', ' order by a.scheduled_at) from home_visits h join appointments a on a.id = h.appointment_id
  where a.group_id = pg_temp.s(p_key) $$;
select is(pg_temp.fees('g'), '3000/30/0, 0/0/30', 'one fee; the way there before the first pet, the way back after the last');
select pg_temp.as_user('b2');
select is((select string_agg(slot, ' ' order by starts_at) from available_slots(pg_temp.s('br'), pg_temp.day(), 30, pg_temp.s('sami')) where available and slot between '09:00' and '13:30'),
  '09:00 13:30', 'Sami is away from 9:30 until 13:10');
select is(jsonb_array_length(home_visits_on(pg_temp.s('br'), pg_temp.day())), 2, 'both pets are on the day''s list');
select is((select string_agg(x #>> '{pet,name}', ' ') from jsonb_array_elements(home_visits_on(pg_temp.s('br'), pg_temp.day())) x where x ->> 'group_id' = current_setting('t.g')), 'Max Bella', 'as one visit');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s') $$, pg_temp.s('g2'), pg_temp.at('16:00'), pg_temp.s('sami')), '22023', 'visit_moves_together', 'one pet does not move alone');
select ok(exists (select 1 from group_move_times(pg_temp.s('g'), pg_temp.day()) where slot = '10:30'), 'the visit does not stand in its own way');
select move_group(pg_temp.s('g'), pg_temp.at('12:00'));
select is(pg_temp.who('g1') || ', ' || pg_temp.who('g2'), 'Sami 12:00 100, Sami 13:40 60', 'moved together');
select set_visit_person(pg_temp.s('g1'), pg_temp.s('tariq'));
select is(pg_temp.who('g1') || ', ' || pg_temp.who('g2'), 'Tariq 12:00 100, Tariq 13:40 60', 'another person drives, for both pets');
select cancel_appointment(pg_temp.s('g1'), 'Max is ill');
select is(pg_temp.fees('g'), '0/0/0, 3000/30/30', 'the first pet cancelled: the fee and the way there go to the other');
select throws_ok($$ select pg_temp.book('no', 'co', 'rex:nail:sami', pg_temp.at('18:00'), jsonb_build_object('home', pg_temp.addr(6))) $$, '22023', null, 'below the smallest order');

-- The day: on the way, arrived, one bill, one fee.
select pg_temp.group_of('d', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('10:00', 4), 'home', pg_temp.addr(6),
  'pets', pg_temp.pets_in('max:groom:sami', 'bella:groom')));
select pg_temp.as_user('b3');
select visit_step(pg_temp.s('d1'), 'on_my_way');
select visit_step(pg_temp.s('d1'), 'arrived');
select is((select string_agg(status::text, ' ') from appointments where group_id = pg_temp.s('d')), 'in_progress in_progress', 'arrived counts for both pets');
select pg_temp.as_user('b2');
select pg_temp.put('s', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_ids', jsonb_build_array(pg_temp.s('d1'), pg_temp.s('d2')),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('groom'), 'appointment_id', pg_temp.s('d1'), 'booked', true),
    jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('groom'), 'appointment_id', pg_temp.s('d2'), 'booked', true)),
  'payments', pg_temp.cash(38000))) ->> 'sale_id');
select is((select total_minor from sales where id = pg_temp.s('s')), 38000::bigint, '250 + 100 and the travel fee once');
select pg_temp.as_admin();
select is((select string_agg(kind || ' ' || net_minor, ', ' order by net_minor) from sale_lines where sale_id = pg_temp.s('s')), 'travel_fee 3000, service 10000, service 25000', 'one fee line');
select is((select count(*)::int from sale_line_shares), 0, 'nobody shares in a van');
select is((select count(*)::int from home_visits h join appointments a on a.id = h.appointment_id where a.group_id = pg_temp.s('d') and h.done_at is not null), 2, 'both are done');
update appointments set business_date = pg_temp.day(0) where group_id = pg_temp.s('d');
select pg_temp.as_user('a0');
select ok(report_home_visits(pg_temp.s('br'), pg_temp.day(0), pg_temp.day(0))::text ~ '"visits": 1\M', 'the report counts one visit') ;

-- Online.
select pg_temp.as_anon();
create function pg_temp.online(p_at timestamptz, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('slug', 'vans-147', 'date', (p_at at time zone 'Asia/Dubai')::date, 'starts_at', p_at, 'name', 'Nora', 'phone', '+971501477009', 'how', 'after',
    'pets', jsonb_build_array(jsonb_build_object('name', 'Coco', 'kind', 'dog', 'size', 'small', 'service_ids', jsonb_build_array(current_setting('t.groom'))),
      jsonb_build_object('name', 'Kit', 'kind', 'dog', 'size', 'small', 'service_ids', jsonb_build_array(current_setting('t.groom'))))) || p_more $$;
select is(public_home_quote('vans-147', 25.03, 55, '{}', pg_temp.online(now()) -> 'pets') ->> 'order_minor', '20000', 'the fee counts every pet');
select ok(exists (select 1 from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6), '{"home":true}')) where slot = '10:00'), 'times at home');
select ok(not exists (select 1 from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6), '{"home":true}')) where slot = '09:00'), 'the way there is inside the working hours');
select throws_ok($$ select public_book_pets(pg_temp.online(pg_temp.at('10:00', 6), '{"home":true}')) $$, '22023', 'invalid_address', 'an address is needed');
select pg_temp.put('tok', public_book_pets(pg_temp.online(pg_temp.at('10:00', 6), jsonb_build_object('home', pg_temp.addr(6)))) ->> 'token');
select pg_temp.as_admin();
select pg_temp.put('o', (select id::text from booking_groups where token = current_setting('t.tok')));
select is(pg_temp.fees('o'), '3000/30/0, 0/0/30', 'booked as one visit with one fee');
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
select ok(home_on(pg_temp.s('br')) is not null, 'the plan decides, as for the other types');
select * from finish();
rollback;
