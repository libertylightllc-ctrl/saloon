-- Platform console, still-open brief of 29 Nov (migration 131), Part 2.1: the price list. Saloqo's own server
-- functions read it; only platform owners change it, a whole currency at a time, with a reason, each change in Changes with the old and
-- new prices. A salon is billed in its own currency once the list has it, otherwise in USD; card payments are always
-- USD; a period asked for keeps the price it was asked at; AED and USD cannot be taken off. Made-up salons.
-- The list is set to known prices first (undone at the end), and only this test's lines in Changes are counted.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(38);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000105' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'prices-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'c0', 'c1', 'c2', 'c3', 'c4']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000105' || p)::uuid $$;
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
-- Three lengths: per branch and per extra login, in minor units.
create function pg_temp.lengths(b1 bigint, l1 bigint, b6 bigint, l6 bigint, b12 bigint, l12 bigint) returns jsonb
language sql as $$
  select jsonb_build_object('1', jsonb_build_object('branch_minor', b1, 'login_minor', l1),
                            '6', jsonb_build_object('branch_minor', b6, 'login_minor', l6),
                            '12', jsonb_build_object('branch_minor', b12, 'login_minor', l12))
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
delete from plan_prices;
insert into plan_prices (currency, months, branch_minor, login_minor) values
  ('AED', 1, 5000, 1000), ('AED', 6, 27000, 5400), ('AED', 12, 50000, 10000),
  ('USD', 1, 1399, 299), ('USD', 6, 7555, 1615), ('USD', 12, 13990, 2990);
update platform_settings set billing_enabled = true, card_payments = 'live', included_people = 4 where id;

-- A Doha salon (QAR, not on the list yet) with its owner and five more logins: 6 people, 2 over the 4 included.
select pg_temp.as_user('b1');
select set_config('t.qa', (create_business('{"business_name":"Pearl Cuts","owner_name":"Owner","mode":"gents",
  "country_code":"QA","currency":"QAR","timezone":"Asia/Qatar","tax_rate_bps":0}') ->> 'business_id'), false);
select pg_temp.as_admin();
insert into members (business_id, user_id, role, display_name, active, default_branch_id)
select current_setting('t.qa')::uuid, pg_temp.u('c' || n), 'staff', 'Barber ' || n, true,
       (select id from branches where business_id = current_setting('t.qa')::uuid)
from generate_series(0, 4) n;

-- 1. The list (closed to visitors since migration 250); only platform owners read the console's view or change it.
select is(jsonb_array_length(price_list_full()->'prices'), 6, 'the list: AED and USD, three lengths each');
select is((select (p->>'branch_minor')::bigint from jsonb_array_elements(price_list_full()->'prices') p
           where p->>'currency' = 'USD' and p->>'months' = '6'), 7555::bigint, 'USD 75.55 a branch for 6 months');
select is((price_list_full()->>'included_people')::int, 4, 'with the logins included per branch');
select pg_temp.as_anon();
select throws_ok($$ select admin_price_list() $$, '42501', null, 'a visitor cannot open the console''s list');
select throws_ok($$ select admin_set_price('AED', null, 'x') $$, '42501', null, 'or change it');
select pg_temp.as_user('b1');
select throws_ok($$ select admin_set_price('QAR', pg_temp.lengths(5000, 1000, 27000, 5400, 48000, 9600), 'Qatar prices') $$,
  'not_allowed', 'a salon owner cannot change it');
select throws_ok($$ select admin_price_list() $$, 'not_allowed', 'or open the console''s list');

-- 2. Not on the list: the Doha salon is billed in USD (2 logins over: 13.99 + 2 × 2.99 a month).
select is(plan_status(current_setting('t.qa')::uuid)->>'currency', 'USD', 'QAR is not on the list: billed in USD');
select is((plan_status(current_setting('t.qa')::uuid)->>'monthly_minor')::bigint, 1997::bigint, 'USD 19.97 a month');
select is((select (l->>'total_minor')::bigint from jsonb_array_elements(plan_status(current_setting('t.qa')::uuid)->'lengths') l
           where l->>'months' = '6'), 10785::bigint, '6 months from the list: 75.55 + 2 × 16.15');

-- 3. A platform owner prices QAR: in Changes with the old (none) and new prices and the reason.
select pg_temp.as_user('a0');
select is((select l->'lengths' from jsonb_array_elements(admin_price_list()) l where l->>'currency' = 'QAR'), 'null'::jsonb,
  'the console lists QAR without prices');
select ok((select (l->>'salons')::int from jsonb_array_elements(admin_price_list()) l where l->>'currency' = 'QAR') >= 1,
  'and counts the open salons that use it');
select throws_ok($$ select admin_set_price('QAR', pg_temp.lengths(5000, 1000, 27000, 5400, 48000, 9600), ' ') $$,
  'reason_required', 'a change needs a reason');
select throws_ok($$ select admin_set_price('QAR', pg_temp.lengths(0, 1000, 27000, 5400, 48000, 9600), 'Qatar prices') $$,
  'invalid_amount', 'a branch price of 0 is refused');
select throws_ok($$ select admin_set_price('QAR', '{"1": {"branch_minor": 5000, "login_minor": 1000}}', 'Qatar prices') $$,
  'invalid_amount', 'all three lengths are needed');
select throws_ok($$ select admin_set_price('QAR', '{"1": {"branch_minor": "fifty", "login_minor": 1}}', 'Qatar prices') $$,
  'invalid_amount', 'and numbers');
select throws_ok($$ select admin_set_price('KWD', pg_temp.lengths(5000, 1000, 27000, 5400, 48000, 9600), 'Kuwait') $$,
  'invalid_setting', 'only the eight currencies of the list');
select lives_ok($$ select admin_set_price('QAR', pg_temp.lengths(5000, 1000, 27000, 5400, 48000, 9600), 'Qatar prices') $$,
  'a platform owner prices QAR');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:prices' and created_at >= now()), 1, 'one line in Changes');
select is((select before->'lengths' from platform_audit where action = 'settings:prices' and created_at >= now()), 'null'::jsonb,
  'before: no prices');
select is((select (after->'lengths'->'12'->>'branch_minor')::bigint || ' ' || (after->>'reason')
           from platform_audit where action = 'settings:prices' and created_at >= now()), '48000 Qatar prices',
  'after: the new prices, with the reason');
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_price('QAR', pg_temp.lengths(5000, 1000, 27000, 5400, 48000, 9600), 'Same again') $$,
  'saving the same prices again');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:prices' and created_at >= now()), 1,
  'changes nothing: no second line');

