-- Bring Your Data, part 5A (Release 5; migration 20261226000199): Undo, "Do It For Me", the nightly clean-up, and the
-- whole salon's deletion. Invented people; the numbers belong to nobody.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001400' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'undo-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b5', 'c0', 'd0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001400' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;

select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Elsewhere","owner_name":"Other","mode":"gents"}') ->> 'business_id'), false);
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Undo Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select set_config('t.br2', '', false);
select pg_temp.as_admin();
select set_config('t.br2', (select id::text from branches where business_id = pg_temp.s('b2')), false);
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}' where id = pg_temp.s('br');
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001400' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'undo') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role <> 'accountant' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, case p_role when 'staff' then 'staff' else p_role end, 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b5', 'accountant', 'Amal');
insert into customers (business_id, name, phone, notes) values (pg_temp.s('b'), 'Here Before', '+971501400001', 'Likes tea');
insert into customers (business_id, name, phone, notes) values (pg_temp.s('b'), 'Here Too', '+971501400002', null);
create function pg_temp.start(p_kind text, p_rows int, p_more jsonb default '{}') returns uuid language plpgsql as $$
declare v text;
begin
  v := import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', p_kind, 'source', 'file', 'rows', p_rows) || p_more) ->> 'import_id';
  perform set_config('t.i', v, false);
  return v::uuid;
end $$;
-- Short lines: "row result reason".
create function pg_temp.short(p jsonb) returns text language sql as $$
  select string_agg(concat_ws(' ', x ->> 'row', x ->> 'result', x ->> 'reason'), ', ' order by o) from jsonb_array_elements(p) with ordinality u(x, o) $$;


-- ── 1. Undo: customers ──────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select pg_temp.start('customers', 6);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[
  {"row":1,"name":"Goes Sample","phone":"0501400011","notes":"One"},
  {"row":2,"name":"Edited Sample","phone":"0501400012"},
  {"row":3,"name":"Noted Sample","phone":"0501400013"},
  {"row":4,"name":"Here Before","phone":"0501400001","notes":"Short nails","allergies":"Latex","email":"b@example.com"},
  {"row":5,"name":"Here Too","phone":"0501400002","notes":"New note","tags":["VIP"]},
  {"row":6,"name":"Goes Sample","phone":"0501400011","notes":"Two"}]')), '1 added, 2 added, 3 added, 4 filled, 5 filled, 6 filled', 'six rows');
select import_finish(pg_temp.s('i'));
update customers set notes = 'Called today' where name = 'Edited Sample';
update customers set notes = notes || ' and more' where name = 'Here Too';
select pg_temp.as_admin();
insert into customer_notes (business_id, customer_id, note, author_name)
select pg_temp.s('b'), id, 'Used', 'Mona' from customers where name = 'Noted Sample';
select pg_temp.as_user('b1');
select throws_ok($$ select import_undo(pg_temp.s('i')) $$, '42501', null, 'a manager can''t undo');
select pg_temp.as_user('a0');
select is(import_undo(pg_temp.s('i')) - 'old_visits', '{"kept":3,"services":0,"customers":1,"appointments":0,"service_categories":0}'::jsonb, 'undone: one goes, three are kept');
select is((select string_agg(name || ' ' || reason, ', ' order by name) from import_kept(pg_temp.s('i'))),
  'Edited Sample changed, Here Too changed, Noted Sample used', 'the list of what stayed, and why');
select is((select concat_ws('|', notes, allergies, email, risk_flags) from customers where name = 'Here Before'), 'Likes tea|{}', 'the filled boxes are empty again');
select is((select notes || tags::text from customers where name = 'Here Too'), 'New note and more{}', 'a note someone wrote in stays');
select throws_ok($$ select import_undo(pg_temp.s('i')) $$, '22023', 'invalid_status', 'once only');

-- ── 2. Undo: services and bookings ──────────────────────────────────────────────────────────────────────────────────
select pg_temp.start('services', 2);
select import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Cut UN","category":"Kept UN","price_minor":5000,"duration_min":30},
  {"row":2,"name":"Wash UN","category":"Gone UN","price_minor":1000,"duration_min":10}]');
