-- Release 3.1 (the owner, 20 Dec 2026; migrations 20261220000171–174), with the worked figures of the review page. A UAE
-- salon, VAT 5% included in prices; a haircut AED 50, a beard trim AED 30; stylist Sami on 10% commission.
-- 1. Customer numbers: per salon, C-0042, in the order added, never reused or changed, a merged customer's number finds
--    the one kept, search by number.
-- 2. The same phone on two customers; a phone needed to sell a package or a new membership.
-- 3. Membership rules: terms, visits a day, joining fee (tax, books, cash, points, no commission, once), pausing (dates,
--    due date and grace moved, the year's days, no visits while paused), minimum months (only the owner cancels).
-- 4. The Member badge: active, due soon, grace, paused, paused until.
-- 5. The card: a private link, replaced by New Card Link, what it shows, staff who scan it.
-- 6. Selling again, counts; the points rule in whole numbers; Give Back Points Used; services (delete or archive,
--    Earns Stamps, the services check); the receipt.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(106);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001220' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'members-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001220' || p)::uuid,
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

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Members Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"on","trn":"100000000000003"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Other Salon","owner_name":"Other","mode":"gents"}')
  ->> 'business_id'), false);

select pg_temp.as_admin();
update branches set tax_inclusive = true where business_id = current_setting('t.b')::uuid;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001220' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'onetwentytwo') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
  insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
  values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, v, p_name,
          case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end,
          case when p_role = 'staff' then 1000 else 0 end)
  returning id into v;
  perform set_config('t.e' || p_user, v::text, false);
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami');
create function pg_temp.service(p_key text, p_name text, p_price bigint) returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
  values (current_setting('t.b')::uuid,
          (select id from service_categories where business_id = current_setting('t.b')::uuid order by id limit 1),
          p_name, p_price, 30, 'hair_service') returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.service('hc', 'Haircut 31', 5000);
