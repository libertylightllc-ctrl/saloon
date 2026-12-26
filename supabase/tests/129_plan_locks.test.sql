-- What Starter does not include (owner's brief, 22 Dec 2026): new records are stopped, what is already there can be
-- finished; the server's own work is never stopped; the 6th person asks for Team on Advanced and pays more on Starter; products still sell from the simple
-- list. Advanced, free time and the plans switched off lock nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000008102' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'plansb-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 40) n;

create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000008102' || lpad(p::text, 2, '0'),
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;

select pg_temp.as_user(1);
select set_config('t.b', (create_business('{"business_name":"Lock Salon","owner_name":"Owner","mode":"gents","opening_cash_minor":50000}') ->> 'business_id'), false);
select pg_temp.as_admin();
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select set_config('t.today', branch_today(pg_temp.s('br'))::text, false);
create function pg_temp.login(p_user int, p_role text) returns text language sql as $$
  select register_staff_member(jsonb_build_object('business_id', pg_temp.s('b'), 'branch_id', pg_temp.s('br'),
    'user_id', '00000000-0000-0000-0000-000000' || '8102' || lpad(p_user::text, 2, '0'), 'username', 'lockstaff' || p_user,
    'display_name', 'Person ' || p_user, 'role', p_role, 'commission_bps', 1000)) ->> 'employee_id' $$;
create function pg_temp.on_plan(p_plan text) returns void language sql as $$
  update subscriptions set plan = p_plan, access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60
  where business_id = pg_temp.s('b') $$;
select pg_temp.as_service();
select set_config('t.e', pg_temp.login(2, 'staff'), false);

-- While everything is open: a supplier, a product, points for each dirham, and a clock-in.
select pg_temp.as_user(1);
select save_supplier(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'First supplier'));
select set_config('t.item', save_item(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'Hair wax', 'kind', 'retail', 'unit', 'pcs', 'sell_price_minor', 3000))::text, false);
select clock(jsonb_build_object('employee_id', pg_temp.s('e'), 'action', 'in'));
select pg_temp.as_admin();
insert into loyalty_settings (business_id, points_on, all_branches) values (pg_temp.s('b'), true, true)
on conflict (business_id) do update set points_on = true, all_branches = true;
insert into customers (business_id, name, phone) values (pg_temp.s('b'), 'Guest', '+971500000001');
select set_config('t.c', (select id::text from customers where business_id = pg_temp.s('b')), false);

-- 1. Billing on, Starter, but the new plans off: nothing is locked.
update platform_settings set billing_enabled = true;
select pg_temp.on_plan('starter');
select ok(plan_has(pg_temp.s('b'), 'payroll'), 'plans off: everything');
update platform_settings set new_plans_on = true;
select is(cardinality(plan_locked(pg_temp.s('b'))), 16, 'Starter: sixteen features locked (person prices and the waitlist since Release 7 A-1)');
select is(plan_has(pg_temp.s('b'), 'expenses'), true, 'expenses are in Starter');
update subscriptions set free_until = business_today(business_id), access_type = 'trial' where business_id = pg_temp.s('b');
select is(cardinality(plan_locked(pg_temp.s('b'))), 0, 'free time: every feature');
select pg_temp.on_plan('advanced');
select is(cardinality(plan_locked(pg_temp.s('b'))), 0, 'Advanced: every feature');
select pg_temp.on_plan('starter');

