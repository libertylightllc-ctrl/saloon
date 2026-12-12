-- Global tax (brief SALOQO_GLOBAL_TAX_AND_PRICING, Part B; migrations 141-148): the 37 Part C cases on the database's
-- own calculation (tax_calc, the same sums as the app's engine.ts and its partC.test.ts), then whole sales in Quebec,
-- British Columbia, India and Saudi Arabia: receipt numbers, the frozen receipt, cash rounding, credit notes at the
-- original rates, gift cards, the full tax invoice, the tax report, Settings → Tax & receipts and the console.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(95);
grant execute on function public.branch_today(uuid) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000110' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'tax-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'c1', 'b1', 'd1', 'e1', 'f1', 'c2']) x;
-- a0 platform owner · c1 Quebec · b1 British Columbia · d1 India · e1 Saudi Arabia · f1 a stranger · c2 Quebec, moved
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000110' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- A sale in a country on a date: registered, prices as the country's law says.
create function pg_temp.calc(p_country text, p_lines jsonb, p_region text default null, p_date date default '2026-12-12',
                             p_registered boolean default true, p_us numeric default null, p_us_svc boolean default false,
                             p_discount bigint default 0, p_tip bigint default 0) returns jsonb language sql as $$
  select public.tax_calc(p_country, p_region, p_registered, null, p_us, p_us_svc, null, p_date, p_lines, p_discount, p_tip)
$$;
-- A haircut and a product.
create function pg_temp.l(p_svc bigint, p_prod bigint default null, p_gst numeric default null) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('gross', p_svc, 'category', 'hair_service'))
         || case when p_prod is null then '[]'::jsonb
                 else jsonb_build_array(jsonb_build_object('gross', p_prod, 'category', 'product', 'gst_rate', p_gst)) end
$$;
-- "GST 5 350; PST 7 140 = 7490": each tax (code, rate, amount) and the total before the tip.
create function pg_temp.short(r jsonb) returns text language sql as $$
  select coalesce(string_agg((t ->> 'code') || ' ' || (t ->> 'rate') || ' ' || (t ->> 'amount_minor'), '; ' order by o), '')
         || ' = ' || (r ->> 'total_before_tip')
  from jsonb_array_elements(r -> 'taxes') with ordinality x(t, o)
$$;
-- "VAT 9% on 3500 = 289; …": each tax with what it was charged on.
create function pg_temp.bases(r jsonb) returns text language sql as $$
  select string_agg((t ->> 'code') || ' ' || (t ->> 'rate') || '% on ' || (t ->> 'base_minor') || ' = ' || (t ->> 'amount_minor'),
                    '; ' order by o)
  from jsonb_array_elements(r -> 'taxes') with ordinality x(t, o)
$$;
create function pg_temp.posted(p_business text, p_source text, p_key text) returns bigint language sql as $$
  select coalesce(sum(l.credit_minor - l.debit_minor), 0)::bigint from journal_entries je
  join journal_lines l on l.entry_id = je.id join accounts a on a.id = l.account_id
  where je.business_id = current_setting('t.' || p_business)::uuid and je.source_type = p_source and a.system_key = p_key
$$;

-- Part C #1-#27: countries and provinces (a service and a product, 12 Dec 2026).
select is(pg_temp.short(pg_temp.calc('AE', pg_temp.l(6300, 2100))) || ' ' || (pg_temp.calc('AE', pg_temp.l(6300, 2100)) ->> 'inclusive'),
  'VAT 5 400 = 8400 true', '#1 UAE: VAT 5% included');
select is(pg_temp.short(pg_temp.calc('BH', pg_temp.l(5500, 2200))), 'VAT 10 700 = 7700', '#2 Bahrain: VAT 10%');
select is((pg_temp.calc('QA', pg_temp.l(6000, 2500)) ->> 'mode') || ':' || pg_temp.short(pg_temp.calc('QA', pg_temp.l(6000, 2500))),
  'tax: = 8500', '#3 Qatar: no VAT');
select is((pg_temp.calc('KW', pg_temp.l(4000, 1500)) ->> 'mode') || ':' || pg_temp.short(pg_temp.calc('KW', pg_temp.l(4000, 1500))),
  'tax: = 5500', '#4 Kuwait: no VAT');