select pg_temp.service('bd', 'Beard 31', 3000);
select pg_temp.service('tr', 'Trial 31', 2000);
select pg_temp.service('co', 'Colour 31', 9000);
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (current_setting('t.b')::uuid, p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
-- One at a time, so they are added in this order.
select pg_temp.customer('cr', 'Rania', '+971501220001');
select pg_temp.customer('cn', 'Nour', null);
select pg_temp.customer('cd', 'Rania', '0501220003');
select pg_temp.customer('cl', 'Layla', '0501220004');

-- Helpers: a sale or a refund by someone; ids; balances; the activity log; what a sale posted to an account.
create function pg_temp.sale(p_user text, p jsonb) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return create_sale(jsonb_build_object('branch_id', current_setting('t.br'), 'payments', '[]'::jsonb) || p);
end $$;
create function pg_temp.refund(p_user text, p jsonb) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return refund_sale(jsonb_build_object('method', 'cash', 'reason', 'Customer unhappy') || p);
end $$;
create function pg_temp.today() returns date language sql security definer as $$ select branch_today(current_setting('t.br')::uuid) $$;
create function pg_temp.card(p_customer text) returns text language sql security definer as $$
  select stamps || ' ' || points from loyalty_balance(current_setting('t.' || p_customer)::uuid, pg_temp.today())
$$;
create function pg_temp.audited(p_summary text) returns int language sql security definer as $$
  select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid and summary = p_summary
$$;
create function pg_temp.posted(p_source text, p_key text) returns bigint language sql security definer as $$
  select coalesce(sum(l.credit_minor - l.debit_minor), 0)::bigint
  from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id
  where e.source_id = p_source::uuid and a.system_key = p_key
$$;
create function pg_temp.state(p_cm text, p_date date) returns text language sql security definer as $$
  select state from membership_state(p_cm::uuid, p_date)
$$;
create function pg_temp.loyalty(p_earn int, p_minor bigint) returns void language plpgsql as $$
begin
  perform pg_temp.as_user('a0');
  perform save_loyalty(jsonb_build_object('business_id', current_setting('t.b'), 'stamps_on', true, 'stamps_needed', 3,
    'stamp_reward', 'free_service', 'stamp_service_ids', jsonb_build_array(current_setting('t.hc')),
    'points_on', true, 'points_earn', p_earn, 'points_earn_minor', p_minor, 'points_reward_points', 100,
    'points_reward_minor', 1000, 'points_min', 100, 'all_branches', true));
end $$;

-- 0. A new salon has not checked its starter services yet --------------------------------------------------------
select is((select services_checked_at is null from businesses where id = current_setting('t.b')::uuid), true,
  'a new salon starts with "Check Your Services" not done');

-- 1. Customer numbers ---------------------------------------------------------------------------------------------
select is((select string_agg(name || ' ' || number, ', ' order by number) from customers
           where business_id = current_setting('t.b')::uuid), 'Rania 1, Nour 2, Rania 3, Layla 4',
  'every customer has a number, in the order they were added');
select is(customer_no(42) || ' ' || customer_no(12345), 'C-0042 C-12345', 'shown as C-0042, longer past 9,999');
insert into customers (business_id, name) values (current_setting('t.b2')::uuid, 'First Elsewhere');
select is((select number from customers where business_id = current_setting('t.b2')::uuid), 1,
  'each salon has its own numbers (choice 1)');
update customers set number = 99 where id = current_setting('t.cr')::uuid;
select is((select number from customers where id = current_setting('t.cr')::uuid), 1, 'a number never changes');
insert into customers (business_id, name) values (current_setting('t.b')::uuid, 'Added By Mistake');
delete from customers where business_id = current_setting('t.b')::uuid and name = 'Added By Mistake';
select pg_temp.customer('cs', 'Sara', null);
select is((select number from customers where id = current_setting('t.cs')::uuid), 6,
  'a number is never given again, even after a customer is removed');
select pg_temp.as_user('b2');
select is(customer_by_number(current_setting('t.br')::uuid, 1)::text, current_setting('t.cr'),
  'the front desk finds a customer by number');
select is(customer_by_number(current_setting('t.br')::uuid, 999), null, 'an unknown number finds nobody');
select pg_temp.as_user('a0');
select merge_customers(current_setting('t.br')::uuid, current_setting('t.cr')::uuid, current_setting('t.cd')::uuid);
select is(customer_by_number(current_setting('t.br')::uuid, 3)::text, current_setting('t.cr'),
  'after a merge, the other customer''s number finds the customer kept');
select is(customer_balances(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) ->> 'number', '1',
  'the customer page has her number');
select throws_ok($$ select * from customer_counters $$, '42501', null, 'the number counter is not readable by anyone');

-- 2. The same phone -----------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select is(customers_with_phone(current_setting('t.br')::uuid, '050 122 0001') -> 0 ->> 'number', '1',
  'a phone typed another way finds who already has it (Open Profile, Save Anyway)');
select is(customers_with_phone(current_setting('t.br')::uuid, '+971501220001', current_setting('t.cr')::uuid), '[]'::jsonb,
  'editing that customer: her own phone is no warning');
select is(customers_with_phone(current_setting('t.br')::uuid, '0501220003'), '[]'::jsonb,
  'a customer merged away is not listed');
select is(customers_with_phone(current_setting('t.br')::uuid, '12'), '[]'::jsonb, 'an unreadable phone finds nobody');
select pg_temp.as_user('b3');
select throws_ok(format($$ select customers_with_phone('%s', '0501220001') $$, current_setting('t.br')),
  '42501', 'not_allowed', 'a stylist does not look customers up by phone');

-- 3. Membership rules and the joining fee -------------------------------------------------------------------------
select pg_temp.as_user('a0');
select set_config('t.gold', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Gold',
  'monthly_price_minor', 30000, 'benefit', 'unlimited', 'value_per_visit_minor', 5000,
  'service_ids', jsonb_build_array(current_setting('t.hc')), 'terms', 'One visit a day. Not shared.', 'daily_limit', 1,
  'joining_fee_minor', 10000, 'min_months', 3, 'max_pause_days', 15))::text, false);
select is(pg_temp.audited('Created membership Gold'), 1, 'the owner creates a membership with its rules');
select is((select terms || '|' || daily_limit || ' ' || joining_fee_minor || ' ' || min_months || ' ' || max_pause_days
           from memberships where id = current_setting('t.gold')::uuid), 'One visit a day. Not shared.|1 10000 3 15',
  'terms, visits a day, joining fee, minimum months and pause days are kept on the plan');
select throws_ok(format($$ select save_membership('{"business_id":"%s","name":"Zero A Day","monthly_price_minor":1000,
  "benefit":"unlimited","value_per_visit_minor":100,"daily_limit":0,"service_ids":["%s"]}') $$,
  current_setting('t.b'), current_setting('t.hc')), '22023', 'invalid_rules', 'visits a day: 1 or more');
