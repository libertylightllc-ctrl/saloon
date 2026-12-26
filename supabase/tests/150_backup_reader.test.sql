-- The nightly copy's own database user (migration 221): reads every table and changes none; its password is never in a
-- command; its files' sign-in only reads files; a missed night is told.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001500' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'copy-' || x || '@test.local',
       crypt('pw-12345', gen_salt('bf')), case when x <> 'c1' then now() end, now(), now(), '{}', '{}'
from unnest(array['a0', 'b0', 'b1', 'c1', 'f0']) x;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001500' || p)::uuid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_role(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', case when p in ('anon', 'service_role') then json_build_object('role', p)::text else '' end, true);
  perform set_config('role', p, true);
end $$;
grant saloqo_backup to postgres with set true;
delete from platform_admins;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001500a0');
select pg_temp.as_user('b0');
select set_config('t.b', create_business(jsonb_build_object('business_name', 'Copy One', 'owner_name', 'Owner', 'mode', 'gents')) ->> 'business_id', false);
select pg_temp.as_user('b1');
select set_config('t.b1', create_business(jsonb_build_object('business_name', 'Copy Two', 'owner_name', 'Owner', 'mode', 'ladies')) ->> 'business_id', false);
select pg_temp.as_role('postgres');

-- ── The user ────────────────────────────────────────────────────────────────────────────────────────────────────────
select is((select row(rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolconnlimit)::text from pg_roles where rolname = 'saloqo_backup'),
  '(f,f,f,f,t,2)', 'no power but reading every row; two connections');
select ok((select 'default_transaction_read_only=on' = any (rolconfig) from pg_roles where rolname = 'saloqo_backup'), 'every connection starts as read only');
select is((select array_agg(m.roleid::regrole::text) from pg_auth_members m where m.member = 'saloqo_backup'::regrole), array['pg_read_all_data'], 'in one group only');
select is(array(select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where c.relkind in ('r', 'p', 'v', 'm') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
                  and not (has_schema_privilege('saloqo_backup', n.oid, 'usage') and has_table_privilege('saloqo_backup', c.oid, 'select')) order by 1),
  array[]::text[], 'every table can be read');
-- What Supabase leaves open to every database user: the timed jobs' log and the web requests' list. No salon data.
select is(array(select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
                  and has_table_privilege('saloqo_backup', c.oid, 'insert, update, delete, truncate, trigger')
                  and c.oid::regclass::text not in ('cron.job_run_details', 'net.http_request_queue', 'net._http_response') order by 1),
  array[]::text[], 'no table can be written');
select is(array(select c.oid::regclass::text from pg_class c where c.relnamespace = 'public'::regnamespace
                and case when c.relkind = 'S' then has_sequence_privilege('saloqo_backup', c.oid, 'usage, update') end), array[]::text[], 'no counter moved');
select is(array(select nspname::text from pg_namespace where has_schema_privilege('saloqo_backup', oid, 'create') and nspname !~ '^pg_'), array[]::text[], 'nothing new created');
select ok(not has_database_privilege('saloqo_backup', current_database(), 'create'), 'nor a new part of the database');
select is(array(select p.oid::regprocedure::text from pg_proc p where p.prosecdef and p.pronamespace = 'public'::regnamespace
                and has_function_privilege('saloqo_backup', p.oid, 'execute') order by 1),
  array['backup_done(bigint,bigint,integer)', 'terms_version()'], 'of the functions with more rights it may call two: "done" and the terms'' date');

-- Tried for real, table by table.
create function pg_temp.writes() returns text[] language plpgsql as $$
declare
  t record;
  v text;
  v_done text[] := '{}';
begin
  for t in select c.oid::regclass::text as name, (select quote_ident(a.attname) from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attidentity = '' and a.attgenerated = ''
                                                  order by a.attnum limit 1) as col
           from pg_class c where c.relkind in ('r', 'p') and c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace, 'storage'::regnamespace) loop
    foreach v in array array[format('insert into %s default values', t.name), format('update %s set %s = %s where false', t.name, t.col, t.col),
                             format('delete from %s where false', t.name), format('truncate %s', t.name)] loop
      begin
        execute v;
        v_done := v_done || v;
      exception when insufficient_privilege then null; when others then v_done := v_done || (v || ': ' || sqlerrm);
      end;
    end loop;
  end loop;
  return v_done;
