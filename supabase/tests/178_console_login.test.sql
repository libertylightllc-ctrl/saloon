-- The Console's own login (migration 20261231000248).
-- 1. A login as before keeps its way. 2. A marked login needs the code. 3. Every Console function asks. 4. No salon.
-- 5. Password, email, authenticator app: only after the code. 6. Backup codes. 7. The emails.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
-- 0: the Console login; 1: a salon owner who may open the Console as today; 2: a salon owner; 3: nobody special.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001780a' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'door178-' || n || '@test.local',
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}' from generate_series(0, 3) n;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000001780a' || n)::uuid $$;
create function pg_temp.s(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-0000001780b' || n)::uuid $$;
-- The sign-in of person p_n: its level, and how long ago the code was typed.
create function pg_temp.as_user(p_n int, p_aal text default 'aal1', p_code_ago interval default null, p_session uuid default null) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.u(p_n), 'role', 'authenticated', 'aal', p_aal, 'session_id', coalesce(p_session, pg_temp.s(p_n)),
    'amr', case when p_code_ago is null and p_aal = 'aal2' then jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now() - interval '1 hour')::bigint))
           when p_code_ago is null then '[{"method":"password","timestamp":1}]'::jsonb
           else jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now() - p_code_ago)::bigint)) end)::text, true);
  perform set_config('role', 'authenticated', true); end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$ begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
insert into auth.sessions (id, user_id, created_at, updated_at, aal) select pg_temp.s(n), pg_temp.u(n), now(), now(), 'aal1' from generate_series(0, 3) n;
create function pg_temp.app(p_n int, p_status text default 'verified') returns void language sql as $$
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), pg_temp.u(p_n), gen_random_uuid()::text, 'totp', p_status::auth.factor_status, now(), now(), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ') $$;
-- What that app shows now: worked out from the key itself, not with the function that is tested. p_off: other steps of 30 seconds.
create function pg_temp.code(p_off int default 0) returns text language sql volatile as $$
  select lpad(((('x' || encode(substr(m, (get_byte(m, 19) & 15) + 1, 4), 'hex'))::bit(32)::bigint & 2147483647) % 1000000)::text, 6, '0')
  from (select hmac(int8send(floor(extract(epoch from clock_timestamp()) / 30)::bigint + p_off), '12345678901234567890'::bytea, 'sha1') m) x $$;
create function pg_temp.wrong() returns text language sql volatile as $$
  select c from unnest(array['111111', '222222', '333333', '444444', '555555', '666666', '777777']) c
  where c not in (select pg_temp.code(o) from generate_series(-3, 3) o) limit 1 $$;
-- Supabase asks for a challenge before it looks at a code.
create function pg_temp.challenge(p_factor uuid) returns void language sql as $$
  insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (gen_random_uuid(), p_factor, now(), '127.0.0.1') $$;
delete from platform_admins;
select pg_temp.as_user(1);
select create_business('{"business_name":"Door Salon A","owner_name":"Owner A","mode":"gents"}');
select pg_temp.as_user(2);
select create_business('{"business_name":"Door Salon B","owner_name":"Owner B","mode":"gents"}');
select pg_temp.as_admin();

-- 1. As before -----------------------------------------------------------------------------------------------------------
insert into platform_admins (user_id) values (pg_temp.u(0)), (pg_temp.u(1));
select pg_temp.as_user(1);
select ok(is_platform_admin(), 'a login that is not marked opens the Console as before');
select is(console_door() ->> 'salon', 'true', 'the Console address sees that it belongs to a salon');
select pg_temp.as_user(2);
select ok(not is_platform_admin(), 'a salon owner does not');
select is(console_door(), '{"console": false}'::jsonb, 'and hears nothing else');
select throws_ok($$ select console_allow('password') $$, '42501', 'code_needed', 'a salon owner gets no permit');
select throws_ok($$ select console_new_codes() $$, '42501', 'code_needed', 'no codes');
select throws_ok($$ select console_use_backup_code('AAAAA-AAAAA') $$, '42501', 'not_allowed', 'and may not try one');
select pg_temp.as_admin();
select lives_ok($$ update auth.users set encrypted_password = 'x' where id = pg_temp.u(1) $$, 'an owner who may open the Console changes the password as before');
select lives_ok($$ update auth.users set email = 'door178-new@test.local' where id = pg_temp.u(1) $$, 'and the email');
select is((select count(*)::int from console_login_events), 0, 'without an email of ours');

