-- Opening balances (Release 5B; migrations 20261228000205 to 207): stock, gift cards and package visits left from an old
-- app. Invented people; the numbers belong to nobody.
-- 1. Who may, and the answers for a file. 2. Gift cards. 3. Packages. 4. Stock. 5. Using them. 6. Cancel Balance. 7. Undo.
-- 8. Carrying on. 9. Plans. 10. The whole salon's deletion.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001420' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'balance-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b5', 'c0', 'd0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001420' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;

select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Elsewhere","owner_name":"Other","mode":"gents"}') ->> 'business_id'), false);
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Balance Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select set_config('t.br2', '', false);
select pg_temp.as_admin();
select set_config('t.br2', (select id::text from branches where business_id = pg_temp.s('b2')), false);
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}' where id = pg_temp.s('br');
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001420' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'balance') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role <> 'accountant' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, case p_role when 'staff' then 'staff' else p_role end, 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b5', 'accountant', 'Amal');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[600, 1320]]' from generate_series(0, 6) d;
delete from services where business_id = pg_temp.s('b');
insert into services (business_id, category_id, name, price_minor, duration_min)
select pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), n, p, 30
from (values ('Haircut BA', 5000), ('Shave BA', 3000)) v(n, p);
select set_config('t.hc', (select id::text from services where name = 'Haircut BA' and business_id = pg_temp.s('b')), false),
       set_config('t.sh', (select id::text from services where name = 'Shave BA' and business_id = pg_temp.s('b')), false);

update branches set vat_mode = 'on', tax_inclusive = true, settings = settings || '{"opening_stock_set": false}' where id = pg_temp.s('br');
insert into branches (business_id, name, mode) values (pg_temp.s('b'), 'Second BA', 'gents');
select set_config('t.br3', (select id::text from branches where name = 'Second BA'), false);
insert into customers (business_id, name, phone) values (pg_temp.s('b'), 'Rania Sample', '+971501420001');
select set_config('t.ra', (select id::text from customers where name = 'Rania Sample'), false);

create function pg_temp.start(p_kind text, p_rows int, p_options jsonb default '{"tax_charged":true}', p_more jsonb default '{}') returns uuid language plpgsql as $$
declare v text;
begin
  v := import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', p_kind, 'source', 'file', 'rows', p_rows, 'options', p_options) || p_more) ->> 'import_id';
  perform set_config('t.i', v, false);
  return v::uuid;
end $$;
create function pg_temp.short(p jsonb) returns text language sql as $$
  select string_agg(concat_ws(' ', x ->> 'row', x ->> 'result', x ->> 'reason'), ', ' order by o) from jsonb_array_elements(p) with ordinality u(x, o) $$;
-- What an account holds: money owed and equity as credit, the rest as debit.
create function pg_temp.bal(p_key text) returns bigint language sql security definer as $$
  select coalesce(sum(case when p_key in ('gift_cards', 'prepaid_customers', 'owner_equity', 'service_revenue', 'product_revenue', 'vat_payable')
                           then l.credit_minor - l.debit_minor else l.debit_minor - l.credit_minor end), 0)::bigint
  from journal_lines l join accounts a on a.id = l.account_id where a.business_id = pg_temp.s('b') and a.system_key = p_key $$;
-- gift cards | packages | stock | equity | income | cash
create function pg_temp.books() returns text language sql as $$
  select concat_ws('|', pg_temp.bal('gift_cards'), pg_temp.bal('prepaid_customers'), pg_temp.bal('inventory'), pg_temp.bal('owner_equity'),
                   pg_temp.bal('service_revenue') + pg_temp.bal('product_revenue'), pg_temp.bal('cash')) $$;