select throws_ok(format($$ select save_membership('{"business_id":"%s","name":"One Month Min","monthly_price_minor":1000,
  "benefit":"unlimited","value_per_visit_minor":100,"min_months":1,"service_ids":["%s"]}') $$,
  current_setting('t.b'), current_setting('t.hc')), '22023', 'invalid_rules', 'minimum months: 2 or more');
select throws_ok(format($$ select save_membership('{"business_id":"%s","name":"Half A Visit","monthly_price_minor":1000,
  "benefit":"unlimited","value_per_visit_minor":100,"daily_limit":1.5,"service_ids":["%s"]}') $$,
  current_setting('t.b'), current_setting('t.hc')), '22023', 'invalid_rules', 'whole numbers only, never changed into others');
select set_config('t.silver', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Silver',
  'monthly_price_minor', 15000, 'benefit', 'visits', 'visits_per_month', 4, 'daily_limit', 3,
  'service_ids', jsonb_build_array(current_setting('t.hc'))))::text, false);
select is((select coalesce(daily_limit::text, 'none') || ' ' || coalesce(max_pause_days::text, 'none') from memberships
           where id = current_setting('t.silver')::uuid), 'none none',
  'visits a day is for Unlimited only; no pause days means no pausing');
select pg_temp.loyalty(1, 100);
select is((select points_earn || '/' || points_earn_minor || ' ' || points_per_unit from loyalty_settings
           where business_id = current_setting('t.b')::uuid), '1/100 1.000', 'Earn 1 point for every AED 1');

-- Phone needed to sell.
select throws_ok(format($$ select pg_temp.sale('a0', '{"customer_id":"%s","lines":[{"kind":"membership",
  "membership_id":"%s"}],"payments":[{"method":"cash","amount_minor":40000}]}') $$, current_setting('t.cn'),
  current_setting('t.gold')), '22023', 'phone_required', 'a new membership needs the customer''s phone');

-- Rania joins Gold: AED 300 for the month and the AED 100 joining fee, AED 400 in cash.
select set_config('t.s1', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.gold'))),
  'payments', '[{"method":"cash","amount_minor":40000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.cmg', (select id::text from customer_memberships where customer_id = current_setting('t.cr')::uuid
                            and membership_id = current_setting('t.gold')::uuid), false);
select is((select total_minor || ' ' || vat_minor from sales where id = current_setting('t.s1')::uuid), '40000 1905',
  'month and joining fee together: AED 400, VAT AED 19.05 charged once');
select is((select name_snapshot || ' ' || net_minor || ' ' || commission_minor || ' ' || coalesce(employee_id::text, 'nobody')
                  || ' ' || (customer_membership_id::text = current_setting('t.cmg'))
           from sale_lines where sale_id = current_setting('t.s1')::uuid and kind = 'joining_fee'),
  'Gold 10000 0 nobody true', 'the joining fee is its own line, no commission (choice 4), tied to her membership');
select is((select sum(vat_minor) || ' ' || count(distinct tax_category) from sale_lines
           where sale_id = current_setting('t.s1')::uuid), '1905 1',
  'taxed like the month, in the same tax category (choice 4)');
select is((select pr.paid_minor || ' ' || cm.joining_fee_minor || ' ' || cm.daily_limit || ' ' || cm.min_months || ' '
                  || cm.max_pause_days || ' ' || cm.terms
           from customer_memberships cm join membership_periods pr on pr.customer_membership_id = cm.id
           where cm.id = current_setting('t.cmg')::uuid), '30000 10000 1 3 15 One visit a day. Not shared.',
  'the month paid is AED 300; her membership keeps the plan''s rules');
select is(pg_temp.posted(current_setting('t.s1'), 'service_revenue') || ' ' || pg_temp.posted(current_setting('t.s1'), 'prepaid_customers'),
  '38095 0', 'income when paid: AED 380.95 of service revenue, nothing held as prepaid');
select pg_temp.as_user('a0');
select is((select amount_minor from cash_breakdown(current_setting('t.br')::uuid) where kind = 'sale'), 40000::bigint,
  'the cash closing expects the AED 400');
select is(pg_temp.card('cr'), '0 400', 'the joining fee earns points with the month: 400 points, no stamps');

-- The next month: no joining fee again, and no phone asked for a membership she already has.
select pg_temp.as_admin();
update customers set phone = null where id = current_setting('t.cr')::uuid;
select set_config('t.s2', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'customer_membership_id', current_setting('t.cmg'))),
  'payments', '[{"method":"cash","amount_minor":30000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