-- 2. Marked: the code ----------------------------------------------------------------------------------------------------
update platform_admins set second_step = true where user_id = pg_temp.u(0);
select pg_temp.as_user(0);
select ok(not is_platform_admin(), 'a new Console login opens nothing before an app is connected');
select is(console_door() - 'codes_left', '{"console":true,"salon":false,"must":true,"factor":false,"may_connect":true,"ended":false}'::jsonb, 'it may connect one');
select pg_temp.as_admin();
select lives_ok($$ update auth.users set encrypted_password = 'first' where id = pg_temp.u(0) $$, 'until then the password can still be set in Supabase');
delete from console_login_events;
select lives_ok($$ select pg_temp.app(0) $$, 'the first app is connected without a permit');
select is((select string_agg(what, ',') from console_login_events), 'authenticator_added', 'and its inbox hears of it');
select pg_temp.as_user(0);
select ok(not is_platform_admin(), 'the password alone does not open the Console');
select is(console_door() - 'codes_left', '{"console":true,"salon":false,"must":true,"factor":true,"may_connect":false,"ended":false}'::jsonb, 'the door asks for the code');
select pg_temp.as_user(0, 'aal2', '1 minute');
select ok(is_platform_admin(), 'with the code it opens');
select pg_temp.as_user(0, 'aal2', '1 minute');
select set_config('request.jwt.claims', replace(current_setting('request.jwt.claims'), 'totp', 'recovery'), true);
select ok(not is_platform_admin(), 'only the code of the app counts, no other second step');
select pg_temp.as_user(0, 'aal2', '1 minute', gen_random_uuid());
select ok(not is_platform_admin(), 'not for a sign-in that was ended');
select pg_temp.as_user(0, 'aal2', '1 minute', pg_temp.s(2));
select ok(not is_platform_admin(), 'not with the sign-in of another person');
select pg_temp.as_admin();
update auth.sessions set created_at = now() - interval '30 days 1 minute' where id = pg_temp.s(0);
select pg_temp.as_user(0, 'aal2', '1 minute');
select ok(not is_platform_admin(), 'not after 30 days');
select is(console_door() ->> 'ended', 'true', 'the door says so');
select pg_temp.as_admin();
update auth.sessions set created_at = now() - interval '29 days' where id = pg_temp.s(0);
select pg_temp.as_user(0, 'aal2', '29 days');
select ok(is_platform_admin(), 'on day 29 it still opens');
select pg_temp.as_admin();

-- 3. Every function of the Console asks -----------------------------------------------------------------------------------
create function pg_temp.answers(p_n int, p_aal text) returns text language plpgsql as $$
declare f record; bad text := ''; n int := 0; v_state text; v_msg text;
begin
  for f in select p.oid, p.proname, format('select public.%I(%s)', p.proname, (select string_agg('null::' || format_type(t, null), ', ' order by o) from unnest(p.proargtypes) with ordinality x(t, o))) q
           from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and has_function_privilege('authenticated', p.oid, 'execute') order by 2 loop
    n := n + 1;
    perform pg_temp.as_user(p_n, p_aal);
    begin
      execute f.q;
      if f.proname not in ('admin_console_news', 'admin_console_seen') then bad := bad || f.proname || ' answered; '; end if;
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
      if v_state <> '42501' then bad := bad || f.proname || ' ' || v_state || ' ' || v_msg || '; '; end if;
    end;
    perform pg_temp.as_admin();
  end loop;
  return case when n < 90 then 'only ' || n || ' functions' else bad end;
end $$;
select is(pg_temp.answers(0, 'aal1'), '', 'the Console login without the code: no Console function answers');
select is(pg_temp.answers(2, 'aal1'), '', 'a salon owner: none');
select is(pg_temp.answers(2, 'aal2'), '', 'a salon owner with an authenticator app: none');
-- (the two new salons above left an alert each)
update platform_admins set alerts_seen_at = now() - interval '1 day';
select pg_temp.as_user(0);
select is(admin_console_news(), 0, 'the bell stays silent without the code');
select pg_temp.as_user(0, 'aal2');
select cmp_ok(admin_console_news(), '>=', 1, 'and counts with it');
select pg_temp.as_admin();

