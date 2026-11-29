-- Platform console, still-open brief of 29 Nov (migration 134), Part 2.4: refunds and disputed card payments. A
-- platform owner records a refund, all or part, with a reason, never above what is left of the payment; the payment and
-- its invoice stay, the invoice lists the refund, and the totals count the payment less its refunds. A Creem refund is
-- recorded from its notice, once. A disputed card payment leaves the salon 7 more days, tells its owners in their
-- language and is in Changes; a new payment ends the grace. Made-up names; everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000108' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'refund-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'c1']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000108' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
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
-- Plan income in AED on the console's Overview, all time.
create function pg_temp.income() returns bigint language sql as $$
  select coalesce((select (x ->> 'total_minor')::bigint from jsonb_array_elements(admin_overview() -> 'plan_income') x
                   where x ->> 'currency' = 'AED'), 0)
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set billing_enabled = true where true;
select set_config('t.palm', pg_temp.new_salon('b1', 'Palm Salon')::text, false);
select set_config('t.cedar', pg_temp.new_salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.blue', pg_temp.new_salon('b3', 'Blue Comb')::text, false);
insert into members (business_id, user_id, role, display_name, active, default_branch_id)
select current_setting('t.palm')::uuid, pg_temp.u('c1'), 'cashier', 'Cashier', true,
       (select id from branches where business_id = current_setting('t.palm')::uuid);

-- A month paid by bank transfer at Palm Salon: AED 50.00.
select pg_temp.as_user('a0');
select set_config('t.income0', pg_temp.income()::text, false);
select admin_activate(current_setting('t.palm')::uuid, 1, 5000, 'Bank transfer ref 81', 'bank');
select pg_temp.as_admin();
select set_config('t.e1', (select id::text from plan_events where business_id = current_setting('t.palm')::uuid
                           and kind = 'activate' order by created_at desc limit 1), false);
select pg_temp.as_user('a0');
select is(pg_temp.income() - current_setting('t.income0')::bigint, 5000::bigint, 'the payment is in plan income');

-- 1. Only a platform owner records a refund, with a reason, never above what is left.
select pg_temp.as_user('b1');
select throws_ok(format($$ select admin_record_refund('%s', 1000, 'Asked for it back') $$, current_setting('t.e1')),
  '42501', null, 'the salon owner cannot record a refund');
select pg_temp.as_user('c1');
select throws_ok(format($$ select admin_record_refund('%s', 1000, 'Asked for it back') $$, current_setting('t.e1')),
  '42501', null, 'nor can a cashier');
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_record_refund('%s', 1000, ' x ') $$, current_setting('t.e1')),
  '22023', 'reason_required', 'a reason is needed');
select throws_ok(format($$ select admin_record_refund('%s', 5001, 'Asked for it back') $$, current_setting('t.e1')),
  '22023', 'invalid_amount', 'not more than was paid');
select throws_ok(format($$ select admin_record_refund('%s', 0, 'Asked for it back') $$, current_setting('t.e1')),
  '22023', 'invalid_amount', 'not nothing');
select throws_ok($$ select admin_record_refund('00000000-0000-0000-0000-000000000000', 100, 'Asked for it back') $$,
  'P0002', 'not_found', 'only a payment can be refunded');

-- 2. Part of it, then the rest; the totals follow.
select is(admin_record_refund(current_setting('t.e1')::uuid, 2000, 'Closed for two weeks in the month'),
  '{"left_minor": 3000, "refunded_minor": 2000}'::jsonb, 'AED 20.00 back: AED 30.00 left');
select is(pg_temp.income() - current_setting('t.income0')::bigint, 3000::bigint, 'plan income counts the payment less the refund');
select pg_temp.as_admin();
select is((select monthly_minor from salons_monthly('infinity') where business_id = current_setting('t.palm')::uuid),
  3000::bigint, 'monthly revenue too');
select pg_temp.as_user('a0');
select is((select revenue -> 0 ->> 'minor' from admin_salon_extras() where business_id = current_setting('t.palm')::uuid),
  '3000', 'and the salon''s revenue in the list');
select throws_ok(format($$ select admin_record_refund('%s', 3001, 'The rest') $$, current_setting('t.e1')),
  '22023', 'invalid_amount', 'not more than is left');
select is(admin_record_refund(current_setting('t.e1')::uuid, 3000, 'Salon closed for good') ->> 'left_minor', '0', 'the rest back');
select is((select row(amount_minor, refunded_minor, counted)::text from admin_payments() where id = current_setting('t.e1')::uuid),
  '(5000,5000,t)', 'the payment stays as it was, with what was refunded');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'payment:refund' and business_id = current_setting('t.palm')::uuid
           and actor = pg_temp.u('a0')), 2, 'both refunds are in Changes, by whom');
select is((select after ->> 'reason' from platform_audit where action = 'payment:refund' and business_id = current_setting('t.palm')::uuid
           order by created_at desc limit 1), 'Salon closed for good', 'with the reason');
