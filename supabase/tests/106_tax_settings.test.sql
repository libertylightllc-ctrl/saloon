-- Platform console, still-open brief of 29 Nov (migration 132), Part 2.3: Settings → Tax. Only platform owners read and
-- save it, with a reason, each save in Changes (old → new); registering needs the company's TRN first; a rate per
-- country (0–30%, each country once); a salon's invoice rate is its country's while registered (0 with none set),
-- and none while not. A made-up TRN; the settings are reset first and everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000106' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'tax-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000106' || p)::uuid $$;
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

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set vat_registered = false, company_trn = '' where id;
delete from tax_rates;
insert into tax_rates (country_code, rate_bps) values ('AE', 500);
insert into businesses (id, name, code, country_code, currency, timezone) values
  ('10600000-0000-0000-0000-00000000000a', 'Palm Salon', 'palm106', 'AE', 'AED', 'Asia/Dubai'),
  ('10600000-0000-0000-0000-00000000000b', 'Cedar Cuts', 'cedar106', 'GB', 'GBP', 'Europe/London');

-- 1. Visitors and salon owners: refused.
select pg_temp.as_anon();
select throws_ok($$ select admin_tax() $$, '42501', null, 'a visitor cannot read the tax settings');
select throws_ok($$ select admin_set_tax(true, '[]', 'x') $$, '42501', null, 'or save them');
select pg_temp.as_user('b1');
select throws_ok($$ select admin_tax() $$, 'not_allowed', 'a salon owner cannot read them');
select throws_ok($$ select admin_set_tax(false, '[]', 'Rates') $$, 'not_allowed', 'or save them');

-- 2. Not registered: no VAT on any invoice.
select pg_temp.as_user('a0');
select is(admin_tax(), '{"trn": null, "rates": [{"rate_bps": 500, "country_code": "AE"}], "vat_registered": false}'::jsonb,
  'starts not registered, with the UAE''s 5% ready');
select pg_temp.as_admin();
select is(plan_tax_rate('10600000-0000-0000-0000-00000000000a'), null, 'not registered: no VAT on a UAE salon''s invoice');

-- 3. Registering needs the TRN; rates are checked; a reason is needed.
select pg_temp.as_user('a0');
select throws_ok($$ select admin_set_tax(true, '[{"country_code": "AE", "rate_bps": 500}]', 'Registered') $$,
  'vat_trn_required', 'registering needs the company''s TRN first');
select throws_ok($$ select admin_set_tax(false, '[{"country_code": "AE", "rate_bps": 3500}]', 'Rates') $$,
  'invalid_tax_rate', 'a rate above 30% is refused');
select throws_ok($$ select admin_set_tax(false, '[{"country_code": "UAE", "rate_bps": 500}]', 'Rates') $$,
  'invalid_tax_rate', 'a country is its two-letter code');
select throws_ok($$ select admin_set_tax(false, '[{"country_code": "AE", "rate_bps": 500}, {"country_code": "ae", "rate_bps": 0}]', 'Rates') $$,
  'invalid_tax_rate', 'each country once');
select throws_ok($$ select admin_set_tax(false, '[]', '') $$, 'reason_required', 'a reason is needed');

-- 4. With the TRN: registered, a rate for the UK added; in Changes.
select pg_temp.as_admin();
update platform_settings set company_trn = '100200300400500' where id;
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_tax(true, '[{"country_code": "AE", "rate_bps": 500}, {"country_code": "gb", "rate_bps": 2000}]', 'VAT registered') $$,
  'a platform owner registers, with a UK rate');
select is(admin_tax()->>'trn', '100200300400500', 'the TRN is the company''s');
select pg_temp.as_admin();
select is(plan_tax_rate('10600000-0000-0000-0000-00000000000b'), 2000, 'a UK salon''s invoice: 20%');
select is((select (before->>'vat_registered') || ' → ' || (after->>'vat_registered') || ' · ' || (after->>'reason')
           from platform_audit where action = 'settings:tax' and created_at >= now()), 'false → true · VAT registered',
  'in Changes: registered, with the reason');

-- 5. A country taken off: its salons' invoices at 0%. Saving the same again writes nothing.
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_tax(true, '[{"country_code": "AE", "rate_bps": 500}]', 'No UK rate') $$, 'the UK rate is taken off');
select pg_temp.as_admin();
select is(plan_tax_rate('10600000-0000-0000-0000-00000000000b'), 0, 'a UK salon''s invoice: 0%');
select pg_temp.as_user('a0');
select admin_set_tax(true, '[{"country_code": "AE", "rate_bps": 500}]', 'Same again');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:tax' and created_at >= now()), 2,
  'saving the same again adds no line');

select * from finish();
rollback;
