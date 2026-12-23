-- Plans in the free time (owner, 23 Dec 2026): paid time always starts the day after the free time ends, for a trial, a
-- pilot and a salon that paid once before; an upgrade bought in the free time starts there too, with the whole first
-- price taken off once; a salon free for good and one with no free time are as before.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000008133' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'plansf-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 40) n;

create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000008133' || lpad(p::text, 2, '0'),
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
    v_user := ('00000000-0000-0000-0000-000000' || lpad(nextval('pg_temp.person')::text, 6, '5'))::uuid;
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_user || '@test.local', now(), now());
    insert into members (business_id, user_id, role, display_name, default_branch_id)
    values (pg_temp.s(p_key), v_user, 'staff', 'Person', pg_temp.s(p_key || '_br'));
  end loop;
end $$;
create function pg_temp.due(p_key text, p_plan text, p_months int) returns bigint language sql as $$
  select c.due_minor from plan_choice(pg_temp.s(p_key), p_plan, p_months) c $$;


-- The day after the free time, and a payment by card for a plan (asked by the owner, answered by Creem).
create function pg_temp.today(p text) returns date language sql security definer set search_path = public, extensions, pg_temp as $$ select business_today(pg_temp.s(p)) $$;
create function pg_temp.pay(p_key text, p_owner int, p_plan text, p_months int, p_ref text) returns bigint language plpgsql as $$
declare
  v jsonb;
begin
  perform pg_temp.as_user(p_owner);
  v := card_checkout_start(pg_temp.s(p_key), p_months, p_plan);
  perform pg_temp.as_service();
  perform card_payment_completed(jsonb_build_object('request_id', v ->> 'request_id', 'checkout_id', 'ft_' || p_ref,
    'order_id', 'ft_o' || p_ref, 'mode', 'live', 'paid_minor', (v ->> 'amount_minor')::bigint, 'paid_currency', 'USD'));
  perform pg_temp.as_admin();
  return (v ->> 'amount_minor')::bigint;
end $$;

select pg_temp.as_admin();
update platform_settings set billing_enabled = true, card_payments = 'live', new_plans_on = true;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-000000813340');
select pg_temp.salon('trial', 1, 'US', 1);
select pg_temp.salon('pilot', 2, 'US', 1);
select pg_temp.salon('again', 3, 'US', 7);
select pg_temp.salon('comp', 4, 'US', 1);
select pg_temp.salon('none', 5, 'US', 1);
select pg_temp.salon('over', 6, 'US', 1);
select pg_temp.salon('bank', 7, 'US', 1);
update subscriptions set free_until = business_today(business_id) + 4 where business_id in (pg_temp.s('trial'), pg_temp.s('bank'));
update subscriptions set access_type = 'pilot', free_until = business_today(business_id) + 41 where business_id = pg_temp.s('pilot');
-- Paid once, that time is over, and it has free days ahead: its access type is still 'paid'.
update subscriptions set access_type = 'paid', paid_until = business_today(business_id) - 46, free_until = business_today(business_id) + 35
where business_id = pg_temp.s('again');
update subscriptions set access_type = 'comp', free_until = business_today(business_id) + 20 where business_id = pg_temp.s('comp');
-- Its paid time runs, and ends before its free time does.
update subscriptions set access_type = 'paid', plan = 'starter', paid_until = business_today(business_id) + 5, free_until = business_today(business_id) + 20
where business_id = pg_temp.s('over');

-- 1. A trial: the plans show in the free time, and start after it.
select pg_temp.as_user(1);
select is(jsonb_array_length(plan_offers(pg_temp.s('trial')) -> 'plans'), 3, 'three plans in the free time');
select is(plan_offers(pg_temp.s('trial')) -> 'plans' -> 0 -> 'lengths' -> 0 ->> 'starts_on', (pg_temp.today('trial') + 5)::text, 'from the day after the free time');
select pg_temp.as_admin();
select is(pg_temp.pay('trial', 1, 'starter', 3, '1'), 2997::bigint, 'Starter for 3 months, the whole price');
select results_eq($$ select plan, paid_until, free_until, access_type from subscriptions where business_id = pg_temp.s('trial') $$,
  $$ select 'starter', plan_end(pg_temp.today('trial') + 5, extract(day from pg_temp.today('trial') + 5)::int, 3), pg_temp.today('trial') + 4, 'paid' $$,
  'three months after the last free day; the free days stay');
select is((select paid_from from plan_events where business_id = pg_temp.s('trial') and kind = 'activate'), pg_temp.today('trial') + 5, 'the invoice''s period starts there');
select is(salon_plan(pg_temp.s('trial')), null, 'until then every feature is open');
select ok(plan_active(pg_temp.s('trial')), 'and the salon is open');

-- 2. The upgrade bought in the free time: after the free time, with the first price taken off once.
select results_eq($$ select change, price_minor, credit_minor, due_minor, starts_on, problem from plan_choice(pg_temp.s('trial'), 'advanced', 3) $$,
  $$ select 'now', 5997::bigint, 2997::bigint, 3000::bigint, pg_temp.today('trial') + 5, null::text $$, 'Advanced: 59.97 less the whole 29.97, after the free time');
