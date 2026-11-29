-- Platform console, still-open brief of 29 Nov (migration 133), Part 2.2: an invoice for every plan payment. Numbered
-- SLQ-<year>-<n> without gaps; test salons and Creem test cards in TEST-<year>-<n>; a payment of 0 has none; the
-- seller, salon, period, amount and tax as they were when it was issued; VAT taken out of the amount only while
-- registered; card payments "handled by Creem"; a payment marked Void keeps its number and shows void; invoices issued
-- before the company had a name take its details once it is saved. Owners read their own salon's; platform owners
-- read every salon's. Made-up names; everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000107' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'invoice-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'c1']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000107' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.new_salon(p_user text, p_name text) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner', 'mode', 'gents',
        'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai', 'tax_rate_bps', 500)::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  return v;
end $$;
-- The newest invoice of a salon, as the console reads it.
create function pg_temp.last(p_business uuid) returns jsonb language sql as $$
  select invoice_json(i.id) from plan_invoices i join plan_events e on e.id = i.event_id
  where i.business_id = p_business order by e.created_at desc limit 1
$$;

-- A clean start: no invoices or numbers yet, no company details, not registered for VAT.
delete from plan_invoices;
delete from invoice_counters;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set company_name = '', company_address = '', company_trn = '', vat_registered = false where id;
delete from tax_rates;
insert into tax_rates (country_code, rate_bps) values ('AE', 500);
select set_config('t.palm', pg_temp.new_salon('b1', 'Palm Salon')::text, false);
select set_config('t.cedar', pg_temp.new_salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.blue', pg_temp.new_salon('b3', 'Blue Comb')::text, false);
update branches set legal_name = 'Palm Salon LLC', address = 'Shop 4, Al Wasl Road, Dubai', trn = '100300500700900'
where business_id = current_setting('t.palm')::uuid;
insert into test_salons (business_id, test) values (current_setting('t.cedar')::uuid, true);
-- A cashier at Palm Salon.
insert into members (business_id, user_id, role, display_name, active, default_branch_id)
select current_setting('t.palm')::uuid, pg_temp.u('c1'), 'cashier', 'Cashier', true,
       (select id from branches where business_id = current_setting('t.palm')::uuid);

-- 1. A bank transfer, not registered for VAT: SLQ-<year>-0001, the salon's details, no VAT.
select pg_temp.as_user('a0');
select admin_activate(current_setting('t.palm')::uuid, 1, 5000, 'Bank transfer ref 77', 'bank');
select pg_temp.as_admin();
select is(pg_temp.last(current_setting('t.palm')::uuid) ->> 'number',
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0001', 'the first payment: number 0001');
select is((select (j ->> 'method') || ' ' || (j ->> 'tax_mode') || ' ' || (j ->> 'net_minor') || ' ' || (j ->> 'tax_minor')
           from pg_temp.last(current_setting('t.palm')::uuid) j), 'bank none 5000 0', 'a bank transfer, no VAT: not registered');
select is((select (j -> 'buyer' ->> 'legal_name') || ' · ' || (j -> 'buyer' ->> 'address') || ' · ' || (j -> 'buyer' ->> 'trn')
           from pg_temp.last(current_setting('t.palm')::uuid) j), 'Palm Salon LLC · Shop 4, Al Wasl Road, Dubai · 100300500700900',
  'the salon as on its first branch');
select is((select (j ->> 'period_from')::date || ' → ' || (j ->> 'period_to')::date from pg_temp.last(current_setting('t.palm')::uuid) j),
          (select (free_until + 1) || ' → ' || paid_until from subscriptions where business_id = current_setting('t.palm')::uuid),
  'the period: from the end of the free time, a month');
select is(pg_temp.last(current_setting('t.palm')::uuid) ->> 'void', 'false', 'not void');

-- 2. Registered for VAT: a second payment shows 5%, taken out of the amount paid.
update platform_settings set company_trn = '100200300400500', vat_registered = true where id;
select pg_temp.as_user('a0');
select admin_activate(current_setting('t.palm')::uuid, 1, 5000, null, 'other');
select pg_temp.as_admin();
select is((select (j ->> 'number') || ' ' || (j ->> 'method') || ' ' || (j ->> 'tax_mode') || ' ' || (j ->> 'tax_rate_bps') || ' '
                  || (j ->> 'net_minor') || ' + ' || (j ->> 'tax_minor') || ' = ' || (j ->> 'amount_minor')
           from pg_temp.last(current_setting('t.palm')::uuid) j),
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0002 other vat 500 4762 + 238 = 5000',
  'registered: 0002, VAT 5% inside the AED 50.00');

-- 3. A test salon: its own series; the real series goes on from where it was.
select pg_temp.as_user('a0');
select admin_activate(current_setting('t.cedar')::uuid, 1, 5000, 'Bank transfer');
select admin_activate(current_setting('t.blue')::uuid, 6, 27000, 'Bank transfer');
select pg_temp.as_admin();
select is(pg_temp.last(current_setting('t.cedar')::uuid) ->> 'number',
          'TEST-' || extract(year from now() at time zone 'Asia/Dubai') || '-0001', 'a test salon: TEST-…-0001');
select is(pg_temp.last(current_setting('t.blue')::uuid) ->> 'number',
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0003', 'the next real payment: 0003, no gap');

-- 4. A payment of 0 has no invoice.
select pg_temp.as_user('a0');
select admin_activate(current_setting('t.blue')::uuid, 1, 0, 'Free month');
select pg_temp.as_admin();
select is((select count(*)::int from plan_invoices where business_id = current_setting('t.blue')::uuid), 1, 'a payment of 0: no invoice');

-- 5. Card payments: Creem handles the tax; a test card is in the TEST series.
insert into card_payments (id, business_id, mode, months, amount_minor, currency)
values ('10700000-0000-0000-0000-0000000000c1', current_setting('t.blue')::uuid, 'live', 1, 1997, 'USD'),
       ('10700000-0000-0000-0000-0000000000c2', current_setting('t.blue')::uuid, 'test', 1, 1997, 'USD');
select card_payment_completed('{"request_id": "10700000-0000-0000-0000-0000000000c1", "order_id": "ord_107_live", "paid_minor": 1997, "paid_currency": "USD"}');
select is((select (j ->> 'number') || ' ' || (j ->> 'method') || ' ' || (j ->> 'tax_mode') || ' ' || coalesce(j ->> 'tax_rate_bps', '-') || ' '
                  || (j ->> 'amount_minor') || ' ' || (j ->> 'currency')
           from pg_temp.last(current_setting('t.blue')::uuid) j),
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0004 card creem - 1997 USD',
  'a card payment: Creem handles the tax, in USD');
select card_payment_completed('{"request_id": "10700000-0000-0000-0000-0000000000c2", "order_id": "ord_107_test", "paid_minor": 1997, "paid_currency": "USD", "mode": "test"}');
select is(pg_temp.last(current_setting('t.blue')::uuid) ->> 'number',
          'TEST-' || extract(year from now() at time zone 'Asia/Dubai') || '-0002', 'a Creem test card: TEST-…-0002');

-- 6. No company details yet: an invoice takes them once the name is saved, then keeps them.
select is(pg_temp.last(current_setting('t.palm')::uuid) -> 'seller' ->> 'company_name', '', 'no company name yet');
update platform_settings set company_name = 'Cedar Labs FZ-LLC', company_address = 'Office 12, Dubai' where id;
select is((select count(*)::int from plan_invoices where seller ->> 'company_name' = ''), 0, 'saving the name fills every invoice issued before');
update platform_settings set company_name = 'Cedar Labs Two FZ-LLC' where id;
select is(pg_temp.last(current_setting('t.palm')::uuid) -> 'seller' ->> 'company_name', 'Cedar Labs FZ-LLC',
  'then an invoice keeps the name it was issued with');
select is(pg_temp.last(current_setting('t.palm')::uuid) -> 'seller' ->> 'company_trn', '100200300400500', 'and the TRN');

-- 7. Void: the payment marked Void keeps its invoice and number, which shows void.
select set_config('t.first', (select event_id::text from plan_invoices where business_id = current_setting('t.palm')::uuid
                               order by seq limit 1), false);
select pg_temp.as_user('a0');
select admin_mark_payment(current_setting('t.first')::uuid, 'void', 'Recorded twice');
select pg_temp.as_admin();
select is((select (invoice_json(i.id) ->> 'number') || ' ' || (invoice_json(i.id) ->> 'void') from plan_invoices i
           where i.business_id = current_setting('t.palm')::uuid order by i.seq limit 1),
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0001 true', 'void: the number is kept, and it says void');
select is((select count(*)::int from plan_invoices where series = 'SLQ'), 4, 'nothing deleted');

-- 8. Who reads them: a salon's owners its own; platform owners every salon's; nobody else.
select pg_temp.as_anon();
select throws_ok(format($$ select my_invoices('%s') $$, current_setting('t.palm')), '42501', null, 'a visitor cannot read a salon''s invoices');
select throws_ok($$ select admin_invoices() $$, '42501', null, 'or the console''s list');
select pg_temp.as_user('b1');
select is((select string_agg(j ->> 'number', ' ' order by o) from jsonb_array_elements(my_invoices(current_setting('t.palm')::uuid))
           with ordinality x(j, o)),
          'SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0002 SLQ-' || extract(year from now() at time zone 'Asia/Dubai') || '-0001',
  'the owner reads the salon''s invoices, newest first');
select throws_ok(format($$ select my_invoices('%s') $$, current_setting('t.cedar')), 'not_allowed', 'not another salon''s');
select throws_ok($$ select admin_invoices() $$, 'not_allowed', 'nor the console''s list');
select pg_temp.as_user('c1');
select throws_ok(format($$ select my_invoices('%s') $$, current_setting('t.palm')), 'not_allowed', 'a cashier cannot read them');
select pg_temp.as_user('a0');
select is(jsonb_array_length(admin_invoices(current_setting('t.palm')::uuid)), 2, 'a platform owner reads one salon''s');
select is(jsonb_array_length(admin_invoices()), 6, 'and every salon''s');

-- 9. How the salon paid: bank transfer or other, nothing else; it is kept with the payment.
select throws_ok(format($$ select admin_activate('%s', 1, 5000, 'x', 'cash') $$, current_setting('t.palm')), 'invalid_setting',
  'a payment is by bank transfer or other');
select pg_temp.as_admin();
select is((select string_agg(coalesce(method, '-'), ' ' order by created_at) from plan_events
           where business_id = current_setting('t.palm')::uuid and kind = 'activate'), 'bank other', 'kept with the payment');

select * from finish();
rollback;