select is(pg_temp.bases(pg_temp.calc('IN', pg_temp.l(50000, 30000, 5), 'MH')) || ' / '
          || (pg_temp.calc('IN', pg_temp.l(50000, 30000, 5), 'MH') ->> 'total_before_tip'),
  'CGST 2.5% on 80000 = 2000; SGST 2.5% on 80000 = 2000 / 84000', '#5 India (Maharashtra): CGST + SGST, added');
select results_eq(
  $$ select r, pg_temp.short(pg_temp.calc('CA', pg_temp.l(5000, 2000), r))
     from unnest(array['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT']) r order by r $$,
  $$ values ('AB', 'GST 5 350 = 7350'), ('BC', 'GST 5 350; PST 7 140 = 7490'), ('MB', 'GST 5 350; RST 7 140 = 7490'),
            ('NB', 'HST 15 1050 = 8050'), ('NL', 'HST 15 1050 = 8050'), ('NS', 'HST 14 980 = 7980'),
            ('NT', 'GST 5 350 = 7350'), ('NU', 'GST 5 350 = 7350'), ('ON', 'HST 13 910 = 7910'),
            ('PE', 'HST 15 1050 = 8050'), ('QC', 'GST 5 350; QST 9.975 698 = 8048'), ('SK', 'GST 5 350; PST 6 120 = 7470'),
            ('YT', 'GST 5 350 = 7350') $$,
  '#6-#14 Canada: every province and territory');
select is((pg_temp.calc('CA', pg_temp.l(5000, 2000), 'ON') ->> 'inclusive'), 'false', 'Canada adds tax on top');
select is(pg_temp.bases(pg_temp.calc('CA', pg_temp.l(5000, 2000), 'BC')), 'GST 5% on 7000 = 350; PST 7% on 2000 = 140',
  '#7 British Columbia: PST on the product only');
select is(pg_temp.short(pg_temp.calc('US', pg_temp.l(4000, 2000), 'NY', p_us => 8.875)), 'SALES 8.875 178 = 6178',
  '#15 New York 8.875%, services not taxed: on the product only');
select is(pg_temp.short(pg_temp.calc('AU', pg_temp.l(5500, 2200))), 'GST 10 700 = 7700', '#16 Australia');
select is(pg_temp.short(pg_temp.calc('NZ', pg_temp.l(4600, 2300))), 'GST 15 900 = 6900', '#17 New Zealand');
select is(pg_temp.short(pg_temp.calc('SG', pg_temp.l(3270, 2180))), 'GST 9 450 = 5450', '#18 Singapore');
select is(pg_temp.short(pg_temp.calc('GB', pg_temp.l(3000, 1200))), 'VAT 20 700 = 4200', '#19 United Kingdom');
select is(pg_temp.bases(pg_temp.calc('IE', pg_temp.l(3500, 1500))), 'VAT 9% on 3500 = 289; VAT 23% on 1500 = 280',
  '#20 Ireland: hair 9% from 1 July 2026, product 23%');
select is(pg_temp.bases(pg_temp.calc('NL', pg_temp.l(3500, 1500))), 'BTW 9% on 3500 = 289; BTW 21% on 1500 = 260', '#21 Netherlands');
select is(pg_temp.bases(pg_temp.calc('LU', pg_temp.l(3500, 1500))), 'TVA 8% on 3500 = 259; TVA 17% on 1500 = 218', '#22 Luxembourg');
select is(pg_temp.short(pg_temp.calc('BE', pg_temp.l(3500, 1500))), 'TVA 21 868 = 5000', '#23 Belgium');
select is(pg_temp.short(pg_temp.calc('DK', pg_temp.l(35000, 12000))), 'MOMS 25 9400 = 47000', '#24 Denmark');
select is(pg_temp.short(pg_temp.calc('FI', pg_temp.l(3500, 1500))), 'ALV 25.5 1016 = 5000', '#25 Finland');
select is(pg_temp.short(pg_temp.calc('EE', pg_temp.l(3500, 1500))), 'KM 24 968 = 5000', '#26 Estonia');
select is(pg_temp.short(pg_temp.calc('CY', pg_temp.l(3500, 1500))), 'VAT 19 798 = 5000', '#27 Cyprus');

