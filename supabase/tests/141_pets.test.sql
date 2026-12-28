-- Pet Grooming Salon (Release 6A, owner, 23 Dec 2026; migrations 20261227000200 to 204). A UAE pet salon, tax off, open
-- every day; a Dog Bath: small AED 80 / 45 min, large AED 120 / 60 min, long coat + AED 20 and 15 min (the plan's example).
-- 1. The type and its starter list. 2. Prices. 3. Pets: who may do what. 4. Vaccinations. 5. Several pets. 6. Arrival.
-- 7. Pick-up. 8. Checkout. 9. Cancelling, no-show, moving. 10. Booking page. 11. Private links. 12. Packages by size.
-- 13. Merging, erasing, backup. 14. The weekly list. 15. Other salon types are as before.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001410' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pets-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0', 'd0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001410' || p)::uuid,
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
-- The day after tomorrow at an hour, in Dubai.
create function pg_temp.at(p_hour text, p_days int default 2) returns timestamptz language sql as $$
  select (((now() at time zone 'Asia/Dubai')::date + p_days)::text || ' ' || p_hour)::timestamp at time zone 'Asia/Dubai' $$;
create function pg_temp.day(p_days int default 2) returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date + p_days $$;

-- ── 1. The type and its starter list ────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Men Only","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Happy Paws","owner_name":"Owner","mode":"pets",
  "starter_names":{"service":{"Bath":"Baño"}}}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select results_eq($$ select name::text, for_pets, tax_category from services where business_id = pg_temp.s('b') order by name $$,
  $$ values ('Baño', true, 'other_service'), ('De-shedding', true, 'other_service'), ('Ear Cleaning', true, 'other_service'),
            ('Full Groom', true, 'other_service'), ('Nail Trim', true, 'other_service') $$, 'five pet services, in the owner''s language');
select is((select string_agg(z.size || ' ' || z.price_minor || ' ' || z.duration_min, ', ' order by z.price_minor)
           from service_size_prices z join services s on s.id = z.service_id where s.business_id = pg_temp.s('b') and s.name = 'Baño'),
  'small 8000 45, medium 10000 60, large 12000 70, giant 16000 90', 'the starter sizes');
select is((select count(*) from service_size_prices z join services s on s.id = z.service_id
           where s.business_id = pg_temp.s('b') and s.name in ('Nail Trim', 'Ear Cleaning')), 0::bigint, 'nails and ears cost the same for all');
select is((select count(*) from rooms where business_id = pg_temp.s('b')), 0::bigint, 'no rooms');
select is(start_pet_services(pg_temp.s('br')), false, 'the starter list is added once');

select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'happy-paws-141',
  settings = settings || '{"online_booking":true,"home_service":true}' where id = pg_temp.s('br');
select is(home_on(pg_temp.s('br')), true, 'a pet branch can turn Home Service on (Release 6B-1)');
update branches set settings = settings - 'home_service' where id = pg_temp.s('br');
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001410' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'paws') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role = 'staff' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('eb3'), pg_temp.s('eb4'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int) returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets)
  values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1),
          p_name, p_price, p_min, 'other_service', true) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.service('bath', 'Dog Bath', 10000, 50), pg_temp.service('nail', 'Nails', 3000, 15);
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.customer('cr', 'Rania', '+971501410001'), pg_temp.customer('co', 'Omar', '+971501410002'),
       pg_temp.customer('cl', 'Leila', '+971501410003');

-- ── 2. Prices by size and coat ──────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select throws_ok(format($$ select save_size_prices('{"service_id":"%s","sizes":[]}') $$, pg_temp.s('bath')), '42501', null,
  'a manager doesn''t set prices');
select pg_temp.as_user('a0');
select save_size_prices(jsonb_build_object('service_id', pg_temp.s('bath'),
  'sizes', '[{"size":"small","price_minor":8000,"duration_min":45},{"size":"large","price_minor":12000,"duration_min":60}]'::jsonb,
  'coats', '[{"coat":"long","extra_minor":2000,"extra_min":15},{"coat":"short"}]'::jsonb));
select throws_ok(format($$ select save_size_prices('{"service_id":"%s","sizes":[{"size":"huge","price_minor":1,"duration_min":30}]}') $$,
  pg_temp.s('bath')), '22023', 'invalid_amount', 'only the four sizes');