select is((select (subscriptions.paid_until is not null)::text from subscriptions where business_id = current_setting('t.palm')::uuid),
  'true', 'a refund does not change the paid time');

-- 3. The owner's invoice lists the refunds.
select pg_temp.as_user('b1');
select is((select (i ->> 'refunded_minor') || ' · ' || jsonb_array_length(i -> 'refunds') || ' · ' || (i -> 'refunds' -> 0 ->> 'reason')
           from jsonb_array_elements(my_invoices(current_setting('t.palm')::uuid)) i),
  '5000 · 2 · Closed for two weeks in the month', 'the invoice lists both refunds, first one first');

-- 4. Creem refunds: recorded once per refund, never above what is left.
select pg_temp.as_admin();
insert into card_payments (id, business_id, mode, months, amount_minor, currency)
values ('10800000-0000-0000-0000-0000000000c1', current_setting('t.cedar')::uuid, 'live', 1, 1997, 'USD');
select pg_temp.as_service();
select card_payment_completed('{"request_id": "10800000-0000-0000-0000-0000000000c1", "order_id": "ord_108_a", "paid_minor": 1997, "paid_currency": "USD"}');
select is(card_payment_refunded('{"order_id": "ord_108_a", "refund_id": "ref_108_1", "refund_minor": 500, "refund_currency": "USD"}') ->> 'result',
  'refunded', 'a Creem refund');
select is(card_payment_refunded('{"order_id": "ord_108_a", "refund_id": "ref_108_1", "refund_minor": 500, "refund_currency": "USD"}') ->> 'result',
  'duplicate', 'the same notice again changes nothing');
select card_payment_refunded('{"order_id": "ord_108_a", "refund_id": "ref_108_2", "refund_minor": 5000, "refund_currency": "USD"}');
select pg_temp.as_admin();
select is((select string_agg(amount_minor || ' ' || source || ' ' || currency, ', ' order by created_at) from plan_refunds
           where business_id = current_setting('t.cedar')::uuid), '500 creem USD, 1497 creem USD', 'the second one only up to what was left');
select is((select status from card_payments where id = '10800000-0000-0000-0000-0000000000c1'), 'refunded', 'the card payment is marked refunded');

-- 5. A disputed card payment: 7 more days, the owner told in their language, in Changes.
update subscriptions set free_until = business_today(business_id) - 1 where business_id = current_setting('t.blue')::uuid;
insert into member_seen (member_id, business_id, last_seen_at, language)
select id, business_id, now(), 'ar' from members where business_id = current_setting('t.blue')::uuid and role = 'owner';
select set_config('t.grace', (business_today(current_setting('t.blue')::uuid) + 7)::text, false);
insert into card_payments (id, business_id, mode, months, amount_minor, currency)
values ('10800000-0000-0000-0000-0000000000c2', current_setting('t.blue')::uuid, 'live', 1, 1997, 'USD');
select pg_temp.as_service();
select card_payment_completed('{"request_id": "10800000-0000-0000-0000-0000000000c2", "order_id": "ord_108_b", "paid_minor": 1997, "paid_currency": "USD"}');
select pg_temp.as_user('b3');
select throws_ok($$ select card_payment_disputed('{"order_id": "ord_108_b"}') $$, '42501', null, 'only the server says so');
select pg_temp.as_service();
select is(card_payment_disputed('{"order_id": "ord_108_b"}') ->> 'until', current_setting('t.grace'),
  'disputed: access for 7 more days');
select is(card_payment_disputed('{"order_id": "ord_108_b"}') ->> 'result', 'duplicate', 'the same notice again changes nothing');
select pg_temp.as_admin();
select is((select kind || ' ' || language || ' ' || (data ->> 'until') from owner_emails where business_id = current_setting('t.blue')::uuid),
  'payment_failed ar ' || current_setting('t.grace'), 'one email to the owner, in Arabic');
select ok(exists (select 1 from platform_audit where action = 'payment:dispute' and business_id = current_setting('t.blue')::uuid),
  'in Changes');
select pg_temp.as_user('b3');
select is(plan_status(current_setting('t.blue')::uuid) ->> 'grace_until', current_setting('t.grace'),
  'the plan page knows until when');
select pg_temp.as_admin();
select ok(plan_active(current_setting('t.blue')::uuid), 'the salon works during the grace');
update subscriptions set grace_until = business_today(business_id) - 1 where business_id = current_setting('t.blue')::uuid;
select ok(not plan_active(current_setting('t.blue')::uuid), 'after it, the paid time no longer opens the salon');
select pg_temp.as_user('a0');
select admin_activate(current_setting('t.blue')::uuid, 1, 5000, 'Paid again by bank transfer', 'bank');
select pg_temp.as_admin();
select ok(plan_active(current_setting('t.blue')::uuid) and (select grace_until is null from subscriptions
          where business_id = current_setting('t.blue')::uuid), 'a new payment ends the grace');

select * from finish();
rollback;