update customers set phone = '+971501220001' where id = current_setting('t.cr')::uuid;
select is((select total_minor || ' ' || (select count(*) from sale_lines where sale_id = s.id and kind = 'joining_fee')
           from sales s where id = current_setting('t.s2')::uuid), '30000 0',
  'the joining fee is charged once, with the first month only');

-- Visits a day (Unlimited, 1 a day).
select set_config('t.v1', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership_use', 'customer_membership_id', current_setting('t.cmg'),
    'service_id', current_setting('t.hc'), 'employee_id', current_setting('t.eb3'))))) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select commission_minor from sale_lines where sale_id = current_setting('t.v1')::uuid), 500::bigint,
  'a visit: Sami''s 10% on its value of AED 50');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.cr'), current_setting('t.cmg'),
  current_setting('t.hc')), '22023', 'daily_limit', 'a second visit the same day is refused');
select pg_temp.as_user('b1');
select return_session(jsonb_build_object('branch_id', current_setting('t.br'), 'reason', 'Wrong customer',
  'sale_line_id', (select id from sale_lines where sale_id = current_setting('t.v1')::uuid)));
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"},{"kind":"membership_use","customer_membership_id":"%s","service_id":"%s"}]}') $$,
  current_setting('t.cr'), current_setting('t.cmg'), current_setting('t.hc'), current_setting('t.cmg'), current_setting('t.hc')),
  '22023', 'daily_limit', 'two visits on one sale count as two');
select lives_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.cr'), current_setting('t.cmg'),
  current_setting('t.hc')), 'a visit returned by mistake does not count');
select pg_temp.as_user('b2');
select is((select x ->> 'visits_today' || ' ' || (x ->> 'daily_limit')
           from jsonb_array_elements(customer_benefits(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) -> 'memberships') x),
  '1 1', 'checkout knows today''s visits are used up');

-- Pausing (15 days a year on Gold).
select pg_temp.as_admin();
select set_config('t.due0', (select paid_until::text from customer_memberships where id = current_setting('t.cmg')::uuid), false);
select pg_temp.as_user('b2');
select throws_ok(format($$ select pause_membership('{"branch_id":"%s","customer_membership_id":"%s","days":10,
  "reason":"Travel"}') $$, current_setting('t.br'), current_setting('t.cmg')), '42501', 'not_allowed',
  'the front desk cannot pause a membership');
select pg_temp.as_user('b1');
select throws_ok(format($$ select pause_membership('{"branch_id":"%s","customer_membership_id":"%s","days":10}') $$,
  current_setting('t.br'), current_setting('t.cmg')), '22023', 'reason_required', 'a pause needs a reason');
select throws_ok(format($$ select pause_membership('{"branch_id":"%s","customer_membership_id":"%s","days":16,
  "reason":"Travel"}') $$, current_setting('t.br'), current_setting('t.cmg')), '22023', 'pause_too_long',
  'no more than the plan''s days a year');
select set_config('t.pause', pause_membership(jsonb_build_object('branch_id', current_setting('t.br'),
  'customer_membership_id', current_setting('t.cmg'), 'days', 10, 'reason', 'Travel'))::text, false);
select is((current_setting('t.pause')::jsonb ->> 'paused_until') || ' ' || (current_setting('t.pause')::jsonb ->> 'days_left'),
  (pg_temp.today() + 9)::text || ' 5', 'a manager pauses it for 10 days: paused until the 10th day, 5 days left this year');
select pg_temp.as_admin();
select is((select paid_until from customer_memberships where id = current_setting('t.cmg')::uuid),
  current_setting('t.due0')::date + 10, 'the next payment moves by the same 10 days');
select is(pg_temp.state(current_setting('t.cmg'), pg_temp.today()) || ' '
          || pg_temp.state(current_setting('t.cmg'), pg_temp.today() + 9) || ' '
          || pg_temp.state(current_setting('t.cmg'), pg_temp.today() + 10), 'held held active',
  'paused for its 10 days, running again after');
select is(pg_temp.state(current_setting('t.cmg'), current_setting('t.due0')::date + 13) || ' '
          || pg_temp.state(current_setting('t.cmg'), current_setting('t.due0')::date + 14), 'grace paused',
  'the grace days move with the due date');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.cr'), current_setting('t.cmg'),
  current_setting('t.hc')), '22023', 'membership_held', 'no visit while it is paused');