select pg_temp.as_admin();
select is((select price_minor || '/' || minutes from pet_price(pg_temp.s('bath'), 'large', 'long')), '14000/75', 'large 120 + long coat 20, 60 + 15 min');
select is((select price_minor || '/' || minutes from pet_price(pg_temp.s('bath'), 'small', 'short')), '8000/45', 'small, no extra');
select is((select price_minor || '/' || minutes from pet_price(pg_temp.s('bath'), 'giant', null)), '10000/50', 'a size without its own price: the usual one');
select is((select price_minor || '/' || minutes from pet_price(pg_temp.s('bath'), null, 'long')), '12000/65', 'no size, long coat');
select is((select count(*) from service_coat_extras where service_id = pg_temp.s('bath')), 1::bigint, 'an empty extra is not kept');
select is(pet_length(pg_temp.s('b'), array[pg_temp.s('bath'), pg_temp.s('nail')], 'large', 'long'), 90, 'two services, one length');
select is(pet_length(pg_temp.s('b'), array[gen_random_uuid()], 'large', null), null, 'an unknown service has no length');
select is(pet_size_for(pg_temp.s('b'), 10000) || ' ' || pet_size_for(pg_temp.s('b'), 10001) || ' ' || pet_size_for(pg_temp.s('b'), 40001),
  'small medium giant', 'sizes start at 10, 25 and 40 kg');

-- ── 3. Pets: who may do what ────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
create function pg_temp.pet(p_key text, p_customer text, p jsonb) returns void language sql as $$
  select pg_temp.put(p_key, save_pet(p || jsonb_build_object('customer_id', pg_temp.s(p_customer)))::text) $$;
select pg_temp.pet('max', 'cr', '{"name":"Max","kind":"dog","weight_g":30000,"coat":"long","warnings":["bites"],"notes":"Hates the dryer"}');
select pg_temp.pet('bella', 'cr', '{"name":"Bella","kind":"dog","size":"small"}');
select pg_temp.pet('luna', 'cr', '{"name":"Luna","kind":"cat","weight_g":4000}');
select pg_temp.pet('rex', 'co', '{"name":"Rex","kind":"dog","size":"small"}');
select is((select size from pets where id = pg_temp.s('max')), 'large', 'the size follows a dog''s weight');
select is((select size from pets where id = pg_temp.s('luna')), null, 'a cat has no size unless given');
select throws_ok(format($$ select save_pet('{"customer_id":"%s","name":"X","kind":"fish"}') $$, pg_temp.s('cr')), '22023', 'invalid_input', 'dog, cat or other');
select throws_ok(format($$ insert into pets (business_id, customer_id, name, kind) values ('%s', '%s', 'X', 'dog') $$, pg_temp.s('b'), pg_temp.s('cr')),
  '42501', null, 'never written past the functions');
select pg_temp.as_user('b5');
select is((select count(*) from pets), 0::bigint, 'an accountant sees no pets');
select throws_ok(format($$ select save_pet('{"id":"%s","name":"X"}') $$, pg_temp.s('max')), '42501', null, 'and changes none');
select pg_temp.as_user('c0');
select is((select count(*) from pets) + (select count(*) from pet_vaccinations) + (select count(*) from service_size_prices), 0::bigint,
  'another salon sees nothing');
select throws_ok(format($$ select save_pet('{"id":"%s","name":"X"}') $$, pg_temp.s('max')), '42501', null, 'and changes nothing');
select pg_temp.as_user('b3');
select is((select count(*) from pets), 0::bigint, 'a groomer sees no pet they have no booking for');
select throws_ok(format($$ select save_pet('{"id":"%s","name":"X"}') $$, pg_temp.s('max')), '42501', null, 'nor changes it');

-- ── 4. Vaccinations, on the salon's own day ─────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select save_vaccination(jsonb_build_object('pet_id', pg_temp.s('max'), 'name', 'Rabies', 'expires_on', pg_temp.day(0)));
select pg_temp.as_admin();
select is(pet_vaccination_state(pg_temp.s('max'), pg_temp.day(0)) -> 'expired', '[]'::jsonb, 'the last day is still good');
select is(pet_vaccination_state(pg_temp.s('max'), pg_temp.day(1)) -> 'expired', '["Rabies"]'::jsonb, 'the day after is not');
select is(pet_vaccination_state(pg_temp.s('max'), pg_temp.day(1)) ->> 'stop', 'false', 'only a warning at first');
select pg_temp.as_user('b2');
select throws_ok(format($$ select save_pet_settings('{"business_id":"%s","vaccination_block":true}') $$, pg_temp.s('b')), '42501', null,
  'blocking is the owner''s choice');
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'vaccination_block', true, 'required_dog', '["rabies"]'::jsonb, 'required_cat', '[]'::jsonb));
select throws_ok(format($$ select save_pet_settings('{"business_id":"%s","small_max_g":30000}') $$, pg_temp.s('b')), '22023', 'invalid_setting',
  'the limits stay in order');
select pg_temp.as_admin();
select is(pet_vaccination_state(pg_temp.s('max'), pg_temp.day(0)) ->> 'stop', 'false', 'Rabies counts for "rabies"');
select is(pet_vaccination_state(pg_temp.s('max'), pg_temp.day(1)) ->> 'stop', 'true', 'required and expired: stops');
select is(pet_vaccination_state(pg_temp.s('bella'), pg_temp.day(0)) ->> 'stop', 'true', 'required and never given: stops');
select is(pet_vaccination_state(pg_temp.s('luna'), pg_temp.day(0)) ->> 'stop', 'false', 'dogs'' list does not ask a cat');
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'vaccination_block', false));

