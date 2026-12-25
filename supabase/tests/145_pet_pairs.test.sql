-- Bather And Groomer (Release 6B-1; migrations 20261230000214 to 217). Whole Groom: AED 200, 90 minutes, the bath 40% of both
-- (35 + 55 minutes; AED 80 + 120). Bina baths (10%), Sami grooms (20%), Tariq grooms (15%). Tax off; open 09:00 to 22:00.
-- 1. Turning it on. 2. Times. 3. Saving. 4. Several pets. 5. Online. 6. Moving. 7. The visit. 8. Checkout, to the fils.
-- 9. Refunds, packages, payroll. 10. Who sees what.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001450' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pairs145-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001450' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 145","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Pairs","owner_name":"Owner","mode":"pets"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'pairs-145',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d on conflict do nothing;
create function pg_temp.member(p_user text, p_role text, p_name text, p_title text default null, p_rate int default 0) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001450' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'p145') returning id into v;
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
select pg_temp.customer('cr', 'Rania Haddad', '+97150145001'), pg_temp.customer('co', 'Omar', '+97150145002');
select pg_temp.as_user('b2');
select pg_temp.pet('max', 'cr', '{"name":"Max","kind":"dog","size":"large","warnings":["bites"],"notes":"Hates the dryer"}'),
       pg_temp.pet('bella', 'cr', '{"name":"Bella","kind":"dog","size":"small"}'), pg_temp.pet('rex', 'co', '{"name":"Rex","kind":"dog","size":"small"}');

create function pg_temp.times(p_pets jsonb, p_days int default 2, p_how text default 'after', p_only text[] default null) returns text language sql as $$
  select coalesce(string_agg(slot || coalesce(' ' || (select string_agg(coalesce((select full_name from employees where id = (x ->> 'bather_id')::uuid) || '>', '')
           || coalesce((select full_name from employees where id = (x ->> 'employee_id')::uuid), '-'), '+' order by o)
           from jsonb_array_elements(people) with ordinality u (x, o)), ''), ', ' order by starts_at), '-')
  from pet_booking_times(jsonb_build_object('branch_id', pg_temp.s('br'), 'date', pg_temp.day(p_days), 'how', p_how, 'pets', p_pets))
  where p_only is null or slot = any (p_only) $$;

-- ── 1. Turning it on ────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
create function pg_temp.edit(p jsonb) returns uuid language sql as $$
  select save_service(jsonb_build_object('business_id', pg_temp.s('b'), 'id', pg_temp.s('nail'), 'name', 'Nails', 'price_minor', 3000, 'duration_min', 15,
    'category_id', (select category_id from services where id = pg_temp.s('nail'))) || p) $$;
select throws_ok($$ select pg_temp.edit('{"bath_time_bps":4000}') $$, '22023', 'invalid_share', 'time and price together');
select throws_ok($$ select pg_temp.edit('{"bath_time_bps":4000,"bath_price_bps":9999}') $$, '22023', 'invalid_share', 'a part is 5% to 95%');
select lives_ok($$ select pg_temp.edit('{"bath_time_bps":3000,"bath_price_bps":2000}') $$, 'the owner turns it on');
select is((select bath_time_bps || '/' || bath_price_bps from services where id = pg_temp.s('nail')), '3000/2000', 'and it is kept');
select lives_ok($$ select pg_temp.edit('{}') $$, 'a screen that does not send it');
select is((select bath_time_bps from services where id = pg_temp.s('nail')), 3000, 'does not clear it');
select lives_ok($$ select pg_temp.edit('{"bath_time_bps":null,"bath_price_bps":null}') $$, 'and off again');
select is((select bath_time_bps from services where id = pg_temp.s('nail')), null, 'off');
select is(pet_quote(pg_temp.s('br'), array[pg_temp.s('groom'), pg_temp.s('nail')], 'large', null) ->> 'bath_min', '35', '40% of 90 is 36: 35 minutes; the nails are the groomer''s');
select pg_temp.as_user('c0');
select throws_ok(format($$ select save_service(jsonb_build_object('business_id', '%s', 'name', 'Cut', 'price_minor', 100, 'duration_min', 30, 'bath_time_bps', 4000,
  'bath_price_bps', 4000, 'category_id', (select id from service_categories where business_id = '%s' limit 1))) $$, pg_temp.s('b2'), pg_temp.s('b2')),
  '22023', 'not_a_pet_service', 'only a pet service');

