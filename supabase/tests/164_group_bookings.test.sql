-- Release 7 A-2: Group Bookings (migration 20261231000237).
-- 1. Times that fit everyone. 2. The team books. 3. Who becomes a customer. 4. The booking page. 5. Moving and cancelling, one or all.
-- 6. One bill, or one each. 7. Who may see and do what. 8. Deleting and exporting. 9. Pet groups as before. 10. Plans.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001640' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a2-164-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001640' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 164","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-164', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001640' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '164') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501640001'), pg_temp.customer('co', 'Omar', '+971501640002');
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

select pg_temp.service('col', 'Colour', 20000, 90), pg_temp.service('cut', 'Cut', 5000, 30);
create function pg_temp.guest(p_name text, p_who text, variadic p_services text[]) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('name', p_name, 'employee_id', pg_temp.s(p_who), 'service_ids', pg_temp.ids(variadic p_services))) $$;
create function pg_temp.times(p_day int, p_how text, variadic p_guests jsonb[]) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '') from guest_booking_times(jsonb_build_object('branch_id', pg_temp.s('br'), 'date', pg_temp.today() + p_day, 'how', p_how, 'guests', to_jsonb(p_guests))) $$;
create function pg_temp.group_in(p_key text, p_user text, p_customer text, p_how text, p_at timestamptz, p_more jsonb, variadic p_guests jsonb[]) returns void language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.as_user(p_user);
  r := save_guest_group(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s(p_customer), 'how', p_how, 'scheduled_at', p_at, 'guests', to_jsonb(p_guests)) || p_more);
  perform set_config('t.' || p_key, r ->> 'group_id', false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
-- "Sara Sami 10:00, Noor Tariq 10:00"
create function pg_temp.guests(p_key text) returns text language sql security definer as $$
  select string_agg(a.customer_name || ' ' || coalesce(e.full_name, '-') || ' ' || to_char(a.scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || case when a.status <> 'booked' then ' ' || a.status else '' end,
                    ', ' order by a.scheduled_at, a.customer_name) from appointments a left join employees e on e.id = a.employee_id where a.group_id = pg_temp.s(p_key) $$;

-- 1. Times --------------------------------------------------------------------------------------------------------------
select pg_temp.book('b1x', 'b2', 'cut', 'sami', pg_temp.at(3, '10:00'));
select pg_temp.as_user('b2');
select ok(not pg_temp.has(pg_temp.times(3, 'together', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'tariq', 'cut')), '10:00'), 'together: not while one of the two is busy');
select ok(pg_temp.has(pg_temp.times(3, 'together', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'tariq', 'cut')), '10:30'), 'but once both are free');
select ok(not pg_temp.has(pg_temp.times(3, 'together', pg_temp.guest('Sara', null, 'cut'), pg_temp.guest('Noor', null, 'cut')), '10:00'), 'anyone and anyone: two people are needed');
select is(pg_temp.times(3, 'together', pg_temp.guest('A', null, 'cut'), pg_temp.guest('B', null, 'cut'), pg_temp.guest('C', null, 'cut')), '', 'three at once need three people');
select ok(not pg_temp.has(pg_temp.times(3, 'after', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'sami', 'cut')), '09:30'), 'one after the other: the second one''s time counts');
select ok(pg_temp.has(pg_temp.times(3, 'after', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'tariq', 'cut')), '09:30'), 'with another person it fits');
select throws_ok($$ select pg_temp.times(3, 'together', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'sami', 'cut')) $$, '22023', 'guest_same_person', 'nobody serves two at the same time');
select throws_ok($$ select pg_temp.times(3, 'after', pg_temp.guest('Sara', 'sami', 'cut')) $$, '22023', 'invalid_input', 'a group is two or more');
select throws_ok(format($$ select * from guest_booking_times(jsonb_build_object('branch_id', '%s', 'date', '%s', 'how', 'after', 'guests', (select jsonb_agg(pg_temp.guest('G' || n, null, 'cut')) from generate_series(1, 7) n))) $$, pg_temp.s('br'), pg_temp.today() + 3),
  '22023', 'invalid_input', 'and six at most');