select pg_temp.as_user('b1');
select throws_ok(format($$ select pause_membership('{"branch_id":"%s","customer_membership_id":"%s","days":2,
  "reason":"Travel"}') $$, current_setting('t.br'), current_setting('t.cmg')), '22023', 'pause_not_allowed',
  'a paused membership is not paused again');
select is(pg_temp.audited('Paused Gold of Rania until ' || to_char(pg_temp.today() + 9, 'DD Mon YYYY') || ': Travel'), 1,
  'the pause is in the activity log');
select pg_temp.as_user('b2');
select is((select x ->> 'state' || ' ' || (x ->> 'held_until') from jsonb_array_elements(
             customer_member_status(current_setting('t.br')::uuid, array[current_setting('t.cr')::uuid, current_setting('t.cn')::uuid])) x),
  'held ' || (pg_temp.today() + 9)::text, 'her Member badge says Paused Until (choice 3); Nour has no badge');
select is((select x ->> 'pause_days_left' || ' ' || (x ->> 'held_until') from jsonb_array_elements(
             customer_balances(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) -> 'memberships') x),
  '5 ' || (pg_temp.today() + 9)::text, 'her page shows the pause and the days left this year');
select set_membership_notes(current_setting('t.br')::uuid, current_setting('t.cmg')::uuid, 'Prefers mornings');
select is((select x ->> 'notes' || '|' || jsonb_array_length(x -> 'periods') || ' ' || (x ->> 'sold_by') || ' '
                  || ((x -> 'periods' -> 0 ->> 'receipt_no') is not null)
           from jsonb_array_elements(customer_balances(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) -> 'memberships') x),
  'Prefers mornings|2 Owner true', 'notes, the months paid with their receipts, and who sold it (H 32)');

-- 4. The Member badge: Layla on Silver ------------------------------------------------------------------------------
select set_config('t.s3', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cl'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.silver'))),
  'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.cms', (select id::text from customer_memberships where customer_id = current_setting('t.cl')::uuid), false);
select pg_temp.as_user('b1');
select throws_ok(format($$ select pause_membership('{"branch_id":"%s","customer_membership_id":"%s","days":2,
  "reason":"Travel"}') $$, current_setting('t.br'), current_setting('t.cms')), '22023', 'pause_not_allowed',
  'a plan without pause days cannot be paused');
create function pg_temp.badge(p_starts int, p_ends int) returns text language plpgsql as $$
begin
  perform pg_temp.as_admin();
  update membership_periods set starts_on = pg_temp.today() + p_starts, ends_on = pg_temp.today() + p_ends
  where customer_membership_id = current_setting('t.cms')::uuid;
  update customer_memberships set paid_until = pg_temp.today() + p_ends where id = current_setting('t.cms')::uuid;
  perform pg_temp.as_user('b2');
  return customer_member_status(current_setting('t.br')::uuid, array[current_setting('t.cl')::uuid]) -> 0 ->> 'state';
end $$;
select is(pg_temp.badge(0, 31), 'active', 'green: Active');
select is(pg_temp.badge(0, 3), 'due_soon', 'amber: Due Soon, the next payment within 7 days');
select is(pg_temp.badge(-30, -1), 'grace', 'orange: Grace, unpaid within the grace days');
select is(pg_temp.badge(-40, -10), 'paused', 'red: Paused, unpaid after the grace days');
select pg_temp.badge(0, 31);

-- 5. The card -----------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select set_config('t.g1', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'gift_card', 'unit_price_minor', 5000)),
  'payments', '[{"method":"cash","amount_minor":5000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_user('b2');
select set_config('t.tok', customer_card(current_setting('t.br')::uuid, current_setting('t.cr')::uuid), false);
select is(length(current_setting('t.tok')), 24, 'a private link with a long random code');
select is(customer_card(current_setting('t.br')::uuid, current_setting('t.cr')::uuid), current_setting('t.tok'),
  'the same link each time it is sent');
