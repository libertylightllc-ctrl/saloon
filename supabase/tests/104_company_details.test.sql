-- Platform console, still-open brief of 29 Nov (migration 130), Part 1: the company details. Only platform owners
-- read all of them and save them (each save in Changes: only what changed, old → new, the reason); anyone, also a
-- visitor who is not signed in, reads what the website shows (not the licence date or the TRN); the licence reminder
-- is claimed once per licence date, from 30 days before it. A made-up company: the real one is typed in by its owner.
-- Only this test's own lines in Changes are counted (written since it began: other runs leave theirs).
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000104' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'company-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000104' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set company_name = '', company_name_ar = '', company_type = '', company_authority = '',
  licence_number = '', licence_expires_on = null, company_address = '', company_address_ar = '', company_trn = '',
  support_email = '', support_phone = '', support_hours = '', licence_reminded_for = null where id;

create function pg_temp.full() returns jsonb language sql as $$
  select jsonb_build_object(
    'company_name', '  Cedar Labs FZ-LLC ', 'company_name_ar', 'سيدر لابز', 'company_type', 'Limited Liability Company',
    'company_authority', 'Palm Free Zone', 'licence_number', '1234567.01', 'licence_expires_on', '2027-06-30',
    'company_address', 'Palm Tower, 3rd floor, Dubai, U.A.E.', 'company_address_ar', 'برج بالم، الطابق الثالث، دبي',
    'company_trn', '100 2003 0040 0050', 'support_email', ' Help@Cedar.test ', 'support_phone', '00971 4 123 4567',
    'support_hours', 'Sun–Thu 9:00–18:00')
$$;

-- 1. Nothing set yet: the website reads empty lines (each hidden).
select pg_temp.as_anon();
select is(site_company()->>'company_name', '', 'nothing set: the website gets an empty name');
select ok(not (site_company() ? 'licence_expires_on'), 'the website never gets the licence date');
select ok(not (site_company() ? 'company_trn'), 'or the TRN');
select throws_ok($$ select admin_set_company('{"company_name": "X"}') $$, '42501', null, 'a visitor cannot save it');
select throws_ok($$ select admin_company() $$, '42501', null, 'or read all of it');

-- 2. A salon owner who is not a platform owner: refused.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_set_company('{"company_name": "X"}') $$, 'not_allowed', 'a salon login cannot save it');
select throws_ok($$ select admin_company() $$, 'not_allowed', 'or read all of it');

-- 3. A platform owner saves it: trimmed, the phone and TRN without spaces, the email in small letters.
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_company(pg_temp.full(), 'Company registered') $$, 'a platform owner saves it');
select is(admin_company()->>'company_name', 'Cedar Labs FZ-LLC', 'the name, trimmed');
select is(admin_company()->>'support_phone', '+97141234567', 'the phone as +97141234567');
select is(admin_company()->>'company_trn', '100200300400050', 'the TRN without spaces');
select is(admin_company()->>'support_email', 'help@cedar.test', 'the email trimmed, in small letters');
select is(admin_company()->>'licence_expires_on', '2027-06-30', 'the licence date');
select is(site_company()->>'company_name_ar', 'سيدر لابز', 'anyone reads the Arabic name');
select is(site_company()->>'licence_number', '1234567.01', 'and the licence number');

-- 4. Changes: only what changed, with the reason.
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:company' and created_at >= now()), 1, 'one line in Changes');
select is((select after->>'reason' from platform_audit where action = 'settings:company' and created_at >= now()), 'Company registered', 'with the reason');
select is((select before->>'company_name' from platform_audit where action = 'settings:company' and created_at >= now()), '', 'the name before: empty');
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_company(pg_temp.full() || '{"support_hours": "Mon–Fri 9:00–17:00"}') $$,
  'a second save, only the hours changed, no reason');
select pg_temp.as_admin();
select is((select after - 'reason' from platform_audit where action = 'settings:company' and created_at >= now() and not (after ? 'company_name')),
  '{"support_hours": "Mon–Fri 9:00–17:00"}'::jsonb, 'Changes gets only the hours');
select pg_temp.as_user('a0');
select lives_ok($$ select admin_set_company(pg_temp.full() || '{"support_hours": "Mon–Fri 9:00–17:00"}') $$, 'saved again, unchanged');
select pg_temp.as_admin();
select is((select count(*)::int from platform_audit where action = 'settings:company' and created_at >= now()), 2, 'nothing changed: no new line');

-- 5. Wrong values are refused, and nothing is saved.
select pg_temp.as_user('a0');
select throws_ok($$ select admin_set_company(pg_temp.full() || '{"support_email": "not an email"}') $$, 'invalid_email', 'a wrong email');
select throws_ok($$ select admin_set_company(pg_temp.full() || '{"support_phone": "050 123"}') $$, 'invalid_phone', 'a phone without the country code');
select throws_ok($$ select admin_set_company(pg_temp.full() || '{"company_trn": "12345"}') $$, 'invalid_trn', 'a TRN that is not 15 digits');
select throws_ok($$ select admin_set_company(pg_temp.full() || '{"licence_expires_on": "31/02/2027"}') $$, 'invalid_setting', 'a wrong date');
select is(admin_company()->>'support_email', 'help@cedar.test', 'nothing was saved');

-- 6. The licence reminder: not before 30 days, then once for that date; a new date gets its own; unclaimed on failure.
select pg_temp.as_admin();
update platform_settings set licence_expires_on = pg_temp.today() + 31 where id;
select is((select count(*)::int from claim_licence_reminder()), 0, '31 days before: no reminder yet');
update platform_settings set licence_expires_on = pg_temp.today() + 30 where id;
select is((select days_left from claim_licence_reminder()), 30, '30 days before: the reminder, to the platform owners');
select is((select count(*)::int from claim_licence_reminder()), 0, 'once only');
select unclaim_licence_reminder();
update platform_settings set licence_expires_on = pg_temp.today() - 2 where id;
select is((select array_to_string(admin_emails, ',') || ' ' || days_left from claim_licence_reminder()),
  'company-a0@test.local -2', 'not sent (or a new date, here already past): claimed again, to the platform owner');

select * from finish();
rollback;
