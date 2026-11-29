-- Platform console, still-open brief of 29 Nov (migration 139), Part 3.3: how long a closed salon's data is kept.
-- Console → Settings → Data: N months (12 at first; 3 to 120, with a reason, in Changes) and where the data is stored.
-- Daily, closed salons whose time is up within 30 days get a day (N months after closing, never sooner than 30 days
-- from now), their owners an email saying so (test salons' are not emailed), Changes a line. Kept from the console:
-- not taken again for that closing. Kept longer: those no longer due wait again. Made-up names; all undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001130' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'keep-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
       jsonb_build_object('display_name', 'Owner ' || x)
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001130' || p)::uuid $$;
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
-- A salon, closed p_closed ago (null: open).
create function pg_temp.salon(p_user text, p_name text, p_closed interval) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner', 'mode', 'ladies',
        'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  if p_closed is not null then
    update businesses set closed_at = now() - p_closed where id = v;
  end if;
  return v;
end $$;
create function pg_temp.waiting(p_name text) returns text language sql as $$
  select coalesce((select d.source || ' ' || ((d.delete_after at time zone 'Asia/Dubai')::date - (now() at time zone 'Asia/Dubai')::date)
                   from salon_deletions d join businesses b on b.id = d.business_id
                   where b.name = p_name and d.ended_at is null), 'none')
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
-- Pearl Cuts closed 14 months ago; Oak Fade 11 months and 20 days ago (its 12 months end in 10 days); Reef Barbers
-- 6 months ago; Sand Studio (a test salon) 13 months ago; Blue Comb is open.
select pg_temp.salon('b1', 'Pearl Cuts', interval '14 months');
select pg_temp.salon('b2', 'Oak Fade', interval '11 months 20 days');
select pg_temp.salon('b3', 'Reef Barbers', interval '6 months');
select pg_temp.salon('b4', 'Sand Studio', interval '13 months');
select pg_temp.salon('b5', 'Blue Comb', null);
insert into test_salons (business_id, test) select id, true from businesses where name = 'Sand Studio';
select set_config('t.pearl', (select id::text from businesses where name = 'Pearl Cuts'), false);

-- 1. The card: platform owners only; 12 months at first; where the data is.
select pg_temp.as_user('b5');
select throws_ok('select admin_data_settings()', '42501', 'not_allowed', 'a salon owner cannot see it');
select throws_ok($$ select admin_set_retention(24, 'Longer') $$, '42501', 'not_allowed', 'nor change it');
select pg_temp.as_user('a0');
select is(admin_data_settings() ->> 'retention_months', '12', '12 months at first');
select is(admin_data_settings() ->> 'region', 'Seoul, South Korea (ap-northeast-2)', 'where the data is stored');

-- 2. Daily: the salons whose time is up within 30 days.
select pg_temp.as_admin();
select is(schedule_retention_deletions(), 3, 'three are due');
select is(pg_temp.waiting('Pearl Cuts'), 'retention 30', 'long past: deleted in 30 days, after the email');
select is(pg_temp.waiting('Oak Fade'), 'retention 30', 'ends in 10 days: still 30 days after the email');
select is(pg_temp.waiting('Sand Studio'), 'retention 30', 'a test salon too');
select is(pg_temp.waiting('Reef Barbers') || ' · ' || pg_temp.waiting('Blue Comb'), 'none · none', 'not one closed 6 months ago, nor an open one');
select is((select string_agg(e.kind || ' ' || (e.data ->> 'months') || ' ' || (e.data ->> 'delete_on'), ', ')
           from owner_emails e join businesses b on b.id = e.business_id where b.name = 'Pearl Cuts'),
  'salon_retention 12 ' || ((now() + interval '30 days') at time zone 'Asia/Dubai')::date, 'its owner is emailed: how long, and the day');
select is((select count(*)::int from owner_emails e join businesses b on b.id = e.business_id where b.name = 'Sand Studio'), 0,
  'a test salon''s owner is not');
select is((select after ->> 'source' || ' ' || (after ->> 'months') from platform_audit p join businesses b on b.id = p.business_id
           where b.name = 'Oak Fade' and p.action = 'salon:delete_data'), 'retention 12', 'in Changes');
select is(schedule_retention_deletions(), 0, 'once');
select pg_temp.as_user('a0');
select is((admin_data_settings() ->> 'waiting')::int >= 3, true, 'the card counts those waiting');

-- 3. Kept from the console: not taken again for that closing. Reopened and closed again: counted from then.
select admin_keep_salon_data(current_setting('t.pearl')::uuid, 'The owner wants it kept');
select pg_temp.as_admin();
select is(schedule_retention_deletions(), 0, 'kept stays kept');
select is(pg_temp.waiting('Pearl Cuts'), 'none', 'nothing waiting');
-- Kept 14 months ago, then reopened and closed again 13 months ago.
update salon_deletions set created_at = now() - interval '14 months' where business_id = current_setting('t.pearl')::uuid;
update businesses set closed_at = now() - interval '13 months' where name = 'Pearl Cuts';
select is(schedule_retention_deletions(), 1, 'a new closing counts again');

-- 4. Changed: with a reason, in Changes; kept longer, those no longer due wait again.
select pg_temp.as_user('a0');
select throws_ok($$ select admin_set_retention(2, 'Shorter') $$, '22023', 'invalid_setting', 'not under 3 months');
select throws_ok($$ select admin_set_retention(121, 'Longer') $$, '22023', 'invalid_setting', 'nor over 120');
select throws_ok($$ select admin_set_retention(24, 'x') $$, '22023', 'reason_required', 'a reason');
select is(admin_set_retention(24, 'Our lawyer said two years') ->> 'retention_months', '24', 'saved');
select pg_temp.as_admin();
select is((select (before ->> 'retention_months') || ' → ' || (after ->> 'retention_months') || ' · ' || (after ->> 'reason') || ' · '
                  || (after ->> 'waiting_again') from platform_audit where action = 'settings:retention' and created_at >= now()),
  '12 → 24 · Our lawyer said two years · 3', 'in Changes, with how many wait again');
select is(pg_temp.waiting('Oak Fade') || ' · ' || pg_temp.waiting('Pearl Cuts'), 'none · none', 'no longer due: waiting again');
select is(schedule_retention_deletions(), 0, 'not due under 24 months');

-- 5. The daily job runs at night; nobody signed in can run it.
select is((select schedule from cron.job where jobname = 'retention-deletions'), '50 3 * * *', 'every night');
select pg_temp.as_user('a0');
select throws_ok('select schedule_retention_deletions()', '42501', null, 'only the scheduled job runs it');

select * from finish();
rollback;
