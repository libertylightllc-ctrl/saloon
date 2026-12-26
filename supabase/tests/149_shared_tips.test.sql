-- Who groomed, and a tip for two (Release 6B-1; migrations 20261230000214 and 217).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001490' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pairs149-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001490' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 149","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Due","owner_name":"Owner","mode":"pets"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'due-149',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d on conflict do nothing;
create function pg_temp.member(p_user text, p_role text, p_name text, p_title text default null, p_rate int default 0) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001490' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'p149') returning id into v;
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
select pg_temp.customer('cr', 'Rania Haddad', '+97150149001'), pg_temp.customer('co', 'Omar', '+97150149002');
select pg_temp.as_user('b2');
select pg_temp.pet('max', 'cr', '{"name":"Max","kind":"dog","size":"large","warnings":["bites"],"notes":"Hates the dryer"}'),
       pg_temp.pet('bella', 'cr', '{"name":"Bella","kind":"dog","size":"small"}'), pg_temp.pet('rex', 'co', '{"name":"Rex","kind":"dog","size":"small"}');


select pg_temp.as_admin();
update branches set settings = settings || '{"staff_can_sell":true}' where id = pg_temp.s('br');
-- The front desk person is on the staff list too: never guessed as the groomer.
insert into employees (business_id, branch_id, member_id, full_name, role_title) select pg_temp.s('b'), pg_temp.s('br'), id, 'Dina', 'cashier' from members where username = 'dinap149';
create function pg_temp.sell(p_key text, p_line jsonb, p_cash bigint, p_more jsonb default '{}') returns void language sql as $$
  select pg_temp.put(p_key, create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('co'), 'lines', jsonb_build_array(jsonb_build_object('kind', 'service',
    'service_id', pg_temp.s('groom'), 'pet_id', pg_temp.s('rex')) || p_line), 'payments', pg_temp.cash(p_cash)) || p_more) ->> 'sale_id') $$;
create function pg_temp.two(p_groomer text default 'sami', p_bather text default 'bina') returns jsonb language sql as $$
  select jsonb_build_object('employee_id', pg_temp.s(p_groomer), 'bather_id', pg_temp.s(p_bather)) $$;
create function pg_temp.split(p_sale text) returns text language sql security definer as $$
  select string_agg(coalesce((select full_name from employees where id = p.employee_id), '-') || ' ' || p.net_minor, ', ' order by p.bather desc) from sale_line_people p where p.sale_id = pg_temp.s(p_sale) $$;
create function pg_temp.tip(p_sale text) returns text language sql security definer as $$
  select string_agg((select full_name from employees where id = t.tip_employee_id) || ' ' || t.tip_minor, ', ' order by (select full_name from employees where id = t.tip_employee_id))
  from sale_tip_people t where t.sale_id = pg_temp.s(p_sale) and t.tip_minor > 0 $$;
create function pg_temp.owed() returns text language sql as $$
  select coalesce(string_agg(full_name || ' ' || owed_minor, ', ' order by full_name), '-') from tips_owed(pg_temp.s('br')) where owed_minor <> 0 $$;
create function pg_temp.month() returns text language sql as $$ select to_char(branch_today(pg_temp.s('br')), 'YYYY-MM') $$;