-- 2. The team books ------------------------------------------------------------------------------------------------------
select pg_temp.group_in('g', 'b2', 'cr', 'together', pg_temp.at(3, '11:00'), '{"notes":"Wedding","deposit_minor":4000,"deposit_method":"cash"}', pg_temp.guest('Sara', 'sami', 'col'), pg_temp.guest('Noor', 'tariq', 'cut'));
select is(pg_temp.guests('g'), 'Noor Tariq 11:00, Sara Sami 11:00', 'a guest each, with their own person');
select throws_ok($$ select pg_temp.group_in('x', 'b2', 'co', 'together', pg_temp.at(3, '11:00'), '{}', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'tariq', 'cut')) $$, '23P01', 'slot_taken', 'the same time again is gone');
select throws_ok($$ select pg_temp.group_in('x', 'b2', 'co', 'after', pg_temp.at(3, '10:30'), '{}', pg_temp.guest('A', 'tariq', 'cut'), pg_temp.guest('B', 'tariq', 'cut')) $$, '23P01', 'slot_taken', 'also when only the second guest does not fit');
select throws_ok($$ select pg_temp.group_in('x', 'b2', 'co', 'after', pg_temp.at(3, '15:00'), '{}', pg_temp.guest('A', 'tariq', 'cut'), pg_temp.guest(' ', 'tariq', 'cut')) $$, '22023', 'name_required', 'every guest has a first name');
select throws_ok($$ select pg_temp.group_in('x', 'b2', 'nobody', 'after', pg_temp.at(3, '15:00'), '{}', pg_temp.guest('A', 'tariq', 'cut'), pg_temp.guest('B', 'tariq', 'cut')) $$, '22023', 'customer_required', 'and one customer books');
select pg_temp.as_admin();
select is(pg_temp.cnt('appointments where scheduled_at = pg_temp.at(3, ''15:00'')'), 0, 'nothing is half saved');

-- 3. Customers -----------------------------------------------------------------------------------------------------------
select is((select string_agg(customer_name || ' ' || (customer_id is not null), ', ' order by customer_name) from appointments where group_id = pg_temp.s('g')), 'Noor false, Sara true', 'only the person who books is a customer');
select is(pg_temp.cnt('customers where business_id = pg_temp.s(''b'')'), 2, 'nobody was added');
select is((select sum(deposit_minor)::int from appointments where group_id = pg_temp.s('g')), 4000, 'one deposit for the group');

