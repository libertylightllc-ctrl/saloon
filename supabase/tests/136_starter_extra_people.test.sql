-- Starter past 5 people (owner, 23 Dec 2026): each person above 5 at a branch costs 2.99 a month (1.99 on the lower list),
-- every branch stays on Starter, a 6th person can sign in at once and is paid from the next payment. Advanced still stops
-- at 5, Team and the old price are as they were, and no old price row changed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000008103' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'plansc-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 40) n;

create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000008103' || lpad(p::text, 2, '0'),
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
    v_user := ('00000000-0000-0000-0000-000000' || lpad(nextval('pg_temp.person')::text, 6, '6'))::uuid;
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (v_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_user || '@test.local', now(), now());
    insert into members (business_id, user_id, role, display_name, default_branch_id)
    values (pg_temp.s(p_key), v_user, 'staff', 'Person', pg_temp.s(p_key || '_br'));
  end loop;
end $$;
create function pg_temp.due(p_key text, p_plan text, p_months int) returns bigint language sql as $$
  select c.due_minor from plan_choice(pg_temp.s(p_key), p_plan, p_months) c $$;

select pg_temp.as_admin();
update platform_settings set billing_enabled = true, card_payments = 'live', new_plans_on = true;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-000000810340');
select pg_temp.salon('us', 1, 'US', 7);
select pg_temp.salon('in', 3, 'IN', 7);
select pg_temp.salon('old', 2, 'AE', 6);

-- 1. The price list: new rows for Starter only; the rows of 22 Dec are still there.
select results_eq($$ select price_list, months, branch_minor, person_minor, included_people from current_plan_prices() where plan = 'starter' order by 1, 2 $$,
  $$ values ('lower', 3, 1797::bigint, 597::bigint, 5), ('lower', 6, 3235, 1075, 5), ('lower', 12, 5750, 1910, 5),
            ('standard', 3, 2997, 897, 5), ('standard', 6, 5395, 1615, 5), ('standard', 12, 9590, 2870, 5) $$, 'Starter: the branch as before, now with a person price');
select is((select count(*) from plan_list_prices), 27::bigint, '21 first rows and 6 new ones');
select is((select count(*) from plan_list_prices where plan = 'starter' and person_minor = 0), 6::bigint, 'the first Starter rows are as they were');
select is((select count(*) from current_plan_prices() where plan = 'advanced' and person_minor <> 0), 0::bigint, 'Advanced has no person price');
select results_eq($$ select person_minor from current_plan_prices() where plan = 'team' order by price_list, months $$,
  $$ values (597::bigint), (1075), (1910), (897), (1615), (2870) $$, 'Team as before');

-- 2. One branch of 7: two people above 5.
select is(pg_temp.due('us', 'starter', 3), 2997 + 2 * 897::bigint, '3 months');
select is(pg_temp.due('us', 'starter', 6), 5395 + 2 * 1615::bigint, '6 months');
select is(pg_temp.due('us', 'starter', 12), 9590 + 2 * 2870::bigint, '12 months');
select is(pg_temp.due('in', 'starter', 3), 1797 + 2 * 597::bigint, 'the lower list, 3 months');
select is(pg_temp.due('in', 'starter', 6), 3235 + 2 * 1075::bigint, 'the lower list, 6 months');
select is(pg_temp.due('in', 'starter', 12), 5750 + 2 * 1910::bigint, 'the lower list, 12 months');
select is((select problem from plan_choice(pg_temp.s('us'), 'starter', 3)), null, 'Starter can be chosen with 7 people');
select is((select problem from plan_choice(pg_temp.s('us'), 'advanced', 3)), 'too_many_people', 'Advanced cannot');
select is(pg_temp.due('us', 'team', 3), 8997::bigint, 'Team for 7 is as before');

-- 3. The owner's example: branches of 4 and 7 people.
insert into branches (business_id, name, mode, opening_hours, created_at) select business_id, 'Second', mode, opening_hours, now() + interval '1 minute' from branches where id = pg_temp.s('us_br');
select set_config('t.us_2', (select id::text from branches where business_id = pg_temp.s('us') and name = 'Second'), false);
do $$ declare v uuid; begin
  for i in 1 .. 4 loop
    v := ('00000000-0000-0000-0000-000000' || lpad(nextval('pg_temp.person')::text, 6, '6'))::uuid;
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v || '@test.local', now(), now());
    insert into members (business_id, user_id, role, display_name, default_branch_id) values (pg_temp.s('us'), v, 'staff', 'Person', pg_temp.s('us_2'));
  end loop;
