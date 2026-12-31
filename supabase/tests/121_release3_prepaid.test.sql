-- Release 3 (the owner, 17 Dec 2026; migrations 20261218000165–170): packages, memberships and loyalty, with the worked
-- figures of the review page. A UAE salon, VAT 5% included in prices; a haircut AED 50, a beard trim AED 30; stylist
-- Sami on 10% commission.
-- 1. Setting up: owner only, branches, edit, delete (gone if never sold, else stopped and hidden).
-- 2. A package sold: tax once at payment, its value into Prepaid by customers; a mixed package split by normal prices
--    with the rounding on the last part; sessions used: value into income, commission to whoever did it; sharing;
--    refund of unused sessions at their share; expiry into income, and extending.
-- 3. Memberships: a month paid, visits, due date, grace, paused, paid again, % off on its own line, cancel.
-- 4. Loyalty: stamps and points earned on money paid, the reward and points as discounts on the line, hand changes
--    with a PIN or a reason.
-- 5. Sales once (a gift card spent is not new sales), services done in the Staff report (typed lines with a stylist),
--    the VAT report, merging customers, the private link's balances.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(131);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001210' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'prepaid-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001210' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Prepaid Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"on","trn":"100000000000003"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_my_pin(current_setting('t.b')::uuid, '2580');

select pg_temp.as_admin();
update branches set tax_inclusive = true where business_id = current_setting('t.b')::uuid;
with b as (insert into branches (business_id, name, mode, created_at)
           values (current_setting('t.b')::uuid, 'Branch B', 'gents', clock_timestamp()) returning id)
select set_config('t.brb', id::text, false) from b;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001210' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'onetwentyone') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
  perform set_config('t.m' || p_user, v::text, false);
  insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
  values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, v, p_name,
          case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end,
          case when p_role = 'staff' then 1000 else 0 end)
  returning id into v;
  perform set_config('t.e' || p_user, v::text, false);
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sami'), pg_temp.member('b4', 'staff', 'Rami');
create function pg_temp.service(p_key text, p_name text, p_price bigint) returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
  values (current_setting('t.b')::uuid,
          (select id from service_categories where business_id = current_setting('t.b')::uuid order by id limit 1),
          p_name, p_price, 30, 'hair_service') returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.service('hc', 'Haircut R3', 5000), pg_temp.service('bd', 'Beard R3', 3000);
create function pg_temp.customer(p_key text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  -- Each with a phone: a package or a new membership is sold only to a customer with one (Release 3.1, H 28).
  insert into customers (business_id, name, phone)
  values (current_setting('t.b')::uuid, p_name,
          '+971 50 ' || (1210000 + (select count(*) from customers where business_id = current_setting('t.b')::uuid))::text)
  returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.customer('cr', 'Rania'), pg_temp.customer('co', 'Omar'), pg_temp.customer('cl', 'Layla'),
       pg_temp.customer('cd', 'Rania Again');
select pg_temp.as_user('b1'); select set_my_pin(current_setting('t.b')::uuid, '1357');
select pg_temp.as_admin();

-- Helpers: a sale at branch A by someone; ids by name; balances as the books and the card have them.
create function pg_temp.sale(p_user text, p jsonb) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return create_sale(jsonb_build_object('branch_id', current_setting('t.br'), 'payments', '[]'::jsonb) || p);
end $$;
create function pg_temp.today() returns date language sql as $$ select branch_today(current_setting('t.br')::uuid) $$;
create function pg_temp.month() returns text language sql as $$ select to_char(pg_temp.today(), 'YYYY-MM') $$;
create function pg_temp.prepaid() returns bigint language sql security definer as $$
  select coalesce(sum(l.credit_minor - l.debit_minor), 0)::bigint
  from journal_lines l join accounts a on a.id = l.account_id
  where a.business_id = current_setting('t.b')::uuid and a.system_key = 'prepaid_customers'
$$;
create function pg_temp.card(p_customer text) returns text language sql security definer as $$
  select stamps || ' ' || points from loyalty_balance(current_setting('t.' || p_customer)::uuid, pg_temp.today())
$$;
create function pg_temp.audited(p_summary text) returns int language sql security definer as $$
  select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid and summary = p_summary
$$;
create function pg_temp.home(p_key text) returns numeric language plpgsql as $$
begin
  perform pg_temp.as_user('a0');
  return (dashboard_today(current_setting('t.br')::uuid) -> 'sales' ->> p_key)::numeric;
end $$;
create function pg_temp.staff_services(p_employee text) returns numeric language plpgsql as $$
begin
  perform pg_temp.as_user('a0');
  return (select services from report_staff(current_setting('t.br')::uuid, pg_temp.month())
          where employee_id = current_setting('t.' || p_employee)::uuid);
end $$;

-- 1. Setting up ---------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
select set_config('t.pa', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Haircut 10',
  'price_minor', 40000, 'valid_months', 3, 'shareable', true, 'all_branches', true,
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 10))))::text, false);
select is(pg_temp.audited('Created package Haircut 10'), 1, 'the owner creates a package; it is in the activity log');
select pg_temp.as_user('b2');
select throws_ok(format($$ select save_package('{"business_id":"%s","name":"Front Desk Pack","price_minor":1000,
  "items":[{"service_id":"%s","sessions":2}]}') $$, current_setting('t.b'), current_setting('t.hc')),
  '42501', 'not_allowed', 'the front desk cannot set packages up');
select pg_temp.as_user('a0');
select throws_ok(format($$ select save_package('{"business_id":"%s","name":"No Branch","price_minor":1000,
  "all_branches":false,"branch_ids":[],"items":[{"service_id":"%s","sessions":2}]}') $$,
  current_setting('t.b'), current_setting('t.hc')), '22023', 'branches_required', 'All Branches, or at least one branch');
select save_package(jsonb_build_object('id', current_setting('t.pa'), 'business_id', current_setting('t.b'),
  'name', 'Haircut 10', 'price_minor', 40000, 'valid_months', 3, 'shareable', true, 'all_branches', true,
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 10))));
select is(pg_temp.audited('Edited package Haircut 10'), 1, 'an edit is in the activity log');
select set_config('t.ptrial', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Trial Pack',
  'price_minor', 9000, 'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 2))))::text,
  false);
select is(delete_package(current_setting('t.ptrial')::uuid) ->> 'removed', 'true', 'a package never sold is deleted completely');
select set_config('t.pb', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Cut And Beard',
  'price_minor', 30000, 'all_branches', true, 'items', jsonb_build_array(
    jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 5),
    jsonb_build_object('service_id', current_setting('t.bd'), 'sessions', 5))))::text, false);
select set_config('t.pbranch', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Branch B Only',
  'price_minor', 9000, 'all_branches', false, 'branch_ids', jsonb_build_array(current_setting('t.brb')),
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 2))))::text, false);
select set_config('t.m1', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Four Cuts',
  'monthly_price_minor', 15000, 'benefit', 'visits', 'visits_per_month', 4,
  'service_ids', jsonb_build_array(current_setting('t.hc'))))::text, false);
select set_config('t.m3', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Twenty Off',
  'monthly_price_minor', 10000, 'benefit', 'percent_off', 'percent_bps', 2000, 'all_services', true))::text, false);
select is(pg_temp.audited('Created membership Four Cuts') + pg_temp.audited('Created membership Twenty Off'), 2,
  'memberships created, in the activity log');
