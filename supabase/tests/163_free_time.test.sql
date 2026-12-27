-- Release 7 A-2: Free Time Inside A Service (migration 20261231000236).
-- 1. Setting it. 2. Who may book into the gap, and who may not. 3. The room. 4. Online, and turned off for a service.
-- 5. Moving. 6. Add-ons, more services, own times. 7. A gap is told to the team without a name. 8. Plans.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001630' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a2-163-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001630' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 163","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Gap Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'gap-163', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001630' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '163') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501630001'), pg_temp.customer('co', 'Omar', '+971501630002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
-- "09:00 09:30 …": the free starts of a day, as the team sees them.
create function pg_temp.free(p_day int, p_min int, p_who text, p_from int default null, p_free int default null) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '') from available_slots(pg_temp.s('br'), pg_temp.today() + p_day, p_min, pg_temp.s(p_who), false, 0, p_from, p_free) where available $$;
create function pg_temp.has(p_list text, p_slot text) returns boolean language sql as $$ select p_slot = any (string_to_array(p_list, ' ')) $$;
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;
create function pg_temp.book(p_key text, p_user text, p_service text, p_who text, p_at timestamptz, p_more jsonb default '{}') returns void language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Guest', 'service_ids', pg_temp.ids(p_service),
    'employee_id', pg_temp.s(p_who), 'scheduled_at', p_at) || p_more);
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.row_of(p_key text) returns appointments language sql security definer as $$ select a from appointments a where id = pg_temp.s(p_key) $$;
create function pg_temp.plan(p text) returns void language plpgsql security definer as $$ begin
  update subscriptions set plan = p where business_id = pg_temp.s('b'); end $$;

select pg_temp.service('col', 'Colour', 20000, 90), pg_temp.service('cut', 'Cut', 5000, 30), pg_temp.service('long', 'Long Cut', 7000, 45), pg_temp.service('dog', 'Dog Bath', 5000, 60, true);
-- 1. Setting it -------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select throws_ok(format($$ select save_free_time('%s', 30, 40) $$, pg_temp.s('col')), '42501', null, 'the front desk does not set it');
select pg_temp.as_user('c0');
select throws_ok(format($$ select save_free_time('%s', 30, 40) $$, pg_temp.s('col')), '42501', null, 'nor another salon');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_free_time('%s', 30, 60) $$, pg_temp.s('col')), '22023', 'free_time_too_long', 'there must be work after it');
select throws_ok(format($$ select save_free_time('%s', 30, null) $$, pg_temp.s('col')), '22023', 'invalid_input', 'both numbers or none');
select throws_ok(format($$ select save_free_time('%s', 20, 20) $$, pg_temp.s('dog')), '22023', 'invalid_input', 'not for pets');
select lives_ok(format($$ select save_free_time('%s', 30, 30) $$, pg_temp.s('col')), 'the owner: work 30, free 30, work 30');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where entity_id = pg_temp.s('col') and summary like 'Changed the free time inside Colour'), 1, 'it is in the activity log');

-- 2. Into the gap -----------------------------------------------------------------------------------------------------
select pg_temp.book('c1', 'b2', 'col', 'sami', pg_temp.at(3, '10:00'));
select is(((pg_temp.row_of('c1')).free_from_min, (pg_temp.row_of('c1')).free_min)::text, '(30,30)', 'the booking keeps its own copy');
select pg_temp.as_user('b2');
select ok(pg_temp.has(pg_temp.free(3, 30, 'sami'), '10:30'), 'a 30-minute cut fits while the colour develops');
select ok(not pg_temp.has(pg_temp.free(3, 30, 'sami'), '10:00') and not pg_temp.has(pg_temp.free(3, 30, 'sami'), '11:00'), 'not during the work before or after');
select ok(pg_temp.has(pg_temp.free(3, 30, 'sami'), '11:30'), 'and again once it is over');
select ok(not pg_temp.has(pg_temp.free(3, 45, 'sami'), '10:30'), 'a 45-minute cut does not fit');
select throws_ok($$ select pg_temp.book('x', 'b2', 'long', 'sami', pg_temp.at(3, '10:30')) $$, '23P01', 'slot_taken', 'and cannot be booked there');
select lives_ok($$ select pg_temp.book('c2', 'b2', 'cut', 'sami', pg_temp.at(3, '10:30')) $$, 'the short cut can');
select throws_ok($$ select pg_temp.book('x', 'b2', 'cut', 'sami', pg_temp.at(3, '10:30')) $$, '23P01', 'slot_taken', 'only once: the gap is taken now');
select throws_ok($$ select pg_temp.book('x', 'b2', 'cut', 'sami', pg_temp.at(3, '10:35')) $$, '23P01', 'slot_taken', 'not five minutes later either');
-- Two colours interlock: 14:00 work, 14:30 free, 15:00 work; the second starts at 14:30.
select pg_temp.book('c3', 'b2', 'col', 'sami', pg_temp.at(3, '14:00'));
select pg_temp.as_user('b2');
select ok(pg_temp.has(pg_temp.free(3, 90, 'sami', 30, 30), '14:30'), 'a second colour fits: its work is in the first one''s gap, its gap over the first one''s work');
select ok(not pg_temp.has(pg_temp.free(3, 90, 'sami'), '14:30'), 'but not 90 minutes of plain work');
select lives_ok($$ select pg_temp.book('c4', 'b2', 'col', 'sami', pg_temp.at(3, '14:30')) $$, 'and is booked');
select throws_ok(format($$ select * from available_slots('%s', '%s', 60, null, false, 0, 30, 30) $$, pg_temp.s('br'), pg_temp.today() + 3), '22023', 'invalid_input', 'no free time that is the end of the visit');