-- 3b. Who reads the list "platform_admins" itself ---------------------------------------------------------------------------
-- Of the functions a signed-in person can call: only the check, and the three of the sign-in pages before the code. Every
-- other one that names the list also asks the check. A new function that forgets it makes this test red.
select is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '\mplatform_admins\M' and p.prosrc !~ '\mis_platform_admin\M'
             and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  'console_check_code,console_door,console_use_backup_code,is_platform_admin', 'only these read the list without asking for the code');
select is((select string_agg(p.proname, ',' order by p.proname) from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prosrc ~ '\mis_platform_admin\M' and p.proname !~ '^admin_'
             and has_function_privilege('authenticated', p.oid, 'execute')),
  'card_checkout_start,may_read_import_file', 'the ones with another name that ask the check');
select is((select count(*)::int from pg_policies where coalesce(qual, '') || coalesce(with_check, '') ~ '\mplatform_admins\M'), 0, 'no rule of a table or of the files reads the list itself');
select is((select string_agg(tablename, ',' order by tablename) from pg_policies where coalesce(qual, '') || coalesce(with_check, '') ~ '\mis_platform_admin\M'),
  'card_payments,consents,owner_contacts', 'three tables ask the check');
select ok(not has_table_privilege('authenticated', 'platform_admins', 'select'), 'the list itself is closed');
-- With only the password each of them gives nothing; with the code it does.
insert into consents (user_id, kind, granted, source) values (pg_temp.u(2), 'marketing', true, 'profile');
insert into owner_contacts (user_id, phone) values (pg_temp.u(2), '+971500000178') on conflict do nothing;
insert into card_payments (business_id, mode, months, amount_minor) select m.business_id, 'test', 3, 100 from members m where m.user_id = pg_temp.u(2);
insert into import_requests (business_id, branch_id, about, file_path, status) select m.business_id, b.id, 'customers', 'door178/file.csv', 'working' from members m join branches b on b.business_id = m.business_id where m.user_id = pg_temp.u(2);
insert into import_file_reads (request_id, business_id, admin_id, admin_name) select id, business_id, pg_temp.u(0), 'Console' from import_requests where file_path = 'door178/file.csv';
select pg_temp.put('biz', (select business_id::text from members where user_id = pg_temp.u(2)));
select pg_temp.put('branch', (select b.id::text from branches b where b.business_id = pg_temp.g('biz')::uuid limit 1));
select pg_temp.put('request', (select id::text from import_requests where file_path = 'door178/file.csv'));
update platform_admins set alerts_seen_at = '2020-01-01' where user_id = pg_temp.u(0);
create function pg_temp.seen() returns text language plpgsql as $$
declare v text := '';
begin
  if exists (select 1 from consents where user_id = pg_temp.u(2)) then v := v || 'consents '; end if;
  if exists (select 1 from owner_contacts where user_id = pg_temp.u(2)) then v := v || 'contacts '; end if;
  if exists (select 1 from card_payments where business_id = pg_temp.g('biz')::uuid) then v := v || 'payments '; end if;
  if may_read_import_file('door178/file.csv') then v := v || 'file '; end if;
  begin
    perform import_lists(pg_temp.g('branch')::uuid, pg_temp.g('request')::uuid);
    v := v || 'import ';
  exception when insufficient_privilege then null; end;
  perform admin_console_seen();
  return v;
end $$;
select pg_temp.as_user(0);
select is(pg_temp.seen(), '', 'the Console login without the code sees no terms, no contact, no payment, no file and no import');
select pg_temp.as_admin();
select is((select alerts_seen_at from platform_admins where user_id = pg_temp.u(0)), '2020-01-01'::timestamptz, 'and marks no alert as read');
select pg_temp.as_user(0, 'aal2');
select is(pg_temp.seen(), 'consents contacts payments file import ', 'with the code it sees each');
select pg_temp.as_admin();
select ok((select alerts_seen_at from platform_admins where user_id = pg_temp.u(0)) > '2020-01-02', 'and marks the alerts as read');