-- ── 5. Several pets in one booking ──────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
create function pg_temp.group_of(p_key text, p jsonb) returns void language plpgsql as $$
declare r jsonb := save_group_booking(p || jsonb_build_object('branch_id', pg_temp.s('br')));
begin
  perform set_config('t.' || p_key, coalesce(r ->> 'group_id', ''), false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
create function pg_temp.pets_in(variadic p text[]) returns jsonb language sql as $$
  -- 'pet:service:groomer'
  select jsonb_agg(jsonb_build_object('pet_id', pg_temp.s(split_part(x, ':', 1)), 'service_ids', jsonb_build_array(pg_temp.s(split_part(x, ':', 2))),
    'employee_id', pg_temp.s(nullif(split_part(x, ':', 3), ''))) order by o) from unnest(p) with ordinality u(x, o) $$;
select pg_temp.group_of('g', jsonb_build_object('customer_id', pg_temp.s('cr'), 'how', 'after', 'scheduled_at', pg_temp.at('10:00'),
  'deposit_minor', 5000, 'deposit_method', 'cash', 'pets', pg_temp.pets_in('max:bath:eb3', 'bella:bath:eb3')));
select is((select string_agg(to_char(scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || duration_min || ' ' || pet_size || ' ' || deposit_minor, ', '
             order by scheduled_at) from appointments where group_id = pg_temp.s('g')),
  '10:00 75 large 5000, 11:15 45 small 0', 'one after the other: each its own length, one deposit');
select is((select sum(price_minor) from appointment_services x join appointments a on a.id = x.appointment_id where a.group_id = pg_temp.s('g')),
  22000::numeric, '140 + 80');
select throws_ok($$ select pg_temp.group_of('no', jsonb_build_object('customer_id', pg_temp.s('cr'), 'how', 'together', 'scheduled_at', pg_temp.at('15:00'),
  'pets', pg_temp.pets_in('max:bath:eb3', 'bella:bath:eb3'))) $$, '23P01', 'slot_taken', 'one groomer can''t do two pets side by side');
select is((select count(*) from appointments where scheduled_at = pg_temp.at('15:00')) , 0::bigint, 'and then none is saved');
select pg_temp.group_of('t', jsonb_build_object('customer_id', pg_temp.s('cr'), 'how', 'together', 'scheduled_at', pg_temp.at('15:00'),
  'pets', pg_temp.pets_in('max:bath:eb3', 'bella:bath:eb4')));
select is((select count(distinct scheduled_at) || '/' || count(*) from appointments where group_id = pg_temp.s('t')), '1/2', 'side by side with two groomers');
select throws_ok($$ select pg_temp.group_of('no', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('18:00'),
  'pets', pg_temp.pets_in('max:bath', 'max:nail'))) $$, '22023', 'pet_twice', 'a pet is in it once');
select throws_ok($$ select pg_temp.group_of('no', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('18:00'),
  'pets', pg_temp.pets_in('rex:bath'))) $$, 'P0002', 'not_found', 'another customer''s pet is refused');
select pg_temp.group_of('one', jsonb_build_object('customer_id', pg_temp.s('co'), 'scheduled_at', pg_temp.at('10:00', 3), 'pets', pg_temp.pets_in('rex:bath:eb4')));
select is(current_setting('t.one'), '', 'one pet is a plain booking');
select is((select string_agg(slot, ' ') from group_free_times(pg_temp.s('br'), pg_temp.day(2), 'together', array[75, 45], array[null, null]::uuid[])
           where slot in ('09:00', '09:30', '10:30', '12:00', '15:00')), '12:00', 'side by side needs both groomers free for the longest pet');
select throws_ok($$ select * from booking_groups limit 1 $$, '42501', null, 'the private links are not readable');
select pg_temp.as_user('b3');
select is((select string_agg(name, ' ' order by name) from pets), 'Bella Max', 'a groomer sees the pets of their own bookings');
select lives_ok(format($$ select save_pet('{"id":"%s","name":"Changed","kind":"cat","weight_g":30000,"coat":"long","size":"large","warnings":["bites","nervous"]}') $$,
  pg_temp.s('max')), 'and may note what they see');
select is((select name || ' ' || kind || ' ' || array_length(warnings, 1) from pets where id = pg_temp.s('max')), 'Max dog 2', 'but not who the pet is');

-- ── 6. Arrival ──────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'vaccination_block', true));
select pg_temp.as_user('b2');
select throws_ok(format($$ select check_in('%s') $$, pg_temp.s('one1')), '22023', 'vaccination_needed', 'blocking stops today''s Check In button too');
select throws_ok(format($$ select start_service('%s') $$, pg_temp.s('one1')), '22023', 'vaccination_needed', 'and Start');
select throws_ok(format($$ select check_in_pets('{"items":[{"id":"%s"}],"let_in_reason":"Vet called"}') $$, pg_temp.s('one1')), '42501', 'manager_needed',
  'the front desk can''t let it in');
