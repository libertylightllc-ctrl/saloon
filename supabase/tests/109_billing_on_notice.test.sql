-- Platform console, still-open brief of 29 Nov (migration 135), Part 2.5: turning billing on. First what it would do:
-- the salons that would lose access today (test salons apart). Then one of two ways: 14 days' notice (free time for
-- each of them, an email to the owners of real salons in their language, a line in each plan history) or now, typed
-- BILLING. Only platform owners; the general settings no longer switch it on; one line in Changes. Made-up names;
-- everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000109' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'billing-on-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000109' || p)::uuid $$;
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
create function pg_temp.new_salon(p_user text, p_name text) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner', 'mode', 'gents',
        'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  return v;
end $$;
create function pg_temp.closing(p text) returns boolean language sql as $$
  select exists (select 1 from billing_would_close() w where w.business_id = current_setting(p)::uuid)
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set billing_enabled = false where id;
-- Palm Salon: its free time ended yesterday. Cedar Cuts: paid. Blue Comb: free for good. Pearl Cuts: a test salon,
-- ended. Oak Fade: ended, its owner's app in Arabic.
select set_config('t.palm', pg_temp.new_salon('b1', 'Palm Salon')::text, false);
select set_config('t.cedar', pg_temp.new_salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.blue', pg_temp.new_salon('b3', 'Blue Comb')::text, false);
select set_config('t.pearl', pg_temp.new_salon('b4', 'Pearl Cuts')::text, false);
select set_config('t.oak', pg_temp.new_salon('b5', 'Oak Fade')::text, false);
update subscriptions set free_until = business_today(business_id) - 1, paid_until = null
where business_id in (current_setting('t.palm')::uuid, current_setting('t.pearl')::uuid, current_setting('t.oak')::uuid);
update subscriptions set free_until = null, paid_until = business_today(business_id) + 20, access_type = 'paid'
where business_id = current_setting('t.cedar')::uuid;
update subscriptions set free_until = null, access_type = 'comp' where business_id = current_setting('t.blue')::uuid;
insert into test_salons (business_id, test) values (current_setting('t.pearl')::uuid, true);
insert into member_seen (member_id, business_id, last_seen_at, language)
select id, business_id, now(), 'ar' from members where business_id = current_setting('t.oak')::uuid and role = 'owner';
select set_config('t.today', business_today(current_setting('t.palm')::uuid)::text, false);

-- 1. Who would lose access today.
select ok(pg_temp.closing('t.palm') and pg_temp.closing('t.oak') and pg_temp.closing('t.pearl'), 'ended salons would lose access');
select ok(not pg_temp.closing('t.cedar') and not pg_temp.closing('t.blue'), 'paid and free-for-good salons would not');
select set_config('t.real', (select count(*)::text from billing_would_close() where not test), false);
select pg_temp.as_user('b1');
select throws_ok($$ select admin_billing_preview() $$, '42501', 'not_allowed', 'a salon owner cannot ask');
select pg_temp.as_user('a0');
select is(admin_billing_preview() ->> 'count', current_setting('t.real'),
  'the console is told how many (test salons apart)');
select ok((admin_billing_preview() ->> 'test_count')::int >= 1, 'and how many test salons');
select is(admin_billing_preview() ->> 'notice_until', ((now() at time zone 'Asia/Dubai')::date + 14)::text, 'notice: 14 days');

-- 2. Only this way, and "now" only typed.
select throws_ok($$ select admin_set_billing('{"billing_enabled": true}') $$, '22023', 'invalid_setting',
  'the general settings no longer switch billing on');
select throws_ok($$ select admin_turn_billing_on('now', 'billing') $$, '22023', 'confirm_required', 'now: BILLING, exactly');
select throws_ok($$ select admin_turn_billing_on('now') $$, '22023', 'confirm_required', 'now: not without it');
select throws_ok($$ select admin_turn_billing_on('later') $$, '22023', 'invalid_setting', 'only notice or now');
select pg_temp.as_user('b1');
select throws_ok($$ select admin_turn_billing_on('notice') $$, '42501', 'not_allowed', 'a salon owner cannot switch it');
select pg_temp.as_admin();
select is((select billing_enabled from platform_settings), false, 'still off');

-- 3. With 14 days' notice.
select pg_temp.as_user('a0');
select set_config('t.count', (admin_billing_preview() ->> 'count'), false);
select is((admin_turn_billing_on('notice') ->> 'salons'), current_setting('t.count'), 'on, with notice for each of them');
select pg_temp.as_admin();
select is((select billing_enabled from platform_settings), true, 'billing is on');
select is((select free_until from subscriptions where business_id = current_setting('t.palm')::uuid),
  current_setting('t.today')::date + 14, 'Palm Salon has free time for 14 days');
select ok(plan_active(current_setting('t.palm')::uuid) and plan_active(current_setting('t.pearl')::uuid), 'so it still works');
select is((select paid_until from subscriptions where business_id = current_setting('t.cedar')::uuid),
  current_setting('t.today')::date + 20, 'a paid salon is left as it was');
select is((select string_agg(kind || ' ' || language || ' ' || (data ->> 'until'), ', ' order by language desc) from owner_emails
           where business_id in (current_setting('t.palm')::uuid, current_setting('t.oak')::uuid)
             and kind = 'billing_notice'),
  'billing_notice en ' || (current_setting('t.today')::date + 14) || ', billing_notice ar ' || (current_setting('t.today')::date + 14),
  'their owners are emailed, each in their language');
select is((select count(*)::int from owner_emails where business_id = current_setting('t.pearl')::uuid), 0, 'a test salon''s owner is not');
select ok(exists (select 1 from plan_events where business_id = current_setting('t.palm')::uuid and kind = 'access'
                  and note like 'Billing switched on: 14 days'' notice, free until %'), 'in its plan history');
select is((select after ->> 'way' from platform_audit where action = 'billing:on' and actor = pg_temp.u('a0')), 'notice', 'in Changes');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_turn_billing_on('notice') $$, '22023', 'invalid_setting', 'not twice');

-- 4. Now: off again, then on now (typed): the salons that ended stop the same day, nobody is emailed.
select admin_set_billing('{"billing_enabled": false}');
select pg_temp.as_admin();
update subscriptions set free_until = business_today(business_id) - 1 where business_id = current_setting('t.oak')::uuid;
delete from owner_emails where business_id = current_setting('t.oak')::uuid;
select pg_temp.as_user('a0');
select admin_turn_billing_on('now', ' BILLING ');
select pg_temp.as_admin();
select ok(not plan_active(current_setting('t.oak')::uuid) and plan_active(current_setting('t.palm')::uuid),
  'now: an ended salon stops at once; one with free time works');
select is((select count(*)::int from owner_emails where business_id = current_setting('t.oak')::uuid), 0, 'and nobody is emailed');

select * from finish();
rollback;