-- 4. No salon --------------------------------------------------------------------------------------------------------------
select pg_temp.as_user(0, 'aal2', '1 minute');
select throws_ok($$ select create_business('{"business_name":"No Salon","owner_name":"X","mode":"gents"}') $$, '42501', 'console_login', 'a Console login makes no salon');
select pg_temp.as_admin();
select throws_ok($$ update platform_admins set second_step = true where user_id = pg_temp.u(1) $$, '22023', 'login_has_salon', 'a salon login is never marked');
select pg_temp.as_user(0, 'aal2', '1 minute');
select lives_ok($$ select admin_set_platform_owner('door178-3@test.local', true) $$, 'a second Console login');
select pg_temp.as_admin();
select ok((select second_step from platform_admins where user_id = pg_temp.u(3)), 'needs the code too, from its first minute');
select throws_ok($$ select delete_account_data(pg_temp.u(0)) $$, '42501', 'not_allowed', 'Delete My Account does not delete a Console login');
select is((select count(*)::int from platform_admins where user_id = pg_temp.u(0)), 1, 'it is still there');
select pg_temp.as_user(0, 'aal2', '1 minute');
select lives_ok($$ select admin_set_platform_owner('door178-new@test.local', false) $$, 'the salon login is taken off the Console by the Console login');
select pg_temp.as_user(1);
select ok(not is_platform_admin(), 'and no longer opens it');
select pg_temp.as_user(0, 'aal2', '1 minute');
select throws_ok($$ select admin_set_platform_owner('door178-new@test.local', true) $$, '22023', 'login_has_salon', 'the Console does not put it back');
select throws_ok($$ select admin_set_platform_owner('door178-2@test.local', true) $$, '22023', 'login_has_salon', 'nor any other login with a salon');
select pg_temp.as_admin();
select is((select count(*)::int from platform_admins where user_id in (pg_temp.u(1), pg_temp.u(2))), 0, 'neither is on the list');
update members set active = false where user_id = pg_temp.u(2);
select pg_temp.as_user(0, 'aal2', '1 minute');
select throws_ok($$ select admin_set_platform_owner('door178-2@test.local', true) $$, '22023', 'login_has_salon', 'also when it is switched off in its salon');
select pg_temp.as_admin();
update members set active = true where user_id = pg_temp.u(2);
insert into platform_admins (user_id) values (pg_temp.u(1));
select pg_temp.as_user(1);
select ok(is_platform_admin(), 'the way back for the salon login: one line, and it opens again');
select pg_temp.as_admin();

-- 5. Only after the code -----------------------------------------------------------------------------------------------------
delete from console_login_events;
select throws_ok($$ update auth.users set encrypted_password = 'y' where id = pg_temp.u(0) $$, '42501', 'code_needed', 'no new password without the code');
select throws_ok($$ update auth.users set email = 'other@test.local' where id = pg_temp.u(0) $$, '42501', 'console_email_fixed', 'the address stays');
select throws_ok($$ delete from auth.mfa_factors where user_id = pg_temp.u(0) $$, '42501', 'code_needed', 'the app cannot be removed');
select throws_ok($$ select pg_temp.app(0) $$, '42501', 'code_needed', 'nor a second one connected');
select lives_ok($$ select pg_temp.app(0, 'unverified') $$, 'one that was only started is nothing yet');
select throws_ok($$ update auth.mfa_factors set status = 'verified' where user_id = pg_temp.u(0) and status = 'unverified' $$, '42501', 'code_needed', 'and cannot be finished');
delete from auth.mfa_factors where user_id = pg_temp.u(0) and status = 'unverified';
select lives_ok($$ update auth.users set last_sign_in_at = now(), updated_at = now() where id = pg_temp.u(0) $$, 'signing in is not a change');
select pg_temp.as_user(0, 'aal1', '1 minute');
select throws_ok($$ select console_allow('password') $$, '42501', 'code_needed', 'no permit without the second step');
select pg_temp.as_user(0, 'aal2', '6 minutes');
select throws_ok($$ select console_allow('password') $$, '42501', 'code_needed', 'nor when the code was typed long ago');
select throws_ok($$ select console_new_codes() $$, '42501', 'code_needed', 'nor new backup codes');
select pg_temp.as_admin();
insert into auth.sessions (id, user_id, created_at, updated_at, aal) values ('00000000-0000-0000-0000-0000001780bf', pg_temp.u(0), now(), now(), 'aal2');
select pg_temp.as_user(0, 'aal2', '1 minute');
select lives_ok($$ select console_allow('password') $$, 'with a fresh code');
select pg_temp.as_admin();
select is((select count(*)::int from auth.sessions where user_id = pg_temp.u(0)), 1, 'the other devices are signed out');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.u(2)), 1, 'nobody else is');
select throws_ok($$ delete from auth.mfa_factors where user_id = pg_temp.u(0) $$, '42501', 'code_needed', 'the permit is only for the password');
select lives_ok($$ update auth.users set encrypted_password = 'z' where id = pg_temp.u(0) $$, 'the password changes');
select throws_ok($$ update auth.users set encrypted_password = 'zz' where id = pg_temp.u(0) $$, '42501', 'code_needed', 'once');
select pg_temp.as_user(0, 'aal2', '1 minute');
select lives_ok($$ select console_allow('authenticator') $$, 'a permit for the app');
select pg_temp.as_admin();
select pg_temp.put('old', (select id::text from auth.mfa_factors where user_id = pg_temp.u(0)));
select is(console_door() ->> 'may_connect', null, 'nobody is signed in here');
select lives_ok($$ select pg_temp.app(0) $$, 'the new app is connected');
select is((select count(*)::int from auth.mfa_factors where user_id = pg_temp.u(0) and status = 'verified' and id <> pg_temp.g('old')::uuid), 1, 'the new one is there');
select is((select count(*)::int from auth.mfa_factors where id = pg_temp.g('old')::uuid), 0, 'and the old one went in the same moment');
select throws_ok($$ select pg_temp.app(0) $$, '42501', 'code_needed', 'once');
select pg_temp.as_user(0, 'aal2', '1 minute');
select lives_ok($$ select console_allow('authenticator') $$, 'a permit again');
select is(console_door() ->> 'may_connect', 'true', 'this sign-in may connect another');
select pg_temp.as_user(0, 'aal1', null, pg_temp.s(1));
select is(console_door() ->> 'may_connect', 'false', 'another sign-in may not');
select pg_temp.as_admin();
select lives_ok($$ delete from auth.mfa_factors where user_id = pg_temp.u(0) $$, 'or only remove it');
select pg_temp.as_user(0, 'aal2', '1 minute');
select ok(not is_platform_admin(), 'without an app the Console is closed, also in this sign-in');
select pg_temp.as_admin();
select throws_ok($$ select pg_temp.app(0) $$, '42501', 'code_needed', 'the password alone connects no new one');
select is((select string_agg(what, ',' order by what) from console_login_events), 'authenticator_changed,authenticator_removed,password_changed', 'each change is written down');