-- ── 2. Times ────────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select is(pg_temp.times(pg_temp.pets_in('max:groom'), 2, 'after', array['09:00', '20:30', '21:00']), '09:00 Bina>Sami, 20:30 Bina>Sami',
  'the bather baths, a groomer grooms, and all of it before closing');
select pg_temp.book('x1', 'co', 'rex:groom:sami:bina', pg_temp.at('10:00'));
select is(pg_temp.who('x1'), 'Bina>Sami 10:00 90/35', 'named people are kept: Bina 10:00 to 10:35, Sami to 11:30');
select is(pg_temp.times(pg_temp.pets_in('max:groom:sami:bina'), 2, 'after', array['09:00', '09:30', '10:00', '10:30', '11:00', '11:30']), '09:00 Bina>Sami, 11:00 Bina>Sami, 11:30 Bina>Sami',
  'each is busy for their own part only (09:00: Sami is free until 10:35; 11:00: the bath runs while Sami finishes)');
select is(pg_temp.times(pg_temp.pets_in('max:groom'), 2, 'after', array['10:00']), '10:00 Sami>Tariq', 'Bina busy: Sami is free to bath until 10:35, Tariq grooms');
select is((select string_agg(e.full_name || ' ' || to_char(t.scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || t.duration_min, ', ' order by t.scheduled_at)
           from busy_times(pg_temp.s('br'), pg_temp.day()) t join employees e on e.id = t.employee_id), 'Bina 10:00 35, Sami 10:35 55', 'the calendar has two blocks');
select throws_ok($$ select pg_temp.book('no', 'cr', 'max:groom:sami:bina', pg_temp.at('10:30')) $$, '23P01', 'slot_taken', 'no clash can be saved');
select throws_ok($$ select pg_temp.book('no', 'cr', 'max:nail:sami:bina', pg_temp.at('15:00')) $$, '22023', 'no_bath_part', 'nails have no bath');
select pg_temp.as_admin();
insert into leave_types (business_id, name, pay) select pg_temp.s('b'), 'Test Leave', 'full' where not exists (select 1 from leave_types where business_id = pg_temp.s('b'));
insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, pay, status)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('bina'), (select id from leave_types where business_id = pg_temp.s('b') order by id limit 1), pg_temp.day(3), pg_temp.day(3), 'full', 'approved';
select pg_temp.as_user('b2');
select is(pg_temp.times(pg_temp.pets_in('max:groom'), 3, 'after', array['10:00']), '10:00 Tariq>Sami', 'Bina off: the other two share it');
select is(pg_temp.times(pg_temp.pets_in('max:groom::bina'), 3), '-', 'Bina asked for on a day off: no time');
select pg_temp.as_admin();
update employees set active = false where id = pg_temp.s('tariq');
select pg_temp.as_user('b2');
select is(pg_temp.times(pg_temp.pets_in('max:groom'), 3, 'after', array['10:00']), '10:00 -', 'only Sami working: one person does it all, as today');
select pg_temp.book('solo', 'cr', 'max:groom', pg_temp.at('10:00', 3));
select is(pg_temp.who('solo'), '- 10:00 90', 'left to anyone, no bather');
select cancel_appointment(pg_temp.s('solo'), 'Not needed');
select pg_temp.as_user('a0');
select save_break(jsonb_build_object('branch_ids', jsonb_build_array(pg_temp.s('br')), 'employee_id', pg_temp.s('bina'), 'key', 'lunch', 'weekdays', '[0,1,2,3,4,5,6]'::jsonb,
  'from_min', 780, 'to_min', 840));
select pg_temp.as_user('b2');
select is(pg_temp.times(pg_temp.pets_in('max:groom:sami:bina'), 4, 'after', array['12:00', '12:30', '13:00', '13:30', '14:00']), '12:00 Bina>Sami, 14:00 Bina>Sami',
  'Bina''s break stops a bath, not Sami''s groom');
select pg_temp.as_admin();
update employees set active = true where id = pg_temp.s('tariq');

