-- Platform console, still-open brief of 29 Nov (migration 153), Part 3.4: terms and consent records. Signing up accepts
-- the terms of the day (a staff login accepts nothing); new terms are accepted again at sign-in, with the date the app
-- showed; WhatsApp and marketing, yes or no, from sign-up, Profile or the sheet, each a record of its own that is never
-- changed; the console reads a salon's owners' records and sets the terms date with a reason. Made-up names; undone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001140' || p)::uuid $$;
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
create function pg_temp.mine(p text) returns jsonb language plpgsql as $$
declare
  v jsonb;
begin
  perform pg_temp.as_user(p);
  v := my_consents();
  perform pg_temp.as_admin();
  return v;
end $$;

-- Layla signs up with her mobile and "OK to message me on WhatsApp"; Omar without a number; Noor is a staff login.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values
  (pg_temp.u('a0'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'terms-a0@test.local',
   crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{"display_name": "Platform"}'),
  (pg_temp.u('b1'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'terms-b1@test.local',
   crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
   '{"display_name": "Layla Palm", "phone": "+971501234567", "whatsapp_ok": "true"}'),
  (pg_temp.u('b2'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'terms-b2@test.local',
   crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{"display_name": "Omar Cedar"}'),
  (pg_temp.u('c0'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'noor@palm114.staff.internal',
   crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{"display_name": "Noor"}');
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
select pg_temp.as_user('b1');
select set_config('t.palm', (create_business(json_build_object('business_name', 'Palm Salon', 'owner_name', 'Layla Palm',
  'mode', 'ladies', 'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id'), false);
select pg_temp.as_admin();

-- 1. Signing up.
select is((select string_agg(kind || ' ' || granted || ' ' || coalesce(version::text, '-') || ' ' || source, ', ' order by kind)
           from consents where user_id = pg_temp.u('b1')),
  'terms true 2026-11-29 sign_up, whatsapp true - sign_up', 'signing up: the terms of the day, and her WhatsApp yes');
select is((select count(*)::int from consents where user_id = pg_temp.u('b2') and kind = 'terms'), 1, 'Omar too');
select is((select count(*)::int from consents where user_id = pg_temp.u('c0')), 0, 'a staff login accepts nothing');
select is(pg_temp.mine('b1') ->> 'needs_terms', 'false', 'nothing to accept now');
select is(pg_temp.mine('c0') ->> 'needs_terms', 'false', 'nor for staff');
select is(terms_version(), '2026-11-29'::date, 'the date of the current terms');
set local role anon;
select is(terms_version(), '2026-11-29'::date, 'anyone can read it (the Terms page)');
select pg_temp.as_admin();

-- 2. Never changed, never deleted (except with the account).
select throws_ok(format($$ update consents set granted = false where user_id = '%s' $$, pg_temp.u('b1')), '42501', 'append_only', 'never changed');
select throws_ok(format($$ delete from consents where user_id = '%s' $$, pg_temp.u('b1')), '42501', 'append_only', 'never deleted');
select pg_temp.as_user('b1');
select is((select count(*)::int from consents), 2, 'Layla reads her own records');
select throws_ok($$ insert into consents (user_id, kind, granted, source) values (auth.uid(), 'marketing', true, 'profile') $$,
  '42501', null, 'but cannot write them');

-- 3. New terms: set from the console with a reason; everyone is asked again.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_change_legal_page('terms', current_date, true, 'New wording') $$, '42501', 'not_allowed', 'an owner cannot set it');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_change_legal_page('terms', '2026-11-01', true, 'Older') $$, '22023', 'invalid_setting', 'not before the current terms');
select throws_ok($$ select admin_change_legal_page('terms', current_date + 2, true, 'Future') $$, '22023', 'invalid_setting', 'not in the future');
select throws_ok($$ select admin_change_legal_page('terms', current_date, true, 'x') $$, '22023', 'reason_required', 'a reason');
select is(admin_change_legal_page('terms', (now() at time zone 'Asia/Dubai')::date, true, 'New refunds section') ->> 'terms_version',
  ((now() at time zone 'Asia/Dubai')::date)::text, 'set');
select pg_temp.as_admin();
select is((select (before ->> 'terms_version') || ' → ' || (after ->> 'terms_version') || ' · ' || (after ->> 'reason')
           from platform_audit where action = 'settings:terms' and created_at >= now()),
  '2026-11-29 → ' || (now() at time zone 'Asia/Dubai')::date || ' · New refunds section', 'in Changes');
select is(pg_temp.mine('b1') ->> 'needs_terms', 'true', 'Layla is asked again');
select is(pg_temp.mine('c0') ->> 'needs_terms', 'false', 'staff are not');

-- 4. Accepted at sign-in: the date shown must be the current one; the ticks as she chose.
select pg_temp.as_user('b1');
select throws_ok($$ select accept_terms('2026-11-29') $$, '22023', 'terms_changed', 'the old terms are not enough');
select is(accept_terms((now() at time zone 'Asia/Dubai')::date, null, true) ->> 'needs_terms', 'false', 'accepted');
select pg_temp.as_admin();
select is((select string_agg(kind || ' ' || granted || ' ' || source, ', ' order by created_at) from consents
           where user_id = pg_temp.u('b1') and source = 'sign_in'), 'terms true sign_in, marketing true sign_in',
  'the terms and her marketing yes, from the sheet; WhatsApp left as it was');
select pg_temp.as_user('c0');
select throws_ok(format($$ select accept_terms('%s') $$, (now() at time zone 'Asia/Dubai')::date), '42501', 'not_allowed', 'staff do not accept');

-- 5. Profile: WhatsApp and marketing, yes or no; WhatsApp needs a number.
select pg_temp.as_user('b1');
select is(set_my_consent('whatsapp', false) ->> 'whatsapp_ok', 'false', 'WhatsApp no');
select is(set_my_consent('marketing', false) ->> 'marketing_ok', 'false', 'marketing no');
select set_my_consent('marketing', false);
select pg_temp.as_user('b2');
select throws_ok($$ select set_my_consent('whatsapp', true) $$, '22023', 'phone_required', 'no number, no WhatsApp');
select pg_temp.as_admin();
select is((select string_agg(kind || ' ' || granted, ', ' order by created_at) from consents where user_id = pg_temp.u('b1') and source = 'profile'),
  'whatsapp false, marketing false', 'each change a record; the same answer twice is one');

-- 6. The console: the salon's owners and their records.
select pg_temp.as_user('b1');
select throws_ok(format($$ select admin_salon_consents('%s') $$, current_setting('t.palm')), '42501', 'not_allowed', 'not for owners');
select pg_temp.as_user('a0');
select is((select r ->> 'name' || ' · ' || (r ->> 'accepted_version') || ' · ' || (r ->> 'whatsapp_ok') || ' · ' || jsonb_array_length(r -> 'history')
           from jsonb_array_elements(admin_salon_consents(current_setting('t.palm')::uuid)) r),
  'Layla Palm · ' || (now() at time zone 'Asia/Dubai')::date || ' · false · 6', 'the owner, the terms she accepted, her choices and their history');

-- 7. Deleted with the account, if it ever is.
select pg_temp.as_admin();
delete from auth.users where id = pg_temp.u('b2');
select is((select count(*)::int from consents where user_id = pg_temp.u('b2')), 0, 'gone with the account');

select * from finish();
rollback;
