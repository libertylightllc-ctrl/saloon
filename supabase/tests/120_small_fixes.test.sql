-- Small fixes (17 Dec 2026, migration 164). Plan end dates keep the day the plan started: each added month ends on
-- that day, or a shorter month's last day; plans paid before the change keep their end dates until their next payment.
-- A plan request counts as settled by the order events were recorded in, not by the clock. Invoices print the period
-- from the day the paid time starts. (The notifications limit is checked in 43_push_claim; the report charts in the
-- app tests.) Made-up names; everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000120' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'small-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000120' || p)::uuid $$;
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
create function pg_temp.s(p text) returns uuid language sql as $$ select current_setting('t.' || p)::uuid $$;
-- A plan as it stands: paid to, free to, its day.
create function pg_temp.set_plan(p_business uuid, p_access text, p_paid date, p_free date, p_day int) returns void
language sql as $$
  update subscriptions set access_type = p_access, paid_until = p_paid, free_until = p_free, anchor_day = p_day, trial = false
  where business_id = p_business
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set billing_enabled = true where true;
select set_config('t.palm', pg_temp.new_salon('b1', 'Palm Salon')::text, false);
select set_config('t.cedar', pg_temp.new_salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.blue', pg_temp.new_salon('b3', 'Blue Comb')::text, false);
select set_config('t.oak', pg_temp.new_salon('b4', 'Oak Barbers')::text, false);
select set_config('t.fig', pg_temp.new_salon('b5', 'Fig Salon')::text, false);
select set_config('t.elm', pg_temp.new_salon('b6', 'Elm Studio')::text, false);
select set_config('t.birch', pg_temp.new_salon('b7', 'Birch Cuts')::text, false);

-- ── 1. The day each month ends on (the owner's example first) ──────────────────────────────────────────────────────
select is(plan_end('2026-11-30', 30, 3), '2027-02-28'::date, 'paid 30 Nov for 3 months ends 28 Feb');
select is(plan_end('2027-02-28', 30, 1), '2027-03-30'::date, 'a month more ends 30 Mar, not 28 Mar');
select is(plan_end('2027-03-30', 30, 1), '2027-04-30'::date, 'another ends 30 Apr');
select is(plan_end('2026-11-30', 30, 1), '2026-12-30'::date, 'one month from 30 Nov ends 30 Dec, the day it started');
select is(plan_end('2027-01-31', 31, 1), '2027-02-28'::date, 'from 31 Jan: February''s last day');
select is(plan_end('2027-02-28', 31, 1), '2027-03-31'::date, 'then back to the 31st');
select is(plan_end('2028-01-31', 31, 1), '2028-02-29'::date, 'in a leap year, 29 Feb');
select is(plan_end('2028-02-29', 29, 12), '2029-02-28'::date, 'a year from 29 Feb 2028 ends 28 Feb 2029');
select is(plan_end('2026-12-15', 15, 12), '2027-12-15'::date, 'twelve months across the new year');

-- ── 2. Payments the console records ─────────────────────────────────────────────────────────────────────────────────
-- 2a. A running plan that started on the 30th, paid to 28 Feb (the owner's example, carried on).
select pg_temp.set_plan(pg_temp.s('palm'), 'paid', '2099-02-28', null, 30);
select pg_temp.as_user('a0');
select is(admin_activate(pg_temp.s('palm'), 1, 5000, 'Bank transfer', 'bank'), '2099-03-30'::date,
  'a month more on a plan that started on the 30th ends 30 Mar');
select is(admin_activate(pg_temp.s('palm'), 1, 5000, 'Bank transfer', 'bank'), '2099-04-30'::date, 'and another 30 Apr');
select pg_temp.as_admin();
select is((select anchor_day::int from subscriptions where business_id = pg_temp.s('palm')), 30, 'the plan keeps its day');
select is((select array_agg(paid_from || ' → ' || paid_until order by event_no) from plan_events
           where business_id = pg_temp.s('palm') and kind = 'activate'),
  array['2099-03-01 → 2099-03-30', '2099-03-31 → 2099-04-30'], 'each payment records the day its time starts');
select is((select array_agg(i.period_from || ' → ' || i.period_to order by e.event_no)
           from plan_invoices i join plan_events e on e.id = i.event_id where i.business_id = pg_temp.s('palm')),
  array['2099-03-01 → 2099-03-30', '2099-03-31 → 2099-04-30'], 'and the invoices print those periods');

-- 2b. A plan paid before the change (no day yet) keeps its end; the next month runs from the day after it.
select pg_temp.set_plan(pg_temp.s('cedar'), 'paid', '2099-01-12', null, null);
select pg_temp.as_user('a0');
select is(admin_activate(pg_temp.s('cedar'), 1, 5000, 'Bank transfer'), '2099-02-13'::date,
  'paid to 12 Jan before the change: a month more runs 13 Jan to 13 Feb');
select pg_temp.as_admin();
select is((select anchor_day::int from subscriptions where business_id = pg_temp.s('cedar')), 13, 'the 13th is its day from then on');

-- 2c. Free time first: the paid time starts the day after it ends.
select pg_temp.set_plan(pg_temp.s('blue'), 'trial', null, '2099-02-28', null);
select pg_temp.as_user('a0');
select is(admin_activate(pg_temp.s('blue'), 1, 5000, 'Bank transfer'), '2099-04-01'::date,
  'free to 28 Feb: a month paid runs 1 Mar to 1 Apr');

-- 2d. A plan that ended starts again from today, on today's day.
select pg_temp.as_admin();
select pg_temp.set_plan(pg_temp.s('oak'), 'paid', business_today(pg_temp.s('oak')) - 1, null, 30);
select set_config('t.today', business_today(pg_temp.s('oak'))::text, false);
select pg_temp.as_user('a0');
select admin_activate(pg_temp.s('oak'), 1, 5000, 'Bank transfer');
select pg_temp.as_admin();
select is((select row(paid_until, anchor_day)::text from subscriptions where business_id = pg_temp.s('oak')),
  row(plan_end(current_setting('t.today')::date, extract(day from current_setting('t.today')::date)::int, 1),
      extract(day from current_setting('t.today')::date)::int)::text,
  'an ended plan starts again from today, with today as its day');

-- ── 3. Settled by the order events were recorded in, not the clock ──────────────────────────────────────────────────
select ok(plan_event_after(2, '2026-12-17 10:00', 1, '2026-12-17 10:05'), 'a later number is after, even if its time reads earlier');
select ok(not plan_event_after(1, '2026-12-17 10:05', 2, '2026-12-17 10:00'), 'an earlier number is not, even if its time reads later');
select ok(plan_event_after(7, '2026-01-01', null, '2026-12-01') and not plan_event_after(null, '2026-12-01', 7, '2026-01-01'),
  'a numbered event came after every event from before the change');
select ok(plan_event_after(null, '2026-12-02', null, '2026-12-01') and not plan_event_after(null, '2026-12-01', null, '2026-12-02'),
  'two events from before the change: by their times, as before');

-- 3a. The check that failed once: the clock reads the payment a minute before the request. It still settles it.
select pg_temp.as_user('b5');
select request_plan(pg_temp.s('fig'), 1, null);
select pg_temp.as_user('a0');
select admin_activate(pg_temp.s('fig'), 1, 5000, 'Bank transfer');
select pg_temp.as_admin();
update plan_events set created_at = (select created_at from plan_events where business_id = pg_temp.s('fig') and kind = 'request')
                                    - interval '1 minute'
where business_id = pg_temp.s('fig') and kind = 'activate';
select pg_temp.as_user('b5');
select is(plan_status(pg_temp.s('fig')) ->> 'requested_at', null, 'the request is settled');
select pg_temp.as_admin();
select is((select count(*)::int from waiting_request(pg_temp.s('fig'))), 0, 'nothing waits');
select pg_temp.as_user('a0');
select is((select requested_months from admin_salons() where business_id = pg_temp.s('fig')), null, 'the salon list shows no request');
select is((select count(*)::int from jsonb_array_elements(admin_coming_up() -> 'requests') x where x ->> 'name' = 'Fig Salon'), 0,
  'nor does Coming up');
select is(admin_salon_prices(pg_temp.s('fig')) ->> 'request', null, 'nor the salon''s prices');
select pg_temp.as_user('b5');
select lives_ok(format($$ select request_plan('%s', 6, null) $$, pg_temp.s('fig')), 'the owner can ask again');

-- 3b. The other way round: a payment recorded before the request, its time reading after it, does not settle it.
select pg_temp.as_user('a0');
select admin_activate(pg_temp.s('elm'), 1, 5000, 'Bank transfer');
select pg_temp.as_user('b6');
select request_plan(pg_temp.s('elm'), 6, null);
select pg_temp.as_admin();
update plan_events set created_at = (select created_at from plan_events where business_id = pg_temp.s('elm') and kind = 'request')
                                    + interval '1 minute'
where business_id = pg_temp.s('elm') and kind = 'activate';
select pg_temp.as_user('b6');
select isnt(plan_status(pg_temp.s('elm')) ->> 'requested_at', null, 'a payment recorded before the request leaves it waiting');

-- 3c. Events from before the change have no number: compared by time, as they were. A new payment settles an old
-- request whatever the clock says.
select pg_temp.as_admin();
insert into plan_events (business_id, kind, months, amount_minor, currency, created_at, event_no)
values (pg_temp.s('birch'), 'activate', 1, 0, 'AED', now() - interval '2 days', null),
       (pg_temp.s('birch'), 'request', 6, 30000, 'AED', now() + interval '1 day', null);
select is((select count(*)::int from waiting_request(pg_temp.s('birch'))), 1, 'an old request after an old payment waits, as before');
select pg_temp.as_user('a0');
select admin_activate(pg_temp.s('birch'), 6, 30000, 'Bank transfer');
select pg_temp.as_admin();
select is((select count(*)::int from waiting_request(pg_temp.s('birch'))), 0, 'a new payment settles it, though the clock reads it later');

select * from finish();
rollback;