end $$;
select set_config('t.rows', (select count(*)::text from members), false);
create table public.later_150 (id int);
insert into public.later_150 values (1), (2);
alter table public.later_150 enable row level security;
select vault.create_secret('a-secret-150', 'test_secret_150');
select pg_temp.as_role('saloqo_backup');
select is(pg_temp.writes(), array[]::text[], 'adding, changing, deleting or emptying fails on every table');
select is((select count(*)::text from public.members), current_setting('t.rows'), 'it sees the rows of every salon');
select is((select count(distinct business_id)::int from public.branches where business_id in (current_setting('t.b')::uuid, current_setting('t.b1')::uuid)), 2, 'of both salons');
select ok((select encrypted_password like '$2%' from auth.users where email = 'copy-b0@test.local'), 'and the sign-ins with their scrambled passwords');
select is((select count(*)::int from public.later_150), 2, 'a table made later is in the copy too');
select throws_ok('insert into public.later_150 values (3)', '42501', null, 'and cannot be written');
select throws_ok('select decrypted_secret from vault.decrypted_secrets', '42501', null, 'the saved server secrets stay locked');
select ok((select secret <> 'a-secret-150' from vault.secrets where name = 'test_secret_150'), 'it only sees them scrambled');
select throws_ok($$ alter role saloqo_backup connection limit 50 $$, '42501', null, 'it cannot change its own limits');
select throws_ok($$ create role another_150 $$, '42501', null, 'nor make another user');
select throws_ok($$ grant saloqo_backup to anon $$, '42501', null, 'nor hand its rights on');
select throws_ok('select new_backup_password()', '42501', null, 'nor make itself a password');

-- ── Tonight's copy is done ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_role('postgres');
select ok(not backup_missed(), 'before it is set up there is nothing to tell');
select pg_temp.as_role('saloqo_backup');
select throws_ok('select backup_done(0, 10, 1)', '22023', 'invalid_copy', 'an empty copy is not a copy');
select lives_ok('select backup_done(2306867, 10661, 23)', 'the one line it may write');
select pg_temp.as_role('postgres');
select is((select detail from health_log where kind = 'backup'), '2.2 MB, 10661 rows, 23 files', 'when, how big, how many');
select is((select last_copy_at from backup_state), now(), 'the last copy');
select is((select array_agg(r) from unnest(array['anon', 'authenticated', 'service_role']) r where has_function_privilege(r, 'backup_done(bigint, bigint, int)', 'execute')
           or has_function_privilege(r, 'new_backup_password()', 'execute') or has_function_privilege(r, 'stop_backups()', 'execute')
           or has_function_privilege(r, 'set_backup_files_login(text)', 'execute') or has_function_privilege(r, 'scram_secret(text, bytea, int)', 'execute')
           or (r <> 'service_role' and has_table_privilege(r, 'backup_state', 'select'))), null, 'no app sign-in can say so, make the password or read the state');
select ok(not backup_missed(), 'a copy today: nothing to tell');
update backup_state set last_copy_at = now() - interval '25 hours 59 minutes';
select ok(not backup_missed(), 'not before 26 hours');
update backup_state set last_copy_at = now() - interval '26 hours 1 minute';
select ok(backup_missed(), '26 hours without one');
select pg_temp.as_user('a0');
select is(admin_health() -> 'backup' ->> 'ok_24h', '1', 'Console → System health has it');
select throws_ok('select * from claim_backup_alert()', '42501', null, 'the app does not take the warning');
select pg_temp.as_role('service_role');
select is((select admin_emails from claim_backup_alert()), array['copy-a0@test.local'], 'the platform owner is told');
select is((select count(*)::int from claim_backup_alert()), 0, 'once');
select unclaim_backup_alert();
select is((select count(*)::int from claim_backup_alert()), 1, 'again when the email could not be sent');
select pg_temp.as_role('postgres');
update backup_state set told_at = now() - interval '25 hours';
select ok(backup_missed(), 'and again the next day');
select pg_temp.as_role('saloqo_backup');
select backup_done(1, 1, 0);
select pg_temp.as_role('postgres');
select ok(not backup_missed(), 'until a copy is there');
insert into health_log (kind, ok, detail) select 'backup', true, 'x' from generate_series(1, 18);
select pg_temp.as_role('saloqo_backup');
select throws_ok('select backup_done(1, 1, 0)', '22023', 'too_many', 'at most 20 lines a day');
select pg_temp.as_role('postgres');

-- ── The password ────────────────────────────────────────────────────────────────────────────────────────────────────
select is(scram_secret('pencil', decode('W22ZaJ0SNY7soEsUEjb6gQ==', 'base64')),
  'SCRAM-SHA-256$4096:W22ZaJ0SNY7soEsUEjb6gQ==$WG5d8oPm3OtcPnkdi4Uo7BkeZkBFzpcXkuLmtbsT4qY=:wfPLwcE6nTWhTAmQ7tl2KeoiWGPlZqQxSrmfPwDl2dU=', 'the scrambled form is the standard''s');
select ok((select not rolcanlogin from pg_roles where rolname = 'saloqo_backup'), 'no password yet: it cannot sign in');
select set_config('t.pw', new_backup_password(), false);
select ok(current_setting('t.pw') ~ '^[0-9a-f]{48}$', 'long and random');
select ok((select rolcanlogin from pg_roles where rolname = 'saloqo_backup') and (select password_at = now() and set_up_at = now() from backup_state), 'now it can');
select isnt(new_backup_password(), current_setting('t.pw'), 'a new one each time');