select throws_ok(format($$ select save_membership('{"business_id":"%s","name":"Zero Visits","monthly_price_minor":1000,
  "benefit":"visits","visits_per_month":0,"service_ids":["%s"]}') $$, current_setting('t.b'), current_setting('t.hc')),
  '22023', 'invalid_benefit', 'a visits membership needs its number of visits');
select save_loyalty(jsonb_build_object('business_id', current_setting('t.b'), 'stamps_on', true, 'stamps_needed', 3,
  'stamp_reward', 'free_service', 'stamp_service_ids', jsonb_build_array(current_setting('t.hc')),
  'points_on', true, 'points_per_unit', 1, 'points_reward_points', 100, 'points_reward_minor', 1000, 'points_min', 100,
  'all_branches', true));
select is(pg_temp.audited('Edited loyalty settings'), 1, 'loyalty settings saved, in the activity log');

-- 2. Packages -----------------------------------------------------------------------------------------------------
select throws_ok(format($$ select pg_temp.sale('a0', '{"lines":[{"kind":"package","package_id":"%s"}],
  "payments":[{"method":"cash","amount_minor":40000}]}') $$, current_setting('t.pa')),
  '22023', 'customer_required', 'a package is sold to a customer');
select set_config('t.s1', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.pa'))),
  'payments', '[{"method":"cash","amount_minor":40000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select total_minor || ' ' || vat_minor from sales where id = current_setting('t.s1')::uuid), '40000 1905',
  'AED 400 paid; the VAT (AED 19.05) is charged once, at payment');
select is((select paid_minor || ' ' || tax_minor || ' ' || value_minor || ' ' || (valid_until = package_valid_until(starts_on, 3))
           from customer_packages where sale_id = current_setting('t.s1')::uuid), '40000 1905 38095 true',
  'Rania holds it: AED 380.95 of sessions, valid for 3 months');
select is(pg_temp.prepaid(), 38095::bigint, 'its value is in Prepaid by customers, not income');
select is(pg_temp.card('cr'), '0 400', 'a package paid for earns points on the AED 400 paid, and no stamps (the owner, 17 Dec)');
select set_config('t.ia', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id
                           where k.sale_id = current_setting('t.s1')::uuid), false);
select set_config('t.ka', (select id::text from customer_packages where sale_id = current_setting('t.s1')::uuid), false);
select throws_ok(format($$ select pg_temp.sale('a0', '{"customer_id":"%s","lines":[{"kind":"package","package_id":"%s"}],
  "payments":[{"method":"cash","amount_minor":9000}]}') $$, current_setting('t.cr'), current_setting('t.pbranch')),
  '22023', 'package_unavailable', 'a package for branch B only is not sold at branch A');

-- A session used, by the front desk, done by Sami.
select set_config('t.s2r', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', current_setting('t.ia'),
                                                'employee_id', current_setting('t.eb3')))))::text, false);
select is((current_setting('t.s2r')::jsonb ->> 'total_minor') || ' ' || (current_setting('t.s2r')::jsonb #>> '{benefits,packages,0,left}'),
  '0 9', 'a visit paid only with a session: a 0 receipt, "9 left"');
select pg_temp.as_admin();
select is((select value_minor || ' ' || commission_minor || ' ' || net_minor from sale_lines
           where sale_id = (current_setting('t.s2r')::jsonb ->> 'sale_id')::uuid),
  '3809 381 0', 'the session is worth AED 38.09 (380.95 ÷ 10); Sami''s 10% on it');
select is(pg_temp.prepaid(), 34286::bigint, 'the session''s value moved out of Prepaid by customers, into income');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"package_use",
  "customer_package_item_id":"%s"}]}') $$, current_setting('t.cl'), current_setting('t.ia')),
  '22023', 'package_unavailable', 'only Rania may use it, until she shares it');
-- Who can use it (the owner, 17 Dec): the owner or a manager with a reason, the front desk with a manager's or the owner's PIN.
select pg_temp.as_user('b2');
select throws_ok(format($$ select set_package_users('{"branch_id":"%s","customer_package_id":"%s","customer_ids":["%s"],
  "reason":"Her sister"}') $$, current_setting('t.br'), current_setting('t.ka'), current_setting('t.cl')),
  '42501', 'approval_needed', 'who can use a package: the front desk needs a manager''s or the owner''s PIN');
select set_config('t.ap0', approve_with_pin(current_setting('t.br')::uuid, current_setting('t.mb1')::uuid, '1357',
  'package_users') ->> 'approval_id', false);
select lives_ok(format($$ select set_package_users('{"branch_id":"%s","customer_package_id":"%s","customer_ids":["%s"],
  "reason":"Her sister","approval_id":"%s"}') $$, current_setting('t.br'), current_setting('t.ka'), current_setting('t.cl'),
  current_setting('t.ap0')), 'with Mona''s PIN, Rania''s sister Layla may use it');
select pg_temp.as_user('b1');
select throws_ok(format($$ select set_package_users('{"branch_id":"%s","customer_package_id":"%s","customer_ids":["%s"]}') $$,
  current_setting('t.br'), current_setting('t.ka'), current_setting('t.cl')),
  '22023', 'reason_required', 'a manager gives a reason');
select pg_temp.as_admin();
select is(pg_temp.audited('Changed who can use package Haircut 10 of Rania: Her sister') || ' '
          || (select count(*) from approvals where business_id = current_setting('t.b')::uuid and action = 'package_users'),
  '1 1', 'the change is in the activity log and in Approvals');
select set_config('t.s3r', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cl'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', current_setting('t.ia'),
                                                'employee_id', current_setting('t.eb3')))))::text, false);
select is((current_setting('t.s3r')::jsonb #>> '{benefits,packages,0,holder_name}') || ' ' ||
          (current_setting('t.s3r')::jsonb #>> '{benefits,packages,0,left}'), 'Rania 8',
  'shared with Layla: her receipt says whose package it is, 8 left');
select pg_temp.as_user('a0');
select throws_ok(format($$ select refund_sale('{"sale_id":"%s","amount_minor":1000,"method":"cash","reason":"Changed mind"}') $$,
  current_setting('t.s1')), '22023', 'prepaid_refund_whole', 'a package sale is not refunded in part');
select throws_ok(format($$ select refund_sale('{"sale_id":"%s","amount_minor":40000,"method":"cash","reason":"Changed mind"}') $$,
  current_setting('t.s1')), '22023', 'package_used', 'nor whole once a session is used');
select pg_temp.as_user('b2');
select throws_ok(format($$ select refund_package('{"branch_id":"%s","customer_package_id":"%s","method":"cash","reason":"Moving away"}') $$,
  current_setting('t.br'), current_setting('t.ka')),
  '42501', 'approval_needed', 'unused sessions are refunded as a sale is: the front desk needs a manager''s or the owner''s PIN');
select pg_temp.as_user('a0');
select set_config('t.rp', refund_package(jsonb_build_object('branch_id', current_setting('t.br'),
  'customer_package_id', current_setting('t.ka'),
  'method', 'cash', 'reason', 'Moving away'))::text, false);
select is((current_setting('t.rp')::jsonb ->> 'amount_minor') || ' ' || (current_setting('t.rp')::jsonb ->> 'sessions'), '32000 8',
  'the owner refunds the 8 unused sessions at exactly 8/10 of the price: AED 320.00 (AED 304.76 and VAT AED 15.24)');
select pg_temp.as_admin();
select is(pg_temp.prepaid(), 0::bigint, 'Prepaid by customers is back to nothing');
select is((select k.status || ' ' || s.refunded_minor from customer_packages k join sales s on s.id = k.sale_id
           where k.sale_id = current_setting('t.s1')::uuid), 'refunded 32000', 'the package ended; the sale shows the refund');
select is(commission_for(current_setting('t.eb3')::uuid, pg_temp.month()), 762::bigint,
  'Sami keeps his commission on the two sessions done');
select is(pg_temp.audited('Refunded 8 unused sessions of package Haircut 10 for Rania · AED 320.00'), 1,
  'the refund is in the activity log');
select is(pg_temp.card('cr') || ' '
          || (select count(*) from audit_log where business_id = current_setting('t.b')::uuid
                and summary like 'Took back 320 points from Rania with refund %'),
  '0 80 1', 'what the refunded 8/10 earned comes back off (320 of the 400 points), in the activity log');
-- Rania comes back with her family: 8 haircuts, AED 80 off. 8 stamps, 320 points.
select pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', (select jsonb_agg(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))) from generate_series(1, 8)),
  'discount_minor', 8000, 'payments', '[{"method":"cash","amount_minor":32000}]'::jsonb));
