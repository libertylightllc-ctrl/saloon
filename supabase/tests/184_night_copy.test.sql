-- The nightly locked copy (migration 257): the closed place, one good run, every way it can fail, what is deleted and
-- when, the pause, the quiet time, the warnings, and who may do what in the Console.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001840' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'night-' || x || '@test.local',
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b0']) x;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001840' || p)::uuid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_role(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('role', p, true);
end $$;
grant saloqo_night to postgres with set true;
grant usage on schema extensions to saloqo_night;
delete from platform_admins;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001840a0');
select pg_temp.as_user('b0');
select create_business(jsonb_build_object('business_name', 'Night Salon', 'owner_name', 'Owner', 'mode', 'gents')) is not null;
select pg_temp.as_role('postgres');
-- The clock of these tests: 5:15 AM on 10 March.
select set_config('t.now', '2027-03-10 05:15', false);
create or replace function night.dubai() returns timestamp language sql stable as $$ select current_setting('t.now')::timestamp $$;

-- ── The closed place ────────────────────────────────────────────────────────────────────────────────────────────────
select is(array(select r || ' ' || x from unnest(array['anon', 'authenticated', 'authenticator', 'service_role']) r, unnest(array['usage', 'create']) x
                where has_schema_privilege(r, 'night', x)), array[]::text[], 'the app, a salon login and the service key cannot open the place');
select is(array(select r || ' ' || c.relname from unnest(array['anon', 'authenticated', 'service_role', 'saloqo_night']) r, pg_class c
                where c.relnamespace = 'night'::regnamespace and c.relkind = 'r' and has_table_privilege(r, c.oid, 'select, insert, update, delete, truncate')), array[]::text[],
  'nobody of them can read or write one of its tables, the job''s sign-in neither');
select is(array(select p.proname::text from pg_proc p where p.pronamespace = 'night'::regnamespace and has_function_privilege('saloqo_night', p.oid, 'execute') order by 1),
  array['done', 'failed', 'next'], 'the job''s sign-in may ask for the next step and say what became of it');
select is(array(select r || ' ' || p.proname from unnest(array['anon', 'authenticated', 'service_role']) r, pg_proc p
                where p.pronamespace = 'night'::regnamespace and has_function_privilege(r, p.oid, 'execute')), array[]::text[], 'and nobody else may call anything there');
select ok(not coalesce(current_setting('pgrst.db_schemas', true), '') like '%night%', 'not part of the public address');
select is((select row(rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolcanlogin, rolconnlimit)::text from pg_roles where rolname = 'saloqo_night'),
  '(f,f,f,f,f,f,2)', 'the job''s sign-in has no power, and no password yet');
-- Everything this sign-in can do in the whole database, also what Supabase opens to everybody.
select is(array(select n.nspname::text from pg_namespace n where has_schema_privilege('saloqo_night', n.oid, 'usage') and n.nspname !~ '^pg_(toast|temp)' order by 1),
  array['extensions', 'information_schema', 'net', 'night', 'pg_catalog', 'public'], 'the places it can open (extensions only in this test)');
select is(array(select n.nspname::text from pg_namespace n where has_schema_privilege('saloqo_night', n.oid, 'create') and n.nspname !~ '^pg_temp'), array[]::text[], 'it can make nothing that stays');
select is(array(select c.relname::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
                and (case when c.relkind = 'S' then has_sequence_privilege('saloqo_night', c.oid, 'usage, select, update')
                          else has_table_privilege('saloqo_night', c.oid, 'select, insert, update, delete, truncate') or has_any_column_privilege('saloqo_night', c.oid, 'select, insert, update') end)),
  array[]::text[], 'no table of the app, and no column of one');
-- The functions of "public" that are open to everybody: with the owner's rights only the date of the terms; the others run
-- with the caller's rights, so those that look into tables are refused (below), and the rest only calculates.
select is(array(select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('saloqo_night', p.oid, 'execute')),
  array['terms_version'], 'one open function has more rights than its caller: the date of the terms');
select is(array(select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.provolatile = 'v' and p.prorettype <> 'trigger'::regtype
                and has_function_privilege('saloqo_night', p.oid, 'execute')), array[]::text[], 'none of them changes anything');
select is(array(select p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.provolatile = 's' and has_function_privilege('saloqo_night', p.oid, 'execute') order by 1),
  array['had_stock', 'is_service_done', 'sale_only_used', 'terms_version'], 'only these look into tables: a new one must be looked at first');
-- Nothing was taken from anybody else: what is open to everybody is still open to everybody.
select ok(has_schema_privilege('public', 'public', 'usage') and has_database_privilege('public', current_database(), 'temporary'), 'the rights of all other logins are not touched');
select is(array(select p.proname::text from pg_proc p where p.prosecdef and (p.pronamespace = 'night'::regnamespace or p.proname in ('claim_copy_warnings', 'unclaim_copy_warning', 'copy_warning_due') or p.proname like 'admin_night%')
                and not exists (select 1 from unnest(p.proconfig) x where x ~ '^search_path=.*, pg_temp$')), array[]::text[], 'every function with its owner''s rights looks at temporary tables last');
select is(array(select m.roleid::regrole::text from pg_auth_members m where m.member = 'saloqo_night'::regrole), array[]::text[], 'it is in no group');
select is(array(select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where c.relkind in ('r', 'p', 'v', 'm') and n.nspname !~ '^pg_' and n.nspname not in ('information_schema', 'cron', 'net', 'extensions')
                  and has_schema_privilege('saloqo_night', n.oid, 'usage') and has_table_privilege('saloqo_night', c.oid, 'select') order by 1), array[]::text[],
  'it can read no table of the app');
select is(array(select c.relname::text from pg_class c where c.relnamespace = 'night'::regnamespace and c.relkind = 'r' and not c.relrowsecurity), array[]::text[], 'row security is on everywhere');
select is(array(select c.relname::text from pg_class c where c.relnamespace = 'night'::regnamespace and c.relkind = 'r' and c.relpersistence = 'u' order by 1),
  array['counts', 'parts', 'raw', 'sequences'], 'what waits to be locked is never in the database''s log');
-- Tried for real.
select pg_temp.as_user('b0');
select throws_ok('select count(*) from night.parts', '42501', null, 'an owner tries to read the parts: refused');
select throws_ok('select night.begin()', '42501', null, 'or to start a copy: refused');
select throws_ok('select admin_night_copies()', '42501', 'not_allowed', 'the Console''s card is for platform owners');
select throws_ok('select admin_night_pause(1)', '42501', 'not_allowed', 'the pause too');
select throws_ok($$select admin_night_key('2027-12-01')$$, '42501', 'not_allowed', 'the key''s last day too');
select throws_ok('select admin_night_now()', '42501', 'not_allowed', 'and a copy by hand');
select throws_ok('select * from claim_copy_warnings()', '42501', null, 'and the warnings');
select pg_temp.as_role('service_role');
select throws_ok('select count(*) from night.parts', '42501', null, 'the service key tries to read the parts: refused');
select pg_temp.as_role('saloqo_night');
select throws_ok('select public.had_stock(gen_random_uuid(), gen_random_uuid())', '42501', null, 'an open function that looks at the stock: refused');
select throws_ok($$select public.is_service_done('custom', gen_random_uuid())$$, '42501', null, 'one that looks at the staff: refused');
select throws_ok('select public.sale_only_used(gen_random_uuid())', '42501', null, 'one that looks at a sale: refused');
select throws_ok('select count(*) from night.parts', '42501', null, 'the job''s own sign-in too');
select throws_ok('select count(*) from public.customers', '42501', null, 'and the customers');
select pg_temp.as_role('postgres');

-- ── When it starts ──────────────────────────────────────────────────────────────────────────────────────────────────
select is(night.begin(), 'off', 'nothing before the owner makes the password');
select matches(night.new_password(), '^[0-9a-f]{48}$', 'the password is made in the database');
select ok(not (select rolcanlogin from pg_roles where rolname = 'saloqo_night'), 'the sign-in stays closed until a copy is at work');
select set_config('t.now', '2027-03-10 07:20', false);
select is(night.begin(), 'quiet', 'not from 7:20 AM');
select set_config('t.now', '2027-03-10 07:59', false);
select is(night.begin(true), 'quiet', 'to 8:00 AM, by hand neither');
select set_config('t.now', '2027-03-10 05:15', false);
select pg_temp.as_user('a0');
select admin_night_pause(3);
select is(admin_night_now(), 'paused', 'not while an update goes live');
select ok(admin_night_copies() ->> 'paused_until' is not null, 'the Console says until when');
select throws_ok('select admin_night_pause(25)', '22023', 'invalid_setting', 'a pause ends after 24 hours at the latest');
select admin_night_pause(0);
select pg_temp.as_role('postgres');
select is((select count(*) from night.copies), 0::bigint, 'nothing was made so far');

-- ── A good night ────────────────────────────────────────────────────────────────────────────────────────────────────
insert into storage.objects (bucket_id, name, metadata) values ('logos', 'n184/a.png', '{"size": 3, "mimetype": "image/png"}');
select is(night.begin(), 'started', '5:15 AM: it starts');
select ok((select rolcanlogin from pg_roles where rolname = 'saloqo_night'), 'now the job can sign in');
select is(night.begin(), 'working', 'never two at the same time');
select ok((select peak_bytes > before_bytes and data_bytes > 0 and traffic = 0 from night.copies), 'the highest size is saved: with the tables and the parts both there');
create temp table c as select * from night.copies;
grant select on c to saloqo_night;
select is((select count(*) from night.raw), 0::bigint, 'the first table is empty again');
select is((select sum(rows) from night.parts where kind = 'rows') + 0, (select rows from c), 'every row is in a part');
select is((select n from night.counts where t = 'public.businesses'), (select count(*) from businesses), 'each table with its count');
select is((select print from night.counts where t = 'public.businesses'),
  (select md5(string_agg(md5(to_jsonb(b)::text), '' order by md5(to_jsonb(b)::text))) from businesses b), 'and its fingerprint');
select is((select count(*) from night.counts), (select count(*) from pg_class x join pg_namespace n on n.oid = x.relnamespace where x.relkind = 'r' and n.nspname in ('public', 'auth', 'storage', 'supabase_migrations')),
  'no table is missing');
select is((select count(*) from night.counts where t like 'night.%'), 0::bigint, 'the closed place itself is not in the copy');
select ok(not exists (select 1 from night.parts where body like '%create schema night%'), 'the text of our database files stays out');
select ok(exists (select 1 from night.parts where body ~ '"name": ?"night_copy"'), 'their numbers, names and fingerprints are in');
select ok((select bool_and(print = encode(sha256(convert_to(body, 'UTF8')), 'hex')) from night.parts), 'each part has its fingerprint');
select is(night.file_print(array['a -- x' || chr(10) || ' b;', '/* c' || chr(10) || ' */ d']), night.file_print(array['abd']), 'a database file''s fingerprint is without comments and spaces');

select pg_temp.as_role('saloqo_night');
select is(night.next((select id from c), gen_random_uuid()), null, 'without the right pass: nothing');
select is(night.next((select id from c), (select pass from c)) ->> 'do', 'open', 'first: a new copy in the store');
select night.done((select id from c), gen_random_uuid(), '{"do":"open","store":999}');
select night.done((select id from c), (select pass from c), '{"do":"open","store":71}');
-- The function's work, part after part.
-- The attack: temporary tables with the same names, found first if the functions looked there first. This sign-in can
-- make them, as every login in Supabase can.
select pg_temp.as_role('saloqo_night');
select ok(has_database_privilege(current_database(), 'temporary'), 'it can make temporary tables');
create temp table copies (like c);
insert into copies select * from c;
update copies set pass = '00000000-0000-4000-8000-00000000dead', step = 'ping', state = 'good';
create temp table parts (n int, kind text, body text, print text, rows int, asset bigint, size bigint, locked text);
create temp table settings (id boolean, stop_mb int);
select is(night.next((select id from c), '00000000-0000-4000-8000-00000000dead'), null, 'the attack: the false table "copies" is not looked at');
select night.done((select id from c), '00000000-0000-4000-8000-00000000dead', '{"do":"ping","told":true}');
select night.failed((select id from c), '00000000-0000-4000-8000-00000000dead', 'attack');
select is((select row(step, tries, outside)::text from copies), '(ping,0,)', 'and not changed');
select is(night.next((select id from c), (select pass from c)) ->> 'do', 'rows', 'the real one goes on, with the real parts');
drop table copies, parts, settings;
select pg_temp.as_role('postgres');
select is((select row(state, step, tries)::text from night.copies), '(working,parts,0)', 'the real copy did not notice anything');
create function pg_temp.work(p_id uuid, p_pass uuid) returns text[] language plpgsql as $$
declare
  a jsonb;
  v_did text[] := '{}';
  i int := 100;
begin
  loop
    a := night.next(p_id, p_pass);
    exit when a is null;
    i := i + 1;
    v_did := v_did || (a ->> 'do');
    perform night.done(p_id, p_pass, case a ->> 'do' when 'open' then jsonb_build_object('do', 'open', 'store', i) when 'ping' then '{"do":"ping","told":true}'::jsonb
      when 'check' then '{"do":"check"}'::jsonb when 'remove' then jsonb_build_object('do', 'remove', 'id', a ->> 'id')
      else jsonb_build_object('do', a ->> 'do', 'n', a -> 'n', 'asset', i, 'size', 1000, 'locked', 'x') end);
    exit when i > 300;
  end loop;
  return array(select distinct x from unnest(v_did) x order by 1);
end $$;
select pg_temp.as_role('saloqo_night');
select is(pg_temp.work((select id from c), (select pass from c)), array['check', 'pictures', 'ping', 'rows', 'seal'], 'every part, the list of all, the check, the watcher');
select pg_temp.as_role('postgres');
select is((select row(state, step, store_id, outside)::text from night.copies), '(good,end,71,told)', 'only then it is good');
select ok(not (select rolcanlogin from pg_roles where rolname = 'saloqo_night'), 'and the sign-in is closed again');
select ok((select traffic > 2 * bytes and bytes > 0 from night.copies), 'its traffic is counted');
select is((select count(*) from night.parts) + (select count(*) from night.counts) + (select count(*) from night.sequences), 0::bigint, 'the parts are gone from the database');
select is((select sum(pg_relation_size(x::regclass)) from unnest(array['night.raw', 'night.parts', 'night.counts', 'night.sequences']) x), 0::numeric, 'and their space is free again');
select ok((select ok and detail ~ '^[\d.]+ MB, \d+ rows, \d+ files$' from health_log where kind = 'backup' order by created_at desc limit 1), 'System Health knows it');
select is(night.begin(), 'done', '6:15 AM: nothing more to do');
select pg_temp.as_role('saloqo_night');
select is(night.next((select id from c), (select pass from c)), null, 'the pass is of no use any more');
select pg_temp.as_role('postgres');

-- ── Day 29 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
update night.copies set day = '2027-03-10', started_at = now() - interval '28 days', done_at = now() - interval '28 days';
create function pg_temp.night(p_day text) returns text[] language plpgsql as $$
declare
  n night.copies;
  v text[];
begin
  perform set_config('t.now', p_day || ' 05:15', false);
  perform night.begin();
  select * into n from night.copies where state = 'working';
  v := pg_temp.work(n.id, n.pass);
  -- now() stands still in a test: made a little earlier, so that the next one is newer.
  update night.copies set started_at = now() - (date '2027-06-01' - n.day) * interval '1 day' where id = n.id;
  return v;
end $$;
select ok(not 'remove' = any(pg_temp.night('2027-04-07')), 'day 28: it stays');
select ok('remove' = any(pg_temp.night('2027-04-08')), 'day 29, and a newer good one is there: it is deleted');
select is((select array_agg(day order by day) from night.copies where deleted_at is null), array['2027-04-07', '2027-04-08']::date[], 'only that one');
select pg_temp.as_user('a0');
select is(admin_night_copies() ->> 'stored', '2', 'the Console counts two');
select is(admin_night_copies() ->> 'oldest', '2027-04-07', 'and names the oldest');
select pg_temp.as_role('postgres');

-- ── Bad nights ──────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.now', '2027-05-20 05:15', false);
select is(night.begin(), 'started', 'a night where the store does not answer');
update c set id = x.id, pass = x.pass from night.copies x where x.state = 'working';
select pg_temp.as_role('saloqo_night');
select night.failed((select id from c), (select pass from c), 'the store answered 503 (open)');
select night.failed((select id from c), (select pass from c), 'the store answered 503 (open)');
select isnt(night.next((select id from c), (select pass from c)), null, 'two more tries');
select night.failed((select id from c), (select pass from c), 'the store answered 503 (open)');
select pg_temp.as_role('postgres');
select is((select row(state, step, why)::text from night.copies where id = (select id from c)), '(failed,end,"the store answered 503 (open)")', 'then this try is over; the next one comes in an hour');
select is((select count(*) from night.parts), 0::bigint, 'the parts are gone after a failed try too');
select is((select count(*) from night.copies where state = 'good' and deleted_at is null), 2::bigint, 'the older copies stay');
select ok((select not ok and detail = 'Nightly copy: the store answered 503 (open)' from health_log where kind = 'backup' order by id desc limit 1) is not false, 'System Health says why');
-- The last try of the morning: the watcher outside hears of it.
select set_config('t.now', '2027-05-20 07:15', false);
select is(night.begin(), 'started', '7:15 AM: the last try');
update c set id = x.id, pass = x.pass from night.copies x where x.state = 'working';
update night.copies set started_at = clock_timestamp() - interval '11 minutes' where state = 'working';
select night.watch();
select is((select row(state, step, why)::text from night.copies where id = (select id from c)), '(failed,ping,"not finished after 10 minutes")', 'after 10 minutes it stops, and the watcher is told');
select is((select count(*) from night.parts), 0::bigint, 'the parts are gone');
select isnt((select pass from night.copies where id = (select id from c)), (select pass from c), 'the old pass opens nothing');
update night.copies set step = 'end' where id = (select id from c);
-- No answer at all.
select set_config('t.now', '2027-05-21 05:15', false);
select is(night.begin(), 'started', 'a night where the function never answers');
do $$ begin for i in 1..5 loop update night.copies set step_at = clock_timestamp() - interval '4 minutes' where step <> 'end'; perform night.watch(); end loop; end $$;
select is((select row(state, why)::text from night.copies order by started_at desc limit 1), '(failed,"no answer at the step ""open""")', 'asked again three times, then it is over');
select is((select count(*) from night.parts), 0::bigint, 'and nothing lies around');
-- The timed job has begun to clean the store on its own (two copies are older than 30 days); here the night does it.
select is((select count(*) from night.old() where state = 'good'), 2::bigint, 'two copies are too old now');
update night.copies set step = 'end' where step <> 'end';
-- What a failed try had saved goes with the next good copy.
update night.copies set store_id = 500 where id = (select id from night.copies order by started_at desc limit 1);
update night.copies set started_at = now() - interval '5 days' where state = 'failed';
select ok('remove' = any(pg_temp.night('2027-05-22')), 'the next good night cleans up');
select is((select count(*) from night.copies where state = 'failed' and store_id is not null and deleted_at is null), 0::bigint, 'nothing of a failed try is left in the store');
select is((select count(*) from night.copies where state = 'good' and deleted_at is null), 1::bigint, 'and the copies older than 29 days are gone now');

-- ── The room ────────────────────────────────────────────────────────────────────────────────────────────────────────
update night.copies set started_at = now() - interval '4 days';
update night.settings set stop_mb = floor(night.size() / 1048576.0);
select set_config('t.now', '2027-05-23 05:15', false);
select is(night.begin(), 'failed', 'a copy that could pass the limit does not start');
select matches((select why from night.copies order by started_at desc limit 1), '^not enough room: \d+ MB now, a copy needs about \d+ MB more for a moment, the safe limit is \d+ MB$', 'and says why');
select is((select count(*) from night.parts) + (select count(*) from night.raw), 0::bigint, 'nothing was put aside');
update night.settings set stop_mb = 400;
update night.copies set step = 'end' where step <> 'end';
-- The peak counts for the warning, not only what is there at rest.
update night.copies set peak_bytes = 201 * 1048576::bigint, started_at = now() - interval '5 hours' where state = 'good' and deleted_at is null;
select ok(night.size() < 200 * 1048576::bigint and 'space' = any(array(select night.warnings())), 'the database is small at rest, its highest size warns');
update night.copies set peak_bytes = null where state = 'good';
select ok(not 'space' = any(array(select night.warnings())), 'without it: no warning');
-- The time limit is caught, too.
create or replace function night.data_size() returns bigint language sql volatile as $$ select 1000000::bigint $$;
create or replace function night.take(p_copy uuid) returns void language plpgsql as $$ begin raise exception using errcode = 'query_canceled'; end $$;
select is(night.begin(true), 'failed', 'a copy stopped by the time limit is not lost');
select is((select why from night.copies order by started_at desc limit 1), 'putting the tables aside took too long', 'it says so');
update night.copies set step = 'end' where step <> 'end';
-- By hand: only asked for; the timed job makes it.
select pg_temp.as_user('a0');
select is(admin_night_now(), 'started', '"Make A Copy Now" answers at once');
select pg_temp.as_role('postgres');
select ok(not exists (select 1 from night.copies where step <> 'end') and (select asked_at is not null from night.settings), 'nothing runs in the Console''s own call');
select night.watch();
select ok((select count(*) from night.copies where by_hand) = 2 and (select asked_at is null from night.settings), 'the timed job takes it');
delete from night.copies where state <> 'good';

-- ── Warnings ────────────────────────────────────────────────────────────────────────────────────────────────────────
update night.copies set done_at = now() - interval '2 hours' where state = 'good' and deleted_at is null;
select is(array(select night.warnings()), array[]::text[], 'all is well: no email');
-- 7:30 AM and nothing good today: warned the same morning, also when no try left a trace.
update night.settings set on_since = '2027-05-20';
select set_config('t.now', '2027-05-23 07:30', false);
select is(array(select night.warnings()), array['missed'], 'no good copy by 7:30 AM');
select set_config('t.now', '2027-05-22 07:30', false);
select is(array(select night.warnings()), array[]::text[], 'a good one of today: no email');
update night.settings set on_since = now();
-- One email for one night: the older check is silent while the nightly copy is on.
update backup_state set last_copy_at = now() - interval '30 hours', told_at = null;
select ok(exists (select 1 from backup_state) and not backup_missed(), 'the older check says nothing');
update night.copies set done_at = now() - interval '27 hours' where state = 'good' and deleted_at is null;
select is(array(select night.warnings()), array['missed'], '26 hours without a good copy');
select pg_temp.as_role('service_role');
select results_eq('select kind, admin_emails from claim_copy_warnings()', $$values ('missed', array['night-a0@test.local'])$$, 'one email to the platform owners');
select is((select count(*) from claim_copy_warnings()), 0::bigint, 'not twice');
select unclaim_copy_warning('missed');
select is((select count(*) from claim_copy_warnings()), 1::bigint, 'again when the email could not be sent');
select pg_temp.as_user('a0');
select throws_ok($$select admin_night_key('2030-01-01')$$, '22023', 'invalid_setting', 'a key lasts a year at most');
select admin_night_key('2027-06-05');
select pg_temp.as_role('postgres');
select is(array(select night.warnings()), array['key'], '14 days before the key ends');
select claim_copy_warnings() is not null;
select is(array(select night.warnings()), array[]::text[], 'once');
select is((select array_agg(action order by action) from (select distinct action from platform_audit where action like 'night_copy:%') x), array['night_copy:key', 'night_copy:now', 'night_copy:pause', 'night_copy:resume'], 'all of it stands in Changes');

-- ── Nothing older than 30 days ──────────────────────────────────────────────────────────────────────────────────────
update night.settings set cleaned_at = null, missed_told_at = now();
update night.copies set day = '2027-05-22', started_at = now() - interval '5 hours' where state = 'good' and deleted_at is null;
-- From day 20 the daily email names the day on which the last good copy goes.
update night.settings set missed_told_at = null;
select set_config('t.now', '2027-06-10 07:30', false);
select is((select data ->> 'goes_on' from claim_copy_warnings() where kind = 'missed'), null, 'day 19: not yet');
update night.settings set missed_told_at = null;
select set_config('t.now', '2027-06-11 07:30', false);
select is((select data ->> 'goes_on' from claim_copy_warnings() where kind = 'missed'), '2027-06-21', 'day 20: with the day it is deleted');
select set_config('t.now', '2027-06-20 23:50', false);
select night.watch();
select is((select count(*) from night.copies where step <> 'end'), 0::bigint, 'day 29 without a newer one: it stays');
select set_config('t.now', '2027-06-21 00:05', false);
select night.watch();
update c set id = x.id, pass = x.pass from night.copies x where x.step = 'clean';
select pg_temp.as_role('saloqo_night');
select is(pg_temp.work((select id from c), (select pass from c)), array['remove'], 'day 30: the last one goes as well');
select pg_temp.as_role('postgres');
select is((select count(*) from night.copies where store_id is not null and deleted_at is null), 0::bigint, 'nothing is left');

-- ── Stop ────────────────────────────────────────────────────────────────────────────────────────────────────────────
update night.copies set deleted_at = null, day = '2027-06-10' where id = (select id from c);
select set_config('t.now', '2027-06-21 05:15', false);
create or replace function night.take(p_copy uuid) returns void language sql as $$ select null::void $$;
select is(night.begin(), 'started', 'a copy is at work');
select night.stop();
select is((select row(rolcanlogin, (select count(*) from night.copies where state = 'working'), (select count(*) from night.parts))::text from pg_roles where rolname = 'saloqo_night'), '(f,0,0)', 'stopped: no sign-in, no try, no parts');
select is(night.begin(), 'off', 'and no more copies');
select night.watch();
select ok((select has_password from night.settings), 'the password stays while something is in the store');
select is((select count(*) from night.copies where step <> 'end'), 0::bigint, 'day 11: nothing to delete yet');
select set_config('t.now', '2027-07-12 00:05', false);
select is(array(select night.warnings()), array['old'], 'a copy older than 30 days that is still there: a warning, also when stopped');
update night.settings set cleaned_at = null;
select night.watch();
update c set id = x.id, pass = x.pass from night.copies x where x.step = 'clean';
select pg_temp.as_role('saloqo_night');
select is(pg_temp.work((select id from c), (select pass from c)), array['remove'], 'after the stop it is deleted as promised');
select pg_temp.as_role('postgres');
select night.watch();
select ok((select not has_password from night.settings) and not (select rolcanlogin from pg_roles where rolname = 'saloqo_night'), 'then the password is gone too');
select is(array(select jobname::text || ' ' || schedule from cron.job where jobname like 'night%' order by 1), array['night-copy 15 1-3 * * *', 'night-copy-watch */5 * * * *'], '5:15, 6:15 and 7:15 AM in Dubai');
select ok((select bool_and(command like 'set statement_timeout%') from cron.job where jobname like 'night%'), 'each with its own time limit');

select * from finish();
rollback;