select set_config('t.tokn', customer_card(current_setting('t.br')::uuid, current_setting('t.cn')::uuid), false);
select pg_temp.as_anon();
select is((select (c ->> 'kind') || ' ' || (c #>> '{customer,name}') || ' ' || (c #>> '{customer,number}') || ' '
                  || (c #>> '{membership,name}') || ' ' || (c #>> '{membership,state}') || ' ' || (c #>> '{salon,name}')
           from public_card(current_setting('t.tok')) c), 'membership Rania 1 Gold held Members Salon',
  'anyone with the link sees her card, always up to date: salon, name, number, membership and its state');
select is((select (c #>> '{membership,terms}') || '|' || (c #>> '{membership,held_until}') || ' ' || (c #>> '{points,have}')
                  || ' ' || (c #>> '{stamps,have}') || '/' || (c #>> '{stamps,needed}') || ' ' || (c ->> 'gift_card_minor')
           from public_card(current_setting('t.tok')) c),
  'One visit a day. Not shared.|' || (pg_temp.today() + 9)::text || ' 700 0/3 5000',
  'with the terms, the pause, points, stamps and her gift card balance');
select is(public_card(current_setting('t.tokn')) ->> 'kind', 'loyalty', 'a customer with no membership has a Loyalty Card');
select is(public_card('AAAAAAAAAAAAAAAAAAAAAAAA'), null, 'an unknown link shows nothing');
select is(public_card('short'), null, 'nor a malformed one');
select throws_ok(format($$ select card_customer('%s') $$, current_setting('t.tok')), '42501', null,
  'signed out, the QR only opens the card');
select pg_temp.as_user('a0');
select is(card_customer(current_setting('t.tok'))::text, current_setting('t.cr'), 'the salon''s staff who scan it get her profile');
select pg_temp.as_user('c0');
select is(card_customer(current_setting('t.tok')), null, 'someone from another salon gets only the card');
select pg_temp.as_user('b3');
select throws_ok(format($$ select customer_card('%s', '%s') $$, current_setting('t.br'), current_setting('t.cr')),
  '42501', 'not_allowed', 'a stylist does not send card links');
select pg_temp.as_user('b2');
select set_config('t.tok2', customer_card(current_setting('t.br')::uuid, current_setting('t.cr')::uuid, true), false);
select pg_temp.as_anon();
select is((public_card(current_setting('t.tok')) ->> 'gone') || ' ' || (public_card(current_setting('t.tok2')) #>> '{customer,name}'),
  'true Rania', 'New Card Link: the old link stops working, the new one works');
select is(pg_temp.audited('Made a new card link for Rania (C-0001)'), 1, 'a new card link is in the activity log');

-- 6. Selling again and counts -------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select set_config('t.five', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Five Cuts',
  'price_minor', 20000, 'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 5))))::text,
  false);
select throws_ok(format($$ select pg_temp.sale('a0', '{"customer_id":"%s","lines":[{"kind":"package","package_id":"%s"}],
  "payments":[{"method":"cash","amount_minor":20000}]}') $$, current_setting('t.cs'), current_setting('t.five')),
  '22023', 'phone_required', 'a package needs the customer''s phone too');
select pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.five'))),
  'payments', '[{"method":"cash","amount_minor":20000}]'::jsonb));
select pg_temp.as_user('a0');
select is(delete_package(current_setting('t.five')::uuid) ->> 'removed', 'false', 'a package sold stops selling');
select pg_temp.as_user('b2');
select throws_ok(format($$ select sell_again_package('%s') $$, current_setting('t.five')), '42501', 'not_allowed',
  'the front desk cannot sell it again');
select pg_temp.as_user('a0');
select sell_again_package(current_setting('t.five')::uuid);
select is((select status from packages where id = current_setting('t.five')::uuid), 'active', 'Sell Again: on sale again');
select is(pg_temp.audited('Started selling package Five Cuts again'), 1, 'in the activity log');
select throws_ok(format($$ select sell_again_package('%s') $$, current_setting('t.five')), 'P0002', 'not_found',
  'only a stopped package can be sold again');
select is(delete_membership(current_setting('t.silver')::uuid) ->> 'removed', 'false', 'a membership sold stops selling');
select sell_again_membership(current_setting('t.silver')::uuid);
select is((select status from memberships where id = current_setting('t.silver')::uuid) || ' '
          || pg_temp.audited('Started selling membership Silver again'), 'active 1', 'and is sold again');
select is((select (c #>> array['packages', current_setting('t.five'), 'active']) || ' '
                  || (c #>> array['packages', current_setting('t.five'), 'sold']) || ' '
                  || (c #>> array['memberships', current_setting('t.gold'), 'active']) || ' '
                  || (c #>> array['memberships', current_setting('t.silver'), 'sold'])
           from prepaid_counts(current_setting('t.b')::uuid) c), '1 1 1 1', 'each card shows its active and sold counts');

-- 7. Points in the salon's own numbers ----------------------------------------------------------------------------
select pg_temp.loyalty(3, 200);
select is((select points_earn || '/' || points_earn_minor || ' ' || points_per_unit from loyalty_settings
           where business_id = current_setting('t.b')::uuid), '3/200 1.500', 'Earn 3 points for every AED 2, as typed');
select save_loyalty(jsonb_build_object('business_id', current_setting('t.b'), 'stamps_on', true, 'stamps_needed', 3,
  'stamp_reward', 'free_service', 'stamp_service_ids', jsonb_build_array(current_setting('t.hc')), 'points_on', true,
  'points_per_unit', 0.5, 'points_reward_points', 100, 'points_reward_minor', 1000, 'points_min', 100));
select is((select points_earn || '/' || points_earn_minor || ' ' || points_per_unit from loyalty_settings
           where business_id = current_setting('t.b')::uuid), '1/200 0.500', 'an older screen''s rate is kept as the same rule');
select throws_ok(format($$ select save_loyalty('{"business_id":"%s","points_on":true,"points_earn":0.8,
  "points_earn_minor":100}') $$, current_setting('t.b')), '22023', 'invalid_rule',
  '0.8 points is refused, never changed into 8');
select throws_ok(format($$ select save_loyalty('{"business_id":"%s","points_on":true,"points_earn":0,
  "points_earn_minor":100}') $$, current_setting('t.b')), '22023', 'invalid_rule', 'at least 1 point');
select throws_ok(format($$ select save_loyalty('{"business_id":"%s","points_on":true,"points_earn":1001,
  "points_earn_minor":100}') $$, current_setting('t.b')), '22023', 'invalid_rule', 'at most 1,000 points for each AED 1');
select pg_temp.loyalty(3, 200);
select set_config('t.sn', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cn'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', 'Styling', 'unit_price_minor', 5500)),
  'payments', '[{"method":"card","amount_minor":5500}]'::jsonb)) ->> 'sale_id', false);
select is(pg_temp.card('cn'), '0 82', 'AED 55 at 3 points for every AED 2: 82 points (82.5 rounded down)');
select pg_temp.loyalty(1, 100);

-- 8. Give Back Points Used (choice 9) -----------------------------------------------------------------------------
select set_config('t.gb1', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'), 'points_use', 100,
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))),
  'payments', '[{"method":"cash","amount_minor":4000}]'::jsonb)) ->> 'sale_id', false);
-- She has 900 points here: 700, and 200 for the Five Cuts package (AED 200).
select is(pg_temp.card('cr'), '1 840', 'a haircut with 100 points (AED 10 off): AED 40 paid, 40 points and a stamp earned');
select is(pg_temp.refund('a0', jsonb_build_object('sale_id', current_setting('t.gb1'), 'amount_minor', 2000,
  'give_back_points', true)) ->> 'points_given_back', '50', 'half the money refunded gives back half the points used');
select is(pg_temp.card('cr'), '0 870', 'the points earned on the refunded half come off, as before');
select throws_ok(format($$ select pg_temp.refund('a0', '{"sale_id":"%s","amount_minor":1000,"give_back_points":true}') $$,
  current_setting('t.gb1')), '22023', 'already_given_back', 'points are given back once per sale');
select pg_temp.refund('a0', jsonb_build_object('sale_id', current_setting('t.gb1'), 'amount_minor', 2000));
select is(pg_temp.card('cr'), '0 850', 'without the box ticked nothing is given back (it is off by default)');
select pg_temp.as_admin();
select is(pg_temp.audited('Gave back 50 points used on sale '
                          || (select receipt_no from sales where id = current_setting('t.gb1')::uuid) || ': Customer unhappy'),
  1, 'giving back is in the activity log');
select set_config('t.gb2', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'), 'points_use', 100,
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))),
  'payments', '[{"method":"cash","amount_minor":4000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_user('a0');
select is((select (x ->> 'give_back') || ' ' || (x ->> 'sale_points_used') from refund_loyalty_preview(jsonb_build_object(
  'branch_id', current_setting('t.br'), 'sale_id', current_setting('t.gb2'), 'amount_minor', 1300)) x), '32 100',
  'the refund screen shows what would be given back before it is approved');
select is(pg_temp.refund('a0', jsonb_build_object('sale_id', current_setting('t.gb2'), 'amount_minor', 1300,
  'give_back_points', true)) ->> 'points_given_back', '32', 'AED 13 of AED 40: 32 points (32.5 rounded down)');
select set_config('t.gb3', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'), 'points_use', 200,
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.bd'))),
  'payments', '[{"method":"cash","amount_minor":1000}]'::jsonb)) ->> 'sale_id', false);