select pg_temp.as_admin();
select is(pg_temp.card('cr'), '8 400', '8 haircuts paid AED 320: 8 stamps, 320 points');

-- A mixed package: AED 300 over 5 haircuts (AED 250 at normal prices) and 5 beard trims (AED 150).
select set_config('t.s4', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.pb'))),
  'payments', '[{"method":"cash","amount_minor":30000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select string_agg(i.name || ':' || (i.value_minor + i.tax_minor), ' ' order by i.name)
           from customer_package_items i join customer_packages k on k.id = i.customer_package_id
           where k.sale_id = current_setting('t.s4')::uuid), 'Beard R3:11250 Haircut R3:18750',
  'split by normal prices, adding up exactly to AED 300 (the rounding on the last part)');
select is((select valid_until from customer_packages where sale_id = current_setting('t.s4')::uuid), null::date, 'no expiry');

-- Expiry: what is left moves to income; the owner can extend (the sessions come back).
select set_config('t.s5', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.pa'))),
  'payments', '[{"method":"cash","amount_minor":40000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.k5', (select id::text from customer_packages where sale_id = current_setting('t.s5')::uuid), false);
update customer_packages set valid_until = pg_temp.today() - 1 where id = current_setting('t.k5')::uuid;
select expire_customer_packages();
select is((select k.status || ' ' || i.expired from customer_packages k join customer_package_items i on i.customer_package_id = k.id
           where k.id = current_setting('t.k5')::uuid), 'expired 10', 'a package past its date ends; its sessions expire');
select is((select sum(l.debit_minor)::bigint from journal_entries e join journal_lines l on l.entry_id = e.id
           join accounts a on a.id = l.account_id
           where e.source_type = 'package_expiry' and e.source_id = current_setting('t.k5')::uuid
             and a.system_key = 'prepaid_customers'), 38095::bigint, 'its value left Prepaid by customers, into income');
select pg_temp.as_user('a0');
select extend_package(jsonb_build_object('customer_package_id', current_setting('t.k5'), 'valid_until', pg_temp.today() + 30));
select pg_temp.as_admin();
select is((select k.status || ' ' || i.expired || ' ' || (k.valid_until = pg_temp.today() + 30)
           from customer_packages k join customer_package_items i on i.customer_package_id = k.id
           where k.id = current_setting('t.k5')::uuid), 'active 0 true', 'extended: running again, sessions back');
select is((select sum(l.credit_minor - l.debit_minor)::bigint from journal_entries e join journal_lines l on l.entry_id = e.id
           join accounts a on a.id = l.account_id
           where e.source_type = 'package_expiry' and e.source_id = current_setting('t.k5')::uuid
             and a.system_key = 'prepaid_customers'), 0::bigint, 'and its value back in Prepaid by customers');
select pg_temp.as_user('a0');
select throws_ok(format($$ select extend_package('{"customer_package_id":"%s","valid_until":"%s"}') $$,
  (select id from customer_packages where sale_id = current_setting('t.s4')::uuid), pg_temp.today() + 30),
  '22023', 'invalid_date', 'a package with no expiry has nothing to extend');

-- 3. Memberships --------------------------------------------------------------------------------------------------
select set_config('t.s6', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.m1'))),
  'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.cm1', (select id::text from customer_memberships where customer_id = current_setting('t.co')::uuid), false);
select is((select (x.paid_until = plan_end(pg_temp.today(), extract(day from pg_temp.today())::int, 1)) || ' ' || p.visits_allowed
                  || ' ' || p.value_minor
           from customer_memberships x join membership_periods p on p.customer_membership_id = x.id
           where x.id = current_setting('t.cm1')::uuid), 'true 4 14286',
  'a month paid: due again the same day next month, 4 visits, AED 142.86 after VAT');
select is((select sum(l.credit_minor)::bigint from journal_entries e join journal_lines l on l.entry_id = e.id
           join accounts a on a.id = l.account_id
           where e.source_type = 'sale' and e.source_id = current_setting('t.s6')::uuid and a.system_key = 'service_revenue'),
  14286::bigint, 'a membership payment is income when paid');
select set_config('t.s7r', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership_use', 'customer_membership_id', current_setting('t.cm1'),
    'service_id', current_setting('t.hc'), 'employee_id', current_setting('t.eb3')))))::text, false);
select pg_temp.as_admin();
select is((select value_minor || ' ' || commission_minor from sale_lines
           where sale_id = (current_setting('t.s7r')::jsonb ->> 'sale_id')::uuid), '3571 357',
  'a visit is worth the month ÷ 4 visits; Sami''s 10% on it');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.co'), current_setting('t.cm1'), current_setting('t.bd')),
  '22023', 'membership_not_covered', 'only the services it covers: "This membership doesn''t cover this service."');
select pg_temp.as_admin();
update membership_periods set starts_on = pg_temp.today() - 35, ends_on = pg_temp.today() - 5
where customer_membership_id = current_setting('t.cm1')::uuid;
update customer_memberships set paid_until = pg_temp.today() - 5 where id = current_setting('t.cm1')::uuid;
select is((select state from membership_state(current_setting('t.cm1')::uuid, pg_temp.today())), 'paused',
  'unpaid 5 days after its due date (grace 3 days): paused');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.co'), current_setting('t.cm1'), current_setting('t.hc')),
  '22023', 'membership_paused', 'a paused membership cannot be used');
select pg_temp.as_admin();
update membership_periods set ends_on = pg_temp.today() - 2 where customer_membership_id = current_setting('t.cm1')::uuid;
update customer_memberships set paid_until = pg_temp.today() - 2 where id = current_setting('t.cm1')::uuid;
select set_config('t.s8r', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership_use', 'customer_membership_id', current_setting('t.cm1'),
    'service_id', current_setting('t.hc'), 'employee_id', current_setting('t.eb3')))))::text, false);