-- ── 3. Saving ───────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.book('any', 'cr', 'max:groom', pg_temp.at('17:00', 4));
select is(pg_temp.who('any'), 'Bina>Sami 17:00 90/35', 'Any: two real people are saved');
select ok((select groomer_any and bather_any from appointments where id = pg_temp.s('any')), 'marked as picked by Saloqo');
select pg_temp.book('same', 'co', 'rex:groom:tariq:tariq', pg_temp.at('17:00', 4));
select is(pg_temp.who('same'), 'Tariq 17:00 90', 'the same person for both is one person');
select set_booking_people(jsonb_build_object('id', pg_temp.s('any'), 'employee_id', pg_temp.s('sami'), 'bather_id', null));
select is(pg_temp.who('any'), 'Sami 17:00 90', 'changed to one person');
select throws_ok(format($$ select set_booking_people('{"id":"%s","employee_id":"%s"}') $$, pg_temp.s('any'), pg_temp.s('tariq')), '23P01', 'slot_taken', 'not to someone busy');
select set_booking_people(jsonb_build_object('id', pg_temp.s('any'), 'employee_id', pg_temp.s('sami'), 'bather_id', pg_temp.s('bina')));
select is(pg_temp.who('any'), 'Bina>Sami 17:00 90/35', 'and back to two');

-- ── 4. Several pets ─────────────────────────────────────────────────────────────────────────────────────────────────
select ok(pg_temp.times(pg_temp.pets_in('max:groom', 'bella:groom'), 5, 'together', array['10:00']) like '10:00 %+%', 'side by side is possible with three people');
select pg_temp.group_of('ga', jsonb_build_object('customer_id', pg_temp.s('cr'), 'how', 'after', 'scheduled_at', pg_temp.at('10:00', 5), 'pets', pg_temp.pets_in('max:groom', 'bella:groom')));
select ok(pg_temp.who('ga1') like 'Bina>% 10:00 90/35' and pg_temp.who('ga2') like 'Bina>% 11:30 90/35', 'one after the other: both shared');
select pg_temp.as_admin();
select is((select count(*)::int from appointment_blocks x join appointment_blocks y on y.employee_id = x.employee_id and y.appointment_id > x.appointment_id
           and y.starts_at < x.starts_at + make_interval(mins => x.minutes) and x.starts_at < y.starts_at + make_interval(mins => y.minutes)
           where x.status = 'booked' and y.status = 'booked'), 0, 'nobody is in two places at once');
select pg_temp.as_user('b2');
select is((select count(*)::int from group_move_times(pg_temp.s('ga'), pg_temp.day(5)) where slot in ('10:00', '10:30')), 2, 'the group does not stand in its own way');
select move_group(pg_temp.s('ga'), pg_temp.at('10:30', 5));
select ok(pg_temp.who('ga1') like 'Bina>% 10:30 90/35' and pg_temp.who('ga2') like 'Bina>% 12:00 90/35', 'moved together, still shared');

-- ── 5. Online ───────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_anon();
create function pg_temp.online(p_at timestamptz, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('slug', 'pairs-145', 'date', (p_at at time zone 'Asia/Dubai')::date, 'starts_at', p_at, 'name', 'Nora', 'phone', '+971501455009', 'how', 'after',
    'pets', jsonb_build_array(jsonb_build_object('name', 'Coco', 'kind', 'dog', 'size', 'small', 'service_ids', jsonb_build_array(current_setting('t.groom'))))) || p_more $$;
select ok(exists (select 1 from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6))) where slot = '10:00'), 'the visitor sees one time');
select ok((select string_agg(to_jsonb(s)::text, '') from public_pet_slots(pg_temp.online(pg_temp.at('10:00', 6))) s) !~ 'bather|employee', 'and no staff plan');
select pg_temp.put('tok', public_book_pets(pg_temp.online(pg_temp.at('10:00', 6))) ->> 'token');
select pg_temp.as_admin();
select pg_temp.put('on1', (select id::text from appointments where booking_token = current_setting('t.tok')));
select is(pg_temp.who('on1'), 'Bina>Sami 10:00 90/35', 'the salon sees both people');
select pg_temp.as_anon();
select public_booking_move(current_setting('t.tok'), pg_temp.at('12:00', 6));
select is(pg_temp.who('on1'), 'Bina>Sami 12:00 90/35', 'the customer moves it, both free');

