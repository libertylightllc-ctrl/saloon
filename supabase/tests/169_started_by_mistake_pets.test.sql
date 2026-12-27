-- A visit started by mistake (migration 20261231000239), at a pet salon: 1. the bath and the groom. 2. Ready. 3. At home. 4. Vaccination.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001690' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pairs169-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001690' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 169","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Vans","owner_name":"Owner","mode":"pets"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'vans-169',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d on conflict do nothing;
create function pg_temp.member(p_user text, p_role text, p_name text, p_title text default null, p_rate int default 0) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001690' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'p169') returning id into v;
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
select pg_temp.customer('cr', 'Rania Haddad', '+97150169001'), pg_temp.customer('co', 'Omar', '+97150169002');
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

select pg_temp.as_admin();
-- What happened to every other table of the salon: number of rows and their content. Only the visit, its home part, the history and
-- the alerts may change; money, stock, packages, points, commission and the customer may not.
create function pg_temp.rest() returns text language plpgsql security definer as $$
declare t text; v text; o text := ''; n int := 0;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
             and c.relname not in ('appointments', 'home_visits', 'audit_log', 'notifications') order by 1 loop
    execute format($q$select count(*) || md5(coalesce(string_agg(md5(x::text), '' order by md5(x::text)), '')) from public.%I x$q$, t) into v;
    o := o || t || v; n := n + 1;
  end loop;
  if n < 100 then raise exception 'only % tables read', n; end if;
  return md5(o);
end $$;
create function pg_temp.state(p_key text) returns text language sql security definer as $$
  select a.status || ' ' || coalesce((select full_name from employees where id = a.employee_id), '-') || case when a.checked_in_at is null then '' else ' in' end
    || case when a.started_at is null then '' else ' started' end from appointments a where a.id = pg_temp.s(p_key) $$;
create function pg_temp.said(p_key text) returns text language sql security definer as $$
  select summary from audit_log where entity_id = pg_temp.s(p_key) and (summary like 'Put back%' or summary like 'Cancelled%') order by ctid desc limit 1 $$;
create function pg_temp.start(p_key text) returns void language sql as $$ select start_service(pg_temp.s(p_key)) $$;
create function pg_temp.back(p_key text) returns void language sql as $$ select put_back_visit(pg_temp.s(p_key)) $$;
create function pg_temp.stop(p_key text, p_why text default 'Wrong person') returns void language sql as $$ select cancel_started_visit(pg_temp.s(p_key), p_why) $$;
create function pg_temp.keep() returns void language sql as $$ select pg_temp.put('rest', pg_temp.rest()) $$;

-- 1. The bath and the groom ---------------------------------------------------------------------------------------------
create function pg_temp.times(p_key text) returns text language sql security definer as $$
  select concat_ws(' ', status, case when bath_started_at is not null then 'bath' end, case when bath_ended_at is not null then 'bathed' end, case when groom_started_at is not null then 'groom' end)
  from appointments where id = pg_temp.s(p_key) $$;
select pg_temp.as_user('b2');
select pg_temp.book('w1', 'cr', 'max:groom:sami:bina', null), pg_temp.book('w2', 'co', 'rex:groom:sami:bina', null);
select start_pet_bath(jsonb_build_object('id', pg_temp.s('w1'))), start_pet_bath(jsonb_build_object('id', pg_temp.s('w2')));
select start_pet_groom(jsonb_build_object('id', pg_temp.s('w1')));
select is(pg_temp.times('w1') || ', ' || pg_temp.times('w2'), 'in_progress bath bathed groom, in_progress bath', 'one is groomed, one is bathed');
select pg_temp.as_user('b1');
select pg_temp.keep();
select lives_ok($$ select pg_temp.back('w1') $$, 'put back while it is groomed');
select is(pg_temp.times('w1'), 'waiting', 'every time is cleared');
select ok(pg_temp.who('w1') like 'Bina>Sami %', 'the bather and the groomer stay');
select lives_ok($$ select pg_temp.stop('w2', 'Wrong dog') $$, 'cancelled while it is bathed');
select is(pg_temp.rest(), current_setting('t.rest'), 'no other table changed');
select pg_temp.as_admin();
select is((select count(*)::int from notifications n join members m on m.id = n.member_id where n.entity_id = pg_temp.s('w2') and n.type = 'booking_cancelled' and m.display_name in ('Sami', 'Bina')), 2, 'the groomer and the bather are told');
select pg_temp.as_user('b4');
select lives_ok(format($$ select start_pet_bath('{"id":"%s"}') $$, pg_temp.s('w1')), 'the bath starts again');