select is((current_setting('t.s8r')::jsonb #>> '{benefits,memberships,0,visits_left}'), '2',
  'within the grace days the visits left can still be used');
select pg_temp.as_admin();
update membership_periods set starts_on = pg_temp.today() - 70, ends_on = pg_temp.today() - 40
where customer_membership_id = current_setting('t.cm1')::uuid;
update customer_memberships set paid_until = pg_temp.today() - 40 where id = current_setting('t.cm1')::uuid;
select pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'customer_membership_id', current_setting('t.cm1'))),
  'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb));
select pg_temp.as_admin();
select is((select (paid_until = plan_end(pg_temp.today(), extract(day from pg_temp.today())::int, 1)) || ' ' ||
                  (select state from membership_state(id, pg_temp.today()))
           from customer_memberships where id = current_setting('t.cm1')::uuid), 'true active',
  'paid again more than a month late: a new month from today');
-- % off: on its own line, never the discount PIN (the front desk sells it).
select set_config('t.s9', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cl'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.m3'))),
  'payments', '[{"method":"cash","amount_minor":10000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.cm3', (select id::text from customer_memberships where customer_id = current_setting('t.cl')::uuid), false);
select set_config('t.s10', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cl'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'),
                                                'membership_off', current_setting('t.cm3'))),
  'payments', '[{"method":"cash","amount_minor":4000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select s.total_minor || ' ' || l.discount_minor || ' ' || l.benefit from sales s join sale_lines l on l.sale_id = s.id
           where s.id = current_setting('t.s10')::uuid), '4000 1000 membership_off',
  '20% off a haircut: AED 40, named on the receipt, no discount PIN');
select pg_temp.as_user('b2');
select throws_ok(format($$ select cancel_membership('{"branch_id":"%s","customer_membership_id":"%s","reason":"Moving"}') $$,
  current_setting('t.br'), current_setting('t.cm3')), '42501', 'not_allowed', 'the front desk cannot cancel a membership');
select pg_temp.as_user('a0');
select is(cancel_membership(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_membership_id', current_setting('t.cm3'),
  'reason', 'Moving abroad', 'refund', true, 'method', 'cash')) ->> 'amount_minor', '10000',
  'the owner may refund the month: AED 100, VAT included');
select pg_temp.as_admin();
select is((select state from membership_state(current_setting('t.cm3')::uuid, pg_temp.today())), 'cancelled', 'refunded: it ends now');
select pg_temp.as_user('b1');
select lives_ok(format($$ select cancel_membership('{"branch_id":"%s","customer_membership_id":"%s","reason":"No longer needed"}') $$,
  current_setting('t.br'), current_setting('t.cm1')), 'a manager may cancel a membership when no money goes back');
select pg_temp.as_admin();
select is((select status || ' ' || (select state from membership_state(id, pg_temp.today())) from customer_memberships
           where id = current_setting('t.cm1')::uuid), 'cancelled active',
  'cancelled without a refund: the month paid runs to its end');

-- 4. Loyalty ------------------------------------------------------------------------------------------------------
select set_config('t.s11', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'),
                                                'employee_id', current_setting('t.eb3'))),
  'stamp_reward', jsonb_build_object('line', 1))) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select s.total_minor || ' ' || l.benefit || ' ' || l.commission_minor from sales s join sale_lines l on l.sale_id = s.id
           where s.id = current_setting('t.s11')::uuid), '0 stamp_reward 0',
  'Free haircut: the stamp card''s reward, no commission (Commission On Free Rewards: None)');
select is(pg_temp.card('cr'), '5 400', 'the reward used 3 stamps; a free haircut earns none');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"}],
  "stamp_reward":{"line":1}}') $$, current_setting('t.cr'), current_setting('t.bd')),
  '22023', 'reward_unavailable', 'the reward is only on a counted service');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"}],
  "points_use":150,"payments":[{"method":"cash","amount_minor":3500}]}') $$, current_setting('t.cr'), current_setting('t.hc')),
  '22023', 'points_unavailable', 'points in whole rewards (100 points = AED 10)');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"}],
  "points_use":50,"payments":[{"method":"cash","amount_minor":4500}]}') $$, current_setting('t.cr'), current_setting('t.hc')),
  '22023', 'points_unavailable', 'and from the minimum');
select set_config('t.s12', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cr'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'),
                                                'employee_id', current_setting('t.eb3'))),
  'points_use', 200, 'payments', '[{"method":"cash","amount_minor":3000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is((select total_minor from sales where id = current_setting('t.s12')::uuid) || ' ' || pg_temp.card('cr'), '3000 6 230',
  '200 points take AED 20 off; the haircut paid earns a stamp, and points on the AED 30 paid');
select pg_temp.as_user('b2');
select throws_ok(format($$ select adjust_loyalty('{"branch_id":"%s","customer_id":"%s","kind":"stamps","delta":2,
  "reason":"Card lost"}') $$, current_setting('t.br'), current_setting('t.cr')),
  '42501', 'approval_needed', 'the front desk needs a manager''s or the owner''s PIN');
select set_config('t.ap', approve_with_pin(current_setting('t.br')::uuid, current_setting('t.mb1')::uuid, '1357', 'loyalty', 2)
  ->> 'approval_id', false);
select is(adjust_loyalty(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_id', current_setting('t.cr'),
  'kind', 'stamps', 'delta', 2, 'reason', 'Card lost', 'approval_id', current_setting('t.ap'))) ->> 'stamps', '8',
  'with Mona''s PIN: 2 stamps added');
select pg_temp.as_admin();
select is(pg_temp.audited('Added 2 stamps for Rania: Card lost'), 1, 'in the activity log');
select pg_temp.as_user('b1');
select throws_ok(format($$ select adjust_loyalty('{"branch_id":"%s","customer_id":"%s","kind":"points","delta":-1000,
  "reason":"Wrong sale"}') $$, current_setting('t.br'), current_setting('t.cr')),
  '22023', 'not_enough', 'never more than she has');
select is(adjust_loyalty(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_id', current_setting('t.cr'),
  'kind', 'points', 'delta', -30, 'reason', 'Wrong sale')) ->> 'points', '200', 'a manager takes points away with a reason');
select pg_temp.as_admin();
select is((select count(*)::int from approvals where business_id = current_setting('t.b')::uuid and action = 'loyalty'), 2,
  'both hand changes are in Approvals');
select pg_temp.as_user('b2');
select is(customer_benefits(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) #>> '{loyalty,reward_ready}', 'true',
  'checkout says "Free Haircut Ready!"');

-- 5. Sales once, services done, VAT, merge, the private link -------------------------------------------------------
select set_config('t.before', pg_temp.home('total_minor')::text, false);
select set_config('t.gc', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', '[{"kind":"gift_card","name":"Gift card","unit_price_minor":10000}]'::jsonb,
  'payments', '[{"method":"cash","amount_minor":10000}]'::jsonb)) #>> '{gift_cards,0,code}', false);
select pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.co'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'),
                                                'employee_id', current_setting('t.eb4'))),
  'gift_card', jsonb_build_object('code', current_setting('t.gc'), 'amount_minor', 5000)));
select is(pg_temp.home('total_minor') - current_setting('t.before')::numeric, 10000::numeric,
  'Sales count the gift card once, when paid: spending it later is not new sales');