select pg_temp.as_user('b1');
select check_in_pets(jsonb_build_object('items', jsonb_build_array(jsonb_build_object('id', pg_temp.s('one1'))), 'let_in_reason', 'Vet called'));
select is((select status::text || ' ' || let_in_reason from appointments where id = pg_temp.s('one1')), 'waiting Vet called', 'a manager can, with a reason');
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'vaccination_block', false));
select pg_temp.as_user('b2');
select is(pet_size_preview(pg_temp.s('g2'), 'large', 'long') - 'late',
  '{"price_before":8000,"price_after":14000,"minutes_before":45,"minutes_after":75}'::jsonb, 'the new price and time are shown first');
select is((select pet_size from appointments where id = pg_temp.s('g2')), 'small', 'and nothing is saved by looking');
select check_in_pets(jsonb_build_object('items', jsonb_build_array(jsonb_build_object('id', pg_temp.s('g1')),
  jsonb_build_object('id', pg_temp.s('g2'), 'size', 'large', 'coat', 'long', 'keep_price', true))));
select is((select string_agg(a.status || ' ' || a.duration_min || ' ' || x.price_minor, ', ' order by a.scheduled_at) from appointments a
           join appointment_services x on x.appointment_id = a.id where a.group_id = pg_temp.s('g')),
  'waiting 75 14000, waiting 75 8000', 'both arrive together; the kept price stays, the time follows the size');
select is((select size || ' ' || coat from pets where id = pg_temp.s('bella')), 'large long', 'the pet''s size is corrected');
select check_in_pets(jsonb_build_object('items', jsonb_build_array(jsonb_build_object('id', pg_temp.s('t2'), 'size', 'large'))));
select is((select sum(price_minor) from appointment_services where appointment_id = pg_temp.s('t2')), 12000::numeric, 'without keeping it, the size''s price');

-- ── 7. Ready and picked up ──────────────────────────────────────────────────────────────────────────────────────────
select throws_ok(format($$ select log_booking_message('%s', 'ready', 'en') $$, pg_temp.s('g1')), '22023', null, 'no "ready" message before it is ready');
select pet_ready(pg_temp.s('g1'));
select is(log_booking_message(pg_temp.s('g1'), 'ready', 'en') ->> 'kind', 'ready', 'the ready message is noted');
select is(jsonb_array_length(booking_message(pg_temp.s('g1')) -> 'pets'), 2, 'one message names both pets');
select pet_ready(pg_temp.s('g1'), true);
select is((select ready_at from appointments where id = pg_temp.s('g1')), null, 'taken back');
select pet_picked_up(pg_temp.s('g1'));
select ok((select ready_at is not null and picked_up_at is not null from appointments where id = pg_temp.s('g1')), 'picked up is also ready');
select throws_ok(format($$ select pet_ready('%s') $$, pg_temp.s('t1')), '22023', 'invalid_status', 'not before arrival');
select pg_temp.as_user('b4');
select throws_ok(format($$ select pet_ready('%s') $$, pg_temp.s('g2')), '42501', null, 'another groomer''s pet');

-- ── 8. One payment ──────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
create function pg_temp.pay(p_ids text[], p_cash bigint, p_ref text) returns jsonb language sql as $$
  select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', p_ref,
    'appointment_ids', (select jsonb_agg(pg_temp.s(x)) from unnest(p_ids) x),
    'lines', (select jsonb_agg(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('bath'), 'appointment_id', pg_temp.s(x), 'booked', true)) from unnest(p_ids) x),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_cash)))) $$;
select throws_ok($$ select pg_temp.pay(array['g1', 't1'], 1, 'x1') $$, '22023', 'invalid_group', 'two groups are two payments');
select pg_temp.as_user('b4');
select throws_ok($$ select pg_temp.pay(array['g1', 'g2'], 17000, 'x2') $$, '42501', null, 'a groomer can''t take it for another groomer');
select pg_temp.as_user('b2');
select pg_temp.put('sale', pg_temp.pay(array['g2', 'g1'], 17000, 'paws-1') ->> 'sale_id');
select is((select total_minor || ' ' || deposit_applied_minor from sales where id = pg_temp.s('sale')), '22000 5000', '140 + 80 as booked, the deposit used');
select is((select string_agg(t.name || ' ' || l.net_minor || ' ' || l.commission_minor, ', ' order by l.net_minor desc) from sale_lines l join pets t on t.id = l.pet_id
           where l.sale_id = pg_temp.s('sale')), 'Max 14000 1400, Bella 8000 800', 'each line knows its pet and its groomer');