select import_finish(pg_temp.s('i'));
select set_config('t.services', current_setting('t.i'), false);
select set_config('t.cut', (select id::text from services where name = 'Cut UN'), false);
select pg_temp.start('bookings', 4);
select set_config('t.day', (branch_today(pg_temp.s('br')) + 4)::text, false);
create function pg_temp.bk(p_row int, p_at text, p_name text, p_phone text) returns jsonb language sql as $$
  select jsonb_build_object('row', p_row, 'at', p_at, 'service_ids', jsonb_build_array(pg_temp.s('cut')), 'employee_id', pg_temp.s('eb3'),
    'customer', jsonb_build_object('name', p_name, 'phone', p_phone)) $$;
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  pg_temp.bk(1, current_setting('t.day') || ' 12:00', 'Comes Sample', '0501400021'),
  pg_temp.bk(2, current_setting('t.day') || ' 13:00', 'Moved Sample', '0501400022'),
  pg_temp.bk(3, '2025-01-02 10:00', 'Past Sample', '0501400023'),
  pg_temp.bk(4, '2025-01-02 10:00', 'Here Before', '0501400001')))), '1 added, 2 added, 3 added, 4 added', 'two to come and two past');
select import_finish(pg_temp.s('i'));
select pg_temp.as_admin();
update appointments a set notes = 'Moved by hand', updated_at = clock_timestamp() + interval '1 second'
from customers c where c.id = a.customer_id and c.name = 'Moved Sample';
select pg_temp.as_user('a0');
select is(import_undo(pg_temp.s('services')), '{"kept":2,"services":1,"customers":0,"old_visits":0,"appointments":0,"service_categories":1}'::jsonb, 'a service with bookings stays, and its category');
select is(import_undo(pg_temp.s('i')), '{"kept":2,"services":0,"customers":2,"old_visits":2,"appointments":1,"service_categories":0}'::jsonb, 'a booking someone changed stays, and its customer');
select is((select string_agg(kind || ' ' || name || ' ' || reason, ', ' order by kind) from import_kept(pg_temp.s('i'))),
  'appointments Moved Sample changed, customers Moved Sample used', 'both are listed');
select is((select count(*)::int from customers where name = 'Here Before'), 1, 'who was here before stays');
select pg_temp.as_admin();
select is((select count(*)::int from appointment_services x where not exists (select 1 from appointments a where a.id = x.appointment_id)), 0, 'nothing left hanging');

-- ── 3. Seven days ───────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select pg_temp.start('customers', 1);
select import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Week Sample","phone":"0501400031"}]');
select import_finish(pg_temp.s('i'));
select pg_temp.as_admin();
update imports set undo_until = now() - interval '1 minute' where id = pg_temp.s('i');
select pg_temp.as_user('a0');
select throws_ok($$ select import_undo(pg_temp.s('i')) $$, '22023', 'undo_closed', 'Undo closes after 7 days');
select pg_temp.start('customers', 9);
select pg_temp.as_admin();
update imports set created_at = now() - interval '8 days' where id = pg_temp.s('i');
select imports_nightly();
select is((select status || ' ' || (counts ->> 'stopped') from imports where id = pg_temp.s('i')), 'done true', 'an import left halfway for a week is ended');
select is((select count(*)::int from import_rows x join imports i on i.id = x.import_id where i.undo_until < now()), 0, 'the fingerprints go with Undo');

-- ── 4. Do It For Me ─────────────────────────────────────────────────────────────────────────────────────────────────
delete from platform_admins where true;
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001400d0');
update auth.users set raw_user_meta_data = '{"display_name":"Team Sample"}' where id = '00000000-0000-0000-0000-0000001400d0';
create function pg_temp.put(p_name text) returns text language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner, metadata) values ('imports', p_name, auth.uid(), '{}');
  return p_name;
end $$;
create function pg_temp.ask(p_path text, p_more jsonb default '{"consent":true}') returns uuid language sql as $$
  select request_import(jsonb_build_object('branch_id', pg_temp.s('br'), 'path', p_path, 'about', 'customers') || p_more) $$;
