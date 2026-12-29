-- Short small fixes (file 245): the low and out-of-stock names on Home stand in a fixed order, the quantity and then the name; the
-- reminder carries the salon's name (171) and an address put right is not confirmed (58).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(6);
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000176000', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'fix176@test.local',
        crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000176000","role":"authenticated"}', true);
set local role authenticated;
select set_config('t.b', create_business('{"business_name":"Order Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id', true);
reset role;
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), true);
update inventory_items set active = false where business_id = current_setting('t.b')::uuid;
create temp table made as
  with i as (
    insert into inventory_items (business_id, name, kind, reorder_level)
    select current_setting('t.b')::uuid, n, 'retail', 5 from unnest(array['Wax', 'Comb', 'Razor', 'Balm', 'Towel', 'Apron']) n
    returning id, name
  ) select * from i;
grant select on made to authenticated;
insert into stock_levels (item_id, branch_id, qty)
select id, current_setting('t.br')::uuid, case name when 'Wax' then 2 when 'Comb' then 2 when 'Razor' then 1 when 'Balm' then 2 else 0 end from made
on conflict (item_id, branch_id) do update set qty = excluded.qty;
set local role authenticated;
select is(dashboard_today(current_setting('t.br')::uuid) -> 'stock' -> 'low_items', '["Razor", "Balm", "Comb", "Wax"]'::jsonb, 'low: the fewest first, then by name');
select is(dashboard_today(current_setting('t.br')::uuid) -> 'stock' -> 'out_items', '["Apron", "Towel"]'::jsonb, 'out of stock: by name');
reset role;
-- The same after the rows were written again in another order.
update stock_levels set qty = qty where item_id = (select id from made where name = 'Balm');
set local role authenticated;
select is(dashboard_today(current_setting('t.br')::uuid) -> 'stock' -> 'low_items', '["Razor", "Balm", "Comb", "Wax"]'::jsonb, 'and it stays so');
-- "Wrong Address?" asks whether an address has an account; only the server may ask.
select ok(not has_function_privilege('authenticated', 'public.email_taken(text)', 'execute') and not has_function_privilege('anon', 'public.email_taken(text)', 'execute'), 'no login may ask');
reset role;
select ok(email_taken('FIX176@test.local'), 'taken, whatever the capitals');
select ok(not email_taken('nobody176@test.local'), 'free');
select * from finish();
rollback;