select pg_temp.as_admin();
select is((select sale_only_used(id) from sales where id = (current_setting('t.s2r')::jsonb ->> 'sale_id')::uuid)::text || ' ' ||
          (select sale_only_used(id) from sales where id = current_setting('t.s1')::uuid)::text, 'true false',
  'a visit paid only with sessions is a visit, not a sale');
select set_config('t.before', pg_temp.staff_services('eb3')::text, false);
select set_config('t.home_before', pg_temp.home('services')::text, false);
select pg_temp.sale('a0', jsonb_build_object('lines', jsonb_build_array(
    jsonb_build_object('kind', 'custom', 'name', 'Walk-in service', 'unit_price_minor', 3000, 'employee_id', current_setting('t.eb3')),
    jsonb_build_object('kind', 'custom', 'name', 'Shampoo', 'unit_price_minor', 1000)),
  'payments', '[{"method":"cash","amount_minor":4000}]'::jsonb));
select is(pg_temp.staff_services('eb3') - current_setting('t.before')::numeric, 1::numeric,
  'Staff report: a typed line with a stylist chosen counts as a service done');
select is(pg_temp.home('services') - current_setting('t.home_before')::numeric, 1::numeric,
  'a typed line with no stylist does not');
select is(pg_temp.staff_services('eb3'), 7::numeric,
  'Sami: 2 sessions, 2 membership visits, the free haircut, the points haircut and the walk-in');
select pg_temp.as_admin();
select set_config('t.vatbase', (select sum(l.net_minor - l.vat_minor)::text from sale_lines l join sales s on s.id = l.sale_id
   where s.branch_id = current_setting('t.br')::uuid and s.vat_minor > 0 and l.kind <> 'gift_card'
     and to_char(s.business_date, 'YYYY-MM') = pg_temp.month()), false);
select pg_temp.as_user('a0');
select is((select taxable_minor from report_vat(current_setting('t.br')::uuid, pg_temp.month()) where kind = 'sales'),
  current_setting('t.vatbase')::bigint,
  'VAT report: packages are taxed when sold, though their value waits in Prepaid by customers');
select set_config('t.s13', pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.cd'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.pb'))),
  'payments', '[{"method":"cash","amount_minor":30000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_user('a0');
select merge_customers(current_setting('t.br')::uuid, current_setting('t.cr')::uuid, current_setting('t.cd')::uuid);
select pg_temp.as_admin();
select is((select customer_id::text from customer_packages where sale_id = current_setting('t.s13')::uuid) || ' ' || pg_temp.card('cr'),
  current_setting('t.cr') || ' 8 500', 'merging moves the duplicate''s package and its 300 points to the one kept');
select is(public_balances(current_setting('t.cr')::uuid, current_setting('t.br')::uuid) #>> '{stamps,have}', '8',
  'the private booking link shows the stamp card');
select pg_temp.as_user('a0');
select is(delete_package(current_setting('t.pa')::uuid) ->> 'removed', 'false', 'a package customers hold stops selling instead');
select throws_ok(format($$ select pg_temp.sale('a0', '{"customer_id":"%s","lines":[{"kind":"package","package_id":"%s"}],
  "payments":[{"method":"cash","amount_minor":40000}]}') $$, current_setting('t.cr'), current_setting('t.pa')),
  '22023', 'package_unavailable', 'and is no longer sold');
select pg_temp.as_admin();
select is((select status from customer_packages where id = current_setting('t.k5')::uuid), 'active',
  'while Omar''s sessions keep working');

-- 7. Exact shares (the owner, 17 Dec) ----------------------------------------------------------------------------------
-- An AED 400 package of 10 haircuts, three ways. What the customer sees is an exact share of the price; the last
-- session, refund or expiry takes what remains, so the package's Prepaid by customers ends at exactly 0.00 and the VAT
-- kept and refunded adds up to the AED 19.05 charged.
select pg_temp.as_user('a0');
select set_config('t.px', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Exact 10',
  'price_minor', 40000, 'valid_months', 3,
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 10))))::text, false);
select pg_temp.as_admin();
select pg_temp.customer('x1', 'Exact One'), pg_temp.customer('x2', 'Exact Two'), pg_temp.customer('x3', 'Exact Three');
create function pg_temp.vat() returns bigint language sql security definer as $$
  select coalesce(sum(l.credit_minor - l.debit_minor), 0)::bigint
  from journal_lines l join accounts a on a.id = l.account_id
  where a.business_id = current_setting('t.b')::uuid and a.system_key = 'vat_payable'
$$;
-- Sells "Exact 10" to a customer and uses n sessions; returns the customer's package. Notes the books before it.
create function pg_temp.exact_case(p_customer text, p_use int) returns uuid language plpgsql as $$
declare
  v_sale uuid;
  v_item uuid;
  n int;
begin
  perform pg_temp.as_admin();
  perform set_config('t.p0', pg_temp.prepaid()::text, false);
  perform set_config('t.v0', pg_temp.vat()::text, false);
  v_sale := (pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.' || p_customer),
    'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.px'))),
    'payments', '[{"method":"cash","amount_minor":40000}]'::jsonb)) ->> 'sale_id')::uuid;
  perform pg_temp.as_admin();
  select i.id into v_item from customer_package_items i join customer_packages cp on cp.id = i.customer_package_id
  where cp.sale_id = v_sale;
  for n in 1..p_use loop
    perform pg_temp.sale('a0', jsonb_build_object('customer_id', current_setting('t.' || p_customer),
      'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', v_item))));
  end loop;
  perform pg_temp.as_admin();
  return (select id from customer_packages where sale_id = v_sale);
end $$;

-- All 10 used.
select set_config('t.x1k', pg_temp.exact_case('x1', 10)::text, false);
select is((select min(value_minor) || ' ' || max(value_minor) || ' ' || sum(value_minor) || ' '
                  || (select status from customer_packages where id = current_setting('t.x1k')::uuid)
           from sale_lines where customer_package_id = current_setting('t.x1k')::uuid and kind = 'package_use'),
  '3809 3810 38095 used_up', 'all 10 used: each session an exact share (AED 38.09 or 38.10), together AED 380.95');
select is(pg_temp.prepaid() - current_setting('t.p0')::bigint, 0::bigint, 'its Prepaid by customers ends at exactly 0.00');
select is(pg_temp.vat() - current_setting('t.v0')::bigint, 1905::bigint, 'and the VAT is the AED 19.05 charged');

-- 8 refunded after 2 used.
select set_config('t.x2k', pg_temp.exact_case('x2', 2)::text, false);
select pg_temp.as_user('a0');
select set_config('t.rx', refund_package(jsonb_build_object('branch_id', current_setting('t.br'),
  'customer_package_id', current_setting('t.x2k'), 'method', 'cash', 'reason', 'Moving away'))::text, false);
select pg_temp.as_admin();
select is(current_setting('t.rx')::jsonb ->> 'amount_minor', '32000', '8 refunded after 2 used: exactly AED 320.00');
select is(pg_temp.card('x2'), '0 80', 'and 80 of its 400 points are kept (a package earns no stamps)');
select is(pg_temp.prepaid() - current_setting('t.p0')::bigint, 0::bigint, 'its Prepaid by customers ends at exactly 0.00');
select is((pg_temp.vat() - current_setting('t.v0')::bigint) || ' + '
          || (select -sum((x ->> 'amount_minor')::bigint) from refunds r, jsonb_array_elements(r.tax_snapshot -> 'taxes') x
              where r.customer_package_id = current_setting('t.x2k')::uuid),
  '381 + 1524', 'VAT kept AED 3.81 + VAT refunded AED 15.24 = the AED 19.05 charged');