select is((select public || ' ' || file_size_limit from storage.buckets where id = 'imports'), 'false 5242880', 'a private store, 5 MB a file');
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.put(pg_temp.s('b') || '/a1.csv') $$, '42501', null, 'a manager can''t upload');
select pg_temp.as_user('c0');
select throws_ok($$ select pg_temp.put(pg_temp.s('b') || '/a1.csv') $$, '42501', null, 'nor another salon''s owner');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.put(pg_temp.s('b') || '/a1.exe') $$, '42501', null, 'nor another kind of file');
select pg_temp.put(pg_temp.s('b') || '/a1.csv');
select throws_ok($$ select pg_temp.ask(pg_temp.s('b') || '/a1.csv', '{}') $$, '22023', 'consent_required', 'the owner must agree');
select throws_ok($$ select pg_temp.ask(pg_temp.s('b') || '/none.csv') $$, '22023', 'invalid_file', 'the file must be there');
select throws_ok($$ select pg_temp.ask(pg_temp.s('b2') || '/a1.csv') $$, '22023', 'invalid_file', 'and the salon''s own');
select set_config('t.r', pg_temp.ask(pg_temp.s('b') || '/a1.csv')::text, false);
select throws_ok($$ select pg_temp.ask(pg_temp.s('b') || '/a1.csv') $$, '22023', 'invalid_file', 'one request a file');
select is((select count(*)::int from storage.objects where bucket_id = 'imports'), 0, 'nobody at the salon lists the store');
select throws_ok($$ select admin_open_import(pg_temp.s('r')) $$, '42501', 'not_allowed', 'the owner can''t open the Console''s way');
select throws_ok($$ select import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 1, 'request_id', pg_temp.s('r'))) $$, '42501', 'not_allowed', 'nor import in the team''s name');
select pg_temp.as_user('d0');
select is((select count(*)::int from storage.objects where bucket_id = 'imports'), 0, 'the team can''t read a file before opening it');
select is(admin_import_requests() -> 0 ->> 'status', 'waiting', 'it waits in the Console');
select throws_ok($$ select import_lists(pg_temp.s('br'), pg_temp.s('r')) $$, '42501', 'not_allowed', 'nothing of the salon before that either');
select throws_ok($$ select import_lists(pg_temp.s('br')) $$, '42501', null, 'and never without a request');
select is(admin_open_import(pg_temp.s('r')), pg_temp.s('b') || '/a1.csv', 'opened');
select is((select count(*)::int from storage.objects where bucket_id = 'imports'), 1, 'now it can be read');
select pg_temp.as_admin();
update import_file_reads set read_at = now() - interval '16 minutes' where request_id = pg_temp.s('r');
select pg_temp.as_user('d0');
select is((select count(*)::int from storage.objects where bucket_id = 'imports'), 0, 'for 15 minutes');
select admin_open_import(pg_temp.s('r'));
select pg_temp.as_user('a0');
select is((select string_agg(admin_name, ', ') from import_file_reads), 'Team Sample, Team Sample', 'the owner sees each opening, with the name');
select pg_temp.as_user('b1');
select is((select count(*)::int from import_file_reads) + (select count(*)::int from import_requests), 0, 'a manager does not');
select pg_temp.as_user('d0');
select throws_ok($$ select admin_close_import(pg_temp.s('r'), true) $$, '22023', 'invalid_status', 'not done before something came in');
select set_config('t.i', import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 1, 'request_id', pg_temp.s('r'))) ->> 'import_id', false);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Team Made","phone":"0501400041"}]')), '1 added', 'the team brings it in');
select throws_ok($$ select admin_close_import(pg_temp.s('r'), true) $$, '22023', 'invalid_status', 'not while it runs');
select pg_temp.as_user('a0');
select throws_ok($$ select take_back_import(pg_temp.s('r')) $$, '22023', 'invalid_status', 'too late to take it back');
select pg_temp.as_user('d0');
select import_finish(pg_temp.s('i'));
select throws_ok($$ select import_undo(pg_temp.s('i')) $$, '42501', null, 'Undo is the owner''s');
select admin_close_import(pg_temp.s('r'), true);
select is((select count(*)::int from storage.objects where bucket_id = 'imports'), 0, 'done: the file can''t be read any more');
select throws_ok($$ select admin_open_import(pg_temp.s('r')) $$, '22023', 'invalid_status', 'nor opened');
select throws_ok($$ select import_lists(pg_temp.s('br'), pg_temp.s('r')) $$, '42501', 'not_allowed', 'and the salon is closed to the team again');
select pg_temp.as_admin();
select is((select count(*)::int from file_deletions where bucket = 'imports' and done_at is null and path = pg_temp.s('b') || '/a1.csv'), 1, 'it is on the list to delete');
select is((select summary from audit_log where entity_id = pg_temp.s('i')), 'The Saloqo team imported customers: 1, from 1 rows', 'the salon''s log says who');
select is((select count(*)::int from notifications where type = 'import_done' and business_id = pg_temp.s('b')), 1, 'the owner is told in the app');
select is((select count(*)::int from platform_audit where action = 'import:open_file' and business_id = pg_temp.s('b')), 2, 'and the Console''s Changes keeps the openings');
select pg_temp.as_user('a0');
select is((import_undo(pg_temp.s('i')) ->> 'customers')::int, 1, 'the owner can undo what the team did');