create function pg_temp.report_ok() returns boolean language sql as $$
  select (r #>> '{owed,packages_minor}') = (r #>> '{owed,books_packages_minor}') and (r #>> '{owed,gift_cards_minor}') = (r #>> '{owed,books_gift_cards_minor}')
     and (stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int = 0 from prepaid_report(pg_temp.s('b')) r $$;

-- ── 1. Who may, and the answers ─────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.start('gift_cards', 1) $$, '42501', null, 'a manager can''t');
select throws_ok($$ select import_balance_lists(pg_temp.s('br')) $$, '42501', null, 'nor read the lists');
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.start('stock', 1) $$, '42501', null, 'nor the front desk');
select pg_temp.as_user('b3');
select throws_ok($$ select pg_temp.start('packages', 1) $$, '42501', null, 'nor a stylist');
select pg_temp.as_user('b5');
select throws_ok($$ select pg_temp.start('packages', 1) $$, '42501', null, 'nor the accountant');
select pg_temp.as_user('c0');
select throws_ok($$ select pg_temp.start('gift_cards', 1) $$, '42501', null, 'nor another salon''s owner');
select pg_temp.as_admin();
delete from platform_admins where true;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001420d0');
insert into import_requests (business_id, branch_id, about, file_path, status) values (pg_temp.s('b'), pg_temp.s('br'), 'other', pg_temp.s('b') || '/t.csv', 'working');
select set_config('t.r', (select id::text from import_requests where business_id = pg_temp.s('b')), false);
insert into import_file_reads (request_id, business_id, admin_id, admin_name) values (pg_temp.s('r'), pg_temp.s('b'), '00000000-0000-0000-0000-0000001420d0', 'Team Sample');
select pg_temp.as_user('d0');
select throws_ok($$ select pg_temp.start('gift_cards', 1, '{"tax_charged":false}', jsonb_build_object('request_id', pg_temp.s('r'))) $$, '42501', 'not_allowed', 'the Saloqo team never brings in money');
select lives_ok($$ select import_lists(pg_temp.s('br'), pg_temp.s('r')) $$, 'though it can still do the rest');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.start('gift_cards', 1, '{}') $$, '22023', 'tax_answer_required', 'was tax already charged?');
select throws_ok($$ select pg_temp.start('gift_cards', 1, '{"tax_charged":true}') $$, '22023', 'tax_check_required', 'a card taxed already needs the tick');
select throws_ok($$ select pg_temp.start('packages', 1, '{"tax_charged":false}') $$, '22023', 'tax_check_required', 'and a package not taxed yet');
select is(import_balance_lists(pg_temp.s('br')) #> '{services,0}' ->> 'value_minor', '4762', 'the suggested price of a visit: AED 50 without 5%');
select is((import_balance_lists(pg_temp.s('br')) ->> 'charges_tax') || (import_balance_lists(pg_temp.s('br')) ->> 'branches'), 'true2', 'what the screen asks');

-- ── 2. Gift cards ───────────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.cards() returns jsonb language sql as $$ select '[
  {"row":1,"balance_minor":"100000","code":" old  1 ","customer":{"name":"Holder Sample","phone":"0501420011"}},
  {"row":2,"balance_minor":"20000","code":"ABCD-1234"},
  {"row":3,"balance_minor":"5000","customer":{"name":"Rania Sample","phone":"0501420001"},"expires_on":"2099-01-31"},
  {"row":4,"balance_minor":"0","code":"Z"},
  {"row":5,"balance_minor":"100","code":"OLD 1"},
  {"row":6,"balance_minor":"100","expires_on":"2020-01-01"},
  {"row":7,"balance_minor":"1.5"},
  {"row":8,"balance_minor":"100","expires_on":"31/01/2027"},
  {"row":9,"balance_minor":"100","customer":{"phone":"0501420099"}}]'::jsonb $$;
select is(pg_temp.short(import_preview(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'gift_cards', 'source', 'file', 'rows', 9, 'options', '{"tax_charged":false}'::jsonb), pg_temp.cards())),
  '1 added, 2 added, 3 added, 4 problem nothing_left, 5 problem code_twice, 6 problem already_ended, 7 problem invalid_amount, 8 problem invalid_date, 9 problem name_required', 'the preview says why');