select is((select count(*) from appointments where group_id = pg_temp.s('g') and status = 'completed' and sale_id = pg_temp.s('sale')), 2::bigint, 'both are done');
select is((select visit_count from customers where id = pg_temp.s('cr')), 1, 'one visit');
select is(pg_temp.pay(array['g1', 'g2'], 17000, 'paws-1') ->> 'repeated', 'true', 'a double tap makes no second sale');
select pg_temp.as_admin();
select is((select sum(l.debit_minor) - sum(l.credit_minor) from journal_lines l join journal_entries j on j.id = l.entry_id where j.business_id = pg_temp.s('b')),
  0::numeric, 'the books balance');
select is((select coalesce(sum(l.credit_minor) - sum(l.debit_minor), 0) from journal_lines l join journal_entries j on j.id = l.entry_id join accounts c on c.id = l.account_id
           where j.business_id = pg_temp.s('b') and c.system_key = 'deposits_held'), 0::numeric, 'nothing is left in deposits');
select is((select l ->> 'pet_name' from jsonb_array_elements(public_receipt((select receipt_token from sales where id = pg_temp.s('sale'))) -> 'sale' -> 'sale_lines') l
           where (l ->> 'net_minor')::int = 14000), 'Max', 'the receipt names the pet');
-- A sale without a booking, for a pet, uses the size's price.
select pg_temp.as_user('b2');
select is((create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('bath'), 'pet_id', pg_temp.s('rex'))),
  'payments', '[{"method":"cash","amount_minor":8000}]'::jsonb)) ->> 'total_minor'), '8000', 'Quick Sale for a small dog');

-- ── 9. Cancelling, no-shows and moving ──────────────────────────────────────────────────────────────────────────────
select pg_temp.group_of('c', jsonb_build_object('customer_id', pg_temp.s('cl'), 'how', 'after', 'scheduled_at', pg_temp.at('10:00', 4), 'deposit_minor', 3000,
  'deposit_method', 'cash', 'pets', '[]'::jsonb || (select jsonb_agg(jsonb_build_object('pet_id', save_pet(jsonb_build_object('customer_id', pg_temp.s('cl'), 'name', n, 'kind', 'dog',
    'size', 'small')), 'service_ids', jsonb_build_array(pg_temp.s('bath')), 'employee_id', pg_temp.s('eb3'))) from unnest(array['Uno', 'Due', 'Tre']) n)));
select is(cancel_appointment(pg_temp.s('c1'), 'Sick today'), 'none', 'one pet cancelled: the deposit is not refunded yet');
select is((select deposit_minor || ' ' || deposit_status from appointments where id = pg_temp.s('c2')), '3000 held', 'it stays with the others');
select is((select string_agg(slot, ' ' order by starts_at) from group_move_times(pg_temp.s('c'), pg_temp.day(4)) where slot in ('10:00', '11:00', '11:30')),
  '10:00 11:00 11:30', 'a group doesn''t stand in its own way');
select move_group(pg_temp.s('c'), pg_temp.at('14:00', 4));
select is((select string_agg(to_char(scheduled_at at time zone 'Asia/Dubai', 'HH24:MI'), ' ' order by scheduled_at) from appointments
           where group_id = pg_temp.s('c') and status = 'booked'), '14:00 14:45', 'both moved, in the same order');
select move_appointment(pg_temp.s('c3'), pg_temp.at('17:00', 4), pg_temp.s('eb4'));
select is((select count(*) from group_move_times(pg_temp.s('c'), pg_temp.day(4))), 0::bigint, 'after moving one alone, they move one by one');
select group_no_show(pg_temp.s('c'));
select is((select no_show_count from customers where id = pg_temp.s('cl')), 1, 'two pets, one no-show');
select is((select string_agg(deposit_status::text, ' ' order by deposit_status::text) from appointments where group_id = pg_temp.s('c') and status = 'no_show'), 'forfeited none',
  'the deposit is kept once');
select pg_temp.group_of('d', jsonb_build_object('customer_id', pg_temp.s('co'), 'scheduled_at', pg_temp.at('10:00', 5), 'deposit_minor', 2000, 'deposit_method', 'cash',
  'pets', pg_temp.pets_in('rex:bath') || jsonb_build_array(jsonb_build_object('pet_id', save_pet(jsonb_build_object('customer_id', pg_temp.s('co'), 'name', 'Kit', 'kind', 'cat')),
  'service_ids', jsonb_build_array(pg_temp.s('nail'))))));
select is(cancel_group(pg_temp.s('d'), 'Travelling'), 'refund', 'all cancelled in time: refunded, once');
select pg_temp.as_admin();
select is((select count(*) from journal_entries where source_type = 'deposit_refund' and source_id in (pg_temp.s('d1'), pg_temp.s('d2'))), 1::bigint, 'one line in the books');