-- Taking back, giving back, 30 days, and a file without a request.
select set_config('t.r', pg_temp.ask(pg_temp.put(pg_temp.s('b') || '/a2.xlsx'))::text, false);
select lives_ok($$ select take_back_import(pg_temp.s('r')) $$, 'the owner takes a file back');
select set_config('t.r', pg_temp.ask(pg_temp.put(pg_temp.s('b') || '/a3.csv'))::text, false);
select pg_temp.as_user('d0');
select admin_open_import(pg_temp.s('r'));
select throws_ok($$ select admin_close_import(pg_temp.s('r'), false) $$, '22023', 'reason_required', 'giving a file back needs a reason');
select admin_close_import(pg_temp.s('r'), false, 'The file is empty.');
select pg_temp.as_user('a0');
select is((select answer from import_requests where id = pg_temp.s('r')), 'The file is empty.', 'the owner reads it');
select set_config('t.r', pg_temp.ask(pg_temp.put(pg_temp.s('b') || '/a4.csv'))::text, false);
select pg_temp.put(pg_temp.s('b') || '/lost.csv');
select pg_temp.as_admin();
update import_requests set delete_after = current_date - 1 where id = pg_temp.s('r');
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'imports' and name like '%/lost.csv';
select imports_nightly();
select imports_nightly();
select is((select status || coalesce(file_path, '') from import_requests where id = pg_temp.s('r')), 'expired', 'after 30 days');
select is((select string_agg(split_part(path, '/', 2), ' ' order by path) from file_deletions where bucket = 'imports'), 'a1.csv a2.xlsx a3.csv a4.csv lost.csv', 'every file is deleted, each once');
select ok(exists (select 1 from cron.job where jobname = 'imports-nightly'), 'every night');
-- The job has deleted them (they leave the store).
update storage.objects set bucket_id = 'receipts' where bucket_id = 'imports';
select pg_temp.as_user('a0');
select pg_temp.ask(pg_temp.put(pg_temp.s('b') || '/b' || n || '.csv')) from generate_series(1, 3) n;
select pg_temp.put(pg_temp.s('b') || '/b4.csv');
select throws_ok($$ select pg_temp.ask(pg_temp.s('b') || '/b4.csv') $$, '22023', 'too_many_files', 'three files at a time');

-- ── 5. The store can't fill up ──────────────────────────────────────────────────────────────────────────────────────
-- 5 files a salon; and 200 MB in all.
select lives_ok($$ select pg_temp.put(pg_temp.s('b') || '/b5.csv') $$, 'the 5th file in a salon''s folder');
select throws_ok($$ select pg_temp.put(pg_temp.s('b') || '/b6.csv') $$, '42501', null, 'not the 6th');
select pg_temp.as_user('c0');
select lives_ok($$ select pg_temp.put(pg_temp.s('b2') || '/c1.csv') $$, 'another salon still can');
select ok(not may_add_import_file(pg_temp.s('b') || '/x.csv'), 'and learns nothing about others');
select pg_temp.as_admin();
insert into storage.objects (bucket_id, name, metadata) values ('receipts', 'big-elsewhere/1.jpg', '{"size":999999999}');
update storage.objects set metadata = '{"size":1000}' where bucket_id = 'imports';
insert into storage.objects (bucket_id, name, metadata)
select 'imports', gen_random_uuid() || '/f.csv', '{"size":5242880}' from generate_series(1, 39);
select pg_temp.as_user('c0');
select lives_ok($$ select pg_temp.put(pg_temp.s('b2') || '/c2.csv') $$, 'below 200 MB; other stores don''t count');
select pg_temp.as_admin();
insert into storage.objects (bucket_id, name, metadata) values ('imports', gen_random_uuid() || '/f.csv', '{"size":5242880}');
select pg_temp.as_user('c0');
select throws_ok($$ select pg_temp.put(pg_temp.s('b2') || '/c3.csv') $$, '42501', null, 'over 200 MB nobody adds a file');
select * from finish();
rollback;