select is(pg_temp.pay('trial', 1, 'advanced', 3, '2'), 3000::bigint, 'the card is asked for the difference');
select results_eq($$ select plan, next_plan, paid_until from subscriptions where business_id = pg_temp.s('trial') $$,
  $$ select 'advanced', null::text, plan_end(pg_temp.today('trial') + 5, extract(day from pg_temp.today('trial') + 5)::int, 3) $$, 'Advanced for the same three months');
select is((select count(*) from plan_events where business_id = pg_temp.s('trial') and credited_on is not null), 1::bigint, 'Starter is taken off once');
select is(plan_unused(pg_temp.s('trial'), pg_temp.today('trial')), 5997::bigint, 'what is left is one whole Advanced, not both');
select results_eq($$ select change, credit_minor, starts_on from plan_choice(pg_temp.s('trial'), 'advanced', 6) $$,
  $$ select 'renew', 0::bigint, (select paid_until + 1 from subscriptions where business_id = pg_temp.s('trial')) $$, 'more of the same: after the paid time');
select results_eq($$ select change, credit_minor, starts_on from plan_choice(pg_temp.s('trial'), 'starter', 3) $$,
  $$ select 'next', 0::bigint, (select paid_until + 1 from subscriptions where business_id = pg_temp.s('trial')) $$, 'down: after the paid time');

-- 3. A pilot.
select is((select starts_on from plan_choice(pg_temp.s('pilot'), 'team', 12)), pg_temp.today('pilot') + 42, 'a pilot: after its last free day');
select is(pg_temp.pay('pilot', 2, 'team', 12, '3'), 28790::bigint, 'Team for 12 months');
select is((select paid_from from plan_events where business_id = pg_temp.s('pilot') and kind = 'activate'), pg_temp.today('pilot') + 42, 'paid from there');

-- 4. Paid once before, 7 people, free days ahead.
select is((select problem from plan_choice(pg_temp.s('again'), 'advanced', 3)), 'too_many_people', '7 people: not Advanced');
select results_eq($$ select change, starts_on, due_minor from plan_choice(pg_temp.s('again'), 'team', 3) $$,
  $$ select 'new', pg_temp.today('again') + 36, 8997::bigint $$, 'Team from the day after the free time, not from today');
select is(pg_temp.pay('again', 3, 'team', 3, '4'), 8997::bigint, 'paid');
select results_eq($$ select plan, paid_until from subscriptions where business_id = pg_temp.s('again') $$,
  $$ select 'team', plan_end(pg_temp.today('again') + 36, extract(day from pg_temp.today('again') + 36)::int, 3) $$, 'no free day is lost');
select is((select paid_from from plan_events where business_id = pg_temp.s('again') and kind = 'activate'), pg_temp.today('again') + 36, 'paid from there');

-- 5. Paid time that ends inside the free time.
select is((select starts_on from plan_choice(pg_temp.s('over'), 'starter', 3)), pg_temp.today('over') + 21, 'the same plan again: after the later of the two');
select is((select starts_on from plan_choice(pg_temp.s('over'), 'advanced', 3)), pg_temp.today('over') + 21, 'an upgrade: after the free time');

-- 6. A payment recorded in the Console.
select pg_temp.as_user(40);
select admin_activate(pg_temp.s('bank'), 3, 2997, 'Bank transfer', 'bank', 'starter');
select admin_activate(pg_temp.s('bank'), 3, 3000, 'Bank transfer', 'bank', 'advanced');
select pg_temp.as_admin();
select results_eq($$ select plan, paid_from, credit_minor from plan_events where business_id = pg_temp.s('bank') and kind = 'activate' order by event_no $$,
  $$ values ('starter', pg_temp.today('bank') + 5, 0::bigint), ('advanced', pg_temp.today('bank') + 5, 2997::bigint) $$, 'both start after the free time');

-- 7. As before: free for good, and no free time.
select is((select starts_on from plan_choice(pg_temp.s('comp'), 'starter', 3)), pg_temp.today('comp'), 'free for good: from today');
select is((select starts_on from plan_choice(pg_temp.s('none'), 'starter', 3)), pg_temp.today('none'), 'the free time is over: from today');
select is(pg_temp.pay('none', 5, 'starter', 3, '5'), 2997::bigint, 'Starter');
select results_eq($$ select change, credit_minor, due_minor, starts_on from plan_choice(pg_temp.s('none'), 'advanced', 3) $$,
  $$ select 'now', 2997::bigint, 3000::bigint, pg_temp.today('none') $$, 'an upgrade still starts today');

-- 8. With the new plans off, the one price keeps the same rule.
update platform_settings set new_plans_on = false;
update subscriptions set access_type = 'paid', paid_until = business_today(business_id) - 46, free_until = business_today(business_id) + 35, anchor_day = null
where business_id = pg_temp.s('none');
select is((select paid_from from plan_next_period(pg_temp.s('none'), 6)), pg_temp.today('none') + 36, 'the old price: after the free time too');

select * from finish();
rollback;