select is(pg_temp.books(), '0|0|0|0|0|0', 'and leaves nothing');
select is((select count(*)::int from gift_cards where business_id = pg_temp.s('b')), 0, 'no card either');
select pg_temp.start('gift_cards', 9, '{"tax_charged":false}', jsonb_build_object('file_mark', repeat('a', 64)));
select set_config('t.gi', current_setting('t.i'), false);
select import_rows_add(pg_temp.s('i'), pg_temp.cards());
select is(pg_temp.books(), '125000|0|0|-125000|0|0', 'owed AED 1,250, from Owner''s Equity, before Finish already');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), pg_temp.cards()) -> 0 || '[]'), '1 already', 'the same rows again change nothing');
select is(pg_temp.books(), '125000|0|0|-125000|0|0', 'nor book twice');
select is(import_finish(pg_temp.s('i')) - 'services_added' - 'bookings_added' - 'visits_added' - 'customers_filled' - 'packages_added' - 'products_added' - 'products_counted',
  '{"rows":9,"left_out":6,"value_minor":125000,"already_here":0,"customers_added":1,"gift_cards_added":3}'::jsonb, 'the summary');
select is((select string_agg(concat_ws(' ', old_code, balance_minor, initial_minor, expires_on, code = 'ABCD-1234', customer_id = pg_temp.s('ra')), ', ' order by balance_minor) from gift_cards where import_id = pg_temp.s('gi')),
  '5000 5000 2099-01-31 f t, 20000 20000 t, OLD 1 100000 100000 f f', 'old codes, balances, last days and holders');
select pg_temp.as_admin();
select is(customer_gift_balance(pg_temp.s('ra'))::int, 5000, 'the holder''s own balance');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.start('gift_cards', 9, '{"tax_charged":false}', jsonb_build_object('file_mark', repeat('a', 64))) $$, '22023', 'file_already_in', 'the same file only once');
select pg_temp.start('gift_cards', 4, '{"tax_charged":true,"tax_checked":true,"names":"buyer"}');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"balance_minor":"999","code":"old 1"},{"row":2,"balance_minor":"3000","code":"77","customer":{"name":"Buyer Sample"}}]')),
  '1 same, 2 added', 'a card already here is left alone');
select import_finish(pg_temp.s('i'));
select set_config('t.gb', current_setting('t.i'), false);
select is((select from_name || coalesce(customer_id::text, '') from gift_cards where old_code = '77'), 'Buyer Sample', 'a buyer is only the From');
select is((select count(*)::int from customers where name = 'Buyer Sample'), 0, 'and no customer is made');
select pg_temp.as_admin();
select ok((select summary like '%gift cards: 1 · AED 30.00%tax checked with the accountant' from audit_log where entity_id = pg_temp.s('gb') and action = 'import'), 'the tick is kept in Changes');
select pg_temp.as_user('a0');

-- ── 3. Packages ─────────────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.pk(p_row int, p_name text, p_phone text, p_pack text, p_service text, p_n text, p_more jsonb) returns jsonb language sql as $$
  select jsonb_build_object('row', p_row, 'name', p_pack, 'service_id', pg_temp.s(p_service), 'sessions', p_n, 'customer', jsonb_build_object('name', p_name, 'phone', p_phone)) || p_more $$;
select pg_temp.start('packages', 8, '{"tax_charged":true,"with_tax":true,"all_branches":false}');
select set_config('t.pi', current_setting('t.i'), false);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  pg_temp.pk(1, 'Rania Sample', '0501420001', '6 Cuts', 'hc', '6', '{"value_minor":"56700"}'),
  pg_temp.pk(2, 'Rania Sample', '0501420001', '6 cuts', 'sh', '2', '{"visit_minor":"1000"}'),
  pg_temp.pk(3, 'Rania Sample', '0501420001', '6 Cuts', 'hc', '1', '{"visit_minor":"0","valid_until":"2099-12-31"}'),
  pg_temp.pk(4, 'Rania Sample', '0501420001', 'X', 'hc', '1', '{}'),
  pg_temp.pk(5, 'Rania Sample', '0501420001', 'X', 'hc', '0', '{"visit_minor":"1"}'),
  pg_temp.pk(6, 'Rania Sample', '0501420001', 'X', 'hc', '1', '{"visit_minor":"1","valid_until":"2020-01-01"}'),
  pg_temp.pk(7, 'Rania Sample', '0501420001', 'X', 'ra', '1', '{"visit_minor":"1"}'),
  pg_temp.pk(8, '', '', 'X', 'hc', '1', '{"visit_minor":"1"}')))),
  '1 added, 2 added, 3 added, 4 problem value_required, 5 problem nothing_left, 6 problem already_ended, 7 problem service_unavailable, 8 problem name_required', 'packages, and why some stay out');