-- 3. The room stays taken ----------------------------------------------------------------------------------------------
select pg_temp.as_admin();
with r as (insert into rooms (business_id, branch_id, name) values (pg_temp.s('b'), pg_temp.s('br'), 'Room 1') returning id) select pg_temp.put('room', (select id::text from r));
select pg_temp.book('r1', 'b2', 'col', 'sami', pg_temp.at(4, '10:00'), jsonb_build_object('room_id', pg_temp.s('room')));
select throws_ok($$ select pg_temp.book('x', 'b2', 'cut', 'tariq', pg_temp.at(4, '10:30'), jsonb_build_object('room_id', pg_temp.s('room'))) $$, '23P01', null, 'nobody else gets the room in the gap');
select throws_ok($$ select pg_temp.book('x', 'b2', 'cut', 'sami', pg_temp.at(4, '10:30'), jsonb_build_object('room_id', pg_temp.s('room'))) $$, '23P01', null, 'not even the same person''s next customer');
select lives_ok($$ select pg_temp.book('r2', 'b2', 'cut', 'sami', pg_temp.at(4, '10:30')) $$, 'without that room it works');

-- 4. Online -----------------------------------------------------------------------------------------------------------
create function pg_temp.page(p_day int, p_service text, p_who text) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return (select coalesce(string_agg(slot, ' ' order by starts_at), '') from public_booking_times('gap-163', pg_temp.today() + p_day, array[pg_temp.s(p_service)], pg_temp.s(p_who)));
end $$;
create function pg_temp.book_online(p_day int, p_time text, p_service text, p_who text, p_phone text) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return public_book(jsonb_build_object('slug', 'gap-163', 'service_ids', pg_temp.ids(p_service), 'employee_id', pg_temp.s(p_who), 'starts_at', pg_temp.at(p_day, p_time), 'name', 'Layla', 'phone', p_phone)) ->> 'token';
end $$;
select pg_temp.book('o1', 'b2', 'col', 'sami', pg_temp.at(5, '10:00'));
select ok(pg_temp.has(pg_temp.page(5, 'cut', 'sami'), '10:30'), 'customers see the gap');
select ok(not pg_temp.has(pg_temp.page(5, 'long', 'sami'), '10:30'), 'only for a service that fits whole');
select pg_temp.as_user('a0');
select save_free_time(pg_temp.s('col'), 30, 30, false);
select ok(not pg_temp.has(pg_temp.page(5, 'cut', 'sami'), '10:30'), 'turned off for this service: the page no longer offers it');
select throws_ok($$ select pg_temp.book_online(5, '10:30', 'cut', 'sami', '+971501630021') $$, '23P01', 'slot_taken', 'nor takes it');
select pg_temp.as_user('b2');
select ok(pg_temp.has(pg_temp.free(5, 30, 'sami'), '10:30'), 'the team still may');
select ok(pg_temp.book_online(5, '12:00', 'col', 'sami', '+971501630022') is not null, 'a colour booked online');
select pg_temp.as_admin();
select is((select free_min from appointments where branch_id = pg_temp.s('br') and scheduled_at = pg_temp.at(5, '12:00')), 30, 'keeps its free time too');
select pg_temp.as_user('a0');
select save_free_time(pg_temp.s('col'), 30, 30, true);
select ok(pg_temp.book_online(5, '10:30', 'cut', 'sami', '+971501630021') is not null, 'on again: the customer gets it');
select throws_ok($$ select pg_temp.book_online(5, '10:30', 'cut', 'sami', '+971501630023') $$, '23P01', 'slot_taken', 'the next one does not');