-- 2. New records are stopped.
select pg_temp.as_user(1);
select is(jsonb_array_length(plan_status(pg_temp.s('b')) -> 'locked'), 16, 'the app is told');
select throws_ok(format($$ select save_supplier('{"business_id":"%s","name":"Second"}') $$, pg_temp.s('b')), 'PT402', 'plan_feature: stock', 'a new supplier');
select throws_ok(format($$ select generate_payroll('%s', to_char(current_setting('t.today')::date, 'YYYY-MM')) $$, pg_temp.s('b')), 'PT402', 'plan_feature: payroll', 'a pay run');
select throws_ok(format($$ select record_adjustment('{"employee_id":"%s","kind":"bonus","amount_minor":1000}') $$, pg_temp.s('e')), 'PT402', 'plan_feature: payroll', 'a bonus');
select throws_ok(format($$ select save_item('{"business_id":"%s","name":"Towels","kind":"consumable","unit":"pcs"}') $$, pg_temp.s('b')), 'PT402', 'plan_feature: stock', 'something to use, not to sell');
select throws_ok(format($$ select save_employee('{"business_id":"%s","id":"%s","full_name":"Person 2","base_salary_minor":90000}') $$, pg_temp.s('b'), pg_temp.s('e')), 'PT402', 'plan_feature: payroll', 'a salary');
select throws_ok(format($$ select close_period('%s', to_char(current_setting('t.today')::date - 40, 'YYYY-MM')) $$, pg_temp.s('b')), 'PT402', 'plan_feature: accounting', 'closing a month''s books');

-- 3. What Starter has works: a product to sell, a person without a salary, the day clocked in is clocked out.
select lives_ok(format($$ select save_item('{"business_id":"%s","name":"Beard oil","kind":"retail","unit":"pcs","sell_price_minor":4500}') $$, pg_temp.s('b')), 'a product, name and price');
select lives_ok(format($$ select save_employee('{"business_id":"%s","id":"%s","full_name":"Person Two","base_salary_minor":0}') $$, pg_temp.s('b'), pg_temp.s('e')), 'a person''s name');
select lives_ok(format($$ select clock('{"employee_id":"%s","action":"out"}') $$, pg_temp.s('e')), 'a day already started is finished');

-- 4. A sale: no stock counted, no points earned.
select set_config('t.sale', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('c'), 'employee_id', pg_temp.s('e'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'retail', 'item_id', pg_temp.s('item'), 'qty', 1, 'unit_price_minor', 3000)),
  'payments', '[{"method":"cash","amount_minor":3000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select count(*) from stock_movements where ref_id = pg_temp.s('sale')), 0::bigint, 'the product is sold without counting stock');
select is((select count(*) from loyalty_entries where sale_id = pg_temp.s('sale')), 0::bigint, 'no points earned');
select pg_temp.as_user(1);
select lives_ok(format($$ select refund_sale('{"sale_id":"%s","amount_minor":3000,"reason":"Changed mind","method":"cash"}') $$, pg_temp.s('sale')), 'and it can be refunded');

-- 5. People: the 6th comes in on Starter (paid from the next payment) and asks for Team on Advanced; an accountant is part of Advanced.
select pg_temp.as_service();
select throws_ok($$ select pg_temp.login(20, 'accountant') $$, 'PT402', 'plan_feature: accountant', 'no new accountant on Starter');
select pg_temp.login(n, 'staff') from generate_series(3, 5) n;
select pg_temp.as_admin();
select pg_temp.on_plan('advanced');
select pg_temp.as_service();
select throws_ok($$ select pg_temp.login(6, 'staff') $$, 'PT402', 'plan_people', 'on Advanced the 6th person asks for Team');
select pg_temp.as_admin();
select pg_temp.on_plan('team');
select pg_temp.as_service();
select lives_ok($$ select pg_temp.login(6, 'staff') $$, 'on Team they come in');
select pg_temp.as_admin();
select pg_temp.on_plan('starter');
select pg_temp.as_service();
select lives_ok($$ select pg_temp.login(7, 'staff') $$, 'and on Starter, at a branch above 5');

-- 6. Moved down with 6 people: nobody is cut off, and their names can still be changed.
select pg_temp.as_admin();
select pg_temp.on_plan('starter');
select lives_ok(format($$ update members set display_name = 'New name' where business_id = '%s' and role = 'staff' $$, pg_temp.s('b')), 'people already there stay');

-- 7. Alerts: none for what is locked.
select is(notify(pg_temp.s('b'), pg_temp.s('br'), array['owner']::member_role[], 'low_stock', 'Low', 'Low'), 0, 'no stock alert on Starter');
select is(notify(pg_temp.s('b'), pg_temp.s('br'), array['owner']::member_role[], 'no_show', 'No-show', 'x'), 1, 'other alerts as before');

select * from finish();
rollback;