select is(pg_temp.books(), '128000|56000|0|-184000|0|0', 'AED 567 with tax is 540 before tax, and 20 as typed');
select is((import_finish(pg_temp.s('i')) ->> 'packages_added'), '2', 'same name and last day: one package with two services');
select is((select string_agg(concat_ws(' ', name, value_minor, all_branches, cardinality(branch_ids), at_home, shareable, package_id is null, starts_on = branch_today(pg_temp.s('br')), valid_until), ', ' order by value_minor)
           from customer_packages where import_id = pg_temp.s('pi')), '6 Cuts 0 f 1 f f t t 2099-12-31, 6 Cuts 56000 f 1 f f t t', 'the customer''s own, for this branch');
select pg_temp.start('packages', 2, '{"tax_charged":true}');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  pg_temp.pk(1, 'Rania Sample', '0501420001', '6 Cuts', 'hc', '6', '{"visit_minor":"9000"}'),
  pg_temp.pk(2, 'Rania Sample', '0501420001', '6 Cuts', 'hc', '6', '{"visit_minor":"9000","decision":"new"}')))), '1 same balance_here, 2 added', 'in another file: the same package, unless told otherwise');
select import_finish(pg_temp.s('i'));
select set_config('t.p2', current_setting('t.i'), false);
select ok(pg_temp.report_ok(), 'the Prepaid & Loyalty report matches the books');
select is((select string_agg(x ->> 'imported', ' ') from jsonb_array_elements(prepaid_report(pg_temp.s('b')) -> 'packages') x), 'true true true', 'and says they were brought in');
select throws_ok($$ select refund_package(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_package_id', (select id from customer_packages where import_id = pg_temp.s('p2')), 'method', 'cash', 'reason', 'Test')) $$, '22023', 'opening_balance', 'no sale, so no refund');

-- ── 4. Stock ────────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.known', save_item(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'Known BA', 'kind', 'retail', 'sell_price_minor', 7000))::text, false);
select set_config('t.stocked', save_item(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'Stocked BA', 'kind', 'consumable'))::text, false);
select set_opening_stock(pg_temp.s('br'), jsonb_build_array(jsonb_build_object('item_id', pg_temp.s('stocked'), 'qty', 1, 'unit_cost_minor', 100)));
create function pg_temp.stock() returns jsonb language sql as $$ select '[
  {"row":1,"name":"Shampoo BA","qty":"20","cost_minor":"10000","sell_price_minor":"15000","reorder_level":"5"},
  {"row":2,"name":"known ba","qty":"10","cost_minor":"3000","sell_price_minor":"9999"},
  {"row":3,"name":"Stocked BA","qty":"5","cost_minor":"100"},
  {"row":4,"name":"Towels BA","qty":"0"},
  {"row":5,"name":"Gel BA","qty":"3"},
  {"row":6,"name":"SHAMPOO BA","qty":"3","cost_minor":"1"},
  {"row":7,"name":"Minus BA","qty":"-3","cost_minor":"1"},
  {"row":8,"name":"Cream BA","qty":"1.5","cost_minor":"33.33","unit":"g"}]'::jsonb $$;
select pg_temp.start('stock', 8, '{}');
select set_config('t.si', current_setting('t.i'), false);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), pg_temp.stock())),
  '1 added, 2 added, 3 same in_stock_list, 4 added, 5 problem cost_required, 6 problem twice_in_file, 7 problem invalid_qty, 8 added', 'products');
