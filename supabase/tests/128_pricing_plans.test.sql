-- Pricing plans (owner's brief, 22 Dec 2026): the new plans are off until switched on; every price of the brief; salons
-- already paying keep the old price; a branch of 6 or more pays Team and the smaller ones Advanced; an upgrade takes the
-- unused days off; a move down waits for the next period; a lower price needs the owner's mobile from that country; the
-- country locks after the first payment; a refund in the customer's own currency is saved as its share of the payment.
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000008101' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'plansa-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 40) n;

create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000008101' || lpad(p::text, 2, '0'),
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;

-- A salon with some people (the owner is one), by the user who opens it; its paid time as given.
create function pg_temp.salon(p_key text, p_owner int, p_country text, p_people int) returns void language plpgsql as $$
declare
  v jsonb;
begin
  perform pg_temp.as_user(p_owner);
  v := create_business(jsonb_build_object('business_name', 'Plan Salon ' || p_key, 'owner_name', 'Owner', 'mode', 'gents',
    'country_code', p_country, 'currency', case p_country when 'IN' then 'INR' when 'AE' then 'AED' else 'USD' end,
    'timezone', 'Asia/Dubai'));
  perform pg_temp.as_admin();
  perform set_config('t.' || p_key, v ->> 'business_id', false);
  perform set_config('t.' || p_key || '_br', (select id::text from branches where business_id = (v ->> 'business_id')::uuid), false);
  perform pg_temp.people(p_key, p_people);
  update subscriptions set access_type = 'trial', free_until = business_today(business_id) - 1, paid_until = null
  where business_id = (v ->> 'business_id')::uuid;
end $$;
-- People are added as rows: the app's own way (a login by the server) is tested in 129.
create sequence pg_temp.person start 100;
create function pg_temp.people(p_key text, p_people int) returns void language plpgsql as $$
declare
  v_user uuid;
begin
  while (select count(*) from members where business_id = pg_temp.s(p_key) and active) < p_people loop
    v_user := ('00000000-0000-0000-0000-000000' || lpad(nextval('pg_temp.person')::text, 6, '7'))::uuid;
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_user || '@test.local', now(), now());
    insert into members (business_id, user_id, role, display_name, default_branch_id)
    values (pg_temp.s(p_key), v_user, 'staff', 'Person', pg_temp.s(p_key || '_br'));
  end loop;
end $$;
create function pg_temp.due(p_key text, p_plan text, p_months int) returns bigint language sql as $$
  select c.due_minor from plan_choice(pg_temp.s(p_key), p_plan, p_months) c $$;

select pg_temp.as_admin();
update platform_settings set billing_enabled = true, card_payments = 'live';
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-000000810140');
select pg_temp.salon('us', 1, 'US', 3);
select pg_temp.salon('old', 2, 'AE', 6);
select pg_temp.salon('in', 3, 'IN', 2);
select pg_temp.salon('big', 4, 'US', 7);
-- The old salon has paid until 20 days from now, for 12 months, in the old way.
update subscriptions set access_type = 'paid', paid_until = business_today(business_id) + 20 where business_id = pg_temp.s('old');

-- 1. Off: as before.
select pg_temp.as_user(1);
select is(plan_offers(pg_temp.s('us')), null, 'off: no plans to choose');
select is(plan_status(pg_temp.s('us')) ->> 'plan', null, 'off: no plan, every feature');
select throws_ok(format($$ select card_checkout_start('%s', 3, 'starter') $$, pg_temp.s('us')), '22023', 'invalid_amount', 'off: a plan cannot be paid');
select is((card_checkout_start(pg_temp.s('us'), 6) ->> 'amount_minor')::bigint, 7555::bigint, 'off: the old price, by card');
select throws_ok($$ select admin_set_new_plans(true, 'go live') $$, '42501', null, 'an owner cannot switch the plans on');