-- Expiry after 3 used.
select set_config('t.x3k', pg_temp.exact_case('x3', 3)::text, false);
update customer_packages set valid_until = pg_temp.today() - 1 where id = current_setting('t.x3k')::uuid;
select expire_customer_packages();
select is((select sum(l.debit_minor)::bigint from journal_entries e join journal_lines l on l.entry_id = e.id
           join accounts a on a.id = l.account_id
           where e.source_type = 'package_expiry' and e.source_id = current_setting('t.x3k')::uuid
             and a.system_key = 'prepaid_customers'), 26667::bigint,
  'ended after 3 used: what remains of its value (AED 266.67) moves to income');
select is(pg_temp.prepaid() - current_setting('t.p0')::bigint, 0::bigint, 'its Prepaid by customers ends at exactly 0.00');
select is(pg_temp.vat() - current_setting('t.v0')::bigint, 1905::bigint, 'and the VAT is the AED 19.05 charged');

-- 8. Return Session (the owner, 17 Dec) --------------------------------------------------------------------------------
-- A session used by mistake goes back on the package: owner or manager, with a reason, in the activity log. Its value
-- goes from income back to Prepaid by customers, its commission comes off this month, and it is no longer a service done.
select pg_temp.customer('x4', 'Exact Four');
select set_config('t.x4k', pg_temp.exact_case('x4', 9)::text, false);
select set_config('t.x4i', (select id::text from customer_package_items where customer_package_id = current_setting('t.x4k')::uuid),
  false);
select set_config('t.c0', commission_for(current_setting('t.eb3')::uuid, pg_temp.month())::text, false);
select set_config('t.sv0', pg_temp.staff_services('eb3')::text, false);
select set_config('t.s14', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.x4'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', current_setting('t.x4i'),
                                                'employee_id', current_setting('t.eb3'))))) ->> 'sale_id', false);
select pg_temp.as_admin();
select set_config('t.l14', (select id::text from sale_lines where sale_id = current_setting('t.s14')::uuid), false);
select is((select status from customer_packages where id = current_setting('t.x4k')::uuid) || ' '
          || (commission_for(current_setting('t.eb3')::uuid, pg_temp.month()) - current_setting('t.c0')::bigint),
  'used_up 381', 'the 10th session, by Sami: the package is used up; his 10% of AED 38.10');
select pg_temp.as_user('b2');
select throws_ok(format($$ select return_session('{"branch_id":"%s","sale_line_id":"%s","reason":"Wrong customer"}') $$,
  current_setting('t.br'), current_setting('t.l14')), '42501', 'not_allowed', 'the front desk cannot return a session');
select pg_temp.as_user('b1');
select throws_ok(format($$ select return_session('{"branch_id":"%s","sale_line_id":"%s","reason":""}') $$,
  current_setting('t.br'), current_setting('t.l14')), '22023', 'reason_required', 'a reason is needed');
select is(return_session(jsonb_build_object('branch_id', current_setting('t.br'), 'sale_line_id', current_setting('t.l14'),
  'reason', 'Wrong customer')) ->> 'value_minor', '3810', 'a manager returns it, with a reason: AED 38.10 back on the package');
select pg_temp.as_admin();
select is((select status from customer_packages where id = current_setting('t.x4k')::uuid) || ' '
          || (pg_temp.prepaid() - current_setting('t.p0')::bigint), 'active 3810',
  'the package is active again, its last session back in Prepaid by customers');
select is(commission_for(current_setting('t.eb3')::uuid, pg_temp.month()), current_setting('t.c0')::bigint,
  'Sami''s commission on it comes off this month');
select is(pg_temp.staff_services('eb3'), current_setting('t.sv0')::numeric, 'and it is no longer a service he did');
select pg_temp.as_admin();
select is(pg_temp.audited('Returned a session of package Exact 10 to Exact Four: Wrong customer'), 1, 'in the activity log');
select pg_temp.as_user('b1');
select throws_ok(format($$ select return_session('{"branch_id":"%s","sale_line_id":"%s","reason":"Wrong customer"}') $$,
  current_setting('t.br'), current_setting('t.l14')), '22023', 'already_returned', 'a session is returned once');
select pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.x4'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package_use', 'customer_package_item_id', current_setting('t.x4i')))));
select pg_temp.as_admin();
select is((select status from customer_packages where id = current_setting('t.x4k')::uuid) || ' '
          || (pg_temp.prepaid() - current_setting('t.p0')::bigint), 'used_up 0',
  'used again: the same AED 38.10, and the package''s Prepaid by customers ends at exactly 0.00');
-- A membership visit: back on its month, its commission off.
select set_config('t.l7', (select id::text from sale_lines where kind = 'membership_use'
                             and sale_id = (current_setting('t.s7r')::jsonb ->> 'sale_id')::uuid), false);
select set_config('t.vu', (select p.visits_used::text from membership_periods p join sale_lines l on l.membership_period_id = p.id
                             where l.id = current_setting('t.l7')::uuid), false);
select set_config('t.c1', commission_for(current_setting('t.eb3')::uuid, pg_temp.month())::text, false);
select pg_temp.as_user('a0');
select return_session(jsonb_build_object('branch_id', current_setting('t.br'), 'sale_line_id', current_setting('t.l7'),
  'reason', 'Visit not done'));
select pg_temp.as_admin();
select is((select (current_setting('t.vu')::int - p.visits_used) || ' '
                  || (current_setting('t.c1')::bigint - commission_for(current_setting('t.eb3')::uuid, pg_temp.month()))
           from membership_periods p join sale_lines l on l.membership_period_id = p.id where l.id = current_setting('t.l7')::uuid),
  '1 357', 'a membership visit returned: the visit back on its month, Sami''s AED 3.57 on it off this month');

-- 9. Stamps and points back with a refund (the owner, 17 Dec) ---------------------------------------------------------
-- What the refunded part earned comes back off; if she has used them, the balance goes to 0, never below, and the
-- activity log says so. Rewards already given stay given.
select pg_temp.customer('ly', 'Loyal Lina');
select set_config('t.s15', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.ly'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc')),
                             jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc')),
                             jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))),
  'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_admin();
select is(pg_temp.card('ly'), '3 150', 'three haircuts paid: 3 stamps, 150 points');
select pg_temp.as_user('a0');
select refund_sale(jsonb_build_object('sale_id', current_setting('t.s15'), 'amount_minor', 5000, 'method', 'cash',
  'reason', 'One not done'));
select pg_temp.as_admin();
select is(pg_temp.card('ly') || ' ' || (select count(*) from audit_log where business_id = current_setting('t.b')::uuid
            and (summary like 'Took back 1 stamps from Loyal Lina with refund %'
                 or summary like 'Took back 50 points from Loyal Lina with refund %')),
  '2 100 2', 'a third refunded: a third of what it earned comes back off (1 stamp, 50 points), in the activity log');
select pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.ly'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))),
  'points_use', 100, 'payments', '[{"method":"cash","amount_minor":4000}]'::jsonb));