select is(pg_temp.refund('a0', jsonb_build_object('sale_id', current_setting('t.gb3'), 'amount_minor', 1000,
  'give_back_points', true)) ->> 'points_given_back', '200', 'a whole refund gives all of them back');
select throws_ok(format($$ select pg_temp.refund('a0', '{"sale_id":"%s","amount_minor":1000,"give_back_points":true}') $$,
  current_setting('t.sn')), '22023', 'no_points_used', 'nothing to give back on a sale that used no points');

-- 9. Services -----------------------------------------------------------------------------------------------------
select pg_temp.as_user('b1');
select throws_ok(format($$ select delete_service('%s') $$, current_setting('t.tr')), '42501', 'not_allowed',
  'only the owner deletes services');
select pg_temp.as_user('a0');
select delete_service(current_setting('t.tr')::uuid);
select is((select count(*)::int from services where id = current_setting('t.tr')::uuid) + pg_temp.audited('Deleted service Trial 31'),
  1, 'a service never sold or booked is deleted, in the activity log');
select throws_ok(format($$ select delete_service('%s') $$, current_setting('t.hc')), '22023', 'service_in_use',
  'a service that was sold can only be archived');
select save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Colour Pack', 'price_minor', 30000,
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.co'), 'sessions', 4))));
select throws_ok(format($$ select delete_service('%s') $$, current_setting('t.co')), '22023', 'service_in_use',
  'nor one in a package, even never sold (choice 6)');