-- 5. Moving ----------------------------------------------------------------------------------------------------------
select pg_temp.book('m1', 'b2', 'col', 'sami', pg_temp.at(6, '10:00'));
select pg_temp.book('m2', 'b2', 'cut', 'sami', pg_temp.at(6, '18:00'));
select pg_temp.as_user('b2');
select ok(exists (select 1 from move_slots(pg_temp.s('m2'), pg_temp.today() + 6, pg_temp.s('sami'), null) where slot = '10:30' and available), 'a cut may be moved into the gap');
select lives_ok(format($$ select move_appointment('%s', '%s', '%s') $$, pg_temp.s('m2'), pg_temp.at(6, '10:30'), pg_temp.s('sami')), 'and is');
select ok(not exists (select 1 from move_slots(pg_temp.s('m1'), pg_temp.today() + 6, pg_temp.s('sami'), null) where slot = '09:30' and available), 'the colour cannot move over the cut');
select ok(exists (select 1 from move_slots(pg_temp.s('m1'), pg_temp.today() + 6, pg_temp.s('sami'), null) where slot = '10:00' and available), 'its own time is free for it');

-- 6. Add-ons, more services, own times ----------------------------------------------------------------------------------
select pg_temp.as_admin();
select is((select (free_from, free_min)::text from visit_free(pg_temp.s('b'), array[pg_temp.s('cut'), pg_temp.s('col')], null, false, '{}')), '(30,30)', 'the colour comes first, the cut after it');
select is((select count(*)::int from visit_free(pg_temp.s('b'), array[pg_temp.s('col')], null, true, '{}')), 0, 'no gap at the customer''s home');
insert into service_staff_prices (business_id, service_id, employee_id, duration_min) values (pg_temp.s('b'), pg_temp.s('col'), pg_temp.s('tariq'), 60);
select is((select count(*)::int from visit_free(pg_temp.s('b'), array[pg_temp.s('col')], pg_temp.s('tariq'), false, '{}')), 0, 'none for a person who needs only 60 minutes: the gap would not fit');
update services set duration_min = 60 where id = pg_temp.s('col');
select is((select free_min from services where id = pg_temp.s('col')), null::int, 'a service made shorter than its gap loses the gap');
select is((pg_temp.row_of('m1')).free_min, 30, 'bookings already made keep theirs');
update services set duration_min = 90, free_after_min = 30, free_min = 30 where id = pg_temp.s('col');

-- 7. The rest of the team -----------------------------------------------------------------------------------------------
select pg_temp.as_user('b4');
select is((select count(*)::int from busy_times(pg_temp.s('br'), pg_temp.today() + 6) b where to_jsonb(b) ->> 'free_from_min' = '30' and to_jsonb(b) ->> 'free_min' = '30'), 1, 'a stylist sees where a colleague is free');

-- 8. Plans -------------------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
create function pg_temp.on_plan(p_plan text) returns void language sql security definer as $$
  update subscriptions set plan = p_plan, access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b') $$;
select pg_temp.on_plan('starter');
select is((select count(*)::int from visit_free(pg_temp.s('b'), array[(select id from services where business_id = pg_temp.s('b') and free_min is not null limit 1)], null, false, '{}')), 0, 'Starter: the setting rests');
select is((pg_temp.row_of('m1')).free_min, 30, 'bookings keep what they had');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_free_time('%s', 30, 30) $$, pg_temp.s('long')), 'PT402', 'plan_feature: free_time', 'no new free time in Starter');
select lives_ok(format($$ select save_free_time('%s', null, null) $$, pg_temp.s('col')), 'taking it away always works');
select pg_temp.as_admin();
select pg_temp.on_plan('advanced');
select pg_temp.as_user('a0');
select lives_ok(format($$ select save_free_time('%s', 30, 30) $$, pg_temp.s('col')), 'Advanced has it');
select pg_temp.as_admin();
select ok('free_time' = any (plan_features_used(pg_temp.s('b'))), 'and moving down says it is used');

select * from finish();
rollback;