-- ── 1. Who groomed? ─────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.sell('x', jsonb_build_object('bather_id', pg_temp.s('bina')), 20000) $$, '22023', 'groomer_required', 'a bather and nobody who groomed: asked, never guessed');
select pg_temp.sell('q1', pg_temp.two(), 20000);
select is(pg_temp.split('q1'), 'Bina 8000, Sami 12000', 'answered: shared');
select pg_temp.sell('q2', pg_temp.two('bina', 'bina'), 20000);
select is(pg_temp.split('q2'), 'Bina 20000', 'one person did it all: named for both');
select pg_temp.sell('q3', jsonb_build_object('service_id', pg_temp.s('nail'), 'bather_id', pg_temp.s('bina'), 'employee_id', pg_temp.s('bina')), 3000);
select is(pg_temp.split('q3'), 'Bina 3000', 'a service without a bath part is one person''s and is never asked');
select pg_temp.sell('q4', jsonb_build_object('employee_id', pg_temp.s('sami')), 20000);
select is(pg_temp.split('q4'), 'Sami 20000', 'no bather: as today');
select pg_temp.book('w', 'co', 'rex:groom::bina', null);
select throws_ok($$ select pg_temp.sell('x', '{"booked":true}', 20000, jsonb_build_object('appointment_id', pg_temp.s('w'))) $$, '22023', 'groomer_required', 'a walk-in with only a bather: asked at checkout');
select pg_temp.as_user('b4');
select throws_ok($$ select pg_temp.sell('x', '{"booked":true}', 20000, jsonb_build_object('appointment_id', pg_temp.s('w'))) $$, '22023', 'groomer_required', 'on the bather''s own phone too');
select pg_temp.sell('q5', pg_temp.two() || '{"booked":true}', 20000, jsonb_build_object('appointment_id', pg_temp.s('w')));
select is(pg_temp.split('q5'), 'Bina 8000, Sami 12000', 'and answered there');