-- Part C #28-#37: edge cases.
select is(pg_temp.bases(pg_temp.calc('IE', pg_temp.l(3500, 1500), p_date => '2026-06-30')),
  'VAT 13.5% on 3500 = 416; VAT 23% on 1500 = 280', '#28 Ireland on 30 June 2026: hair still 13.5%');
select is(pg_temp.short(pg_temp.calc('CA', pg_temp.l(5000, 2000), 'NS', '2025-03-31')), 'HST 15 1050 = 8050',
  '#29 Nova Scotia on 31 March 2025: HST 15%');
select is(pg_temp.bases(pg_temp.calc('CA', pg_temp.l(5000), 'ON', p_tip => 1000)) || ' / '
          || (pg_temp.calc('CA', pg_temp.l(5000), 'ON', p_tip => 1000) ->> 'total'),
  'HST 13% on 5000 = 650 / 6650', '#30 a tip is never taxed');
select is(pg_temp.short(pg_temp.calc('CA', '[{"gross":5000,"discount":500,"category":"hair_service"}]', 'ON')),
  'HST 13 585 = 5085', '#31 tax on the price after a line discount');
select is(pg_temp.short(pg_temp.calc('CA', pg_temp.l(5000), 'ON', p_discount => 500)), 'HST 13 585 = 5085',
  '#31 and after a discount on the whole sale');
select is((pg_temp.calc('CA', pg_temp.l(5000, 2000), 'ON', p_registered => false) ->> 'mode') || ':'
          || pg_temp.short(pg_temp.calc('CA', pg_temp.l(5000, 2000), 'ON', p_registered => false)),
  'no_tax: = 7000', '#32 an Ontario salon not registered: no tax');
select is(pg_temp.short(pg_temp.calc('GB', '[{"gross":5000,"category":"voucher"}]')), ' = 5000', '#33 no tax on selling a gift card');
select is(pg_temp.short(pg_temp.calc('GB', pg_temp.l(3000))), 'VAT 20 500 = 3000', '#33 normal tax on what it pays for');
select is(cash_rounding_of(8048, (select cash_rounding_minor from tax_country_profiles where country_code = 'CA')), 2::bigint,
  '#34 Quebec 80.48 in cash: +0.02 to 80.50');
select is(cash_rounding_of(8047, (select cash_rounding_minor from tax_country_profiles where country_code = 'CA')), -2::bigint,
  '#34 80.47 in cash: -0.02 to 80.45');
select is(cash_rounding_of(8047, (select cash_rounding_minor from tax_country_profiles where country_code = 'NZ')), 3::bigint,
  '#34 New Zealand rounds to 0.10');
select is((pg_temp.calc('DE', pg_temp.l(3500, 1500)) ->> 'mode') || ':' || pg_temp.short(pg_temp.calc('DE', pg_temp.l(3500, 1500))),
  'payment_record: = 5000', '#36 Germany, not supported yet: a payment record, no tax');
select is(format_receipt_no('IN', 'BLR', 123, 'sale', '2627'), 'BLR/2627/00123', '#37 India: BLR/2627/00123');
select is(format_receipt_no('IN', 'BLR', 4, 'credit', '2627'), 'CN/BLR/2627/0004', '#37 India credit note: CN/BLR/2627/0004');
select throws_ok($$ select format_receipt_no('IN', 'BANGALORE', 1, 'sale', '2627') $$, '22023', 'receipt_number_too_long',
  '#37 India: over 16 characters is refused');
select throws_ok($$ select format_receipt_no('IN', 'BLRX', 1, 'credit', '2627') $$, '22023', 'receipt_number_too_long',
  '#37 and a credit note too');
select is(receipt_period('IN', '2027-03-31') || ' ' || receipt_period('IN', '2027-04-01') || ' ' || receipt_period('AE', '2027-04-01'),
  '2627 2728 all', '#37 India numbers again from 1 April; elsewhere one series');
select is(format_receipt_no('AE', 'DXB', 123, 'sale', 'all') || ' ' || format_receipt_no('AE', 'DXB', 4, 'credit', 'all'),
  'DXB-000123 CN-DXB-000004', '#37 elsewhere: DXB-000123, CN-DXB-000004');