select set_config('t.s16', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.ly'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc'))),
  'stamp_reward', jsonb_build_object('line', 1))) ->> 'sale_id', false);
select pg_temp.as_admin();
select is(pg_temp.card('ly'), '0 40', 'she used 100 points, then the free haircut (the points haircut earned a stamp and 40)');
-- Before approval, the refund screen says what was already used (the owner, 17 Dec): 2 stamps and 100 points are due
-- back, she has 0 and 40, so 2 stamps and 60 points (worth AED 6.00) were already used.
select pg_temp.as_user('a0');
select is((select (x ->> 'stamps_used') || ' ' || (x ->> 'points_used') || ' ' || (x ->> 'points_used_minor')
           from refund_loyalty_preview(jsonb_build_object('branch_id', current_setting('t.br'),
                  'sale_id', current_setting('t.s15'), 'amount_minor', 10000)) x),
  '2 60 600', 'the refund screen: 2 stamps and 60 points from this sale were already used, the points worth AED 6.00');
select refund_sale(jsonb_build_object('sale_id', current_setting('t.s15'), 'amount_minor', 10000, 'method', 'cash',
  'reason', 'Not happy'));
select pg_temp.as_admin();
select is(pg_temp.card('ly') || ' ' || (select count(*) from audit_log where business_id = current_setting('t.b')::uuid
            and summary in (select 'Took back 0 of 2 stamps from Loyal Lina with refund ' || credit_note_no
                                   || ': the rest were already used, balance now 0' from refunds
                            union all
                            select 'Took back 40 of 100 points from Loyal Lina with refund ' || credit_note_no
                                   || ': the rest were already used, balance now 0' from refunds)),
  '0 0 2', 'the rest refunded: 2 stamps and 100 points were due back, she had 0 and 40; the balance goes to 0, never below');
select is((select total_minor || ' ' || status from sales where id = current_setting('t.s16')::uuid), '0 completed',
  'the free haircut given stays given');
-- A haircut and a product; only the product's AED 10 refunded: the haircut keeps its stamp, points come off.
select set_config('t.s17', pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.ly'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc')),
                             jsonb_build_object('kind', 'custom', 'name', 'Hair wax', 'unit_price_minor', 1000)),
  'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb)) ->> 'sale_id', false);
select pg_temp.as_user('a0');
select refund_sale(jsonb_build_object('sale_id', current_setting('t.s17'), 'amount_minor', 1000, 'method', 'cash',
  'reason', 'Wax returned'));
select pg_temp.as_admin();
select is(pg_temp.card('ly'), '1 50', 'a small part refunded (the wax): the stamp stays, 10 of the 60 points come off');

-- Two services, one refunded (the owner, 17 Dec, for the review page). A haircut (AED 50, earns a stamp) and a beard
-- trim (AED 30, earns none) paid together: 1 stamp, 80 points. Refunded money comes off the service that earns no
-- stamp first; the stamp stays while the money kept still fully covers the haircut. Points: the share kept, rounded
-- down.
select pg_temp.as_admin();
select pg_temp.customer('p1', 'Partial Beard'), pg_temp.customer('p2', 'Partial Haircut'), pg_temp.customer('p3', 'Partial Colour');
create function pg_temp.two(p_customer text, p_second jsonb, p_paid bigint) returns text language plpgsql as $$
begin
  return pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.' || p_customer),
    'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc')), p_second),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_paid)))) ->> 'sale_id';
end $$;
create function pg_temp.refund(p_sale text, p_amount bigint) returns void language plpgsql as $$
begin
  perform pg_temp.as_user('a0');
  perform refund_sale(jsonb_build_object('sale_id', p_sale, 'amount_minor', p_amount, 'method', 'cash', 'reason', 'Not done'));
  perform pg_temp.as_admin();
end $$;
select set_config('t.x1', pg_temp.two('p1', jsonb_build_object('kind', 'service', 'service_id', current_setting('t.bd')), 8000), false);
select pg_temp.as_admin();
select is(pg_temp.card('p1'), '1 80', 'haircut and beard trim paid, AED 80: 1 stamp, 80 points');
select pg_temp.as_user('a0');
-- (Release 3.1 adds the Give Back Points Used fields, tested in 122.)
select is(refund_loyalty_preview(jsonb_build_object('branch_id', current_setting('t.br'), 'sale_id', current_setting('t.x1'),
  'amount_minor', 3000)) - array['sale_points_used', 'give_back', 'given_back_done', 'points_used_with_give_back'],
  '{"stamps_used": 0, "points_used": 0, "points_used_minor": 0}'::jsonb,
  'nothing already used: the refund screen says nothing');
select pg_temp.as_admin();
select pg_temp.refund(current_setting('t.x1'), 3000);
select is(pg_temp.card('p1'), '1 50', 'the beard trim refunded (AED 30 of 80): the stamp stays, 30 points come off');
select set_config('t.x2', pg_temp.two('p2', jsonb_build_object('kind', 'service', 'service_id', current_setting('t.bd')), 8000), false);
select pg_temp.as_admin();
select is(pg_temp.card('p2'), '1 80', 'the same sale for another customer: 1 stamp, 80 points');
select pg_temp.refund(current_setting('t.x2'), 5000);
select is(pg_temp.card('p2'), '0 30', 'the haircut refunded (AED 50 of 80): the AED 30 kept no longer covers it, the stamp and 50 points come off');
select set_config('t.x3', pg_temp.two('p3', jsonb_build_object('kind', 'custom', 'name', 'Hair colour', 'unit_price_minor', 6000), 11000), false);
select pg_temp.as_admin();
select is(pg_temp.card('p3'), '1 110', 'a haircut and a hair colour (AED 60, earns no stamp), AED 110: 1 stamp, 110 points');
select pg_temp.refund(current_setting('t.x3'), 6000);
select is(pg_temp.card('p3'), '1 50', 'the dearer colour refunded (AED 60 of 110): the AED 50 kept still covers the haircut, so the stamp stays; 60 points off');

-- Cash closing (the review page): a package paid in cash is that day's takings; a session used adds nothing; a month of
-- a membership paid in cash adds its price; unused sessions refunded in cash come out of the drawer.
create function pg_temp.drawer() returns bigint language sql security definer as $$
  select public.drawer_cash_on(current_setting('t.br')::uuid, pg_temp.today())
$$;
select pg_temp.as_admin();
select pg_temp.customer('cc', 'Cash Customer');
select pg_temp.as_user('a0');
select set_config('t.pc', save_package(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Cash Ten',
  'price_minor', 40000, 'valid_months', 3, 'shareable', false, 'all_branches', true,
  'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 10))))::text, false);
select pg_temp.as_admin();
select set_config('t.d0', pg_temp.drawer()::text, false);
select pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cc'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'package', 'package_id', current_setting('t.pc')),
                             jsonb_build_object('kind', 'package_use', 'package_line', 1, 'service_id', current_setting('t.hc'),
                                                'employee_id', current_setting('t.eb3'))),
  'payments', '[{"method":"cash","amount_minor":40000}]'::jsonb));
select pg_temp.as_admin();
select is(pg_temp.drawer() - current_setting('t.d0')::bigint, 40000::bigint,
  'cash closing: a package paid in cash puts AED 400 in the drawer that day; its first session, used on the same sale, adds nothing');