-- The way back in Supabase
select is(console_login_reset('nobody@test.local'), 'No Console login has this email. Nothing was changed.', 'the way back: a wrong email changes nothing');
insert into console_login_tries (user_id) values (pg_temp.u(0));
select is(console_login_reset(' Door178-0@test.local '), 'Done. Sign in with the password and connect the authenticator app again.', 'the way back');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.u(0)), 0, 'signed out everywhere');
insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (pg_temp.s(0), pg_temp.u(0), now(), now(), 'aal1');
select lives_ok($$ update auth.users set encrypted_password = 'again' where id = pg_temp.u(0) $$, 'a new password can be set in Supabase');
select pg_temp.as_user(0);
select ok(not is_platform_admin(), 'the Console stays closed');
select is(console_door() ->> 'may_connect', 'true', 'until an app is connected, as on the first day');
select throws_ok($$ select console_login_reset('door178-0@test.local') $$, '42501', null, 'nobody signed in can call it');
select pg_temp.as_admin();
select lives_ok($$ select pg_temp.app(0) $$, 'and it is');
select pg_temp.as_user(0, 'aal2', '1 minute');
select ok(is_platform_admin(), 'the Console opens again');
select pg_temp.as_admin();

-- 6. Backup codes ------------------------------------------------------------------------------------------------------------
select pg_temp.as_user(0, 'aal2', '1 minute');
select pg_temp.put('codes', array_to_string(console_new_codes(), ','));
select is((console_door() ->> 'codes_left')::int, 10, 'ten codes');
select pg_temp.as_admin();
select ok((select bool_and(c ~ '^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$') and count(distinct c) = 10 from unnest(string_to_array(pg_temp.g('codes'), ',')) c), 'all different, without letters that look alike');
select is((select count(*)::int from console_backup_codes b, unnest(string_to_array(pg_temp.g('codes'), ',')) c where b.code_hash like '%' || c || '%' or b.code_hash like '%' || replace(c, '-', '') || '%'), 0, 'none can be read in the database');
select throws_ok(format('select count(*) from %I', t), '42501', null, t || ' is closed to a salon owner') from (select pg_temp.as_user(2)) x, unnest(array['console_backup_codes', 'console_login_permits', 'console_login_tries', 'console_login_events']) t;
select pg_temp.as_user(0);
select throws_ok($$ select count(*) from console_backup_codes $$, '42501', null, 'and to the Console login itself');
select is(console_use_backup_code('WRONG-WRONG'), 'wrong', 'a wrong code');
select is(console_use_backup_code(null), 'wrong', 'nothing typed');
select is(console_use_backup_code(' ' || lower(replace(split_part(pg_temp.g('codes'), ',', 3), '-', ' ')) || ' '), 'ok', 'a right one, in small letters and with a space');
select pg_temp.as_admin();
select is((select count(*)::int from auth.mfa_factors where user_id = pg_temp.u(0)), 0, 'the lost app is gone');
select pg_temp.as_user(0);
select ok(not is_platform_admin(), 'a backup code alone does not open the Console');
select is(console_door() - 'ended' - 'salon', '{"console":true,"must":true,"factor":false,"may_connect":true,"codes_left":9}'::jsonb, 'it lets this sign-in connect a new app');
select is(console_use_backup_code(split_part(pg_temp.g('codes'), ',', 3)), 'wrong', 'each works once');
select is(console_use_backup_code('AAAAAAAAAA'), 'wrong', 'a fourth');
select is(console_use_backup_code('AAAAAAAAAB'), 'wrong', 'a fifth');
select is(console_use_backup_code(split_part(pg_temp.g('codes'), ',', 4)), 'too_many', 'after five wrong ones even a right one waits');
select pg_temp.as_admin();
update console_login_tries set created_at = now() - interval '61 minutes';
update auth.sessions set created_at = now() - interval '16 minutes' where id = pg_temp.s(0);
select pg_temp.as_user(0);
select is(console_use_backup_code(split_part(pg_temp.g('codes'), ',', 4)), 'sign_in_again', 'only right after the password');
select pg_temp.as_admin();
update console_login_permits set until = now() - interval '1 second';
select throws_ok($$ select pg_temp.app(0) $$, '42501', 'code_needed', 'a permit runs out');
update auth.sessions set created_at = now() where id = pg_temp.s(0);
select pg_temp.as_user(0);
select is(console_use_backup_code(split_part(pg_temp.g('codes'), ',', 4)), 'ok', 'a second code helps again');
select pg_temp.as_admin();
select lives_ok($$ select pg_temp.app(0) $$, 'and the new app is connected');

