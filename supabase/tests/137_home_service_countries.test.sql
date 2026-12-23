-- Home Service in eight countries (Release 4): the country's own address fields, km or miles, currency, and the travel fee
-- taxed at the same rate as the service, on top or included as the country's prices are. The sale's total is the tax
-- engine's own; every entry balances. Saudi Arabia, Spain, Brazil and Indonesia: Saloqo gives payment records without tax
-- there today, so the travel fee has none either.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid), public.branch_tz(uuid) to authenticated;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000013700' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'homec-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 8) n;
create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-00000013700' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- One home visit in a country: a service of 100.00 and a travel fee of 5 km or miles × 4.00 = 20.00, paid in cash.
create function pg_temp.visit(p_n int, p_country text, p_kind text, p_lines jsonb, p_setup jsonb) returns jsonb language plpgsql as $$
declare
  v_b uuid; v_br uuid; v_sv uuid; v_e uuid; v_c uuid; v_a uuid; v_calc jsonb; v_sale jsonb; v_metres numeric;
  v_out jsonb;
begin
  perform pg_temp.as_user(p_n);
  v_b := (create_business(jsonb_build_object('business_name', 'Home ' || p_country, 'owner_name', 'Owner', 'mode', 'gents',
    'country_code', p_country, 'vat_mode', 'on') || p_setup) ->> 'business_id')::uuid;
  select id into v_br from branches where business_id = v_b;
  perform save_home_service(v_br, '{"home_service":true,"lat":40,"lng":10}');
  perform save_area(jsonb_build_object('branch_id', v_br, 'name', 'Town', 'shape', 'radius', 'radius_m', 20000, 'fee_kind', p_kind, 'fee_minor', 400));
  perform pg_temp.as_admin();
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, place)
  values (v_b, (select id from service_categories where business_id = v_b order by id limit 1), 'Cut', 10000, 30, 'hair_service', 'home')
  returning id into v_sv;
  insert into employees (business_id, branch_id, full_name, role_title) values (v_b, v_br, 'Stylist', 'staff') returning id into v_e;
  insert into customers (business_id, name) values (v_b, 'Guest') returning id into v_c;
  v_metres := case p_kind when 'per_mile' then 1609.344 else 1000 end * 5;
  perform pg_temp.as_user(p_n);
  v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'employee_id', v_e,
    'scheduled_at', (branch_today(v_br) + 3 + time '12:00') at time zone branch_tz(v_br), 'service_ids', jsonb_build_array(v_sv),
    'home', jsonb_build_object('address', jsonb_build_object('country_code', p_country, 'lines', p_lines,
                                                             'lat', round(40 + v_metres / 111194.93, 6), 'lng', 10))));
  perform pg_temp.as_admin();
  v_calc := tax_compute(v_br, branch_today(v_br),
    '[{"gross":10000,"category":"hair_service"},{"gross":2000,"category":"hair_service"}]'::jsonb, 0, 0);
  perform pg_temp.as_user(p_n);
  v_sale := create_sale(jsonb_build_object('branch_id', v_br, 'appointment_id', v_a,
    'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', v_sv, 'booked', true)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'card', 'amount_minor', (v_calc ->> 'total_before_tip')::bigint))));
  perform pg_temp.as_admin();
  select jsonb_build_object('fee', h.fee_minor, 'address', h.address -> 'lines' = p_lines, 'currency', bu.currency,
      'total', s.total_minor, 'tax', s.vat_minor, 'calc', (v_calc ->> 'total_before_tip')::bigint,
      'travel', (select l.net_minor from sale_lines l where l.sale_id = s.id and l.kind = 'travel_fee'),
      -- Five of these are the service: the same rate, to a rounded minor unit a line.
      'same_rate', (select abs(5 * max(l.vat_minor) filter (where l.kind = 'travel_fee') - max(l.vat_minor) filter (where l.kind = 'service')) <= 5
                    from sale_lines l where l.sale_id = s.id),
      'fees_in_books', (select sum(jl.credit_minor - jl.debit_minor) from journal_lines jl join accounts x on x.id = jl.account_id
                        where x.business_id = v_b and x.system_key = 'travel_fees')
        = (select l.net_minor - l.vat_minor from sale_lines l where l.sale_id = s.id and l.kind = 'travel_fee'),
      'balanced', not exists (select 1 from journal_entries e join journal_lines jl on jl.entry_id = e.id where e.business_id = v_b
                              group by e.id having sum(jl.debit_minor) <> sum(jl.credit_minor)))
    into v_out
  from home_visits h join appointments a on a.id = h.appointment_id join sales s on s.id = a.sale_id join businesses bu on bu.id = s.business_id
  where h.appointment_id = v_a;
  return v_out;