select pg_temp.sale('b2', jsonb_build_object('customer_id', current_setting('t.cc'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.m1'))),
  'payments', '[{"method":"cash","amount_minor":15000}]'::jsonb));
select pg_temp.as_admin();
select is(pg_temp.drawer() - current_setting('t.d0')::bigint, 55000::bigint, 'a month of a membership paid in cash adds its AED 150');
select set_config('t.kc', (select id::text from customer_packages where customer_id = current_setting('t.cc')::uuid), false);
select pg_temp.as_user('a0');
select refund_package(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_package_id', current_setting('t.kc'),
  'method', 'cash', 'reason', 'Moving away'));
select pg_temp.as_admin();
select is(pg_temp.drawer() - current_setting('t.d0')::bigint, 19000::bigint,
  'its 9 unused sessions refunded in cash: AED 360 out of the drawer (400 + 150 - 360 = 190)');

-- 10. Line discounts can't get around the discount PIN (the owner, 17 Dec) ----------------------------------------------
-- The server checks every reward, points and membership line itself: the customer really has that reward, those
-- points, or that membership, running, at this branch, for that service. The discount limit is measured on what is
-- left to pay after the lines' own discounts, and the stamp and points balance is locked while a sale spends it.
select pg_temp.as_admin();
select pg_temp.customer('fk', 'Fadi Fake');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"}],
  "stamp_reward":{"line":1}}') $$, current_setting('t.fk'), current_setting('t.hc')),
  '22023', 'reward_unavailable', 'a fake reward line: the customer has no stamps, so the free haircut is refused');
select throws_ok(format($$ select pg_temp.sale('b2', '{"lines":[{"kind":"service","service_id":"%s"}],
  "stamp_reward":{"line":1}}') $$, current_setting('t.hc')),
  '22023', 'reward_unavailable', 'nor without a customer');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"}],
  "points_use":100,"payments":[{"method":"cash","amount_minor":4000}]}') $$, current_setting('t.fk'), current_setting('t.hc')),
  '22023', 'points_unavailable', 'points the customer does not have are refused');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s",
  "membership_off":"%s"}],"payments":[{"method":"cash","amount_minor":4000}]}') $$,
  current_setting('t.fk'), current_setting('t.hc'), current_setting('t.cm3')),
  '22023', 'membership_unavailable', 'another customer''s membership % off is refused');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s",
  "membership_off":"%s"}],"payments":[{"method":"cash","amount_minor":4000}]}') $$,
  current_setting('t.co'), current_setting('t.hc'), current_setting('t.cm1')),
  '22023', 'membership_unavailable', 'a visits membership gives no % off');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.fk'), current_setting('t.cm1'), current_setting('t.hc')),
  '22023', 'membership_unavailable', 'nor a visit on another customer''s membership');
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"membership_use",
  "customer_membership_id":"%s","service_id":"%s"}]}') $$, current_setting('t.fk'), gen_random_uuid(), current_setting('t.hc')),
  '22023', 'membership_unavailable', 'nor a made-up membership');
-- A real reward, and the bill's own discount on top: the limit (10%) is on the AED 30 left to pay, not the AED 80.
select pg_temp.as_user('a0');
select adjust_loyalty(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_id', current_setting('t.fk'),
  'kind', 'stamps', 'delta', 3, 'reason', 'From the paper card'));
select throws_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"},
  {"kind":"service","service_id":"%s"}],"stamp_reward":{"line":1},"discount_minor":750,
  "payments":[{"method":"cash","amount_minor":2250}]}') $$, current_setting('t.fk'), current_setting('t.hc'), current_setting('t.bd')),
  '42501', 'approval_needed',
  'a free haircut and AED 7.50 off the beard trim: 25% of what is paid, so the front desk needs a PIN (not 9.4% of AED 80)');
select lives_ok(format($$ select pg_temp.sale('b2', '{"customer_id":"%s","lines":[{"kind":"service","service_id":"%s"},
  {"kind":"service","service_id":"%s"}],"stamp_reward":{"line":1},"discount_minor":300,
  "payments":[{"method":"cash","amount_minor":2700}]}') $$, current_setting('t.fk'), current_setting('t.hc'), current_setting('t.bd')),
  'AED 3 off (10% of the AED 30 paid) needs no PIN');
select pg_temp.as_admin();
select is(pg_temp.card('fk'), '0 27', 'the reward used her 3 stamps; the AED 27 paid earned 27 points');
select ok(pg_get_functiondef('public.loyalty_balance(uuid,date,boolean)'::regprocedure) ~ 'for update',
  'spending stamps or points locks the customer first: two sales at once can''t spend the same reward');

-- Return Visit after the membership ended (the owner, 17 Dec): allowed, it only corrects a mistake.
select pg_temp.as_admin();
update membership_periods set starts_on = pg_temp.today() - 31, ends_on = pg_temp.today() - 1
where customer_membership_id = current_setting('t.cm1')::uuid
  and starts_on = (select max(starts_on) from membership_periods where customer_membership_id = current_setting('t.cm1')::uuid);
update customer_memberships set paid_until = pg_temp.today() - 1 where id = current_setting('t.cm1')::uuid;
select set_config('t.l8', (select id::text from sale_lines where kind = 'membership_use'
                             and sale_id = (current_setting('t.s8r')::jsonb ->> 'sale_id')::uuid), false);
select set_config('t.vu8', (select p.visits_used::text from membership_periods p join sale_lines l on l.membership_period_id = p.id
                              where l.id = current_setting('t.l8')::uuid), false);
select is((select state from membership_state(current_setting('t.cm1')::uuid, pg_temp.today())), 'cancelled',
  'Omar''s membership has ended');
select pg_temp.as_user('b1');
select is(return_session(jsonb_build_object('branch_id', current_setting('t.br'), 'sale_line_id', current_setting('t.l8'),
  'reason', 'Visit not done')) ->> 'returned', 'true', 'a visit used by mistake can still be returned after the membership ended');
select pg_temp.as_admin();
select is((select (current_setting('t.vu8')::int - p.visits_used)::text from membership_periods p
           join sale_lines l on l.membership_period_id = p.id where l.id = current_setting('t.l8')::uuid), '1',
  'the visit goes back on its month');

-- The web layer reads a table whose key is two links as a second path between the two tables it links. Where those two
-- are already joined directly, "a salon with its branches" style reads stop working, so no such table may exist.
select is(
  (select string_agg(distinct j.t::regclass::text, ', ')
     from (select p.conrelid t, a.confrelid ta, b.confrelid tb
             from pg_constraint p
             join pg_constraint a on a.conrelid = p.conrelid and a.contype = 'f' and a.conkey <@ p.conkey
             join pg_constraint b on b.conrelid = p.conrelid and b.contype = 'f' and b.conkey <@ p.conkey
                                 and b.oid <> a.oid and b.confrelid <> a.confrelid
            where p.contype = 'p' and p.connamespace = 'public'::regnamespace
              -- Older and known: a login's branches, read by name (members also has a default branch).
              and p.conrelid <> 'public.member_branches'::regclass) j
    where exists (select 1 from pg_constraint d where d.contype = 'f'
                    and ((d.conrelid = j.ta and d.confrelid = j.tb) or (d.conrelid = j.tb and d.confrelid = j.ta)))),
  null, 'no link table makes a second path between two tables already joined directly');

select * from finish();
rollback;
