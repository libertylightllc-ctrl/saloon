-- Release 7 A-1: Price By Person (migration 20261231000233). A haircut AED 50, 30 minutes; with Tariq AED 80, 45 minutes.
-- 1. The owner's list. 2. The page and its times. 3. Booking. 4. Checkout. 5. In Starter.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001600' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a-160-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001600' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 160","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Senior Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'person-160', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001600' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '160') returning id into v;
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
select pg_temp.service('hc', 'Haircut', 5000, 30), pg_temp.service('sh', 'Shave', 3000, 20);
create function pg_temp.price(p_who text) returns text language sql security definer as $$ select price_minor || '/' || minutes from service_quote(pg_temp.s('hc'), pg_temp.s(p_who)) $$;
create function pg_temp.sold(p_user text, p_who text, p_amount bigint, p_more jsonb default '{}') returns bigint language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'lines', jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('hc'),
    'employee_id', pg_temp.s(p_who)) || coalesce(p_more -> 'line', '{}'))), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_amount))) || (p_more - 'line')) ->> 'sale_id')::uuid;
  perform pg_temp.as_admin();
  return (select total_minor from sales where id = v);
end $$;

select pg_temp.as_anon();
select ok(not (public_booking_page('person-160') -> 'services' -> 0 ? 'staff_prices'), 'nobody with their own price: the page is as before');
create function pg_temp.rows() returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('employee_id', pg_temp.s('tariq'), 'price_minor', 8000, 'duration_min', 45),
  jsonb_build_object('employee_id', pg_temp.s('sami'), 'price_minor', null, 'duration_min', null)) $$;
select pg_temp.as_user('b1');
select throws_ok(format($$ select save_staff_prices('%s', '[]') $$, pg_temp.s('hc')), '42501', 'not_allowed', 'not a manager');
select pg_temp.as_user('c0');
select throws_ok(format($$ select save_staff_prices('%s', '[]') $$, pg_temp.s('hc')), '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_staff_prices('%s', '[{"employee_id":"%s","price_minor":-1}]') $$, pg_temp.s('hc'), pg_temp.s('sami')), '22023', 'invalid_amount', 'never below zero');
select throws_ok(format($$ select save_staff_prices('%s', '[{"employee_id":"%s","price_minor":100}]') $$, pg_temp.s('hc'), gen_random_uuid()), 'P0002', 'not_found', 'only for the team');
select lives_ok(format($$ select save_staff_prices('%s', %L) $$, pg_temp.s('hc'), pg_temp.rows()), 'the owner sets Tariq''s price');
select is((select count(*)::int from service_staff_prices), 1, 'an empty line is not kept');
select is(pg_temp.price('tariq') || ' ' || pg_temp.price('sami') || ' ' || pg_temp.price('nobody'), '8000/45 5000/30 5000/30', 'his, hers, and Anyone');

select pg_temp.as_anon();
select is((select s #>> '{staff_prices,0,price_minor}' from jsonb_array_elements(public_booking_page('person-160') -> 'services') s where s ->> 'name' = 'Haircut'), '8000', 'the page has it');
select pg_temp.as_user('b2');
select pg_temp.put('a1', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Noon', 'service_ids', jsonb_build_array(pg_temp.s('hc')),
  'employee_id', pg_temp.s('tariq'), 'scheduled_at', pg_temp.at(3, '11:00')))::text);
select pg_temp.put('a2', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Noon', 'service_ids', jsonb_build_array(pg_temp.s('hc')),
  'employee_id', pg_temp.s('sami'), 'scheduled_at', pg_temp.at(3, '11:00')))::text);
select is((select string_agg(a.duration_min || '/' || x.price_minor, ' ' order by x.price_minor) from appointments a join appointment_services x on x.appointment_id = a.id
           where a.id in (pg_temp.s('a1'), pg_temp.s('a2'))), '30/5000 45/8000', 'the team''s bookings take each person''s price and time');
select pg_temp.as_anon();
select ok(not exists (select 1 from public_booking_times('person-160', pg_temp.today() + 3, array[pg_temp.s('hc')], pg_temp.s('tariq')) where slot = '10:30'), '45 minutes do not fit at 10:30 with Tariq');
select ok(exists (select 1 from public_booking_times('person-160', pg_temp.today() + 3, array[pg_temp.s('hc')], pg_temp.s('sami')) where slot = '10:30'), '30 with Sami do');
select pg_temp.put('t', public_book(jsonb_build_object('slug', 'person-160', 'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s('tariq'), 'starts_at', pg_temp.at(3, '13:00'),
  'name', 'Guest', 'phone', '+971501600001')) ->> 'token');
select is(public_booking(pg_temp.g('t')) #>> '{services,0,price_minor}', '8000', 'booked online at Tariq''s price');

select is(pg_temp.sold('b2', 'tariq', 8000), 8000::bigint, 'checkout: with Tariq AED 80');
select is(pg_temp.sold('b2', 'sami', 5000), 5000::bigint, 'with Sami AED 50');
select is(pg_temp.sold('b2', null, 5000), 5000::bigint, 'nobody named: the usual price');
select is(pg_temp.sold('b4', null, 8000), 8000::bigint, 'Tariq''s own sale: his price');
select is(pg_temp.sold('b2', 'sami', 8000, jsonb_build_object('appointment_id', pg_temp.s('a1'), 'line', '{"booked":true}'::jsonb)), 8000::bigint,
  'the price booked stays, whoever does it');

select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set new_plans_on = true, billing_enabled = true;
update subscriptions set plan = 'starter', access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_staff_prices(%L, '[{"employee_id":"%s","price_minor":9000}]') $$, pg_temp.s('hc'), pg_temp.s('tariq')), 'PT402', null, 'on Starter no new prices by person');
select pg_temp.as_admin();
select set_config('salon.plan_check', 'off', false);
select ok((select count(*) = 1 from service_staff_prices), 'nothing is lost by a change of plan');
select is((select string_agg(feature, ',' order by sort) from advanced_features where sort >= 15), 'staff_prices,waitlist,free_time,group_bookings', 'all of Release 7''s plan features belong to Advanced and Team');
select * from finish();
rollback;