select is(pg_temp.bal('inventory')::int, 100 + 230050, 'stock is worth AED 2,300 more (and 50 fils of cream)');
select is((stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int, 0, 'and the stock list agrees');
select import_finish(pg_temp.s('i'));
select is((select (counts ->> 'products_counted') || ' ' || (counts ->> 'products_added') from imports where id = pg_temp.s('i')), '4 3', 'the summary');
select is((select name || ' ' || sell_price_minor from inventory_items where id = pg_temp.s('known')), 'Known BA 7000', 'a product already here keeps its name and price');
select throws_ok($$ select set_opening_stock(pg_temp.s('br'), jsonb_build_array(jsonb_build_object('item_id', pg_temp.s('known'), 'qty', 1, 'unit_cost_minor', 100))) $$, '23505', 'opening_stock_already_set', 'and is counted once');
select is(pg_temp.bal('service_revenue') + pg_temp.bal('product_revenue') + pg_temp.bal('cash') + pg_temp.bal('consumables_used') + pg_temp.bal('vat_payable'), 0::bigint, 'no sale, cost, tax or cash anywhere');
-- The second branch: the cost the product already has, so stock and books stay equal.
select import_start(jsonb_build_object('branch_id', pg_temp.s('br3'), 'kind', 'stock', 'source', 'file', 'rows', 1)) ->> 'import_id' as x \gset
select set_config('t.s3', :'x', false);
select import_rows_add(pg_temp.s('s3'), '[{"row":1,"name":"Shampoo BA","qty":"2","cost_minor":"12000"}]');
select import_finish(pg_temp.s('s3'));
select is((stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int, 0, 'a second branch keeps stock and books equal');
select is((import_undo(pg_temp.s('s3')) ->> 'value_minor')::int, 20000, 'and can be undone by itself');
select is((stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int, 0, 'still equal');
select pg_temp.as_admin();
select is((select count(*)::int from notifications where business_id = pg_temp.s('b') and type = 'low_stock'), 0, 'no alert for each product');

-- ── 5. Using them ───────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select is(gift_card_balance(pg_temp.s('br'), 'Old   1') ->> 'balance_minor', '100000', 'the front desk types the old code');
select throws_ok($$ select gift_card_balance(pg_temp.s('br'), 'OLD 2') $$, 'P0002', 'gift_card_not_found', 'a wrong one is not found');
select pg_temp.as_user('c0');
select throws_ok($$ select gift_card_balance(pg_temp.s('br2'), 'OLD 1') $$, 'P0002', 'gift_card_not_found', 'nor by another salon');
select pg_temp.as_user('a0');
select set_config('t.before', pg_temp.books(), false);
select set_config('t.s1', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'ba-1', 'employee_id', pg_temp.s('eb3'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('hc'), 'qty', 1)), 'payments', '[]'::jsonb,
  'gift_card', '{"code":"old 1","amount_minor":5000}'::jsonb)) ->> 'sale_id', false);