-- ── 6. Moving and cancelling ────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select ok(exists (select 1 from move_slots(pg_temp.s('x1'), pg_temp.day()) where slot = '10:30'), 'a booking does not stand in its own way');
select move_appointment(pg_temp.s('x1'), pg_temp.at('14:00'), pg_temp.s('sami'));
select is(pg_temp.who('x1'), 'Bina>Sami 14:00 90/35', 'moved with both people');
select is(pg_temp.times(pg_temp.pets_in('max:groom:sami:bina'), 2, 'after', array['10:00', '14:00']), '10:00 Bina>Sami', 'the old time is free, the new one is not');
select pg_temp.as_user('b3');
select throws_ok(format($$ select move_appointment('%s', '%s', '%s') $$, pg_temp.s('x1'), pg_temp.at('16:00'), pg_temp.s('sami')), '42501', null, 'a groomer does not move someone else''s bath');
select pg_temp.as_user('b2');
select cancel_appointment(pg_temp.s('x1'), 'Sick');
select is(pg_temp.times(pg_temp.pets_in('max:groom:sami:bina'), 2, 'after', array['14:00']), '14:00 Bina>Sami', 'cancelled: both are free again');

-- ── 7. The visit ────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.book('w1', 'cr', 'max:groom:sami:bina', null);
select throws_ok(format($$ select start_pet_groom('{"id":"%s"}') $$, pg_temp.s('w1')), '22023', 'invalid_status', 'the groom does not start before the bath');
select pg_temp.as_user('b3');
select throws_ok(format($$ select start_pet_bath('{"id":"%s"}') $$, pg_temp.s('w1')), '42501', 'not_allowed', 'the bath is Bina''s');
select pg_temp.as_user('b4');
select is((select count(*)::int from appointments where id = pg_temp.s('w1')), 1, 'the bather sees it in their own list');
select is((select name from pets where id = pg_temp.s('max')), 'Max', 'and the pet');
select start_pet_bath(jsonb_build_object('id', pg_temp.s('w1')));
select is((select status || ' ' || (bath_started_at is not null) || ' ' || (groom_started_at is null) from appointments where id = pg_temp.s('w1')), 'in_progress true true', 'Start Bath: who and when');
select throws_ok(format($$ select start_pet_groom('{"id":"%s"}') $$, pg_temp.s('w1')), '42501', 'not_allowed', 'the groom is Sami''s');
-- Once the bath has started, a manager or the owner can still give the groom to someone else (owner, 25 Dec).
create function pg_temp.groom_by(p_who text, p_more jsonb default '{}') returns void language sql as $$
  select set_booking_people(jsonb_build_object('id', pg_temp.s('w1'), 'employee_id', pg_temp.s(p_who)) || p_more) $$;
select throws_ok($$ select pg_temp.groom_by('tariq') $$, '42501', null, 'the bather does not change the groomer');
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.groom_by('tariq') $$, '42501', 'not_allowed', 'nor the front desk, once the visit started');
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.groom_by('tariq', jsonb_build_object('bather_id', pg_temp.s('sami'))) $$, '22023', 'invalid_status', 'the bath has started: its person stays');
select throws_ok($$ select set_booking_people(jsonb_build_object('id', pg_temp.s('w1'))) $$, '22023', 'staff_required', 'a groom needs a name now');
select pg_temp.groom_by('tariq', jsonb_build_object('bather_id', pg_temp.s('bina')));
select is(split_part(pg_temp.who('w1'), ' ', 1) || ' ' || (select bath_min || ' ' || status from appointments where id = pg_temp.s('w1')), 'Bina>Tariq 35 in_progress',
  'the manager gives the groom to Tariq; the bath stays Bina''s');
select is((select count(*)::int from appointment_services where appointment_id = pg_temp.s('w1') and employee_id is distinct from pg_temp.s('tariq')), 0, 'its services too');
select pg_temp.groom_by('bina');
select is((select (bather_id is null) || ' ' || (bath_min is null) || ' ' || (employee_id = pg_temp.s('bina')) from appointments where id = pg_temp.s('w1')), 'true true true', 'to the bather: one person does it all');
select pg_temp.as_user('a0');
select pg_temp.groom_by('sami');
select is((select (bather_id = pg_temp.s('bina')) || ' ' || bath_min || ' ' || (employee_id = pg_temp.s('sami')) from appointments where id = pg_temp.s('w1')), 'true 35 true',
  'the owner gives it back to Sami: Bina keeps the bath');