-- ── 10. The booking page ────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_anon();
select is(public_booking_page('happy-paws-141') -> 'pets' ->> 'weight_unit', 'kg', 'the page knows it is a pet salon');
select is((select s -> 'coats' -> 0 ->> 'extra_minor' from jsonb_array_elements(public_booking_page('happy-paws-141') -> 'services') s where s ->> 'name' = 'Dog Bath'), '2000',
  'and each service''s size prices');
create function pg_temp.online(p_at timestamptz, p_more jsonb) returns jsonb language sql as $$
  select jsonb_build_object('page', 240, 'slug', 'happy-paws-141', 'date', (p_at at time zone 'Asia/Dubai')::date, 'starts_at', p_at, 'name', 'Nora', 'phone', '+971501410009') || p_more $$;
create function pg_temp.two(p_size text default 'small') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('name', 'Coco', 'kind', 'dog', 'size', p_size, 'service_ids', jsonb_build_array(current_setting('t.bath'))),
                           jsonb_build_object('name', 'Milo', 'kind', 'cat', 'service_ids', jsonb_build_array(current_setting('t.nail')))) $$;
select ok(exists (select 1 from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6), jsonb_build_object('how', 'together', 'pets', pg_temp.two())))
                  where slot = '10:00'), 'side by side is offered');
select is((select count(*) from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6), jsonb_build_object('how', 'together', 'employee_id', current_setting('t.eb3'),
  'pets', pg_temp.two())))), 0::bigint, 'not with one groomer picked by name');
select throws_ok($$ select public_book_pets(pg_temp.online(pg_temp.at('10:00', 6), jsonb_build_object('pets', pg_temp.two(null)))) $$, '22023', 'size_required',
  'a dog needs a size');
select pg_temp.put('gt', public_book_pets(pg_temp.online(pg_temp.at('10:00', 6), jsonb_build_object('how', 'after', 'pets', pg_temp.two()))) ->> 'token');
-- Release 7 C-1: blocked from online booking, also for pets.
select pg_temp.as_admin();
insert into customer_flags (business_id, customer_id, kind, reason) select business_id, id, 'blocked', 'Three no-shows' from customers
where business_id = pg_temp.s('b') and regexp_replace(phone, '\D', '', 'g') = '971501410009';
select pg_temp.as_anon();
select throws_ok($$ select public_book_pets(pg_temp.online(pg_temp.at('16:00', 6), jsonb_build_object('how', 'after', 'pets', pg_temp.two()))) $$, '22023', 'please_call',
  'a blocked customer: please call');
select pg_temp.as_admin();
delete from customer_flags;
select pg_temp.as_anon();
select is((select string_agg((x ->> 'name') || ' ' || (x -> 'services' -> 0 ->> 'price_minor'), ', ') from jsonb_array_elements(public_group(current_setting('t.gt')) -> 'pets') x),
  'Coco 8000, Milo 3000', 'one link shows both pets');
select is(public_booking(current_setting('t.gt')), null, 'the group''s link is not a single booking''s');
select throws_ok(format($$ select public_book('{"slug":"happy-paws-141","name":"Nora","phone":"+971501410009","service_ids":["%s"],"starts_at":"%s"}') $$,
  current_setting('t.bath'), pg_temp.at('18:00', 6)), '22023', 'service_unavailable', 'a pet service can''t be booked without a pet');
select pg_temp.as_admin();
select is((select count(*) from notifications where business_id = pg_temp.s('b') and type = 'online_booking' and member_id = (select id from members
           where business_id = pg_temp.s('b') and role = 'manager')), 1::bigint, 'the manager gets one alert for the two pets');

-- ── 11. Private links ───────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.put('coco', (select id::text from pets where name = 'Coco'));
update pets set warnings = '{bites}', notes = 'Careful' where id = pg_temp.s('coco');
select pg_temp.as_anon();
select is((select count(*) from jsonb_array_elements(public_pets(current_setting('t.gt')))), 2::bigint, 'the customer''s own link shows their pets');
select ok(public_pets(current_setting('t.gt'))::text !~ 'bites|Careful|warnings|notes', 'never the staff''s warnings or notes');
select ok(public_group(current_setting('t.gt'))::text !~ 'bites|Careful|warnings', 'nor on the booking''s page');
select is(public_pets('AAAAAAAAAAAAAAAAAAAAAAAA'), '[]'::jsonb, 'a guessed link shows nothing');
select throws_ok(format($$ select public_book_pets(pg_temp.online(pg_temp.at('12:00', 6), '{"pets":[{"pet_id":"%s","size":"small","service_ids":["%s"]}]}')) $$,
  pg_temp.s('coco'), pg_temp.s('bath')), 'P0002', 'pet_not_found', 'a pet can''t be picked with a phone number alone');