-- 6b. Wrong codes of the app -----------------------------------------------------------------------------------------------------
select ok(app_code_right('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', c, to_timestamp(s)), 'RFC 6238: the code at second ' || s)
from (values ('287082', 59), ('081804', 1111111109), ('050471', 1111111111), ('005924', 1234567890), ('279037', 2000000000)) x(c, s);
select ok(not app_code_right('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287082', to_timestamp(59 + 61)), 'over a minute later it is wrong');
select is(app_code_right('v1,encrypted', '287082'), null, 'a key that cannot be read is said to be so');
delete from console_login_tries; delete from console_login_permits; delete from console_login_events;
select pg_temp.put('f', (select id::text from auth.mfa_factors where user_id = pg_temp.u(0) and status = 'verified'));
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'Supabase does not look at a code that we have not seen');
select pg_temp.as_user(2);
select throws_ok($$ select console_check_code('111111') $$, '42501', 'not_allowed', 'a salon login cannot ask');
select pg_temp.as_user(0);
select is(console_check_code(pg_temp.wrong()), 'wrong', 'a wrong code');
select pg_temp.as_admin();
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'still closed');
select pg_temp.as_user(0);
select is(console_check_code(pg_temp.code()), 'ok', 'the right one');
select pg_temp.as_admin();
select lives_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, 'Supabase may look now');
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'once');
select pg_temp.app(0, 'unverified');
select pg_temp.put('mine', (select id::text from auth.mfa_factors where user_id = pg_temp.u(0) and status = 'unverified'));
select pg_temp.as_user(0);
select is(console_check_code(pg_temp.code(), pg_temp.g('mine')::uuid), 'ok', 'a code of an app somebody only started');
select pg_temp.as_admin();
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'opens nothing for the real app');
delete from auth.mfa_factors where id = pg_temp.g('mine')::uuid;
select pg_temp.as_user(0);
select is((select string_agg(console_check_code(pg_temp.wrong()), ',') from generate_series(1, 4)), 'wrong,wrong,wrong,wrong', 'four more wrong ones');
select is(console_check_code(pg_temp.code()), 'too_many', 'after five even the right one waits');
select is(console_use_backup_code(split_part(pg_temp.g('codes'), ',', 5)), 'too_many', 'and a backup code too');
select pg_temp.as_user(0, 'aal1', null, pg_temp.s(1));
select is(console_check_code(pg_temp.code()), 'too_many', 'from any other device as well');
select pg_temp.as_admin();
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'and Supabase looks at none');
select is((select string_agg(what, ',') from console_login_events), 'codes_wrong', 'the inbox hears of it once');
update console_login_tries set created_at = now() - interval '61 minutes';
select pg_temp.as_user(0);
select is(console_check_code(pg_temp.code()), 'ok', 'an hour later it goes on');
select pg_temp.as_admin();
update console_login_permits set until = now() - interval '1 second';
select throws_ok($$ select pg_temp.challenge(pg_temp.g('f')::uuid) $$, '42501', 'code_needed', 'a yes that was not used runs out');
select lives_ok($$ select pg_temp.challenge(f.id) from (select pg_temp.app(2)) a, auth.mfa_factors f where f.user_id = pg_temp.u(2) $$, 'a salon login with an app is not touched');