select is((select balance_minor::int from gift_cards where old_code = 'OLD 1'), 95000, 'the old code pays: AED 50 off the card');
select is((select total_minor || ' ' || gift_card_minor || ' ' || vat_minor from sales where id = pg_temp.s('s1')), '5000 5000 238', 'taxed when used');
select is(pg_temp.bal('service_revenue')::int, 4762, 'income now');
select set_config('t.item', (select y.id::text from customer_package_items y join customer_packages k on k.id = y.customer_package_id where k.import_id = pg_temp.s('pi') and y.service_id = pg_temp.s('hc') and y.sessions = 6), false);
select set_config('t.s2', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'ba-2', 'customer_id', pg_temp.s('ra'), 'employee_id', pg_temp.s('eb3'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', pg_temp.s('item'), 'qty', 1, 'employee_id', pg_temp.s('eb3'))), 'payments', '[]'::jsonb)) ->> 'sale_id', false);
select is((select used || ' ' || used_value_minor from customer_package_items where id = pg_temp.s('item')), '1 9000', 'one visit used: AED 90');
select is(pg_temp.bal('service_revenue')::int, 4762 + 9000, 'income AED 90, no tax again');
select is((select commission_minor::int from sale_lines where sale_id = pg_temp.s('s2')), 900, 'the stylist''s usual share of it');
select ok(pg_temp.report_ok(), 'the report still matches the books');

-- ── 6. Cancel Balance ───────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.cancel(p jsonb) returns jsonb language sql as $$ select cancel_opening_balance(jsonb_build_object('branch_id', pg_temp.s('br'), 'reason', 'Closed account') || p) $$;
select set_config('t.pk2', (select id::text from customer_packages where import_id = pg_temp.s('p2')), false);
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'))) $$, '42501', null, 'a manager can''t cancel a balance');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'reason', '')) $$, '22023', 'reason_required', 'a reason first');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'given_back_minor', 56700)) $$, '22023', 'invalid_payment', 'and how it was paid');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'given_back_minor', 56701, 'method', 'cash')) $$, '22023', 'too_much_given_back: 56700', 'at most the value left and its tax: AED 540 at 5% is AED 567, not a fils more');
select pg_temp.as_admin();
update branches set vat_mode = 'off' where id = pg_temp.s('br');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'given_back_minor', 54001, 'method', 'cash')) $$, '22023', 'too_much_given_back: 54000', 'a salon without tax: at most the value left');
select pg_temp.as_admin();
update branches set vat_mode = 'on' where id = pg_temp.s('br');
select is(with_tax(pg_temp.s('br'), 9000, 'hair_service')::int - 9000, 450, 'the tax of one visit');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'given_back_minor', 56700, 'method', 'cash')) $$, '22023', 'not_enough_cash: 0', 'not more cash than the drawer has');
select set_opening_cash(pg_temp.s('br'), 100000);
select set_config('t.eq', pg_temp.bal('owner_equity')::text, false), set_config('t.pp', pg_temp.bal('prepaid_customers')::text, false), set_config('t.in', pg_temp.bal('service_revenue')::text, false);
select is(pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'), 'given_back_minor', 56700, 'method', 'cash')), '{"value_minor":54000,"given_back_minor":56700}'::jsonb, '6 visits of AED 90, AED 567 given back');
select is(concat_ws('|', pg_temp.bal('prepaid_customers') - current_setting('t.pp')::int, pg_temp.bal('owner_equity') - current_setting('t.eq')::int, pg_temp.bal('cash') - 100000, pg_temp.bal('service_revenue') - current_setting('t.in')::int, pg_temp.bal('vat_payable')),
  '-54000|-2700|-56700|0|238', 'the accountant''s example: 540 off what is owed, 27 from equity, 567 cash; no sale and no tax');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', pg_temp.s('pk2'))) $$, '22023', 'nothing_left', 'once only');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('gift_card_id', (select id from gift_cards where old_code = '77'), 'given_back_minor', 3001, 'method', 'cash')) $$, '22023', 'invalid_amount', 'never more than is on a card');
select set_config('t.eq', pg_temp.bal('owner_equity')::text, false);
select pg_temp.cancel(jsonb_build_object('gift_card_id', (select id from gift_cards where old_code = '77')));
select is((pg_temp.bal('owner_equity') - current_setting('t.eq')::int)::int, 3000, 'nothing given back: all of it to equity');
select throws_ok($$ select gift_card_balance(pg_temp.s('br'), '77') $$, 'P0002', 'gift_card_not_found', 'its old code is free again');
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('customer_package_id', (select id from customer_packages where import_id = pg_temp.s('pi') and value_minor > 0), 'given_back_minor', 49351, 'method', 'cash')) $$, '22023', 'too_much_given_back: 49350', 'one visit used: 5 of AED 90 and the other service of AED 20, with tax');
select ok(pg_temp.report_ok(), 'the report still matches the books');
select set_config('t.s4', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'ba-4',
  'lines', '[{"kind":"gift_card","unit_price_minor":1000,"qty":1}]'::jsonb, 'payments', '[{"method":"cash","amount_minor":1000}]'::jsonb)) ->> 'sale_id', false);
select throws_ok($$ select pg_temp.cancel(jsonb_build_object('gift_card_id', (select id from gift_cards where sale_id = pg_temp.s('s4')))) $$, '22023', 'not_opening_balance', 'a card sold in Saloqo is refunded with its sale');
select refund_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'sale_id', pg_temp.s('s4'), 'amount_minor', 1000, 'method', 'cash', 'reason', 'Test refund'));
select is((select status || balance_minor from gift_cards where sale_id = pg_temp.s('s4')), 'cancelled0', 'as today');
-- A lost card: the new code replaces the old app's too.
select gift_card_new_code((select id from gift_cards where old_code = 'OLD 1'), 'Lost card');
select throws_ok($$ select gift_card_balance(pg_temp.s('br'), 'OLD 1') $$, 'P0002', 'gift_card_not_found', 'a lost card''s old code stops');