select pg_temp.as_admin();
select is((select array_agg(summary order by summary) from audit_log where entity_id = pg_temp.s('w1') and summary like 'Changed who does%'),
  array['Changed who does Max: Bina → Bina + Sami', 'Changed who does Max: Bina + Sami → Bina + Tariq', 'Changed who does Max: Bina + Tariq → Bina'], 'each change is in the history');
select is((select count(*)::int from notifications where entity_id = pg_temp.s('w1') and dedupe_key like 'groom:%'
           and member_id = (select member_id from employees where id = pg_temp.s('sami'))), 1, 'and Sami is told');
select pg_temp.as_user('b4');
select end_pet_bath(pg_temp.s('w1'));
select pg_temp.as_admin();
-- A late bath: Sami has a booking ten minutes from now, and the bath began now.
update appointments set bath_ended_at = null, bath_started_at = now() where id = pg_temp.s('w1');
insert into appointments (business_id, branch_id, customer_id, customer_name, employee_id, status, source, scheduled_at, duration_min, business_date)
values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('co'), 'Omar', pg_temp.s('sami'), 'booked', 'phone', now() + interval '10 minutes', 30, branch_today(pg_temp.s('br')));
select pg_temp.as_user('b2');
select is(late_baths(pg_temp.s('br')) -> 0 ->> 'late_min', '80', 'the front desk is told: the groom ends 80 minutes after the next booking starts');
select is((select count(*)::int from appointments where employee_id = pg_temp.s('sami') and status = 'booked' and scheduled_at < now() + interval '11 minutes' and scheduled_at > now()), 1, 'and nothing was moved');
select pg_temp.as_user('b3');
select start_pet_groom(jsonb_build_object('id', pg_temp.s('w1')));
select ok((select bath_ended_at is not null and groom_started_at is not null from appointments where id = pg_temp.s('w1')), 'Start Groom ends the bath');
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.groom_by('tariq') $$, '22023', 'invalid_status', 'the groom has started: it stays');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where entity_id = pg_temp.s('w1') and summary like 'Started the groom of Max%'), 1, 'and is in the history');

-- ── 8. Checkout, to the fils ────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
create function pg_temp.pay(p_key text, p_line jsonb, p_cash bigint, p_more jsonb default '{}') returns uuid language sql as $$
  select (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_id', pg_temp.s(p_key), 'lines', jsonb_build_array(jsonb_build_object('kind', 'service',
    'service_id', pg_temp.s('groom'), 'booked', true) || p_line), 'payments', pg_temp.cash(p_cash)) || p_more) ->> 'sale_id')::uuid $$;
select pg_temp.as_admin();
create function pg_temp.split(p_sale text) returns text language sql security definer as $$
  select string_agg((select full_name from employees where id = p.employee_id) || ' ' || p.net_minor || ' ' || p.commission_minor, ', ' order by p.bather desc)
         || ' = ' || (select sum(net_minor) || ' ' || sum(commission_minor) from sale_lines where sale_id = pg_temp.s(p_sale))
  from sale_line_people p where p.sale_id = pg_temp.s(p_sale) $$;
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.pay('w1', '{"bath_bps":5000}', 20000) $$, '42501', 'manager_needed', 'the front desk does not change the share');
select pg_temp.put('s1', pg_temp.pay('w1', '{}', 21000, jsonb_build_object('tip_minor', 1000, 'tip_employee_id', pg_temp.s('sami')))::text);
select is(pg_temp.split('s1'), 'Bina 8000 800, Sami 12000 2400 = 20000 3200', 'the plan''s example: 80 and 120, 8.00 and 24.00, 32.00 together');
select is((select tip_minor || ' ' || (tip_employee_id = pg_temp.s('sami')) from sales where id = pg_temp.s('s1')), '1000 true', 'the tip is one person''s, as today');
select pg_temp.as_user('b1');
create function pg_temp.quick(p_key text, p_line jsonb, p_cash bigint, p_more jsonb default '{}') returns void language sql as $$
  select pg_temp.put(p_key, create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'service',
    'service_id', pg_temp.s('groom'), 'pet_id', pg_temp.s('rex')) || p_line), 'payments', pg_temp.cash(p_cash)) || p_more) ->> 'sale_id') $$;