-- 2. On: only the salon with paid time running keeps the old price.
select pg_temp.as_user(40);
select is(admin_set_new_plans(true, 'go live') ->> 'kept_old_price', '1', 'switched on: one salon keeps the old price');
select pg_temp.as_admin();
select is((select plan from subscriptions where business_id = pg_temp.s('old')), 'existing', 'the one whose paid time is running');
select is((select plan from subscriptions where business_id = pg_temp.s('us')), null, 'the others choose a plan');

-- 3. Every price of the brief.
select results_eq($$ select price_list, plan, months, branch_minor, person_minor from current_plan_prices() order by 1, 2, 3 $$,
  $$ values ('existing', 'existing', 3, 4197::bigint, 897::bigint), ('existing', 'existing', 6, 7555, 1615), ('existing', 'existing', 12, 13430, 2870),
            ('lower', 'advanced', 3, 2997, 0), ('lower', 'advanced', 6, 5395, 0), ('lower', 'advanced', 12, 9590, 0),
            ('lower', 'starter', 3, 1797, 597), ('lower', 'starter', 6, 3235, 1075), ('lower', 'starter', 12, 5750, 1910),
            ('lower', 'team', 3, 4197, 597), ('lower', 'team', 6, 7555, 1075), ('lower', 'team', 12, 13430, 1910),
            ('standard', 'advanced', 3, 5997, 0), ('standard', 'advanced', 6, 10795, 0), ('standard', 'advanced', 12, 19190, 0),
            ('standard', 'starter', 3, 2997, 897), ('standard', 'starter', 6, 5395, 1615), ('standard', 'starter', 12, 9590, 2870),
            ('standard', 'team', 3, 8997, 897), ('standard', 'team', 6, 16195, 1615), ('standard', 'team', 12, 28790, 2870) $$,
  'the three price lists');
select is((select count(*) from current_lower_countries()), 20::bigint, '20 countries with the lower prices');
select is(pg_temp.due('us', 'starter', 3), 2997::bigint, 'Starter, 3 months, USD 29.97');
select is(pg_temp.due('in', 'starter', 12), 5750::bigint, 'India: Starter, 12 months, USD 57.50');
select is(pg_temp.due('old', 'existing', 3), 5991::bigint, 'the old price: 6 people = 41.97 + 2 x 8.97');
select is((select problem from plan_choice(pg_temp.s('us'), 'existing', 3)), 'old_price_ended', 'the old price is not for a new salon');
select is((select problem from plan_choice(pg_temp.s('big'), 'advanced', 3)), 'too_many_people', '7 people do not fit Advanced');
select pg_temp.people('big', 12);
select is(pg_temp.due('big', 'team', 3), 10791::bigint, 'Team with 12 people = 89.97 + 2 x 8.97');
-- Two branches, 12 and 1 people: the small one pays the Advanced price.
insert into branches (business_id, name, mode, opening_hours, created_at) select business_id, 'Second', mode, opening_hours, now() + interval '1 minute' from branches where id = pg_temp.s('big_br');
update members set default_branch_id = (select id from branches where business_id = pg_temp.s('big') and name = 'Second')
where id = (select id from members where business_id = pg_temp.s('big') and role = 'staff' limit 1);
select is(pg_temp.due('big', 'team', 3), 8997 + 897 + 5997::bigint, 'the smaller branch pays the Advanced price');

-- 4. Paying: Starter for 3 months by card.
select pg_temp.as_user(1);
select set_config('t.pay', card_checkout_start(pg_temp.s('us'), 3, 'starter') ->> 'request_id', false);
select throws_ok(format($$ select card_checkout_start('%s', 1, 'starter') $$, pg_temp.s('us')), '22023', 'invalid_amount', 'no monthly plan');
select pg_temp.as_service();
select is(card_payment_completed(jsonb_build_object('request_id', current_setting('t.pay'), 'checkout_id', 'pp_1', 'order_id', 'pp_o1',
  'mode', 'live', 'paid_minor', 2997, 'paid_currency', 'USD', 'customer_country', 'us', 'tax_minor', 240, 'transaction_id', 'pp_t1',
  'charged_minor', 275000, 'charged_currency', 'INR')) ->> 'result', 'paid', 'paid by card');
