-- Release 7 A-1: Add-Ons (migration 20261231000232). A UAE salon, prices with VAT 5% inside. A haircut AED 50, 30 minutes;
-- Hair Length (choose one, asked): Short +0, Long +AED 20 and 15 minutes; Extras (any): Wash AED 10, 10 minutes, Mask AED 30.
-- 1. The owner's list. 2. The page and its times. 3. Booking. 4. Checkout: lines, tax, person, commission, tip, discount,
-- split payment. 5. A package, a membership and a stamp card. 6. Refund. 7. Switched off. 8. Pets. 9. Who sees what.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001590' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a-159-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001590' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 159","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Add On Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'addons-159', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001590' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '159') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501590001');
create function pg_temp.opt(p text) returns uuid language sql security definer as $$
  select o.id from service_options o join service_option_groups g on g.id = o.group_id where o.name = p and o.business_id = pg_temp.s('b') $$;
create function pg_temp.opts(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.opt(x)), '[]') from unnest(p) x $$;
create function pg_temp.times(p_day int, p_options jsonb default '[]') returns text language sql as $$
  select string_agg(slot, ' ' order by starts_at) from public_booking_times('addons-159', pg_temp.today() + p_day, array[pg_temp.s('hc')], pg_temp.s('sami'), false,
    array(select x::uuid from jsonb_array_elements_text(p_options) x)) where slot between '10:00' and '12:00' $$;
create function pg_temp.online(p_time text, p_phone text, p_options jsonb) returns text language plpgsql as $$
begin
  perform pg_temp.as_anon();
  return public_book(jsonb_build_object('slug', 'addons-159', 'service_ids', jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s('sami'),
    'option_ids', p_options, 'starts_at', pg_temp.at(3, p_time), 'name', 'Guest', 'phone', p_phone)) ->> 'token';
end $$;
create function pg_temp.sell(p_lines jsonb, p_paid jsonb, p_more jsonb default '{}', p_user text default 'b2') returns uuid language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'lines', p_lines, 'payments', p_paid) || p_more) ->> 'sale_id')::uuid;
end $$;
create function pg_temp.cash(p bigint) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p)) $$;
create function pg_temp.cut(p_options jsonb, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('hc'), 'employee_id', pg_temp.s('sami'), 'option_ids', p_options) || p_more $$;
create function pg_temp.lines(p_sale uuid) returns text language sql security definer as $$
  select string_agg(l.name_snapshot || ' ' || l.kind || ' ' || trim_scale(l.qty) || 'x' || l.unit_price_minor || ' -' || l.discount_minor || ' ' || l.net_minor || '/' || l.vat_minor || ' c' || l.commission_minor
                    || coalesce(' of ' || y.name_snapshot, ''), ', ' order by (y.id is not null), l.name_snapshot)
  from sale_lines l left join sale_lines y on y.id = l.option_of where l.sale_id = p_sale $$;
create function pg_temp.balanced() returns boolean language sql security definer as $$
  select not exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = pg_temp.s('b')
                     group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) $$;

-- 1. The owner's list -------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select ok(not (public_booking_page('addons-159') -> 'services' -> 0 ? 'options'), 'no add-ons: the page is as before');
create function pg_temp.list() returns jsonb language sql as $$ select '[{"name":"Hair Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},
  {"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10},{"name":"Mask","price_minor":3000,"minutes":0}]}]'::jsonb $$;
select pg_temp.as_user('b1');
select throws_ok(format($$ select save_service_options('%s', '[]') $$, pg_temp.s('hc')), '42501', 'not_allowed', 'not a manager');
select pg_temp.as_user('c0');
select throws_ok(format($$ select save_service_options('%s', '[]') $$, pg_temp.s('hc')), '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_service_options('%s', '[{"name":"","pick":"one","items":[{"name":"x"}]}]') $$, pg_temp.s('hc')), '22023', 'invalid_input', 'a group has a name');
select throws_ok(format($$ select save_service_options('%s', '[{"name":"G","pick":"one","items":[]}]') $$, pg_temp.s('hc')), '22023', 'invalid_input', 'and something to choose');
select throws_ok(format($$ select save_service_options('%s', '[{"name":"G","pick":"any","items":[{"name":"x","price_minor":-1}]}]') $$, pg_temp.s('hc')), '22023', 'invalid_input', 'never below zero');
select lives_ok(format($$ select save_service_options('%s', %L) $$, pg_temp.s('hc'), pg_temp.list()), 'the owner saves two groups');
select is((select count(*)::int from service_options), 4, 'four choices');

-- 2. The page and its times ---------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select is((select s #>> '{options,0,name}' || '/' || (s #>> '{options,0,pick}') || '/' || jsonb_array_length(s #> '{options,1,items}') from jsonb_array_elements(public_booking_page('addons-159') -> 'services') s
           where s ->> 'name' = 'Haircut'), 'Hair Length/one/2', 'the page has them');
select ok(not ((select s from jsonb_array_elements(public_booking_page('addons-159') -> 'services') s where s ->> 'name' = 'Shave') ? 'options'), 'on their own service only');
select pg_temp.as_user('b2');
select pg_temp.put('ap0', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Noon', 'service_ids',
  jsonb_build_array(pg_temp.s('hc')), 'employee_id', pg_temp.s('sami'), 'scheduled_at', pg_temp.at(3, '11:00')))::text);