-- 4. The salon is now billed in QAR (2 over: 50 + 2 × 10); the console's salon list says the same.
select pg_temp.as_user('b1');
select is(plan_status(current_setting('t.qa')::uuid)->>'currency' || ' ' || (plan_status(current_setting('t.qa')::uuid)->>'monthly_minor'),
  'QAR 7000', 'on the list: QAR 70 a month');
select is((select (l->>'total_minor')::bigint from jsonb_array_elements(plan_status(current_setting('t.qa')::uuid)->'lengths') l
           where l->>'months' = '12'), 67200::bigint, '12 months: 480 + 2 × 96');

-- 5. New prices apply to new periods only: a 12-month request keeps its price when the list changes after it.
select lives_ok(format($$ select request_plan('%s', 12, null) $$, current_setting('t.qa')), 'the owner asks for 12 months');
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_price('QAR', pg_temp.lengths(6000, 1000, 32400, 5400, 60000, 9600), 'Qatar up') $$,
  'then QAR goes up');
select is(admin_salon_prices(current_setting('t.qa')::uuid)->'request', '{"months": 12, "currency": "QAR", "amount_minor": 67200}'::jsonb,
  'the waiting request keeps QAR 672');
select is((select (l->>'total_minor')::bigint from jsonb_array_elements(admin_salon_prices(current_setting('t.qa')::uuid)->'lengths') l
           where l->>'months' = '12'), 79200::bigint, 'a new period would be QAR 792');
select lives_ok(format($$ select admin_activate('%s', 12, 67200, null) $$, current_setting('t.qa')),
  'the platform owner switches on the 12 months at the price asked');
select pg_temp.as_admin();
select is((select currency || ' ' || amount_minor from plan_events where business_id = current_setting('t.qa')::uuid and kind = 'activate'),
  'QAR 67200', 'recorded in QAR, at the price asked');

-- 6. Card payments stay in USD, priced from the USD list, and Creem is always given the amount.
select pg_temp.as_user('b1');
select is((select (l->>'total_minor')::bigint from jsonb_array_elements(plan_status(current_setting('t.qa')::uuid)->'card_lengths') l
           where l->>'months' = '6'), 10785::bigint, 'the plan page''s card price: from the USD list');
select is((select r->>'currency' || ' ' || (r->>'amount_minor') || ' ' || coalesce(r->>'base_minor', 'none')
           from card_checkout_start(current_setting('t.qa')::uuid, 6) r), 'USD 10785 none',
  'a card payment: USD 107.85 for 6 months, the amount given to Creem');

-- 7. AED and USD stay on the list; another currency can be taken off (its history stays), and the old settings
--    columns follow the AED and USD monthly prices.
select pg_temp.as_user('a0');
select throws_ok($$ select admin_set_price('USD', null, 'Remove') $$, 'price_currency_required', 'USD cannot be taken off');
select lives_ok($$ select admin_set_price('QAR', null, 'Not selling in Qatar yet') $$, 'QAR can');
select is(admin_salon_prices(current_setting('t.qa')::uuid)->>'currency', 'USD', 'the salon is billed in USD again');
select lives_ok($$ select admin_set_price('USD', pg_temp.lengths(1499, 299, 8095, 1615, 14990, 2990), 'USD 14.99') $$,
  'USD goes to 14.99');
select pg_temp.as_admin();
select is((select intl_price_per_branch_minor from platform_settings where id), 1499::bigint,
  'the old USD column follows it');

select * from finish();
rollback;