select pg_temp.quick('s2', jsonb_build_object('employee_id', pg_temp.s('sami'), 'bather_id', pg_temp.s('bina'), 'bath_bps', 2500), 20000);
select is(pg_temp.split('s2'), 'Bina 5000 500, Sami 15000 3000 = 20000 3500', 'a manager changes the share for one sale');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where entity_id = pg_temp.s('s2') and summary like 'Changed the bather%'), 1, 'which is written down');
update services set price_minor = 10001, bath_price_bps = 3333 where id = pg_temp.s('groom');
select pg_temp.as_user('b2');
select pg_temp.quick('s3', jsonb_build_object('employee_id', pg_temp.s('sami'), 'bather_id', pg_temp.s('bina')), 10001);
select is(pg_temp.split('s3'), 'Bina 3333 333, Sami 6668 1334 = 10001 1667', 'an odd price: the groomer has the last fils, and both add up');
select pg_temp.quick('s4', jsonb_build_object('employee_id', pg_temp.s('sami')), 10001);
select is(pg_temp.split('s4'), 'Sami 10001 2000 = 10001 2000', 'one person: as today');
select pg_temp.as_admin();
update services set price_minor = 20000, bath_price_bps = 4000 where id = pg_temp.s('groom');
select is((select sum(l.debit_minor) - sum(l.credit_minor) from journal_lines l join journal_entries j on j.id = l.entry_id where j.business_id = pg_temp.s('b')), 0::numeric, 'the books balance');

-- ── 9. Refunds, packages, payroll ───────────────────────────────────────────────────────────────────────────────────
create function pg_temp.month() returns text language sql as $$ select to_char(branch_today(pg_temp.s('br')), 'YYYY-MM') $$;
create function pg_temp.comm() returns text language sql security definer as $$
  select commission_for(pg_temp.s('bina'), pg_temp.month()) || ' ' || commission_for(pg_temp.s('sami'), pg_temp.month()) $$;
select is(pg_temp.comm(), '1633 8734', 'the month: 800 + 500 + 333 and 2400 + 3000 + 1334 + 2000');
select pg_temp.as_user('b1');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('s1'), 'amount_minor', 10000, 'method', 'cash', 'reason', 'Half back'));
select is(pg_temp.comm(), '1233 7534', 'half back takes back half of both parts');
select is((select string_agg(full_name || ' ' || services::int || ' ' || sales_minor || ' ' || commission_minor || ' ' || tips_minor, ', ' order by full_name)
           from report_staff(pg_temp.s('br'), pg_temp.month()) where sales_minor > 0),
  'Bina 3 16333 1233 0, Sami 4 43669 7534 1000', 'the staff report: each their own share, 600.02 together');
select is((select sum(commission_minor)::bigint from commission_by_day(pg_temp.s('br'), pg_temp.day(0), pg_temp.day(0))), 8767::bigint, 'by day: the same');
select pg_temp.as_user('a0');
select pg_temp.put('pk', save_package(jsonb_build_object('business_id', pg_temp.s('b'), 'name', '2 grooms', 'price_minor', 30000,
  'items', jsonb_build_array(jsonb_build_object('service_id', pg_temp.s('groom'), 'sessions', 2))))::text);
select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'package',
  'package_id', pg_temp.s('pk'))), 'payments', pg_temp.cash(30000)));
select pg_temp.put('pi', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id where k.customer_id = pg_temp.s('co')));
select pg_temp.put('s5', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use',
  'customer_package_item_id', pg_temp.s('pi'), 'pet_id', pg_temp.s('rex'), 'employee_id', pg_temp.s('sami'), 'bather_id', pg_temp.s('bina'))), 'payments', '[]'::jsonb)) ->> 'sale_id');
select pg_temp.as_admin();
select is((select string_agg(p.value_minor || ' ' || p.commission_minor, ', ' order by p.bather desc) from sale_line_people p where p.sale_id = pg_temp.s('s5')),
  '6000 600, 9000 1800', 'a package visit worth 150 is shared the same way');