select throws_ok(format($$ select public_book_pets(pg_temp.online(pg_temp.at('12:00', 6), '{"link":"%s","phone":"+971501410001","pets":[{"pet_id":"%s","size":"small","service_ids":["%s"]}]}')) $$,
  current_setting('t.gt'), pg_temp.s('coco'), pg_temp.s('bath')), 'P0002', 'pet_not_found', 'nor with someone else''s number');
select pg_temp.put('single', public_book_pets(pg_temp.online(pg_temp.at('12:00', 6), jsonb_build_object('link', current_setting('t.gt'),
  'pets', jsonb_build_array(jsonb_build_object('pet_id', pg_temp.s('coco'), 'size', 'small', 'service_ids', jsonb_build_array(pg_temp.s('bath'))))))) ->> 'token');
select is(public_booking(current_setting('t.single')) -> 'pets' -> 0 ->> 'name', 'Coco', 'with the link, picked in one tap');
select public_group_move(current_setting('t.gt'), pg_temp.at('15:00', 6));
select is((public_group(current_setting('t.gt')) ->> 'scheduled_at')::timestamptz, pg_temp.at('15:00', 6), 'the customer moves both');
select public_group_cancel(current_setting('t.gt'), (public_group(current_setting('t.gt')) -> 'pets' -> 1 ->> 'id')::uuid);
select is(jsonb_array_length(public_group(current_setting('t.gt')) -> 'pets'), 1, 'and cancels one');
select public_group_cancel(current_setting('t.gt'));
select is(public_group(current_setting('t.gt')) ->> 'status', 'cancelled', 'or all');
select pg_temp.as_admin();
select is((select count(*) from pets where customer_id = (select customer_id from pets where id = pg_temp.s('coco'))), 2::bigint, 'no pet was added twice');

-- ── 12. Packages by size ────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select pg_temp.put('pk', save_package(jsonb_build_object('business_id', pg_temp.s('b'), 'name', '2 small baths', 'price_minor', 15000,
  'items', jsonb_build_array(jsonb_build_object('service_id', pg_temp.s('bath'), 'sessions', 2, 'sizes', '["small"]'::jsonb))))::text);
select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'package',
  'package_id', pg_temp.s('pk'))), 'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb));
select pg_temp.put('pi', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id where k.customer_id = pg_temp.s('co')));
select is((select sizes from customer_package_items where id = pg_temp.s('pi')), array['small'], 'the customer''s copy keeps the sizes sold');
create function pg_temp.use_it(p_size text) returns jsonb language sql as $$
  select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use',
    'customer_package_item_id', pg_temp.s('pi'), 'pet_id', pg_temp.s('rex'), 'pet_size', p_size)), 'payments', '[]'::jsonb)) $$;
select throws_ok($$ select pg_temp.use_it('large') $$, '22023', 'package_size', 'a small package doesn''t pay a large dog');
select lives_ok($$ select pg_temp.use_it('small') $$, 'it pays a small one');

-- ── 13. Merging, "no longer with us", erasing, the backup ───────────────────────────────────────────────────────────
select merge_customers(pg_temp.s('br'), pg_temp.s('cr'), pg_temp.s('cl'));
select is((select count(*) from pets where customer_id = pg_temp.s('cr')), 6::bigint, 'merging brings all pets together');
select throws_ok(format($$ select pet_gone('%s', true) $$, pg_temp.s('bella')), '22023', 'pet_has_bookings', 'not while it is booked');
select pet_gone(pg_temp.s('luna'), true);
select throws_ok($$ select pg_temp.group_of('no', jsonb_build_object('customer_id', pg_temp.s('cr'), 'scheduled_at', pg_temp.at('19:00', 6),
  'pets', pg_temp.pets_in('luna:nail'))) $$, 'P0002', 'not_found', 'a pet no longer with us can''t be booked');
select pg_temp.put('sales_before', (select count(*) || '/' || sum(total_minor) from sales where business_id = pg_temp.s('b')));
select delete_customer(pg_temp.s('br'), pg_temp.s('cr'), 'Asked to be forgotten');
select pg_temp.as_admin();
select is((select count(*) from pets where customer_id = pg_temp.s('cr') and (name <> 'Pet' or breed is not null or notes is not null or warnings <> '{}' or gone_at is null)),
  0::bigint, 'erasing a customer clears their pets');
select is((select count(*) from pet_vaccinations v join pets t on t.id = v.pet_id where t.customer_id = pg_temp.s('cr')), 0::bigint, 'and the vaccinations');
select is((select count(*) || '/' || sum(total_minor) from sales where business_id = pg_temp.s('b')), current_setting('t.sales_before'), 'the sales stay');
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001410d0') on conflict do nothing;
select is((select count(*) from export_files() where file in ('pets', 'pet_vaccinations', 'pet_settings', 'service_size_prices', 'service_coat_extras', 'booking_groups')),
  6::bigint, 'all six new lists are in the backup');
select ok(not has_column_privilege('authenticated', 'public.booking_groups', 'token', 'SELECT'), 'without the private links');

