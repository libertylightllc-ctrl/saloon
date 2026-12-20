-- Migration 177 (owner's OK, 20 Dec 2026): a booked service costs what the booking showed, even when its price changed
-- after the booking; opening stock is counted once per item and branch, so a second save can't double the stock.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(12);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000125a0', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'booked-price-a0@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000125a0',
  'role', 'authenticated')::text, false);
select set_config('role', 'authenticated', false);

select set_config('t.b', (create_business('{"business_name":"Booked Price Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off","opening_cash_minor":100000}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_config('t.cat', (select id::text from service_categories where business_id = current_setting('t.b')::uuid
  order by sort_order limit 1), false);
select set_config('t.svc', save_service(jsonb_build_object('business_id', current_setting('t.b'),
  'category_id', current_setting('t.cat'), 'name', 'Fade 125', 'price_minor', 5000, 'duration_min', 30))::text, false);

create function pg_temp.walk_in() returns uuid language sql as $$
  select create_appointment(jsonb_build_object('branch_id', current_setting('t.br'), 'kind', 'walk_in',
    'guest_name', 'Guest', 'service_ids', jsonb_build_array(current_setting('t.svc'))))
$$;
create function pg_temp.sell(p_appt uuid, p_booked boolean, p_pay bigint) returns uuid language sql as $$
  select (create_sale(jsonb_build_object('branch_id', current_setting('t.br'), 'appointment_id', p_appt,
    'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.svc'))
                               || case when p_booked then '{"booked":true}'::jsonb else '{}'::jsonb end),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_pay)))) ->> 'sale_id')::uuid
$$;
create function pg_temp.total(p_sale uuid) returns bigint language sql as $$
  select total_minor from sales where id = p_sale
$$;

-- 1–2. Two customers booked at 50.00; then the price goes up to 60.00.
select set_config('t.ap1', pg_temp.walk_in()::text, false);
select set_config('t.ap2', pg_temp.walk_in()::text, false);
select is((select price_minor from appointment_services where appointment_id = current_setting('t.ap1')::uuid), 5000::bigint,
  'the booking shows 50.00');
select save_service(jsonb_build_object('id', current_setting('t.svc'), 'business_id', current_setting('t.b'),
  'category_id', current_setting('t.cat'), 'name', 'Fade 125', 'price_minor', 6000, 'duration_min', 30));
select is((select price_minor from services where id = current_setting('t.svc')::uuid), 6000::bigint,
  'the price is now 60.00');

-- 3–5. The booking's own line (the app marks it "booked") costs what the booking showed, with no price change logged.
select set_config('t.s1', pg_temp.sell(current_setting('t.ap1')::uuid, true, 5000)::text, false);
select is(pg_temp.total(current_setting('t.s1')::uuid), 5000::bigint, 'the booked customer pays the booked 50.00');
select is((select unit_price_minor from sale_lines where sale_id = current_setting('t.s1')::uuid), 5000::bigint,
  'the line is saved at 50.00, as the checkout showed');
select is((select count(*)::int from approvals where ref_id = current_setting('t.s1')::uuid and action = 'price_change'), 0,
  'no price change is logged: the booked price is not a change');

-- 6. A line the app does not mark (added at checkout, or an older app) still costs today's price.
select set_config('t.s2', pg_temp.sell(current_setting('t.ap2')::uuid, false, 6000)::text, false);
select is(pg_temp.total(current_setting('t.s2')::uuid), 6000::bigint, 'an unmarked line costs today''s 60.00');

-- 7. "booked" without a booking means nothing: today's price.
select set_config('t.s3', pg_temp.sell(null, true, 6000)::text, false);
select is(pg_temp.total(current_setting('t.s3')::uuid), 6000::bigint, 'with no booking, today''s price');

-- 8–12. Opening stock: counted once per item; a second save, or the same item twice in one save, is refused.
select set_config('t.item', save_item(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Wax 125',
  'kind', 'retail', 'unit', 'pcs', 'sell_price_minor', 2000))::text, false);
select set_config('t.item2', save_item(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Gel 125',
  'kind', 'retail', 'unit', 'pcs', 'sell_price_minor', 1500))::text, false);
select lives_ok(format($$ select set_opening_stock(%L, '[{"item_id":"%s","qty":10,"unit_cost_minor":800}]') $$,
  current_setting('t.br'), current_setting('t.item')), 'opening stock counted once');
select throws_ok(format($$ select set_opening_stock(%L, '[{"item_id":"%s","qty":10,"unit_cost_minor":800}]') $$,
  current_setting('t.br'), current_setting('t.item')), '23505', 'opening_stock_already_set',
  'saving it again is refused: the stock would double');
select throws_ok(format($$ select set_opening_stock(%L, '[{"item_id":"%s","qty":3,"unit_cost_minor":500},
  {"item_id":"%s","qty":3,"unit_cost_minor":500}]') $$, current_setting('t.br'), current_setting('t.item2'),
  current_setting('t.item2')), '23505', 'opening_stock_already_set', 'the same item twice in one save is refused');
select is((select qty from inventory_levels(current_setting('t.br')::uuid) where item_id = current_setting('t.item')::uuid),
  10::numeric, 'the stock stays at the first count');
select is((stock_books_check(current_setting('t.b')::uuid) ->> 'difference_minor')::bigint, 0::bigint,
  'stock and the books still agree');

select * from finish();
rollback;