-- ── 2. The tip at checkout ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.sell('t1', pg_temp.two(), 21001, '{"tip_minor":1001,"tip_bather_minor":500}');
select is(pg_temp.tip('t1'), 'Bina 500, Sami 501', 'split: the groomer has the last fils');
select pg_temp.sell('t2', pg_temp.two(), 20700, '{"tip_minor":700,"tip_bather_minor":700}');
select is(pg_temp.tip('t2'), 'Bina 700', 'all of it to the bather');
select pg_temp.sell('t3', pg_temp.two(), 20300, jsonb_build_object('tip_minor', 300, 'tip_employee_id', pg_temp.s('sami')));
select is(pg_temp.tip('t3'), 'Sami 300', 'all of it to the groomer, as today');
select throws_ok($$ select pg_temp.sell('x', pg_temp.two(), 20300, '{"tip_minor":300,"tip_bather_minor":301}') $$, '22023', 'invalid_tip_share', 'not more than the tip');
select throws_ok($$ select pg_temp.sell('x', pg_temp.two(), 20300, jsonb_build_object('tip_minor', 300, 'tip_bather_minor', 100, 'tip_bather_id', pg_temp.s('tariq'))) $$, '22023', 'invalid_tip_share', 'only the sale''s own bather');
select throws_ok($$ select pg_temp.sell('x', pg_temp.two(), 20300, jsonb_build_object('tip_minor', 300, 'tip_bather_minor', 100, 'tip_employee_id', pg_temp.s('tariq'))) $$, '22023', 'invalid_tip_share', 'and its own groomer');
select throws_ok($$ select pg_temp.sell('x', jsonb_build_object('employee_id', pg_temp.s('sami')), 20300, '{"tip_minor":300,"tip_bather_minor":100}') $$, '22023', 'invalid_tip_share', 'a sale nobody shared has one tip');
select is(pg_temp.owed(), 'Bina 1200, Sami 801', 'Cash Closing: owed to each');
select pg_temp.as_user('b4');
select is((dashboard_today(pg_temp.s('br')) #>> '{me,tips_today_minor}'), '1200', 'the bather''s own Home');
select is(pay_extras(pg_temp.s('bina'), pg_temp.month()) ->> 'tips_minor', '1200', 'and their payslip page');
select pg_temp.as_user('a0');
select is((select string_agg(full_name || ' ' || tips_minor, ', ' order by full_name) from report_staff(pg_temp.s('br'), pg_temp.month()) where tips_minor > 0), 'Bina 1200, Sami 801', 'the staff report');
select pg_temp.as_admin();
create function pg_temp.books() returns bigint language sql security definer as $$
  select sum(l.credit_minor - l.debit_minor)::bigint from journal_lines l join accounts a on a.id = l.account_id where a.business_id = pg_temp.s('b') and a.system_key = 'tips_payable' $$;
select is(pg_temp.books(), 2001::bigint, 'the books: the same 20.01 owed to staff');
-- On their own phone: theirs unless one of the two is named.
select pg_temp.as_user('b2');
select pg_temp.book('w2', 'co', 'rex:groom:sami:bina', null), pg_temp.book('w3', 'co', 'rex:groom:sami:bina', null), pg_temp.book('w4', 'co', 'rex:groom:sami:bina', null);
select pg_temp.as_user('b4');
select pg_temp.sell('p1', '{"booked":true}', 20100, jsonb_build_object('appointment_id', pg_temp.s('w2'), 'tip_minor', 100));
select is(pg_temp.tip('p1'), 'Bina 100', 'their own phone, nobody named: theirs, as today');
select pg_temp.sell('p2', '{"booked":true}', 20100, jsonb_build_object('appointment_id', pg_temp.s('w3'), 'tip_minor', 100, 'tip_employee_id', pg_temp.s('sami')));
select is(pg_temp.tip('p2'), 'Sami 100', 'the other of the two can be named');
select pg_temp.sell('p3', '{"booked":true}', 20100, jsonb_build_object('appointment_id', pg_temp.s('w4'), 'tip_minor', 100, 'tip_employee_id', pg_temp.s('tariq')));
select is(pg_temp.tip('p3'), 'Bina 100', 'nobody else');

-- ── The receipt behind the link names both people, and nothing more about them (migration 229) ─────────────────────────
select pg_temp.as_admin();
select pg_temp.put('tok_shared', (select receipt_token from sales where id = pg_temp.s('t1'))), pg_temp.put('tok_one', (select receipt_token from sales where id = pg_temp.s('q4')));
select pg_temp.as_anon();
select is((select l -> 'sale_line_shares' from jsonb_array_elements(public_receipt(current_setting('t.tok_shared')) -> 'sale' -> 'sale_lines') l where l -> 'sale_line_shares' <> 'null'),
  '{"employees":{"full_name":"Bina"}}'::jsonb, 'the bather by name only: no share, no commission');
select is((select l -> 'employees' ->> 'full_name' from jsonb_array_elements(public_receipt(current_setting('t.tok_shared')) -> 'sale' -> 'sale_lines') l where l -> 'sale_line_shares' <> 'null'),
  'Sami', 'beside the groomer');
select is((select count(*)::int from jsonb_array_elements(public_receipt(current_setting('t.tok_one')) -> 'sale' -> 'sale_lines') l where l -> 'sale_line_shares' <> 'null'),
  0, 'a sale one person did names only them');
select is(public_receipt(current_setting('t.tok_shared')) -> 'sale' -> 'branches' ->> 'mode', 'pets', 'and that it is a pet salon');

-- ── 3. Changing it afterwards ───────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":0}') $$, pg_temp.s('t1')), '42501', 'manager_needed', 'not by the front desk');
select pg_temp.as_user('b4');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":1001}') $$, pg_temp.s('t1')), '42501', null, 'nor by the bather');
select pg_temp.as_user('b1');
select set_sale_tip(jsonb_build_object('sale_id', pg_temp.s('t1'), 'tip_bather_minor', 0));
select is(pg_temp.tip('t1'), 'Sami 1001', 'a manager: all to the groomer');
select set_sale_tip(jsonb_build_object('sale_id', pg_temp.s('t1'), 'tip_bather_minor', 1001));
select is(pg_temp.tip('t1'), 'Bina 1001', 'all to the bather');
select set_sale_tip(jsonb_build_object('sale_id', pg_temp.s('t1'), 'tip_bather_minor', 500));
select is(pg_temp.tip('t1'), 'Bina 500, Sami 501', 'and split again');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":500}') $$, pg_temp.s('t1')), '22023', 'nothing_changed', 'the same again');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":100,"tip_bather_id":"%s"}') $$, pg_temp.s('t1'), pg_temp.s('tariq')), '22023', 'invalid_tip_share', 'only the two of the sale');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":0}') $$, pg_temp.s('q4')), '22023', 'invalid_tip_share', 'not a sale nobody shared');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where entity_id = pg_temp.s('t1') and summary like 'Changed who has the tip of %'), 3, 'each change is in the history');
select is(pg_temp.books(), 2301::bigint, 'the books did not move');
select pg_temp.as_user('c0');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":0}') $$, pg_temp.s('t1')), '42501', null, 'not another salon');