-- The rate table keeps its history: rows are never deleted or edited, only ended once.
select throws_ok($$ delete from sales_tax_rates where country_code = 'AE' $$, '22023', 'rates_are_kept', 'rates are never deleted');
select throws_ok($$ update sales_tax_rates set rate = 6 where country_code = 'AE' $$, '22023', 'rates_are_kept',
  'or changed in place');

-- A Quebec salon, registered: GST + QST added, receipts in French and English.
select pg_temp.as_user('c1');
select set_config('t.q', (create_business('{"business_name":"Plateau Coupes","owner_name":"Owner","mode":"gents",
  "country_code":"CA","currency":"CAD","timezone":"America/Toronto","vat_mode":"on","tax_region":"QC",
  "trn":"123456789RT0001","tax_id_2":"1234567890TQ0001"}') ->> 'business_id'), false);
select set_config('t.qbr', (select id::text from branches where business_id = current_setting('t.q')::uuid), false);
select is((select concat_ws(' ', tax_region, tax_inclusive, receipt_language, receipt_language_2, invoice_prefix, tax_id_2)
           from branches where id = current_setting('t.qbr')::uuid),
  'QC f fr en PC 1234567890TQ0001', 'Quebec: tax added, receipts in French and English, prefix from the name');
select is((select count(*)::int from services where business_id = current_setting('t.q')::uuid and tax_category is null), 0,
  'starter services get a tax category');
select lives_ok($$ select id, tax_category, gst_rate, hsn_code from inventory_items $$,
  'the till can read the items'' tax columns (items are read column by column)');
select throws_ok(format($$ select create_sale(jsonb_build_object('branch_id', '%s',
  'lines', '[{"kind":"custom","name":"Coupe","unit_price_minor":5000},
             {"kind":"custom","name":"Shampooing","unit_price_minor":2000,"tax_category":"product"}]'::jsonb,
  'payments', '[{"method":"card","amount_minor":8050}]'::jsonb)) $$, current_setting('t.qbr')),
  '22023', 'payment_mismatch: due 8048 paid 8050', 'by card: 80.48, no rounding');
select set_config('t.qs', (create_sale(jsonb_build_object('branch_id', current_setting('t.qbr'),
  'lines', '[{"kind":"custom","name":"Coupe","unit_price_minor":5000},
             {"kind":"custom","name":"Shampooing","unit_price_minor":2000,"tax_category":"product"}]'::jsonb,
  'payments', '[{"method":"cash","amount_minor":8050}]'::jsonb)) ->> 'sale_id'), false);
select is((select concat_ws(' ', receipt_no, vat_minor, tax2_minor, total_minor, cash_rounding_minor, vat_mode)
           from sales where id = current_setting('t.qs')::uuid),
  'PC-000001 1048 698 8048 2 on', 'in cash: GST 3.50 + QST 6.98, total 80.48, paid 80.50, number PC-000001');