select pg_temp.as_anon();
select ok(pg_temp.times(3) like '%10:30%', 'half an hour fits before the next booking');
select ok(pg_temp.times(3, pg_temp.opts('Long')) not like '%10:30%', '45 minutes do not');
select is(pg_temp.times(3), (select string_agg(slot, ' ' order by starts_at) from public_booking_slots('addons-159', pg_temp.today() + 3, array[pg_temp.s('hc')], pg_temp.s('sami'))
                             where slot between '10:00' and '12:00'), 'a page opened before the update sees the same times');

-- 3. Booking ----------------------------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.online('10:00', '+971501590002', '[]') $$, '22023', 'option_required', 'the page asks for the hair length');
select throws_ok($$ select pg_temp.online('10:00', '+971501590002', pg_temp.opts('Short', 'Long')) $$, '22023', 'option_one_only', 'one of them');
select throws_ok($$ select pg_temp.online('10:30', '+971501590002', pg_temp.opts('Long')) $$, '23P01', 'slot_taken', 'at a time that is long enough');
select throws_ok(format($$ select pg_temp.online('10:00', '+971501590002', '["%s"]') $$, gen_random_uuid()), '22023', 'option_unavailable', 'and on offer');
select pg_temp.put('t1', pg_temp.online('10:00', '+971501590002', pg_temp.opts('Long', 'Wash')));
select pg_temp.as_admin();
select pg_temp.put('ap1', (select id::text from appointments where booking_token = pg_temp.g('t1')));
select is((select duration_min from appointments where id = pg_temp.s('ap1')), 55, '30 + 15 + 10 minutes');
select is((select string_agg(name_snapshot || ' ' || price_minor, ', ' order by name_snapshot) from appointment_options where appointment_id = pg_temp.s('ap1')), 'Long 2000, Wash 1000', 'kept as booked');
select pg_temp.as_anon();
select is(public_booking(pg_temp.g('t1')) #>> '{services,0,options,0,name}', 'Long', 'on the customer''s page');
select pg_temp.as_user('b2');
select is(booking_message(pg_temp.s('ap1')) #>> '{services,0}', 'Haircut (Long, Wash)', 'and in the message');
select is(booking_message(pg_temp.s('ap0')) #>> '{services,0}', 'Haircut', 'a booking without add-ons reads as before');
select pg_temp.put('ap2', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'walk_in', 'guest_name', 'Walker', 'service_ids',
  jsonb_build_array(pg_temp.s('hc'), pg_temp.s('sh')), 'option_ids', pg_temp.opts('Mask'), 'employee_id', pg_temp.s('tariq')))::text);
select is((select duration_min from appointments where id = pg_temp.s('ap2')), 50, 'the team may leave the length out; a mask takes no time');
select throws_ok(format($$ select create_appointment(%L) $$, jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'walk_in', 'service_ids',
  jsonb_build_array(pg_temp.s('sh')), 'option_ids', pg_temp.opts('Mask'))), '22023', 'option_unavailable', 'not with another service');