select pg_temp.as_admin();
select results_eq($$ select plan, period_months, price_country, paid_until = plan_end(business_today(business_id), extract(day from business_today(business_id))::int, 3)
  from subscriptions where business_id = pg_temp.s('us') $$, $$ values ('starter', 3, 'US', true) $$, 'the plan starts today for 3 months');
select results_eq($$ select tax_minor, customer_country, transaction_id, charged_minor, charged_currency from card_payments where order_id = 'pp_o1' $$,
  $$ values (240::bigint, 'US', 'pp_t1', 275000::bigint, 'INR') $$, 'tax, country and the amount charged are kept');
select results_eq($$ select plan, price_list, price_minor, credit_minor from plan_events where business_id = pg_temp.s('us') and kind = 'activate' $$,
  $$ values ('starter', 'standard', 2997::bigint, 0::bigint) $$, 'the payment says which plan and price');
select is(salon_plan(pg_temp.s('us')), 'starter', 'on Starter');

-- 5. The refund: half of what was charged in rupees is half of the dollars.
select pg_temp.as_service();
select card_payment_refunded(jsonb_build_object('order_id', 'pp_o1', 'refund_id', 'pp_r1', 'refund_minor', 137500, 'refund_currency', 'INR'));
select pg_temp.as_admin();
select is((select r.amount_minor from plan_refunds r join plan_events e on e.id = r.event_id where e.business_id = pg_temp.s('us')), 1499::bigint,
  'INR 1,375.00 of INR 2,750.00 = USD 14.99 of USD 29.97, not USD 1,375');
select is((select r.currency from plan_refunds r join plan_events e on e.id = r.event_id where e.business_id = pg_temp.s('us')), 'USD', 'in dollars');

-- 6. Moving up today: the unused days come off. The whole paid time is unused, half of it was refunded.
select results_eq($$ select change, price_minor, credit_minor, due_minor, starts_on = business_today(pg_temp.s('us')), problem
  from plan_choice(pg_temp.s('us'), 'advanced', 3) $$, $$ values ('now', 5997::bigint, 1498::bigint, 4499::bigint, true, null::text) $$,
  'Advanced now: 59.97 less the unused 14.98');
select pg_temp.as_user(1);
select set_config('t.up', card_checkout_start(pg_temp.s('us'), 3, 'advanced')::text, false);
select is((current_setting('t.up')::jsonb ->> 'amount_minor')::bigint, 4499::bigint, 'the card is asked for the difference');
select pg_temp.as_service();
select card_payment_completed(jsonb_build_object('request_id', current_setting('t.up')::jsonb ->> 'request_id', 'checkout_id', 'pp_2',
  'order_id', 'pp_o2', 'mode', 'live', 'paid_minor', 4499, 'paid_currency', 'USD'));
select pg_temp.as_admin();
select is(salon_plan(pg_temp.s('us')), 'advanced', 'on Advanced the same day');
select is((select count(*) from plan_events where business_id = pg_temp.s('us') and credited_on is not null), 1::bigint, 'the old days are used once');
select is(plan_unused(pg_temp.s('us'), business_today(pg_temp.s('us'))), 5997::bigint, 'the whole Advanced price is what is left now');

-- 7. Moving down: paid now, starts after the running period; nothing else can be chosen meanwhile.
select is((select change from plan_choice(pg_temp.s('us'), 'starter', 6)), 'next', 'down: the next period');
select pg_temp.as_user(40);
select admin_activate(pg_temp.s('us'), 6, 5395, 'Bank transfer', 'bank', 'starter');
select pg_temp.as_admin();
select results_eq($$ select plan, next_plan, next_from > business_today(business_id), salon_plan(business_id) from subscriptions where business_id = pg_temp.s('us') $$,
  $$ values ('advanced', 'starter', true, 'advanced') $$, 'Advanced until the period ends, then Starter');