select set_config('t.hn', save_service(jsonb_build_object('business_id', current_setting('t.b'),
  'category_id', (select category_id from services where id = current_setting('t.hc')::uuid), 'name', 'Henna 31',
  'price_minor', 4000, 'duration_min', 30, 'recipe', jsonb_build_array(jsonb_build_object('item_name', 'Henna powder 31',
  'unit', 'g', 'qty', 10))))::text, false);
select throws_ok(format($$ select delete_service('%s') $$, current_setting('t.hn')), '22023', 'service_in_use',
  'nor one with a recipe');
select is((select services_checked_at is not null from businesses where id = current_setting('t.b')::uuid), true,
  'a service added: "Check Your Services" is done');
select save_service(jsonb_build_object('id', current_setting('t.bd'), 'business_id', current_setting('t.b'),
  'category_id', (select category_id from services where id = current_setting('t.bd')::uuid), 'name', 'Beard 31',
  'price_minor', 3000, 'duration_min', 30, 'earns_stamps', true));
select is((select count(*)::int from loyalty_services where service_id = current_setting('t.bd')::uuid), 1,
  'Earns Stamps on: the service is on the Loyalty page''s list');
select save_service(jsonb_build_object('id', current_setting('t.bd'), 'business_id', current_setting('t.b'),
  'category_id', (select category_id from services where id = current_setting('t.bd')::uuid), 'name', 'Beard 31',
  'price_minor', 3000, 'duration_min', 30, 'earns_stamps', false));
select is((select count(*)::int from loyalty_services where service_id = current_setting('t.bd')::uuid), 0,
  'Earns Stamps off: taken off the list');
select pg_temp.as_user('c0');
select mark_services_checked(current_setting('t.b2')::uuid);
select pg_temp.as_admin();
select is((select services_checked_at is not null from businesses where id = current_setting('t.b2')::uuid), true,
  'Got It on the starter-services note: done too');

-- 10. The receipt, and minimum months -----------------------------------------------------------------------------
select set_config('t.rt', (select receipt_token from sales where id = current_setting('t.s1')::uuid), false);
select pg_temp.as_anon();
select is((select (r #>> '{sale,customer_number}') || '|' || (select x ->> 'membership_terms'
             from jsonb_array_elements(r #> '{sale,sale_lines}') x where x ->> 'kind' = 'membership')
           from public_receipt(current_setting('t.rt')) r),
  '1|One visit a day. Not shared.', 'the receipt link shows her number and the membership''s terms');
select pg_temp.as_user('b1');
select throws_ok(format($$ select cancel_membership('{"branch_id":"%s","customer_membership_id":"%s",
  "reason":"Moving away"}') $$, current_setting('t.br'), current_setting('t.cmg')), '42501', 'min_months',
  'before the minimum months only the owner can cancel (choice 5)');
select pg_temp.as_user('a0');
select is(cancel_membership(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_membership_id',
  current_setting('t.cmg'), 'reason', 'Moving away')) ->> 'cancelled', 'true', 'the owner can, with a reason');
select is(pg_temp.audited('Cancelled membership Gold for Rania: Moving away'), 1, 'in the activity log');

select * from finish();
rollback;