-- 4. Checkout ---------------------------------------------------------------------------------------------------------
select pg_temp.put('s1', pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long', 'Wash'))), pg_temp.cash(8000))::text);
select is(pg_temp.lines(pg_temp.s('s1')), 'Haircut service 1x5000 -0 5000/238 c476, Long custom 1x2000 -0 2000/95 c191 of Haircut, Wash custom 1x1000 -0 1000/48 c95 of Haircut',
  'each on its line: 5% inside, the same person');
select pg_temp.as_admin();
select is((select total_minor || '/' || vat_minor from sales where id = pg_temp.s('s1')), '8000/381', 'AED 80 in all');
select is((select vat_minor from sales where id = pg_temp.s('s1')), (select sum(vat_minor)::bigint from sale_lines where sale_id = pg_temp.s('s1')), 'the lines add up to the tax');
select is((select sum(net_minor)::bigint from sale_lines where sale_id = pg_temp.s('s1')), 8000::bigint, 'and to the total');
select ok(pg_temp.balanced(), 'the books balance');
select pg_temp.as_user('a0');
select is((select services from report_staff(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')) where employee_id = pg_temp.s('sami')), 1::numeric, 'one service done, not three');
select is((select sales_minor from report_staff(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')) where employee_id = pg_temp.s('sami')), 8000::bigint, 'and AED 80 of sales');
select is((dashboard_today(pg_temp.s('br')) #>> '{sales,services}')::numeric, 1::numeric, 'Home says the same');

select pg_temp.put('s2', pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long')), jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('sh'), 'employee_id', pg_temp.s('tariq'))),
  '[{"method":"cash","amount_minor":4500},{"method":"card","amount_minor":5500}]', jsonb_build_object('discount_bps', 1000, 'discount_reason', 'Regular', 'tip_minor', 1000, 'tip_employee_id', pg_temp.s('sami')), 'a0')::text);
select pg_temp.as_admin();
select is((select subtotal_minor || '/' || discount_minor || '/' || tip_minor || '/' || total_minor from sales where id = pg_temp.s('s2')), '10000/1000/1000/10000', '10% off everything, a tip, cash and card');
select is((select string_agg(name_snapshot || ' ' || discount_minor || ' ' || net_minor, ', ' order by name_snapshot) from sale_lines where sale_id = pg_temp.s('s2')),
  'Haircut 500 4500, Long 200 1800, Shave 300 2700', 'spread over the add-on too');
select ok(pg_temp.balanced(), 'the books balance');

-- The booked one: at the price booked, whatever the list says now.
select pg_temp.as_user('a0');
select save_service_options(pg_temp.s('hc'), jsonb_build_array(jsonb_build_object('id', (select id from service_option_groups where name = 'Hair Length'), 'name', 'Hair Length', 'pick', 'one', 'required', true,
  'items', jsonb_build_array(jsonb_build_object('id', pg_temp.opt('Short'), 'name', 'Short', 'price_minor', 0, 'minutes', 0), jsonb_build_object('id', pg_temp.opt('Long'), 'name', 'Long', 'price_minor', 9000, 'minutes', 15)))));
select is((select count(*)::int from service_options where active), 2, '7. Wash and Mask are off the list');
select is((select count(*)::int from service_options), 4, 'but not gone: they were booked');
select pg_temp.put('s3', pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long', 'Wash'), '{"booked":true}')), pg_temp.cash(8000), jsonb_build_object('appointment_id', pg_temp.s('ap1')))::text);
select is((select string_agg(name_snapshot || ' ' || unit_price_minor, ', ' order by name_snapshot) from sale_lines where sale_id = pg_temp.s('s3')), 'Haircut 5000, Long 2000, Wash 1000',
  'the booking is paid as it was booked');
select throws_ok($$ select pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Wash'))), pg_temp.cash(6000)) $$, '22023', 'option_unavailable', 'a new sale cannot have what is off');
select throws_ok($$ select pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long', 'Short'))), pg_temp.cash(14000)) $$, '22023', 'option_one_only', 'nor two hair lengths');
select throws_ok($$ select pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long'))), pg_temp.cash(5000)) $$, '22023', null, 'and it has to be paid');
select pg_temp.put('s4', pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long'), '{"qty":2}')), pg_temp.cash(28000))::text);
select is((select trim_scale(qty)::text from sale_lines where sale_id = pg_temp.s('s4') and option_id is not null), '2', 'two haircuts, two add-ons');

-- 5. Packages, memberships, stamps ----------------------------------------------------------------------------------------
-- (now Long costs AED 90)
select pg_temp.as_user('a0');
select pg_temp.put('pk', save_package(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'Five Cuts', 'price_minor', 20000, 'all_branches', true,
  'items', jsonb_build_array(jsonb_build_object('service_id', pg_temp.s('hc'), 'sessions', 5))))::text);
select pg_temp.sell(jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', pg_temp.s('pk'))), pg_temp.cash(20000), jsonb_build_object('customer_id', pg_temp.s('cr')), 'a0');
select pg_temp.as_admin();
select pg_temp.put('pi', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id where k.customer_id = pg_temp.s('cr')));
select pg_temp.put('s5', pg_temp.sell(jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', pg_temp.s('pi'), 'employee_id', pg_temp.s('sami'),
  'option_ids', pg_temp.opts('Long'))), pg_temp.cash(9000), jsonb_build_object('customer_id', pg_temp.s('cr')))::text);
select pg_temp.as_admin();
select is((select string_agg(kind || ' ' || net_minor, ', ' order by net_minor) from sale_lines where sale_id = pg_temp.s('s5')), 'package_use 0, custom 9000',
  'the package pays the haircut, the customer pays the add-on');
select pg_temp.as_user('a0');
select save_loyalty(jsonb_build_object('business_id', pg_temp.s('b'), 'stamps_on', true, 'stamps_needed', 2, 'stamp_reward', 'free_service',
  'stamp_service_ids', jsonb_build_array(pg_temp.s('hc')), 'points_on', false, 'all_branches', true));
select pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long'), '{"qty":2}')), pg_temp.cash(28000), jsonb_build_object('customer_id', pg_temp.s('cr')));
select pg_temp.put('s6', pg_temp.sell(jsonb_build_array(pg_temp.cut(pg_temp.opts('Long'))), pg_temp.cash(9000), jsonb_build_object('customer_id', pg_temp.s('cr'), 'stamp_reward', '{"line":1}'::jsonb))::text);
select pg_temp.as_admin();
select is((select string_agg(kind || ' ' || net_minor, ', ' order by net_minor) from sale_lines where sale_id = pg_temp.s('s6')), 'service 0, custom 9000',
  'two haircuts gave two stamps, not four; the free haircut does not make its add-on free');
select ok(pg_temp.balanced(), 'the books balance');

-- 6. Refund -----------------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select lives_ok(format($$ select refund_sale('{"sale_id":"%s","amount_minor":8000,"method":"cash","reason":"Not happy"}') $$, pg_temp.s('s1')), 'the haircut and its add-ons go back together');
select ok(pg_temp.balanced(), 'the books balance');
select pg_temp.as_admin();
select is((select sum(debit_minor - credit_minor)::bigint from journal_lines l join accounts a on a.id = l.account_id join journal_entries e on e.id = l.entry_id
           where a.business_id = pg_temp.s('b') and a.system_key = 'vat_payable' and e.source_id in (pg_temp.s('s1'), (select id from refunds where sale_id = pg_temp.s('s1')))), 0::bigint,
  'with all of its tax');

-- 7. The receipt ------------------------------------------------------------------------------------------------------
select pg_temp.put('rt', (select receipt_token from sales where id = pg_temp.s('s1')));
select pg_temp.as_anon();
select is((select count(*)::int from jsonb_array_elements(public_receipt(pg_temp.g('rt')) #> '{sale,sale_lines}') l
           join jsonb_array_elements(public_receipt(pg_temp.g('rt')) #> '{sale,sale_lines}') y on y ->> 'id' = l ->> 'option_of' where y ->> 'name_snapshot' = 'Haircut'), 2,
  'the customer''s receipt puts both under the haircut');

-- 9. Who sees what ----------------------------------------------------------------------------------------------------
select pg_temp.as_anon();
select throws_ok('select * from service_options', '42501', null, 'a visitor reads only the page');
select pg_temp.as_user('c0');
select is((select count(*)::int from service_options) + (select count(*)::int from service_option_groups) + (select count(*)::int from appointment_options), 0, 'another salon reads nothing');
select pg_temp.as_user('b3');
select is((select count(*)::int from appointment_options where appointment_id = pg_temp.s('ap1')), 2, 'a stylist sees the add-ons of their own booking');
select is((select count(*)::int from appointment_options where appointment_id = pg_temp.s('ap2')), 0, 'not those of another''s');
select throws_ok('delete from appointment_options', '42501', null, 'and nobody writes past the functions');
select * from finish();
rollback;