-- 7. The emails ------------------------------------------------------------------------------------------------------------------
select ok(console_login_mail_waiting(), 'emails wait');
select is((select string_agg(distinct email, ',') from claim_console_login_events()), 'door178-0@test.local', 'all to the login''s own address');
select is((select count(*)::int from claim_console_login_events()), 0, 'never taken twice');
select ok(not console_login_mail_waiting(), 'nothing waits');
update console_login_events set claimed_at = now() - interval '6 minutes';
select ok(console_login_mail_waiting(), 'one that did not go is tried again');
select console_login_emailed(id) from console_login_events;
select is((select count(*)::int from claim_console_login_events()), 0, 'sent is sent');
select pg_temp.as_user(0, 'aal2', '1 minute');
select throws_ok($$ select * from claim_console_login_events() $$, '42501', null, 'only the server takes them');
select pg_temp.as_admin();

-- 8. Supabase keeps the app's key in a form we cannot read: said so, never open, and the way back that helps -------------------------
delete from auth.mfa_factors where user_id = pg_temp.u(2); delete from console_login_tries; delete from console_login_permits;
select console_login_reset('door178-0@test.local');
insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (pg_temp.s(0), pg_temp.u(0), now(), now(), 'aal1');
create function pg_temp.sealed_app() returns void language sql as $$
  insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
  values (gen_random_uuid(), pg_temp.u(0), gen_random_uuid()::text, 'totp', 'verified', now(), now(), '{"key_id":"k1","alg":"aes-gcm-hkdf","data":"c2VhbGVk"}') $$;
select pg_temp.sealed_app();
select pg_temp.as_user(0);
select is((select string_agg(console_check_code(c), ',') from unnest(array[pg_temp.code(), '111111', '']) c), 'cannot_read,cannot_read,cannot_read', 'no code can be checked, and it is said so');
select ok(not is_platform_admin(), 'the Console stays closed');
select pg_temp.as_admin();
select throws_ok($$ select pg_temp.challenge((select id from auth.mfa_factors where user_id = pg_temp.u(0))) $$, '42501', 'code_needed', 'and Supabase looks at no code');
select is((select count(*)::int from console_login_tries), 0, 'these are not counted as wrong codes');
select is(console_login_reset('door178-0@test.local'), 'Done. Sign in with the password and connect the authenticator app again.', 'the reset line takes the app away');
insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (pg_temp.s(0), pg_temp.u(0), now(), now(), 'aal1');
select pg_temp.sealed_app();
select pg_temp.as_user(0);
select is(console_check_code(pg_temp.code()), 'cannot_read', 'but the next app is kept the same way: the reset line does not help');
select pg_temp.as_user(2);
select ok(not is_platform_admin(), 'the salon login is not in the Console');
select pg_temp.as_admin();
insert into platform_admins (user_id) select id from auth.users where email = 'door178-2@test.local' on conflict do nothing;
select pg_temp.as_user(2);
select ok(is_platform_admin(), 'part 3 of the way back opens the Console with the salon login, without any code');
select lives_ok($$ select admin_accounts() $$, 'and its functions answer');
select pg_temp.as_admin();
select lives_ok($$ delete from auth.users where id = pg_temp.u(0) $$, 'the whole login can be deleted in Supabase');
select * from finish();
rollback;