-- 2. Ready --------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select start_pet_groom(jsonb_build_object('id', pg_temp.s('w1')));
select pet_ready(pg_temp.s('w1'));
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.back('w1') $$, '22023', 'visit_is_ready', 'a pet that is ready is not put back');
select throws_ok($$ select pg_temp.stop('w1') $$, '22023', 'visit_is_ready', 'nor cancelled');
select pet_ready(pg_temp.s('w1'), true);
select lives_ok($$ select pg_temp.back('w1') $$, 'with Ready taken off it is');

-- 3. At home ------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select pg_temp.group_of('d', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('10:00', 4), 'home', pg_temp.addr(6),
  'pets', pg_temp.pets_in('max:groom:sami', 'bella:groom')));
select pg_temp.as_admin();
create function pg_temp.home(p_key text) returns text language sql security definer as $$
  select concat_ws(' ', a.status, case when h.on_my_way_at is not null then 'way' end, case when h.arrived_at is not null then 'arrived' end, case when h.done_at is not null then 'done' end, h.fee_minor::text)
  from appointments a join home_visits h on h.appointment_id = a.id where a.id = pg_temp.s(p_key) $$;
select pg_temp.as_user('b3');
select visit_step(pg_temp.s('d1'), 'on_my_way'), visit_step(pg_temp.s('d1'), 'arrived');
select is(pg_temp.home('d1') || ', ' || pg_temp.home('d2'), 'in_progress way arrived 3000, in_progress way arrived 0', 'Arrived counts for both pets');
select pg_temp.as_user('b1');
select pg_temp.keep();
select lives_ok($$ select pg_temp.back('d1') $$, 'one pet is put back');
select is(pg_temp.home('d1') || ', ' || pg_temp.home('d2'), 'booked way 3000, in_progress way arrived 0', 'its arrival is cleared; the other pet stays');
select is(pg_temp.rest(), current_setting('t.rest'), 'no other table changed');
select lives_ok($$ select visit_step(pg_temp.s('d1'), 'arrived') $$, 'Arrived works again');
select lives_ok($$ select pg_temp.stop('d1', 'Not at home') $$, 'one pet of the visit is cancelled');
select is(pg_temp.home('d2'), 'in_progress way arrived 3000', 'the travel fee goes to the other pet, as with any cancelled pet');
select visit_step(pg_temp.s('d2'), 'done');
select throws_ok($$ select pg_temp.back('d2') $$, '22023', 'visit_is_done', 'a visit that is done is not put back');
select throws_ok($$ select pg_temp.stop('d2') $$, '22023', 'visit_is_done', 'nor cancelled');

-- 4. Vaccination --------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select pg_temp.book('v1', 'cr', 'bella:groom:sami', null);
select start_service(pg_temp.s('v1'));
select pg_temp.as_admin();
insert into pet_settings (business_id, vaccination_block, required_dog) values (pg_temp.s('b'), true, '{rabies}')
  on conflict (business_id) do update set vaccination_block = true, required_dog = '{rabies}';
select pg_temp.as_user('b1');
select lives_ok($$ select pg_temp.back('v1') $$, 'a missing vaccination does not stop Put Back');
select throws_ok($$ select start_service(pg_temp.s('v1')) $$, '22023', 'vaccination_needed', 'and starting it again asks as always');
select * from finish();
rollback;