-- ── 7. Undo ─────────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.owed', pg_temp.bal('gift_cards')::text, false);
select is(import_undo(pg_temp.s('gi')), '{"kept":1,"gift_cards":2,"value_minor":25000}'::jsonb, 'gift cards: the used one stays');
select is((current_setting('t.owed')::int - pg_temp.bal('gift_cards'))::int, 25000, 'the books give up what was undone');
select is((select count(*)::int from import_kept(pg_temp.s('gi'))), 1, 'and it is listed');
select is((select string_agg(status || balance_minor || ' ' || initial_minor, ', ' order by initial_minor) from gift_cards where import_id = pg_temp.s('gi')), 'cancelled0 5000, cancelled0 20000, active95000 100000', 'nothing is erased');
select is((select count(*)::int from customers where name = 'Holder Sample'), 1, 'the customers stay');
select is(import_undo(pg_temp.s('pi')) - 'value_minor', '{"kept":1,"packages":1}'::jsonb, 'packages: the used one stays');
select is((select status from customer_packages where import_id = pg_temp.s('pi') and value_minor = 0), 'cancelled', 'the other is cancelled');
select pg_temp.as_admin();
insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor) values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('known'), -1, 'service_use', 3000);
update stock_levels set qty = 9 where item_id = pg_temp.s('known');
insert into journal_entries (business_id, branch_id, business_date, source_type, memo) values (pg_temp.s('b'), pg_temp.s('br'), branch_today(pg_temp.s('br')), 'test', 'used') returning id as e \gset
insert into journal_lines (entry_id, account_id, debit_minor, credit_minor) values (:'e', acct(pg_temp.s('b'), 'consumables_used'), 3000, 0), (:'e', acct(pg_temp.s('b'), 'inventory'), 0, 3000);
select pg_temp.as_user('a0');
select is(import_undo(pg_temp.s('si')), '{"kept":1,"stock":2,"value_minor":200050}'::jsonb, 'stock: what moved stays');
select is((stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int, 0, 'stock and books are equal');
select is((select string_agg(name, ', ' order by name) from inventory_items where business_id = pg_temp.s('b') and active and name like '% BA'), 'Known BA, Stocked BA', 'the products it made are off the list');
select ok(not had_stock((select id from inventory_items where name = 'Shampoo BA'), pg_temp.s('br')), 'and not "out of stock"');
select pg_temp.start('stock', 8, '{}');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), pg_temp.stock())),
  '1 added, 2 same in_stock_list, 3 same in_stock_list, 4 added, 5 problem cost_required, 6 problem twice_in_file, 7 problem invalid_qty, 8 added', 'the same products can come in again');
select import_finish(pg_temp.s('i'));
select is((stock_books_check(pg_temp.s('b')) ->> 'difference_minor')::int, 0, 'still equal');
select is((import_undo(pg_temp.s('i')) ->> 'stock')::int, 2, 'and be undone again');
select pg_temp.start('gift_cards', 9, '{"tax_charged":false}', jsonb_build_object('file_mark', repeat('a', 64)));
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), pg_temp.cards())), '1 added, 2 added, 3 added, 4 problem nothing_left, 5 problem code_twice, 6 problem already_ended, 7 problem invalid_amount, 8 problem invalid_date, 9 problem name_required', 'an undone file can be imported again');
select is(gift_card_balance(pg_temp.s('br'), 'abcd-1234') ->> 'old_code', 'ABCD-1234', 'and the same code finds the working card');
select import_undo(pg_temp.s('i'));
select ok(pg_temp.report_ok(), 'the report matches the books to the end');
select is((select count(*)::int from journal_entries e where e.business_id = pg_temp.s('b')
           and (select sum(debit_minor) - sum(credit_minor) from journal_lines l where l.entry_id = e.id) <> 0), 0, 'every entry balances');