-- ── 14. The weekly list ─────────────────────────────────────────────────────────────────────────────────────────────
insert into pet_vaccinations (business_id, pet_id, name, expires_on) values (pg_temp.s('b'), pg_temp.s('rex'), 'Rabies', '2027-03-20'),
  (pg_temp.s('b'), pg_temp.s('rex'), 'DHPP', '2027-03-05'), (pg_temp.s('b'), pg_temp.s('rex'), 'dhpp', '2028-03-05');
select is((select string_agg(name, ' ') from vaccinations_ending(pg_temp.s('b'), '2027-03-01', '2027-03-31')), 'Rabies', 'a renewed vaccination is not due');
select is(notify_vaccinations_due('2027-03-15 06:30+04'), 0, 'not before 9 on Monday');
select is(notify_vaccinations_due('2027-03-16 09:30+04'), 0, 'not on Tuesday');
select is((select notify_vaccinations_due('2027-03-15 09:12+04')), 1, 'Monday at 9: the manager');
select is((select notify_vaccinations_due('2027-03-15 09:12+04')), 0, 'once a week');
select ok(not exists (select 1 from notifications where type = 'vaccinations_due' and (title || body || data::text) ~ 'Rex|Omar'), 'no names in it');
select pg_temp.as_user('b2');
select is(vaccinations_due(pg_temp.s('br'), '2027-03-10') -> 0 ->> 'pet_name', 'Rex', 'the front desk''s list for the month');
select pg_temp.as_user('b3');
select throws_ok(format($$ select vaccinations_due('%s') $$, pg_temp.s('br')), '42501', null, 'not a groomer''s');

-- ── 15. The other salon types, and switching ────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select throws_ok(format($$ select set_branch_mode('%s', 'ladies') $$, pg_temp.s('br')), '22023', 'branch_has_sales', 'a branch with sales keeps its type');
select pg_temp.as_user('c0');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select is((select count(*) from services where business_id = pg_temp.s('b2') and for_pets), 0::bigint, 'a barbershop has no pet service');
select is((select count(*) from appointments where business_id = pg_temp.s('b2') and (group_id is not null or pet_id is not null)), 0::bigint, 'nor pets');
select lives_ok(format($$ select set_branch_mode('%s', 'unisex') $$, pg_temp.s('br2')), 'the other four still switch freely');
select set_branch_mode(pg_temp.s('br2'), 'pets');
select is(start_pet_services(pg_temp.s('br2')), true, 'a branch without sales becomes a pet salon');
select is((select count(*) filter (where for_pets) || '/' || count(*) filter (where not for_pets) from services where business_id = pg_temp.s('b2')), '5/7',
  'with its pet services beside the old ones');
select throws_ok(format($$ select create_appointment('{"branch_id":"%s","kind":"walk_in","guest_name":"Ali","service_ids":["%s"]}') $$, pg_temp.s('br2'),
  (select id from services where business_id = pg_temp.s('b2') and not for_pets order by name limit 1)), '22023', 'service_unavailable', 'a haircut is not for pets');
select lives_ok(format($$ select create_appointment('{"branch_id":"%s","kind":"walk_in","guest_name":"Ali","pet_size":"large","service_ids":["%s"]}') $$, pg_temp.s('br2'),
  (select id from services where business_id = pg_temp.s('b2') and name = 'Bath')), 'a walk-in without a pet profile, by size');
select is((select a.duration_min || ' ' || x.price_minor from appointments a join appointment_services x on x.appointment_id = a.id where a.business_id = pg_temp.s('b2')),
  '70 12000', 'is priced by that size');
select throws_ok(format($$ select set_branch_mode('%s', 'gents') $$, pg_temp.s('br2')), '22023', 'branch_has_bookings', 'not back while a pet is waiting');
-- An owner's second branch may be another type under the same login (25 Dec 2026): a barbershop adds a pet branch.
select pg_temp.as_user('d0');
select pg_temp.put('b4', create_business('{"business_name":"Two Kinds","owner_name":"Both","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br4', create_branch(jsonb_build_object('business_id', pg_temp.s('b4'), 'name', 'Pets Corner', 'mode', 'pets', 'address', '', 'phone', ''))::text);
select is((select string_agg(mode::text, ',' order by mode::text) from branches where business_id = pg_temp.s('b4')), 'gents,pets', 'a barbershop adds a Pet Grooming branch');
select is(start_pet_services(pg_temp.s('br4')), true, 'which gets the pet services to start with');
select is((select count(*) from services where business_id = pg_temp.s('b4') and for_pets), 5::bigint, 'five of them');
-- The word check behind warnings: visitors of the website may not call it (owner, 24 Dec 2026).
select pg_temp.as_admin();
select is(has_function_privilege('anon', 'public.pet_warnings_ok(text[])', 'execute'), false, 'a visitor cannot call the warnings check');
select * from finish();
rollback;