-- 4. The page ------------------------------------------------------------------------------------------------------------
create function pg_temp.page(p_day int, p_how text, variadic p_guests jsonb[]) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return (select coalesce(string_agg(slot, ' ' order by starts_at), '') from public_guest_times(jsonb_build_object('slug', 'bride-164', 'date', pg_temp.today() + p_day, 'how', p_how, 'guests', to_jsonb(p_guests))));
end $$;
create function pg_temp.page_book(p_at timestamptz, p_phone text, p_how text, variadic p_guests jsonb[]) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return public_book_guests(jsonb_build_object('page', 240, 'slug', 'bride-164', 'starts_at', p_at, 'how', p_how, 'name', 'Mariam', 'phone', p_phone, 'guests', to_jsonb(p_guests))) ->> 'token';
end $$;
select is(pg_temp.page(5, 'after', pg_temp.guest('Mariam', 'sami', 'cut'), pg_temp.guest('Hala', 'sami', 'cut')), '', 'off until the owner turns it on');
select throws_ok($$ select pg_temp.page_book(pg_temp.at(5, '10:00'), '+971501640021', 'after', pg_temp.guest('Mariam', 'sami', 'cut'), pg_temp.guest('Hala', 'sami', 'cut')) $$, 'P0002', 'booking_unavailable', 'and cannot be booked');
select ok(not coalesce((public_booking_page('bride-164') #>> '{salon,groups}')::boolean, false), 'the page does not offer it');
select pg_temp.as_user('a0');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":30,"groups_on":true}');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":30}');
select pg_temp.as_anon();
select ok((public_booking_page('bride-164') #>> '{salon,groups}')::boolean, 'on, and saving the other rules in an older app keeps it on');
select ok(pg_temp.has(pg_temp.page(5, 'after', pg_temp.guest('Mariam', 'sami', 'cut'), pg_temp.guest('Hala', 'sami', 'cut')), '10:00'), 'now the page shows times');
select throws_ok($$ select pg_temp.page(5, 'after', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut'), pg_temp.guest('C', 'sami', 'cut'), pg_temp.guest('D', 'sami', 'cut'), pg_temp.guest('E', 'sami', 'cut')) $$, '22023', 'invalid_input', 'four guests at most online');
select pg_temp.put('tk', pg_temp.page_book(pg_temp.at(5, '10:00'), '+971501640021', 'after', pg_temp.guest('Mariam', 'sami', 'cut'), pg_temp.guest('Hala', 'sami', 'cut'), pg_temp.guest('Rima', 'tariq', 'cut')));
select pg_temp.as_admin();
select pg_temp.put('o', (select id::text from booking_groups where token = pg_temp.g('tk')));
select pg_temp.put('hala', (select id::text from appointments where group_id = pg_temp.s('o') and customer_name = 'Hala'));
select is(pg_temp.guests('o'), 'Mariam Sami 10:00, Hala Sami 10:30, Rima Tariq 11:00', 'booked one after the other');
select is(pg_temp.cnt('customers where business_id = pg_temp.s(''b'')'), 3, 'one new customer, the one who booked');
select is((select string_agg(distinct data ->> 'customer', ',') from notifications where branch_id = pg_temp.s('br') and data ->> 'customer' like 'Mariam%'), 'Mariam +2', 'the alert says Mariam +2');
select is((select max(n)::int from (select count(*) as n from notifications where branch_id = pg_temp.s('br') and data ->> 'customer' like 'Mariam%' group by member_id) x), 1, 'once per person, not once per guest');
select throws_ok($$ select pg_temp.page_book(pg_temp.at(5, '10:00'), '+971501640022', 'after', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut')) $$, '23P01', 'slot_taken', 'the next one does not get the same minute');
select pg_temp.as_anon();
select is((select string_agg(x ->> 'name', ' ' order by x ->> 'scheduled_at') from jsonb_array_elements(public_group(pg_temp.g('tk')) -> 'guests') x), 'Mariam Hala Rima', 'the link shows every guest');
select is(public_group(pg_temp.g('tk')) ->> 'customer_name', 'Mariam', 'for the person who booked');

-- 5. One or all ----------------------------------------------------------------------------------------------------------
select ok(exists (select 1 from public_guest_move_times(pg_temp.g('tk'), pg_temp.s('hala'), pg_temp.today() + 5) where slot = '15:00'), 'times for one guest');
select lives_ok(format($$ select public_guest_move('%s', '%s', '%s') $$, pg_temp.g('tk'), pg_temp.s('hala'), pg_temp.at(5, '15:00')), 'one guest moves');
select is(pg_temp.guests('o'), 'Mariam Sami 10:00, Rima Tariq 11:00, Hala Sami 15:00', 'the others stay');
select throws_ok(format($$ select public_guest_move('%s', '%s', '%s') $$, repeat('x', 24), pg_temp.s('hala'), pg_temp.at(5, '16:00')), 'P0002', 'not_found', 'never with another link');
select throws_ok(format($$ select public_guest_move('%s', '%s', '%s') $$, pg_temp.g('tk'), pg_temp.s('g2'), pg_temp.at(5, '16:00')), 'P0002', 'not_found', 'nor for another group''s guest');
select ok(exists (select 1 from public_group_times(pg_temp.g('tk'), pg_temp.today() + 6) where slot = '10:00'), 'times for all, also after one guest moved');
select lives_ok(format($$ select public_group_move('%s', '%s') $$, pg_temp.g('tk'), pg_temp.at(6, '10:00')), 'all move');
select is(pg_temp.guests('o'), 'Mariam Sami 10:00, Rima Tariq 11:00, Hala Sami 15:00', 'keeping the time between them');
select lives_ok(format($$ select public_group_cancel('%s', '%s') $$, pg_temp.g('tk'), pg_temp.s('hala')), 'one guest cancels');
select is(pg_temp.guests('o'), 'Mariam Sami 10:00, Rima Tariq 11:00, Hala Sami 15:00 cancelled', 'only that one');
select lives_ok(format($$ select public_group_cancel('%s', null) $$, pg_temp.g('tk')), 'then all');
select is(pg_temp.guests('o'), 'Mariam Sami 10:00 cancelled, Rima Tariq 11:00 cancelled, Hala Sami 15:00 cancelled', 'nobody is left');
select pg_temp.as_user('b2');
select ok(exists (select 1 from group_move_times(pg_temp.s('g'), pg_temp.today() + 4) where slot = '12:00'), 'the team sees times for the whole group');
select lives_ok(format($$ select move_group('%s', '%s') $$, pg_temp.s('g'), pg_temp.at(4, '12:00')), 'and moves it');
select is(pg_temp.guests('g'), 'Noor Tariq 12:00, Sara Sami 12:00', 'together');

-- 6. Bills --------------------------------------------------------------------------------------------------------------
create function pg_temp.bill(p_ids text[], p_lines jsonb, p_cash bigint, p_more jsonb default '{}') returns uuid language plpgsql as $$ begin
  perform pg_temp.as_user('b2');
  return (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_id', pg_temp.s(p_ids[1]), 'lines', p_lines, 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_cash)))
    || case when cardinality(p_ids) > 1 then jsonb_build_object('appointment_ids', pg_temp.ids(variadic p_ids)) else '{}' end || p_more) ->> 'sale_id')::uuid;
end $$;
create function pg_temp.line(p_booking text, p_service text, p_who text) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'service', 'service_id', pg_temp.s(p_service), 'qty', 1, 'employee_id', pg_temp.s(p_who), 'appointment_id', pg_temp.s(p_booking)) $$;
create function pg_temp.sale(p_id uuid) returns text language sql security definer as $$
  select s.customer_name || ' ' || (s.customer_id is not null) || ' ' || s.total_minor || ' ' || (select count(*) from sale_lines l where l.sale_id = s.id) from sales s where id = p_id $$;
create function pg_temp.off() returns text language sql security definer as $$
  select coalesce(string_agg(x.source_type || ' ' || x.d || '/' || x.c, ', '), 'none') from (select e.source_type, sum(l.debit_minor) as d, sum(l.credit_minor) as c
    from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = pg_temp.s('b') group by e.id, e.source_type having sum(l.debit_minor) <> sum(l.credit_minor)) x $$;
select pg_temp.put('s1', pg_temp.bill(array['g1', 'g2'], jsonb_build_array(pg_temp.line('g1', 'col', 'sami'), pg_temp.line('g2', 'cut', 'tariq')), 21000)::text);
select is(pg_temp.sale(pg_temp.s('s1')), 'Rania true 25000 2', 'one bill for the group is the booker''s, less the deposit');
select is(pg_temp.off(), 'none', 'and the books balance: no entry is off');
select pg_temp.group_in('h', 'b2', 'co', 'after', pg_temp.at(7, '10:00'), '{}', pg_temp.guest('Omar', 'sami', 'cut'), pg_temp.guest('Ali', 'sami', 'cut'), pg_temp.guest('Zein', 'tariq', 'col'));
select pg_temp.put('s2', pg_temp.bill(array['h2'], jsonb_build_array(pg_temp.line('h2', 'cut', 'sami')), 5000)::text);
select is(pg_temp.sale(pg_temp.s('s2')), 'Ali false 5000 1', 'a guest''s own bill has the guest''s name and no customer');
select pg_temp.put('s3', pg_temp.bill(array['h1', 'h3'], jsonb_build_array(pg_temp.line('h1', 'cut', 'sami'), pg_temp.line('h3', 'col', 'tariq')), 25000)::text);
select is(pg_temp.sale(pg_temp.s('s3')), 'Omar true 25000 2', 'the rest on one bill');
select pg_temp.as_admin();
select is((select string_agg(status::text, ' ') from appointments where group_id = pg_temp.s('h')), 'completed completed completed', 'all are done');

-- 7. Who may what ---------------------------------------------------------------------------------------------------------
select pg_temp.group_in('v', 'b2', 'co', 'together', pg_temp.at(8, '10:00'), '{}', pg_temp.guest('Omar', 'sami', 'cut'), pg_temp.guest('Ali', null, 'cut'));
select pg_temp.as_user('b3');
select throws_ok($$ select pg_temp.group_in('x', 'b3', 'co', 'after', pg_temp.at(9, '10:00'), '{}', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut')) $$, '42501', 'not_allowed', 'a stylist does not book groups');
select is(guest_group(pg_temp.s('v')) ->> 'customer_name', 'Omar', 'but sees the group they work in');
select pg_temp.as_user('b4');
select throws_ok(format($$ select guest_group('%s') $$, pg_temp.s('v')), '42501', 'not_allowed', 'not the others');
select pg_temp.as_user('b5');
select throws_ok($$ select pg_temp.times(3, 'after', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut')) $$, '42501', null, 'the accountant does not book');
select pg_temp.as_user('c0');
select throws_ok(format($$ select guest_group('%s') $$, pg_temp.s('v')), '42501', null, 'another salon sees nothing');
select is((select count(*)::int from booking_groups where id = pg_temp.s('v')), 0, 'not even the row');
select throws_ok(format($$ select move_group('%s', '%s') $$, pg_temp.s('v'), pg_temp.at(8, '12:00')), '42501', null, 'and moves nothing');
select pg_temp.as_anon();
select throws_ok(format($$ select guest_group('%s') $$, pg_temp.s('v')), '42501', null, 'a stranger cannot ask');
select pg_temp.as_user('b2');
select is(replace(booking_message(pg_temp.s('v2')) ->> 'phone', ' ', ''), '+971501640002', 'a message about a guest goes to the person who booked');
select is((select string_agg(x ->> 'name', ' ') from jsonb_array_elements(booking_message(pg_temp.s('v1')) -> 'guests') x), 'Omar Ali', 'with the guests');

-- 8. Deleting --------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select cancel_group(pg_temp.s('v'), 'Test');
select pg_temp.as_user('a0');
select delete_customer(pg_temp.s('br'), pg_temp.s('co'), 'They asked for it');
select pg_temp.as_admin();
select is((select count(*)::int from appointments where group_id in (pg_temp.s('v'), pg_temp.s('h')) and customer_name in ('Ali', 'Zein')), 0, 'the guests'' names go with the customer');

-- 8b. Approve First, cancelling late, deposits and no-shows: an online group follows the same rules as one booking (the owner's questions, 27 Dec 2026)
create function pg_temp.states(p_key text) returns text language sql security definer as $$
  select string_agg(customer_name || ' ' || status || ' ' || coalesce(approval, '-'), ', ' order by scheduled_at, customer_name) from appointments where group_id = pg_temp.s(p_key) $$;
create function pg_temp.told(p_key text, p_type text) returns text language sql security definer as $$
  select count(*) || ' to ' || count(distinct n.member_id) || ' ' || coalesce(string_agg(distinct n.data ->> 'customer', ','), '') from notifications n
  where n.type = p_type and n.entity_id in (select id from appointments where group_id = pg_temp.s(p_key)) $$;
create function pg_temp.online(p_key text, p_day int, p_time text, p_phone text) returns void language plpgsql as $$ begin
  perform pg_temp.put(p_key || '_tk', pg_temp.page_book(pg_temp.at(p_day, p_time), p_phone, 'after', pg_temp.guest('Hala', 'tariq', 'cut'), pg_temp.guest('Rima', 'sami', 'cut'), pg_temp.guest('Dana', 'tariq', 'cut')));
  perform pg_temp.as_admin();
  -- Not all within one hour: the page takes 30 guests an hour.
  update appointments set created_at = now() - interval '2 hours' where branch_id = pg_temp.s('br') and source = 'app';
  perform pg_temp.put(p_key, (select id::text from booking_groups where token = pg_temp.g(p_key || '_tk')));
  perform pg_temp.put(p_key || n, id::text) from (select id, row_number() over (order by scheduled_at) as n from appointments where group_id = pg_temp.s(p_key)) x;
end $$;
create function pg_temp.strikes(p_phone text) returns text language sql security definer as $$
  select no_show_count || ' ' || ('no_show' = any (risk_flags)) from customers
  where business_id = pg_temp.s('b') and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(p_phone, 9) $$;
select pg_temp.as_user('a0');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":30,"approve_first":true,"answer_hours":4}');
-- One request, confirmed together.
select pg_temp.online('q', 12, '10:00', '+971501640031');
select is(pg_temp.states('q'), 'Hala booked waiting, Rima booked waiting, Dana booked waiting', 'Approve First: every guest of the online group waits');
select is(pg_temp.told('q', 'booking_request'), (select count(distinct member_id) || ' to ' || count(distinct member_id) from notifications where type = 'booking_request' and branch_id = pg_temp.s('br')) || ' Mariam +2', 'one alert a person, for one request');
select ok(not pg_temp.has(pg_temp.page(12, 'after', pg_temp.guest('A', 'tariq', 'cut'), pg_temp.guest('B', 'sami', 'cut')), '10:00'), 'their time is held');
select is(public_group(pg_temp.g('q_tk')) ->> 'approval', 'waiting', 'their one page says it waits');
select pg_temp.as_user('b2');
select answer_booking(pg_temp.s('q2'), true);
select is(pg_temp.states('q'), 'Hala booked approved, Rima booked approved, Dana booked approved', 'one Confirm, from any guest, confirms all');
select throws_ok(format($$ select answer_booking('%s', false) $$, pg_temp.s('q3')), '22023', 'already_answered', 'and cannot be answered twice');
-- Declined together.
select pg_temp.online('d', 13, '10:00', '+971501640032');
select pg_temp.as_user('b2');
select answer_booking(pg_temp.s('d1'), false, 'Full');
select is(pg_temp.states('d'), 'Hala cancelled declined, Rima cancelled declined, Dana cancelled declined', 'one Decline ends all');
-- Nobody answers.
select pg_temp.online('n', 14, '10:00', '+971501640033');
select is(end_late_requests(), 0, 'while there is time nothing ends');
update appointments set approval_until = now() - interval '1 minute' where id = pg_temp.s('n1');
select is(end_late_requests(), 3, 'when the time is over all three end together');
select is(pg_temp.states('n'), 'Hala cancelled timed_out, Rima cancelled timed_out, Dana cancelled timed_out', 'none is left behind');
select is(split_part(pg_temp.told('n', 'request_ended'), ' ', 1), split_part(pg_temp.told('n', 'request_ended'), ' ', 3), 'one alert a person');
select ok(pg_temp.told('n', 'request_ended') like '% Mariam +2' and pg_temp.told('n', 'request_ended') not like '0%', 'in the name of who booked, not of one guest');
select ok(pg_temp.has(pg_temp.page(14, 'after', pg_temp.guest('A', 'tariq', 'cut'), pg_temp.guest('B', 'sami', 'cut'), pg_temp.guest('C', 'tariq', 'cut')), '10:00'), 'and the whole time is free again');
select pg_temp.as_admin();
-- The limit of 3 upcoming online bookings for one phone number: a group is one.
select pg_temp.online('l1', 15, '10:00', '+971501640034'), pg_temp.online('l2', 15, '14:00', '+971501640034'), pg_temp.online('l3', 15, '18:00', '+971501640034');
select throws_ok($$ select pg_temp.online('l4', 16, '10:00', '+971501640034') $$, '22023', 'please_call', 'the fourth is refused, as for one booking');
-- Free Cancel: as for one booking. A deposit is never asked online, for one booking or for a group.
select pg_temp.as_user('a0');
select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":30,"approve_first":false}');
select pg_temp.as_admin();
update branches set settings = settings || '{"default_deposit_minor":5000}' where id = pg_temp.s('br');
select pg_temp.online('c', 16, '10:00', '+971501640035');
select pg_temp.as_anon();
select pg_temp.put('one_tk', public_book(jsonb_build_object('slug', 'bride-164', 'starts_at', pg_temp.at(16, '15:00'), 'name', 'Single', 'phone', '+971501640036', 'service_ids', pg_temp.ids('cut'), 'employee_id', pg_temp.s('sami'))) ->> 'token');
select pg_temp.as_admin();
select is((select string_agg(distinct deposit_minor || ' ' || deposit_status, ',') from appointments where group_id = pg_temp.s('c') or booking_token = pg_temp.g('one_tk')), '0 none', 'no deposit online: a group is like one booking');
update branches set settings = settings || '{"cancel_cutoff_hours":600}' where id = pg_temp.s('br');
select pg_temp.as_anon();
select throws_ok(format($$ select public_booking_cancel('%s') $$, pg_temp.g('one_tk')), '22023', 'too_late_to_cancel', 'too late for one booking');
select throws_ok(format($$ select public_group_cancel('%s', null) $$, pg_temp.g('c_tk')), '22023', 'too_late_to_cancel', 'too late for the group');
select throws_ok(format($$ select public_group_cancel('%s', '%s') $$, pg_temp.g('c_tk'), pg_temp.s('c3')), '22023', 'too_late_to_cancel', 'and for one guest');
select pg_temp.as_admin();
select is(pg_temp.states('c'), 'Hala booked -, Rima booked -, Dana booked -', 'nobody was cancelled');
update branches set settings = settings || '{"cancel_cutoff_hours":12,"default_deposit_minor":0}' where id = pg_temp.s('br');
-- No-shows: one group is one no-show, and two of them put the same warning on the customer.
select pg_temp.as_user('b2');
select group_no_show(pg_temp.s('c'));
select is(pg_temp.strikes('+971501640035'), '1 false', 'the whole group did not come: one no-show of who booked');
select pg_temp.online('c2', 17, '10:00', '+971501640035');
select pg_temp.as_anon();
select public_group_cancel(pg_temp.g('c2_tk'), pg_temp.s('c21'));
select pg_temp.as_user('b2');
select mark_no_show(pg_temp.s('c22'));
select is(pg_temp.strikes('+971501640035'), '2 true', 'own place cancelled and a guest did not come: it counts, and the warning shows');
select mark_no_show(pg_temp.s('c23'));
select is(pg_temp.strikes('+971501640035'), '2 true', 'the next guest does not count again');
select pg_temp.as_admin();
update appointments set business_date = pg_temp.today() where group_id = pg_temp.s('c2');
select pg_temp.as_user('b2');
select undo_no_show(pg_temp.s('c23'));
select is(pg_temp.strikes('+971501640035'), '2 true', 'undone for one guest: the other still did not come');
select undo_no_show(pg_temp.s('c22'));
select is(pg_temp.strikes('+971501640035'), '1 false', 'undone for both: taken back once');
select pg_temp.online('c4', 18, '10:00', '+971501640037');
select pg_temp.as_user('b2');
select mark_no_show(pg_temp.s('c42'));
select is(pg_temp.strikes('+971501640037'), '0 false', 'a guest who did not come is not held against a booker who still comes');
-- A deposit the team took for a group: late means kept, once.
select pg_temp.group_in('dep', 'b2', 'cr', 'after', pg_temp.at(19, '10:00'), '{"deposit_minor":4000,"deposit_method":"cash"}', pg_temp.guest('Rania', 'sami', 'cut'), pg_temp.guest('Ina', 'sami', 'cut'));
select group_no_show(pg_temp.s('dep'));
select pg_temp.as_admin();
select is((select string_agg(deposit_status || ' ' || deposit_minor, ', ' order by deposit_minor) from appointments where group_id = pg_temp.s('dep')), 'none 0, forfeited 4000', 'the group''s one deposit is kept once');
select is(pg_temp.off(), 'none', 'and the books balance');

-- 9. Plans ----------------------------------------------------------------------------------------------------------------
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
create function pg_temp.on_plan(p_plan text) returns void language sql security definer as $$
  update subscriptions set plan = p_plan, access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b') $$;
select pg_temp.on_plan('starter');
select throws_ok($$ select pg_temp.group_in('x', 'b2', 'cr', 'after', pg_temp.at(9, '10:00'), '{}', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut')) $$, 'PT402', 'plan_feature: group_bookings', 'Starter: no new groups');
select pg_temp.as_anon();
select ok(not coalesce((public_booking_page('bride-164') #>> '{salon,groups}')::boolean, false), 'nor on the page');
select pg_temp.as_admin();
select pg_temp.on_plan('advanced');
select lives_ok($$ select pg_temp.group_in('z', 'b2', 'cr', 'after', pg_temp.at(9, '10:00'), '{}', pg_temp.guest('A', 'sami', 'cut'), pg_temp.guest('B', 'sami', 'cut')) $$, 'Advanced has them');
select pg_temp.as_admin();
select pg_temp.on_plan('starter');
select pg_temp.as_user('b2');
select lives_ok(format($$ select move_group('%s', '%s') $$, pg_temp.s('z'), pg_temp.at(9, '12:00')), 'back in Starter a group already booked still moves');

select * from finish();
rollback;
