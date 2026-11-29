-- Platform console, still-open brief of 29 Nov (migration 136), Part 3.1: Activity shows only platform events.
-- A salon's own history (attendance, payroll, cash, sales…) is not sent to the console; sign-ups, owner sign-ins,
-- salons set up / closed / reopened, plan changes, payments, support and errors are. Only platform owners; one kind
-- at a time if asked. Made-up names; everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001100' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'activity-' || x || case when x = 'c0' then '@palm.staff.internal' else '@test.local' end,
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
       jsonb_build_object('display_name', case x when 'b1' then 'Rania Palm' when 'c0' then 'Sami Cashier' else 'Platform' end)
from unnest(array['a0', 'b1', 'c0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001100' || p)::uuid $$;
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
-- What the console is sent for Palm Salon: "kind: summary" lines.
create function pg_temp.seen(p_kind text default null) returns text[] language sql as $$
  select coalesce(array_agg(a.kind || ': ' || a.summary order by a.summary), '{}')
  from admin_activity(current_setting('t.palm')::uuid, 1000, p_kind) a
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
select pg_temp.as_user('b1');
select set_config('t.palm', (create_business(json_build_object('business_name', 'Palm Salon', 'owner_name', 'Rania Palm',
  'mode', 'ladies', 'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id'), false);
select pg_temp.as_admin();
insert into members (business_id, user_id, role, display_name)
values (current_setting('t.palm')::uuid, pg_temp.u('c0'), 'cashier', 'Sami Cashier');

-- The salon's own history: none of it may reach the console.
select public.write_audit(current_setting('t.palm')::uuid, null, null, 'create', x.entity, null, x.summary, null, null)
from (values ('attendance', 'Sami Cashier clocked in at 22:03 (late 12 h 3 min)'),
             ('payroll_run', 'Approved payroll for November 2026: net AED 4,900.00'),
             ('cash_closing', 'Closed the cash for 30 Nov 2026'),
             ('sale', 'Saved sale #1001 · AED 120.00'),
             ('expense', 'Added an expense: rent')) x(entity, summary);
-- Platform events.
insert into access_history (business_id, member_id, event, device)
select current_setting('t.palm')::uuid, m.id, 'sign_in', 'web' from members m
where m.business_id = current_setting('t.palm')::uuid;
insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note)
values (current_setting('t.palm')::uuid, 'activate', 3, 29700, 'AED', current_date + 90, 'Bank transfer'),
       (current_setting('t.palm')::uuid, 'request', 3, null, null, null, null);
insert into support_threads (user_id, business_id, name) values (pg_temp.u('b1'), current_setting('t.palm')::uuid, 'Rania Palm');
insert into health_log (kind, ok, detail, screen, business_id) values
  ('app_error', false, 'timeout', 'sale', current_setting('t.palm')::uuid),
  ('app_error', true, null, 'sale', current_setting('t.palm')::uuid);

-- 1. Only platform owners.
select pg_temp.as_user('b1');
select throws_ok($$ select * from admin_activity() $$, '42501', 'not_allowed', 'a salon owner cannot read it');
select pg_temp.as_user('c0');
select throws_ok($$ select * from admin_activity() $$, '42501', 'not_allowed', 'nor can their staff');

-- 2. What the console sees of Palm Salon.
select pg_temp.as_user('a0');
select ok(not exists (select 1 from unnest(pg_temp.seen()) s
                      where s ~ '(clocked in|payroll|cash|sale #|expense)'), 'no attendance, payroll, cash, sales or expenses');
select is(pg_temp.seen('salon'), array['salon: Set up Palm Salon'], 'the salon set up');
select is(pg_temp.seen('sign_in'), array['sign_in: Signed in (web)'], 'the owner signing in; not the cashier');
select is((select actor from admin_activity(current_setting('t.palm')::uuid, 100, 'sign_in')), 'Rania Palm', 'by name');
select is(pg_temp.seen('payment'), array['payment: Payment: 3 month(s), AED 297.00, paid until ' || (current_date + 90) || ' · Bank transfer'],
  'the payment');
select is(pg_temp.seen('plan'), array['plan: Asked for the plan: 3 month(s)'], 'the plan request; not the free period every salon starts with');
select is(pg_temp.seen('support'), array['support: New support conversation'], 'the support conversation');
select is(pg_temp.seen('error'), array['error: Error: app_error on sale · timeout'], 'the error; not a check that passed');
select is(cardinality(pg_temp.seen()), 6, 'and nothing else');
select is((select timezone from admin_activity(current_setting('t.palm')::uuid, 1, null)), 'Asia/Dubai', 'at the salon''s time');

-- 3. Across salons: a new owner account is a sign-up; a staff login is not.
select ok(exists (select 1 from admin_activity(null, 1000, 'signup') where actor = 'Rania Palm'), 'the owner''s sign-up');
select ok(not exists (select 1 from admin_activity(null, 1000, 'signup') where actor = 'Sami Cashier'), 'not a staff login');
select ok(not exists (select 1 from admin_activity(null, 1000, null) where summary ~ 'clocked in at 22:03'), 'nor any salon''s own history');
select throws_ok($$ select * from admin_activity(null, 10, 'payroll') $$, '22023', 'invalid_setting', 'only the platform kinds');

-- 4. Closing and reopening the salon.
select admin_close_salon(current_setting('t.palm')::uuid, 'Testing Activity');
select is(pg_temp.seen('salon'), array['salon: Salon closed by the platform owner: Testing Activity', 'salon: Set up Palm Salon'],
  'closing is shown');

select * from finish();
rollback;