-- ── 4. Pay Out Tips ─────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select is(pg_temp.owed(), 'Bina 1400, Sami 901', 'before');
select pay_tips(jsonb_build_object('branch_id', pg_temp.s('br'), 'employee_id', pg_temp.s('bina'), 'amount_minor', 1400));
select is(pg_temp.owed(), 'Sami 901', 'Bina is paid her part, Sami is still owed his');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":0}') $$, pg_temp.s('t1')), '22023', 'tip_paid_out', 'tips already paid out are not taken away');
select is(pg_temp.owed() || ' / ' || pg_temp.tip('t1'), 'Sami 901 / Bina 500, Sami 501', 'and nothing was changed');

-- ── 5. A split tip given back ───────────────────────────────────────────────────────────────────────────────────────
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('t1'), 'amount_minor', 10000, 'method', 'cash', 'reason', 'Part back'));
select is(pg_temp.owed(), 'Sami 901', 'a part refund leaves the tip with both');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('t1'), 'amount_minor', 10500, 'method', 'cash', 'reason', 'More back', 'refund_tip', true));
select is((select tip_minor || ' ' || tip_bather_minor from refunds where sale_id = pg_temp.s('t1') and tip_minor > 0), '500 249', 'half of the tip: 2.49 off the bather, 2.51 off the groomer');
select throws_ok(format($$ select set_sale_tip('{"sale_id":"%s","tip_bather_minor":1001}') $$, pg_temp.s('t1')), '22023', 'tip_refunded', 'after that the split stays');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('t1'), 'amount_minor', 501, 'method', 'cash', 'reason', 'The rest', 'refund_tip', true));
select is((select sum(tip_minor) || ' ' || sum(tip_bather_minor) from refunds where sale_id = pg_temp.s('t1')), '1001 500', 'all of it: exactly what each had');
select is(pg_temp.owed(), 'Bina -500, Sami 400', 'a tip already paid out and then given back comes off the next one, as today');
select pg_temp.as_admin();
select is(pg_temp.books(), -100::bigint, 'the books agree with the list');
select is((select sum(l.debit_minor) - sum(l.credit_minor) from journal_lines l join journal_entries j on j.id = l.entry_id where j.business_id = pg_temp.s('b')), 0::numeric, 'and balance');

-- ── 6. Records ──────────────────────────────────────────────────────────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.sale_tip_people', 'SELECT') and not has_table_privilege('authenticated', 'public.refund_tip_people', 'SELECT'), 'the two lists are for the functions only');
select pg_temp.as_user('b2');
select throws_ok(format($$ update sales set tip_bather_minor = 1 where id = '%s' $$, pg_temp.s('t3')), '42501', null, 'nobody writes a tip past the functions');
select pg_temp.as_admin();
update businesses set closed_at = now() where id = pg_temp.s('b');
insert into salon_deletions (business_id, code, delete_after) select id, code, now() - interval '1 minute' from businesses where id = pg_temp.s('b');
select is(purge_salon((select id from salon_deletions where business_id = pg_temp.s('b'))) ->> 'deleted', 'true', 'the whole salon can be deleted');
select * from finish();
rollback;