select is((select concat_ws(' | ', tax_snapshot #>> '{title,words,fr}', tax_snapshot #>> '{title,words,en}', tax_snapshot ->> 'mode',
                  tax_snapshot ->> 'language', tax_snapshot ->> 'language_2', jsonb_array_length(tax_snapshot -> 'taxes'),
                  jsonb_array_length(tax_snapshot #> '{seller,tax_ids}'))
           from sales where id = current_setting('t.qs')::uuid),
  'Reçu | Receipt | tax | fr | en | 2 | 2', 'the frozen receipt: "Reçu / Receipt", both taxes, GST and QST numbers');
select is((select string_agg(tax_category || ':' || (tax_codes -> 0 ->> 'code') || '+' || (tax_codes -> 1 ->> 'code'), ' ' order by net_minor desc)
           from sale_lines where sale_id = current_setting('t.qs')::uuid),
  'hair_service:GST+QST product:GST+QST', 'each line keeps its category and taxes');
select pg_temp.as_admin();
select is(pg_temp.posted('q', 'sale', 'cash_over_short'), 2::bigint, 'the 0.02 rounding is booked apart, never as tax');
select is(pg_temp.posted('q', 'sale', 'tax2_payable'), 698::bigint, 'QST to the second tax');
select throws_ok(format($$ update sales set total_minor = 1 where id = '%s' $$, current_setting('t.qs')), '22023',
  'receipt_issued', 'an issued receipt is never changed');
select is((select count(*)::int from receipt_counters where branch_id = current_setting('t.qbr')::uuid), 1, 'one series so far');
select pg_temp.as_user('c1');
select is((select count(*)::int from receipt_counters), 0, 'the counters are the database''s own, not readable');
select is((select count(*)::int from tax_country_profiles where country_code in ('AE', 'CA', 'IN')), 3,
  'the country tax data is readable by any signed-in user');

-- A full refund of the cash sale: credit note CN-PC-000001, each tax back at its rate.
select set_config('t.qr', (refund_sale(jsonb_build_object('sale_id', current_setting('t.qs'), 'amount_minor', 8048,
  'method', 'cash', 'reason', 'Client unhappy', 'restock', false)) ->> 'credit_note_no'), false);
select is(current_setting('t.qr'), 'CN-PC-000001', 'the credit note has its own series');
select is((select string_agg((t ->> 'code') || ' ' || (t ->> 'amount_minor'), '; ' order by o)
           from refunds r, jsonb_array_elements(r.tax_snapshot -> 'taxes') with ordinality x(t, o)
           where r.sale_id = current_setting('t.qs')::uuid),
  'GST -350; QST -698', 'negative tax lines at the sale''s rates');
select is((select tax_snapshot ->> 'original_receipt_no' from refunds where sale_id = current_setting('t.qs')::uuid),
  'PC-000001', 'and it names the receipt it corrects');
select pg_temp.as_admin();
select is(pg_temp.posted('q', 'refund', 'vat_payable') || ' ' || pg_temp.posted('q', 'refund', 'tax2_payable'), '-350 -698',
  'the books give back each tax');

-- Gift cards: sold with no tax, held as owed until used, then paying like money.
select pg_temp.as_user('c1');
select set_config('t.gs', (create_sale(jsonb_build_object('branch_id', current_setting('t.qbr'),
  'lines', '[{"kind":"gift_card","name":"Gift card","unit_price_minor":5000}]'::jsonb,
  'payments', '[{"method":"card","amount_minor":5000}]'::jsonb))::text), false);
select matches(current_setting('t.gs')::jsonb #>> '{gift_cards,0,code}', '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$',
  'a gift card sold: a code like 7KQM-3XPA');
select set_config('t.gc', current_setting('t.gs')::jsonb #>> '{gift_cards,0,code}', false);
select is((select concat_ws(' ', s.vat_minor, s.receipt_no, l.kind, l.employee_id is null, s.tax_snapshot #>> '{gift_cards_sold,0,code}' = current_setting('t.gc'))
           from sales s join sale_lines l on l.sale_id = s.id where s.id = (current_setting('t.gs')::jsonb ->> 'sale_id')::uuid),
  '0 PC-000002 gift_card t t', 'no tax, no stylist, the code on the receipt');
select is(gift_card_balance(current_setting('t.qbr')::uuid, lower(current_setting('t.gc'))) ->> 'balance_minor', '5000',
  'the balance can be checked');
select throws_ok(format($$ select create_sale(jsonb_build_object('branch_id', '%s',
  'lines', '[{"kind":"custom","name":"Coupe","unit_price_minor":3000}]'::jsonb, 'gift_card', jsonb_build_object('code', '%s', 'amount_minor', 6000),
  'payments', '[]'::jsonb)) $$, current_setting('t.qbr'), current_setting('t.gc')), '22023', 'gift_card_amount',
  'never more than its balance');
select throws_ok(format($$ select create_sale(jsonb_build_object('branch_id', '%s',
  'lines', '[{"kind":"custom","name":"Coupe","unit_price_minor":3000}]'::jsonb, 'gift_card', jsonb_build_object('code', 'ZZZZ-ZZZZ', 'amount_minor', 100),
  'payments', '[]'::jsonb)) $$, current_setting('t.qbr')), 'P0002', 'gift_card_not_found', 'an unknown code is refused');
select set_config('t.us', (create_sale(jsonb_build_object('branch_id', current_setting('t.qbr'),
  'lines', '[{"kind":"custom","name":"Coupe","unit_price_minor":3000}]'::jsonb,
  'gift_card', jsonb_build_object('code', current_setting('t.gc'), 'amount_minor', 3000),
  'payments', '[{"method":"card","amount_minor":449}]'::jsonb)) ->> 'sale_id'), false);
select is((select concat_ws(' ', total_minor, gift_card_minor, vat_minor) from sales where id = current_setting('t.us')::uuid),
  '3449 3000 449', 'a 34.49 sale: 30.00 off the card, 4.49 by card, tax as usual');
select is(gift_card_balance(current_setting('t.qbr')::uuid, current_setting('t.gc')) ->> 'balance_minor', '2000', '20.00 left on it');
select throws_ok(format($$ select refund_sale(jsonb_build_object('sale_id', '%s', 'amount_minor', 5000, 'method', 'card',
  'reason', 'Changed mind')) $$, current_setting('t.gs')::jsonb ->> 'sale_id'), '22023', 'gift_card_used',
  'a gift card already used is not refunded');
select pg_temp.as_admin();
select is(pg_temp.posted('q', 'sale', 'gift_cards'), 2000::bigint, 'the books owe the 20.00 still on the card');
select is(pg_temp.posted('q', 'sale', 'service_revenue'), 7000 + 3000::bigint,
  'revenue only when it is used (lines typed at the till count as services, as before)');

-- A full tax invoice on request: the customer's details on a new version; amounts unchanged.
select pg_temp.as_user('c1');
select is((issue_tax_invoice(jsonb_build_object('sale_id', current_setting('t.us'), 'customer_name', 'Cedar Labs Inc.',
  'customer_address', '100 Rue Exemple, Montréal')) #>> '{snapshot,buyer,name}'), 'Cedar Labs Inc.', 'a full invoice names the buyer');
select is((select version || ' ' || (snapshot ->> 'total') from tax_invoices where sale_id = current_setting('t.us')::uuid),
  '1 3449', 'version 1, same total');

-- The tax report: what the receipts and credit notes printed, by office.
select results_eq(format($$ select office, tax_code, tax_minor, receipts, credit_notes from report_tax('%s', branch_today('%s'), branch_today('%s')) $$,
    current_setting('t.qbr'), current_setting('t.qbr'), current_setting('t.qbr')),
  $$ values ('CRA'::text, 'GST'::text, 150::bigint, 2, 1), ('QC'::text, 'QST'::text, 299::bigint, 2, 1) $$,
  'the report: GST to the CRA, QST to Revenu Québec, net of the credit note');

-- Settings → Tax & receipts: warnings, not refusals, for a tax number in the wrong format.
select is((update_branch_tax(current_setting('t.qbr')::uuid, '{"tax_id":"12345"}') -> 'warnings'), '["tax_id_format"]'::jsonb,
  'a GST number in the wrong format saves with a warning');
select throws_ok(format($$ select update_branch_tax('%s', '{"invoice_prefix":"pc-1"}') $$, current_setting('t.qbr')),
  '22023', 'invalid_prefix', 'a prefix is up to 6 capital letters and digits');
select throws_ok(format($$ select update_branch_tax('%s', '{"tax_region":"ZZ"}') $$, current_setting('t.qbr')),
  '22023', 'unknown_setting: tax_region', 'an unknown province is refused');

-- British Columbia: a credit note keeps the sale's PST even after the rate changes.
select pg_temp.as_user('b1');
select set_config('t.b', (create_business('{"business_name":"Kitsilano Fades","owner_name":"Owner","mode":"gents",
  "country_code":"CA","currency":"CAD","timezone":"America/Vancouver","vat_mode":"on","tax_region":"BC"}') ->> 'business_id'), false);
select set_config('t.bbr', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_config('t.bs', (create_sale(jsonb_build_object('branch_id', current_setting('t.bbr'),
  'lines', '[{"kind":"custom","name":"Fade","unit_price_minor":5000},
             {"kind":"custom","name":"Pomade","unit_price_minor":2000,"tax_category":"product"}]'::jsonb,
  'payments', '[{"method":"card","amount_minor":7490}]'::jsonb)) ->> 'sale_id'), false);
select pg_temp.as_admin();
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_change_rate(jsonb_build_object('rate_id', (select id from sales_tax_rates
    where country_code = 'CA' and region_code = 'BC' and tax_code = 'PST' and valid_to is null), 'rate', 8,
    'valid_from', '%s', 'reason', 'Test change')) $$, current_date), '22023', 'confirm_required', 'a rate change must be typed to confirm');
select lives_ok(format($$ select admin_change_rate(jsonb_build_object('rate_id', (select id from sales_tax_rates
    where country_code = 'CA' and region_code = 'BC' and tax_code = 'PST' and valid_to is null), 'rate', 8,
    'valid_from', '%s', 'reason', 'Test change', 'confirm', 'CHANGE')) $$, (select branch_today(current_setting('t.bbr')::uuid))),
  'BC PST to 8% from today');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:tax_rate' and subject = 'CA-BC'), 1,
  'the change is in the console''s audit log');
select pg_temp.as_user('b1');
select is((create_sale(jsonb_build_object('branch_id', current_setting('t.bbr'),
  'lines', '[{"kind":"custom","name":"Pomade","unit_price_minor":2000,"tax_category":"product"}]'::jsonb,
  'payments', '[{"method":"card","amount_minor":2260}]'::jsonb)) ->> 'vat_minor')::bigint, 260::bigint, 'a new sale charges PST 8%');
select is((refund_sale(jsonb_build_object('sale_id', current_setting('t.bs'), 'amount_minor', 3745, 'method', 'card',
  'reason', 'Half refund')) ->> 'credit_note_no'), 'CN-KF-000001', 'a part refund is a credit note too');
select is((select string_agg((t ->> 'code') || ' ' || (t ->> 'rate') || ' ' || (t ->> 'amount_minor'), '; ' order by o)
           from refunds r, jsonb_array_elements(r.tax_snapshot -> 'taxes') with ordinality x(t, o)
           where r.sale_id = current_setting('t.bs')::uuid),
  'GST 5 -175; PST 7 -70', '#35 half refunded: tax back in proportion, at the old 7%');
select is((refund_sale(jsonb_build_object('sale_id', current_setting('t.bs'), 'amount_minor', 3745, 'method', 'card',
  'reason', 'Rest refunded')) ->> 'credit_note_no'), 'CN-KF-000002', 'the rest: the next credit note');
select pg_temp.as_admin();
select is((select sum((t ->> 'amount_minor')::bigint) filter (where t ->> 'code' = 'PST') from refunds r,
           jsonb_array_elements(r.tax_snapshot -> 'taxes') t where r.sale_id = current_setting('t.bs')::uuid), -140::numeric,
  '#35 all of the 1.40 PST given back, never more');

-- India (Karnataka): GST added, numbers per financial year, prefixes of at most 3.
select pg_temp.as_user('d1');
select set_config('t.i', (create_business('{"business_name":"Indiranagar Salon","owner_name":"Owner","mode":"unisex",
  "country_code":"IN","currency":"INR","timezone":"Asia/Kolkata","vat_mode":"on","tax_region":"KA","trn":"29ABCDE1234F1Z5"}') ->> 'business_id'), false);
select set_config('t.ibr', (select id::text from branches where business_id = current_setting('t.i')::uuid), false);
select throws_ok(format($$ select update_branch_tax('%s', '{"invoice_prefix":"BLRX"}') $$, current_setting('t.ibr')),
  '22023', 'receipt_number_too_long', 'India: a prefix of 4 would make numbers too long');
select is(update_branch_tax(current_setting('t.ibr')::uuid, '{"invoice_prefix":"BLR"}') -> 'warnings', '[]'::jsonb,
  'BLR, and a GSTIN in the right format');
select set_config('t.is', (create_sale(jsonb_build_object('branch_id', current_setting('t.ibr'),
  'lines', '[{"kind":"custom","name":"Haircut","unit_price_minor":50000}]'::jsonb,
  'payments', '[{"method":"wallet","amount_minor":52500}]'::jsonb))::text), false);
select is(current_setting('t.is')::jsonb ->> 'receipt_no',
  'BLR/' || receipt_period('IN', branch_today(current_setting('t.ibr')::uuid)) || '/00001', 'BLR/2627/00001');
select is((select string_agg((t ->> 'code') || ' ' || (t ->> 'rate'), '; ' order by o) || ' / ' || (tax_snapshot ->> 'gst_state_code')
           from sales s, jsonb_array_elements(s.tax_snapshot -> 'taxes') with ordinality x(t, o)
           where s.id = (current_setting('t.is')::jsonb ->> 'sale_id')::uuid group by tax_snapshot),
  'CGST 2.5; SGST 2.5 / 29', 'CGST + SGST 2.5% each, state code 29 on the bill');

-- Saudi Arabia: not registered is fine; registered for VAT needs ZATCA e-invoicing (not supported yet).
select pg_temp.as_user('e1');
select set_config('t.s', (create_business('{"business_name":"Olaya Barbers","owner_name":"Owner","mode":"gents",
  "country_code":"SA","currency":"SAR","timezone":"Asia/Riyadh","vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.sbr', (select id::text from branches where business_id = current_setting('t.s')::uuid), false);
select is(update_branch_tax(current_setting('t.sbr')::uuid, '{"registered":true,"tax_id":"300000000000003"}') -> 'warnings',
  '["zatca"]'::jsonb, 'registered for VAT: told ZATCA e-invoicing isn''t supported yet');
select set_config('t.ss', (create_sale(jsonb_build_object('branch_id', current_setting('t.sbr'),
  'lines', '[{"kind":"custom","name":"Haircut","unit_price_minor":5000}]'::jsonb,
  'payments', '[{"method":"cash","amount_minor":5000}]'::jsonb)) ->> 'sale_id'), false);
select is((select tax_snapshot ->> 'mode' || ' ' || vat_minor || ' ' || (tax_snapshot #>> '{title,key}') from sales
           where id = current_setting('t.ss')::uuid),
  'payment_record 0 receipt.paymentRecord', 'so its receipts are payment records, with no VAT');

-- A Quebec salon moved to the US before any money is recorded: Quebec's province, QST number and French receipts go.
select pg_temp.as_user('c2');
select set_config('t.g', (create_business('{"business_name":"Verdun Coupes","owner_name":"Owner","mode":"gents",
  "country_code":"CA","currency":"CAD","timezone":"America/Toronto","vat_mode":"on","tax_region":"QC",
  "tax_id_2":"1234567890TQ0001"}') ->> 'business_id'), false);
select lives_ok(format($$ select change_country(jsonb_build_object('business_id', '%s', 'country_code', 'US',
  'currency', 'USD', 'timezone', 'America/New_York', 'tax_name', 'Sales tax', 'tax_rate_bps', 0)) $$, current_setting('t.g')),
  'the owner moves the salon to the US');
select is((select concat_ws(' ', coalesce(tax_region, '-'), coalesce(tax_id_2, '-'), receipt_language,
                            coalesce(receipt_language_2, '-'), tax_inclusive, settings ? 'tax_region')
           from branches where business_id = current_setting('t.g')::uuid),
  '- - en - f f', 'its branch starts again from the US: no province, no QST number, English receipts, tax added');

-- Not the owner's: a stranger can't change another salon's tax or read its report.
select pg_temp.as_user('f1');
select throws_ok(format($$ select update_branch_tax('%s', '{"registered":false}') $$, current_setting('t.qbr')), '42501', null,
  'another salon''s tax settings are not mine');
select throws_ok(format($$ select report_tax('%s', current_date, current_date) $$, current_setting('t.qbr')), '42501', null,
  'nor its tax report');
select throws_ok($$ select admin_tax_countries() $$, '42501', 'not_allowed', 'the console''s tax pages are for platform owners');
select pg_temp.as_user('a0');
select ok((admin_tax_countries() -> 'countries') @> '[{"country_code":"IE","to_confirm":1}]', 'the console flags Ireland''s 23% to confirm');
select ok((admin_tax_rates('CA') -> 'rates') @> '[{"region_code":"BC","tax_code":"PST","rate":8}]', 'and lists the rate history');

select * from finish();
rollback;