end $$;

create temp table seen (country text, r jsonb);
insert into seen values
  ('AE', pg_temp.visit(1, 'AE', 'per_km', '{"emirate":"Dubai","area":"Area","street":"1 Street","building":"Villa 5"}', '{"currency":"AED","timezone":"Asia/Dubai","trn":"100000000000003"}')),
  ('SA', pg_temp.visit(2, 'SA', 'per_km', '{"city":"Riyadh","district":"District","street":"Street","building":"1234","postcode":"12345","short_code":"ABCD1234"}', '{"currency":"SAR","timezone":"Asia/Riyadh","trn":"300000000000003"}')),
  ('IN', pg_temp.visit(3, 'IN', 'per_km', '{"flat":"Flat 2","street":"MG Road","landmark":"Near the park","city":"Bengaluru","state":"Karnataka","pin_code":"560001"}', '{"currency":"INR","timezone":"Asia/Kolkata","tax_region":"KA","trn":"29ABCDE1234F1Z5"}')),
  ('GB', pg_temp.visit(4, 'GB', 'per_mile', '{"line1":"1 High Street","city":"Leeds","postcode":"LS1 1AA"}', '{"currency":"GBP","timezone":"Europe/London","trn":"GB123456789"}')),
  ('US', pg_temp.visit(5, 'US', 'per_mile', '{"street":"1 Main Street","apt":"4B","city":"Austin","state":"TX","zip":"73301"}', '{"currency":"USD","timezone":"America/Chicago","tax_region":"TX","us_combined_rate":8.25,"us_services_taxed":true}')),
  ('BR', pg_temp.visit(6, 'BR', 'per_km', '{"street":"Rua Um","number":"10","complement":"Apto 3","district":"Centro","city":"São Paulo","state":"SP","cep":"01001-000"}', '{"currency":"BRL","timezone":"America/Sao_Paulo"}')),
  ('ES', pg_temp.visit(7, 'ES', 'per_km', '{"street":"Calle Uno 5","floor":"2º B","postcode":"28001","city":"Madrid","province":"Madrid"}', '{"currency":"EUR","timezone":"Europe/Madrid","trn":"B12345678"}')),
  ('ID', pg_temp.visit(8, 'ID', 'per_km', '{"street":"Jalan Satu 5","rt_rw":"001/002","kelurahan":"Kelurahan","kecamatan":"Kecamatan","city":"Jakarta","postcode":"10110"}', '{"currency":"IDR","timezone":"Asia/Jakarta"}'));
select is(country || ' ' || (r ->> 'fee'), country || ' 2000', country || ': 5 × 4.00 = 20.00') from seen;
select is(country || ' ' || (r ->> 'total'), country || ' ' || (r ->> 'calc'), country || ': the total is the tax engine''s') from seen;
select ok((r ->> 'same_rate')::boolean, country || ': taxed as the service') from seen;
select ok((r ->> 'address')::boolean, country || ': the address as typed, in its own fields') from seen;
select ok((r ->> 'fees_in_books')::boolean and (r ->> 'balanced')::boolean, country || ': the books balance, the fee without its tax') from seen;
select is((select string_agg(country || ' ' || (r ->> 'currency') || ' ' || (r ->> 'total') || ' ' || (r ->> 'tax'), ', ' order by country) from seen),
  'AE AED 12000 571, BR BRL 12000 0, ES EUR 12000 0, GB GBP 12000 2000, ID IDR 12000 0, IN INR 12600 600, SA SAR 12000 0, US USD 12990 990',
  'totals and taxes: VAT 5% and 20% included, GST 5% and sales tax 8.25% on top');

select * from finish();
rollback;