-- ── 8. Carrying on ──────────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.many(p_from int, p_to int) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('row', n, 'balance_minor', '100', 'code', 'M' || n)) from generate_series(p_from, p_to) n $$;
select set_config('t.owed', pg_temp.bal('gift_cards')::text, false);
select pg_temp.start('gift_cards', 450, '{"tax_charged":false}', jsonb_build_object('file_mark', repeat('b', 64)));
select import_rows_add(pg_temp.s('i'), pg_temp.many(1, 200));
select is((pg_temp.bal('gift_cards') - current_setting('t.owed')::int)::int, 20000, 'stopped after 200 rows: the books hold exactly those');
select throws_ok($$ select pg_temp.start('gift_cards', 450, '{"tax_charged":true,"tax_checked":true}', jsonb_build_object('file_mark', repeat('b', 64))) $$, '22023', 'import_running', 'other answers are not mixed into the same file');
select is(import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'gift_cards', 'source', 'file', 'rows', 450, 'file_mark', repeat('b', 64), 'options', '{"tax_charged":false}'::jsonb)) ->> 'next_row', '201', 'it carries on from there');
select import_rows_add(pg_temp.s('i'), pg_temp.many(151, 350));
select import_rows_add(pg_temp.s('i'), pg_temp.many(351, 450));
select is((pg_temp.bal('gift_cards') - current_setting('t.owed')::int)::int, 45000, 'no row twice');
select is((select count(*)::int from journal_entries where source_id = pg_temp.s('i')), 3, 'one entry for each part');
select import_finish(pg_temp.s('i'));
select is((import_undo(pg_temp.s('i')) ->> 'gift_cards')::int, 450, 'all undone');
select is((pg_temp.bal('gift_cards') - current_setting('t.owed')::int)::int, 0, 'and every total is back');

-- ── 9. Plans, and what a visitor may call ───────────────────────────────────────────────────────────────────────────
select pg_temp.start('gift_cards', 1, '{"tax_charged":false}');
select import_rows_add(pg_temp.s('i'), '[{"row":1,"balance_minor":"4000","code":"PLAN 1"}]');
select import_finish(pg_temp.s('i'));
select pg_temp.as_admin();
update platform_settings set billing_enabled = true, new_plans_on = true;
update subscriptions set plan = 'starter', access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b');
select set_config('salon.plan_check', '', false);
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.start('gift_cards', 1, '{"tax_charged":false}') $$, 'PT402', 'plan_feature: gift_cards', 'Starter: part of Advanced');
select throws_ok($$ select pg_temp.start('packages', 1) $$, 'PT402', 'plan_feature: packages', 'packages too');
select throws_ok($$ select pg_temp.start('stock', 1, '{}') $$, 'PT402', 'plan_feature: stock', 'and stock');
select lives_ok($$ select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'ba-9', 'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('sh'), 'qty', 1, 'employee_id', pg_temp.s('eb3'))),
  'payments', '[]'::jsonb, 'gift_card', '{"code":"PLAN 1","amount_minor":3000}'::jsonb)) $$, 'a balance already here can always be used');
select lives_ok($$ select create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'ba-10', 'customer_id', pg_temp.s('ra'), 'payments', '[]'::jsonb,
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', pg_temp.s('item'), 'qty', 1, 'employee_id', pg_temp.s('eb3'))))) $$, 'a package visit too');
select set_config('salon.plan_check', 'off', false);
select ok(not has_function_privilege('anon', 'public.cancel_opening_balance(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.gift_card_find(uuid, text)', 'execute'), 'closed to visitors; the search is not callable');
select throws_ok($$ insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor) values (pg_temp.s('b'), pg_temp.s('br'), 'QQQQ-1111', 1, 1) $$, null, null, 'the app can''t make a card by itself');
select pg_temp.as_admin();
select throws_ok($$ insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor) values (pg_temp.s('b'), pg_temp.s('br'), 'QQQQ-1111', 1, 1) $$, '23514', null, 'a card with neither a sale nor an import is refused');

-- ── 10. The whole salon's deletion ──────────────────────────────────────────────────────────────────────────────────
update businesses set closed_at = now() where id = pg_temp.s('b');
insert into salon_deletions (business_id, code, delete_after) select id, code, now() - interval '1 minute' from businesses where id = pg_temp.s('b');
select is(purge_salon((select id from salon_deletions where business_id = pg_temp.s('b'))) ->> 'deleted', 'true', 'a salon with imported balances can be deleted');
select is((select count(*)::int from gift_cards where business_id = pg_temp.s('b')) + (select count(*)::int from imports where business_id = pg_temp.s('b'))
        + (select count(*)::int from customer_packages where business_id = pg_temp.s('b')), 0, 'and nothing of it is left');
select * from finish();
rollback;