select is((select problem from plan_choice(pg_temp.s('us'), 'team', 3)), 'plan_change_waiting', 'one change at a time');
update subscriptions set next_from = business_today(business_id) where business_id = pg_temp.s('us');
select is(salon_plan(pg_temp.s('us')), 'starter', 'on its day the next plan is the plan');

-- 8. The old price: kept for 30 days after the paid time ends, then gone.
select pg_temp.as_user(2);
select is(jsonb_array_length(plan_offers(pg_temp.s('old')) -> 'plans'), 4, 'an old salon sees its old price and the three plans');
select pg_temp.as_admin();
update subscriptions set paid_until = business_today(business_id) - 30 where business_id = pg_temp.s('old');
select ok(keeps_old_price(pg_temp.s('old')), '30 days after: still');
update subscriptions set paid_until = business_today(business_id) - 31 where business_id = pg_temp.s('old');
select ok(not keeps_old_price(pg_temp.s('old')), '31 days after: no more');

-- 9. A lower price asks for the owner's mobile from that country.
select pg_temp.as_user(3);
select throws_ok(format($$ select card_checkout_start('%s', 3, 'starter') $$, pg_temp.s('in')), '22023', 'phone_missing', 'no mobile yet');
select save_owner_contact('+971501112233', false);
select throws_ok(format($$ select card_checkout_start('%s', 3, 'starter') $$, pg_temp.s('in')), '22023', 'phone_other_country', 'a mobile from another country');
select save_owner_contact('+919811112233', false);
select is((card_checkout_start(pg_temp.s('in'), 3, 'starter') ->> 'amount_minor')::bigint, 1797::bigint, 'an Indian mobile: USD 17.97');
select lives_ok(format($$ select request_plan('%s', 3, null, 'starter') $$, pg_temp.s('in')), 'or by bank transfer');

-- 10. The country: locked by the first payment, then a platform owner's, with a reason.
select pg_temp.as_user(1);
select throws_ok(format($$ select change_country('{"business_id":"%s","country_code":"IN","currency":"INR","timezone":"Asia/Kolkata"}') $$, pg_temp.s('us')),
  '22023', 'country_paid', 'an owner cannot change it after paying');
select throws_ok(format($$ select admin_set_price_country('{"business_id":"%s","country_code":"IN","reason":"moved"}') $$, pg_temp.s('us')), '42501', null, 'nor use the console''s');
select pg_temp.as_user(40);
select throws_ok(format($$ select admin_set_price_country('{"business_id":"%s","country_code":"IN"}') $$, pg_temp.s('us')), '22023', 'reason_required', 'a reason is needed');
select admin_set_price_country(jsonb_build_object('business_id', pg_temp.s('us'), 'country_code', 'IN', 'reason', 'Moved to India'));
select pg_temp.as_admin();
select is(plan_price_list(pg_temp.s('us'), 'starter'), 'lower', 'the price follows the new country');

-- 11. The console's lists: a new price is a new row; a country comes off the list.
select pg_temp.as_user(40);
select admin_set_plan_price('standard', 'starter', '{"3":{"branch_minor":3300,"person_minor":0},"6":{"branch_minor":5900,"person_minor":0},"12":{"branch_minor":9900,"person_minor":0}}', 'Test price');
select admin_set_lower_country('IN', '91', false, 'Test country');
select is(jsonb_array_length(admin_plan_lists() -> 'prices'), 21, 'still 21 prices');
select pg_temp.as_admin();
select is((select branch_minor from current_plan_prices() where price_list = 'standard' and plan = 'starter' and months = 3), 3300::bigint, 'the newest price counts');
select is((select count(*) from plan_list_prices where price_list = 'standard' and plan = 'starter'), 9::bigint, 'the first prices are kept');
select is(plan_price_list(pg_temp.s('in'), 'starter'), 'standard', 'a country off the list pays the standard price');

select * from finish();
rollback;