-- ── No first copy ───────────────────────────────────────────────────────────────────────────────────────────────────
update backup_state set last_copy_at = null, told_at = null, set_up_at = now() - interval '47 hours 59 minutes';
select ok(not backup_missed(), 'no first copy yet: not before 48 hours');
update backup_state set set_up_at = now() - interval '48 hours 1 minute';
select ok(backup_missed(), '48 hours after it was set up and still no first copy');
select new_backup_password() is not null;
select ok(backup_missed(), 'a new password does not start the 48 hours again');
select pg_temp.as_role('service_role');
select results_eq('select last_copy_at, set_up_at, admin_emails from claim_backup_alert()',
  $$ select null::timestamptz, now() - interval '48 hours 1 minute', array['copy-a0@test.local'] $$, 'the platform owner is told that none ever came');
select is((select count(*)::int from claim_backup_alert()), 0, 'once');
select pg_temp.as_role('postgres');
update backup_state set told_at = now() - interval '25 hours';
select ok(backup_missed(), 'and again the next day');
delete from health_log where kind = 'backup';
select pg_temp.as_role('saloqo_backup');
select backup_done(1, 1, 0);
select pg_temp.as_role('postgres');
select ok(not backup_missed(), 'until the first copy is there');

-- ── The files' sign-in ──────────────────────────────────────────────────────────────────────────────────────────────
insert into storage.objects (bucket_id, name) values ('receipts', current_setting('t.b') || '/a150.jpg'), ('documents', current_setting('t.b1') || '/b150.pdf'),
  ('logos', current_setting('t.b') || '/c150.png'), ('imports', current_setting('t.b') || '/d150.csv');
select throws_ok($$ select set_backup_files_login('nobody@test.local') $$, 'P0002', null, 'an email nobody has');
select throws_ok($$ select set_backup_files_login('copy-c1@test.local') $$, 'P0002', null, 'one not confirmed');
select throws_ok($$ select set_backup_files_login('copy-b0@test.local') $$, '22023', null, 'not a salon''s sign-in');
select throws_ok($$ select set_backup_files_login('copy-a0@test.local') $$, '22023', null, 'nor a platform owner''s');
select pg_temp.as_user('f0');
select is((select count(*)::int from storage.objects where name like '%150.%'), 0, 'before: it reads no file');
select pg_temp.as_role('postgres');
select set_backup_files_login(' Copy-F0@test.local ');
select pg_temp.as_user('f0');
select is((select string_agg(bucket_id, ' ' order by bucket_id) from storage.objects where name like '%150.%'), 'documents imports logos receipts', 'then every file');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('receipts', '%s/x150.jpg') $$, current_setting('t.b')), '42501', null, 'it adds none');
update storage.objects set name = name || '.x' where name like '%150.%';
select is((select count(*)::int from storage.objects where name like '%150.%.x'), 0, 'it changes none');
select is((select count(*)::int from businesses) + (select count(*)::int from customers) + (select count(*)::int from members), 0, 'and it sees no salon');
select throws_ok($$ select create_business('{"business_name": "Mine", "owner_name": "Me", "mode": "gents"}') $$, '42501', 'not_allowed', 'it cannot set one up');
select pg_temp.as_role('postgres');
select is((select array_agg(cmd) from pg_policies where schemaname = 'storage' and policyname = 'the backup reads files'), array['SELECT'], 'reading is its only right');
select throws_ok(format($$ insert into members (business_id, user_id, role, display_name) values ('%s', '00000000-0000-0000-0000-0000001500f0', 'manager', 'X') $$, current_setting('t.b')),
  '42501', 'not_allowed', 'nor be added to one');
select pg_temp.as_user('b0');
select is((select string_agg(bucket_id, ' ' order by bucket_id) from storage.objects where name like '%150.%'), 'receipts', 'a salon''s owner reads what they did before');
select pg_temp.as_user('a0');
select is((select array_agg(email order by email) from admin_no_salon_accounts() where email like 'copy-%'), array['copy-a0@test.local', 'copy-c1@test.local'], 'the Console does not list it');
select throws_ok($$ select admin_delete_account('00000000-0000-0000-0000-0000001500f0', 'By mistake') $$, '22023', 'invalid_status', 'nor delete it');

-- ── Stopping ────────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_role('postgres');
select stop_backups();
select ok((select not rolcanlogin from pg_roles where rolname = 'saloqo_backup') and (select num_nonnulls(files_user, set_up_at, password_at, last_copy_at, told_at) = 0 from backup_state),
  'stopped: no sign-in, no warning');
select pg_temp.as_user('f0');
select is((select count(*)::int from storage.objects where name like '%150.%'), 0, 'and no file is read');
select * from finish();
rollback;