end $$;
select results_eq($$ select people::int from plan_branch_people(pg_temp.s('us')) order by 1 $$, $$ values (4), (7) $$, 'branches of 4 and 7');
select is(pg_temp.due('us', 'starter', 3), 7788::bigint, 'Starter with 4 and 7 people, 3 months = USD 77.88 (25.96 a month)');
select is(pg_temp.due('us', 'team', 3), 8997 + 5997::bigint, 'on Team the smaller one pays the Advanced price, as before');

-- 4. The owner's Plan page and the card payment say the same.
select pg_temp.as_user(1);
select is((select (p ->> 'problem') from jsonb_array_elements(plan_offers(pg_temp.s('us')) -> 'plans') p where p ->> 'plan' = 'starter'), null, 'the page offers Starter');
select set_config('t.pay', card_checkout_start(pg_temp.s('us'), 3, 'starter')::text, false);
select is((current_setting('t.pay')::jsonb ->> 'amount_minor')::bigint, 7788::bigint, 'the card is asked for the same amount');
select is((current_setting('t.pay')::jsonb ->> 'extra_people')::int, 2, 'two people above 5');
select throws_ok(format($$ select card_checkout_start('%s', 3, 'advanced') $$, pg_temp.s('us')), '22023', 'too_many_people', 'no card payment for Advanced');
select pg_temp.as_service();
select is(card_payment_completed(jsonb_build_object('request_id', current_setting('t.pay')::jsonb ->> 'request_id', 'checkout_id', 'sx_1', 'order_id', 'sx_o1',
  'mode', 'live', 'paid_minor', 7788, 'paid_currency', 'USD')) ->> 'result', 'paid', 'paid');
select pg_temp.as_admin();
select is(salon_plan(pg_temp.s('us')), 'starter', 'on Starter with 7 people at a branch');
select ok('payroll' = any(plan_locked(pg_temp.s('us'))), 'only the Starter features');

-- 5. More people: they come in now, the paid time keeps its price, and the next payment has them.
select set_config('t.until', (select paid_until::text from subscriptions where business_id = pg_temp.s('us')), false);
select lives_ok($$ select pg_temp.people('us', 12) $$, 'an 8th person at the bigger branch');
select is((select paid_until::text from subscriptions where business_id = pg_temp.s('us')), current_setting('t.until'), 'the paid time is the same');
select is((select price_minor from plan_events where business_id = pg_temp.s('us') and kind = 'activate'), 7788::bigint, 'and so is what was paid');
select results_eq($$ select change, due_minor from plan_choice(pg_temp.s('us'), 'starter', 3) $$, $$ values ('renew', 7788 + 897::bigint) $$, 'the next payment has one more');

-- 6. Up to Team today: the unused Starter days come off, with their person price.
select results_eq($$ select change, credit_minor, due_minor from plan_choice(pg_temp.s('us'), 'team', 3) $$,
  $$ values ('now', 7788::bigint, 8997 + 5997 - 7788::bigint) $$, 'the whole Starter payment is taken off on its first day');

-- 7. By bank transfer, and in the Console.
select pg_temp.as_user(3);
select save_owner_contact('+919811112233', false);
select lives_ok(format($$ select request_plan('%s', 3, null, 'starter') $$, pg_temp.s('in')), 'an owner can ask for it by bank transfer');
select pg_temp.as_user(40);
select lives_ok(format($$ select admin_activate('%s', 3, 2991, 'Bank transfer', 'bank', 'starter') $$, pg_temp.s('in')), 'a platform owner can record it');
select is((select (p ->> 'person_minor')::bigint from jsonb_array_elements(admin_plan_lists() -> 'prices') p
           where p ->> 'price_list' = 'standard' and p ->> 'plan' = 'starter' and (p ->> 'months')::int = 3), 897::bigint, 'the Console lists the person price');

-- 8. The old price is untouched.
select pg_temp.as_admin();
select results_eq($$ select months, branch_minor, person_minor, included_people from current_plan_prices() where plan = 'existing' order by 1 $$,
  $$ values (3, 4197::bigint, 897::bigint, 4), (6, 7555, 1615, 4), (12, 13430, 2870, 4) $$, 'the price of salons from before');

select * from finish();
rollback;