select pg_temp.as_user('a0');
select pg_temp.put('run', generate_payroll(pg_temp.s('b'), pg_temp.month())::text);
select is((select string_agg(e.full_name || ' ' || l.commission_minor, ', ' order by e.full_name) from payroll_lines l join employees e on e.id = l.employee_id
           where l.run_id = pg_temp.s('run') and l.commission_minor > 0), 'Bina 1833, Sami 9334', 'payroll pays each their own');
select pg_temp.as_user('a0');
select return_session(jsonb_build_object('branch_id', pg_temp.s('br'), 'sale_line_id', (select id from sale_lines where sale_id = pg_temp.s('s5')), 'reason', 'Not done'));
select is(pg_temp.comm(), '1233 7534', 'a returned session takes back both parts');
-- The bather takes the payment on their own phone: the booking keeps its two people.
select pg_temp.as_admin();
update branches set settings = settings || '{"staff_can_sell":true}' where id = pg_temp.s('br');
select pg_temp.as_user('b2');
select pg_temp.book('w2', 'cr', 'max:groom:sami:bina', null);
select start_pet_bath(jsonb_build_object('id', pg_temp.s('w2')));
select pg_temp.as_admin();
create function pg_temp.busy() returns text language sql as $$
  select coalesce(string_agg(x ->> 'name', ' ' order by x ->> 'name'), '-') from jsonb_array_elements(dashboard_today(pg_temp.s('br')) -> 'staff_today') x where (x ->> 'busy')::boolean $$;
grant execute on function pg_temp.busy() to authenticated;
select pg_temp.as_user('a0');
select is(pg_temp.busy(), 'Bina', 'Home: during the bath Bina is busy, Sami is not');
select pg_temp.as_user('b2');
select start_pet_groom(jsonb_build_object('id', pg_temp.s('w2')));
select pg_temp.as_user('a0');
select is(pg_temp.busy(), 'Sami', 'then Sami');
select pg_temp.as_user('b4');
select pg_temp.put('s6', pg_temp.pay('w2', '{}', 20000)::text);
select pg_temp.as_admin();
select is(pg_temp.split('s6'), 'Bina 8000 800, Sami 12000 2400 = 20000 3200', 'paid on the bather''s phone: still both');
select pg_temp.as_user('a0');
select ok(jsonb_array_length(add_leave(jsonb_build_object('employee_id', pg_temp.s('bina'), 'leave_type_id', (select id from leave_types where business_id = pg_temp.s('b') order by id limit 1),
  'start_date', pg_temp.day(4), 'end_date', pg_temp.day(4), 'pay', 'full')) -> 'bookings') > 0, 'leave for the bather shows the baths to move');
select pg_temp.as_admin();
select ok(employee_has_history(pg_temp.s('bina')), 'someone who only ever bathed has history');

-- ── 10. Who sees what ───────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b4');
select is((select count(distinct employee_id)::int from sale_line_shares), 1, 'the bather reads their own shares');
select throws_ok(format($$ insert into sale_line_shares (sale_line_id, business_id, employee_id, share_bps) values (gen_random_uuid(), '%s', '%s', 1) $$, pg_temp.s('b'), pg_temp.s('bina')),
  '42501', null, 'nobody writes them past checkout');
select pg_temp.as_user('b6');
select is((select count(*)::int from sale_line_shares), 0, 'another groomer reads none');
select pg_temp.as_user('c0');
select is((select count(*)::int from sale_line_shares), 0, 'nor another salon');
select pg_temp.as_admin();
select is(did_line((select l.id from sale_lines l where l.sale_id = pg_temp.s('s1') limit 1), (select id from members where user_id::text like '%1450b4')), true, 'the visit is in the bather''s own history') ;
update businesses set closed_at = now() where id = pg_temp.s('b');
insert into salon_deletions (business_id, code, delete_after) select id, code, now() - interval '1 minute' from businesses where id = pg_temp.s('b');
select is(purge_salon((select id from salon_deletions where business_id = pg_temp.s('b'))) ->> 'deleted', 'true', 'the whole salon can be deleted');
select is((select count(*)::int from sale_line_shares where business_id = pg_temp.s('b')), 0, 'with the shares');
select * from finish();
rollback;
