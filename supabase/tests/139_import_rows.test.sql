-- Bring Your Data, part 5A (Release 5; migrations 20261226000197–198). Invented people; the numbers belong to nobody.
-- 1. Who may. 2. Customers: new, the same, a question, filling empty boxes, offers, wrong boxes. 3. Carrying on.
-- 4. Services. 5. Bookings, coming and past. 6. Qatar. 7. The new boxes elsewhere: merge, card, export, erase, delete, backup.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001390' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'import-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b5', 'c0', 'd0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001390' || p)::uuid,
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
select set_config('t.b', (create_business('{"business_name":"Import Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select set_config('t.br2', '', false);
select pg_temp.as_admin();
select set_config('t.br2', (select id::text from branches where business_id = pg_temp.s('b2')), false);
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}' where id = pg_temp.s('br');
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001390' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'import') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role <> 'accountant' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, case p_role when 'staff' then 'staff' else p_role end, 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b5', 'accountant', 'Amal');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[600, 1320]]' from generate_series(0, 6) d;
delete from services where business_id = pg_temp.s('b');
insert into services (business_id, category_id, name, price_minor, duration_min)
select pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), n, p, 30
from (values ('Haircut IM', 5000), ('Shave IM', 3000)) v(n, p);
select set_config('t.hc', (select id::text from services where name = 'Haircut IM' and business_id = pg_temp.s('b')), false),
       set_config('t.sh', (select id::text from services where name = 'Shave IM' and business_id = pg_temp.s('b')), false);
insert into customers (business_id, name, phone, notes) values (pg_temp.s('b'), 'Rania Test', '+971501390001', 'Likes tea');
-- An allergy text from before The Safe Way: nobody can write a new one.
select set_config('saloqo.keep_customer', '1', false);
insert into customers (business_id, name, phone, email, allergies) values (pg_temp.s('b'), 'Omar Test', '+971501390002', 'omar@example.com', 'Nuts');
select set_config('saloqo.keep_customer', '', false);
select set_config('t.rania', (select id::text from customers where name = 'Rania Test'), false),
       set_config('t.omar', (select id::text from customers where name = 'Omar Test'), false);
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

-- ── 1. Who may ──────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.start('customers', 1) $$, '42501', null, 'a manager can''t import');
select throws_ok($$ select import_preview(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 1), '[{"row":1,"name":"X"}]') $$,
  '42501', null, 'nor look at a preview');
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.start('customers', 1) $$, '42501', null, 'nor the front desk');
select pg_temp.as_user('b3');
select throws_ok($$ select pg_temp.start('customers', 1) $$, '42501', null, 'nor a stylist');
select pg_temp.as_user('b5');
select throws_ok($$ select pg_temp.start('customers', 1) $$, '42501', null, 'nor the accountant');
select pg_temp.as_user('c0');
select throws_ok($$ select pg_temp.start('customers', 1) $$, '42501', null, 'nor another salon''s owner');
select throws_ok($$ select import_lists(pg_temp.s('br')) $$, '42501', null, 'who can''t read the lists either');
select pg_temp.as_user('a0');
select is(import_lists(pg_temp.s('br')) ->> 'currency', 'AED', 'the owner: the lists for matching');
select is(jsonb_array_length(import_lists(pg_temp.s('br')) -> 'services'), 2, 'with the services');
select throws_ok($$ select pg_temp.start('customers', 0) $$, '22023', 'no_rows', 'an empty file');
select throws_ok($$ select pg_temp.start('customers', 5001) $$, '22023', 'too_many_rows', '5,001 rows');
select throws_ok($$ select pg_temp.start('sales', 1) $$, '22023', 'invalid_import', 'sales are not imported');
select throws_ok($$ select pg_temp.start('services', 1, '{"currency":"GBP"}') $$, '22023', 'currency_differs', 'prices in another currency');

-- ── 2. Customers ────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.rows', '[
  {"row":1,"name":"Aisha  Sample","phone":"0501390010","email":"AISHA@Example.com","birthday":"1990-04-03","notes":"Window seat","tags":["VIP","vip","Summer"],"allergies":"Latex","offers":true},
  {"row":2,"name":"rania test","phone":"00971501390001","email":"rania@example.com","notes":"Short nails","offers":true},
  {"row":3,"name":"Somebody Else","phone":"0501390002"},
  {"row":4,"name":"Omar Test","phone":"0501390002","email":"new@example.com","allergies":"None","birthday":"1980-01-01"},
  {"row":5,"name":""},
  {"row":6,"name":"Bad Phone","phone":"12"},
  {"row":7,"name":"Bad Mail","email":"nobody"},
  {"row":8,"name":"Bad Day","birthday":"2026-02-30"},
  {"row":9,"name":"Only A Name"},
  {"row":10,"name":"John Abroad","phone":"+44 7700 900123"}]', false);
select is(pg_temp.short(import_preview(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 10),
  current_setting('t.rows')::jsonb)),
  '1 added, 2 filled, 3 ask, 4 filled, 5 problem name_required, 6 problem invalid_phone, 7 problem invalid_email, 8 problem invalid_birthday, 9 added, 10 added',
  'the preview');
select is((select count(*)::int from imports), 0, 'a preview keeps nothing');
select is((select count(*)::int from customers), 2, 'and adds nobody');
select pg_temp.start('customers', 10, '{"offers_ok":true}');
select throws_ok($$ select pg_temp.start('services', 3) $$, '22023', 'import_running', 'one import at a time');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), current_setting('t.rows')::jsonb)),
  '1 added, 2 filled, 3 ask, 4 filled, 5 problem name_required, 6 problem invalid_phone, 7 problem invalid_email, 8 problem invalid_birthday, 9 added, 10 added',
  'the import says the same');
select is((select concat_ws(' | ', name, phone, email, birthday, notes, allergies, tags, risk_flags, marketing_opt_in) from customers where name = 'Aisha Sample'),
  'Aisha Sample | +971 50 139 0010 | aisha@example.com | 1904-04-03 | Window seat | {VIP,Summer} | {} | t', 'a new customer, tidied: no year of birth, no allergy');
select is((select concat_ws(' | ', name, email, notes, marketing_opt_in) from customers where id = pg_temp.s('rania')),
  E'Rania Test | rania@example.com | Likes tea\nShort nails | f', 'already here: the name stays, notes are added, offers are not turned on');
select is((select concat_ws(' | ', email, allergies, birthday) from customers where id = pg_temp.s('omar')),
  'omar@example.com | Nuts | 1904-01-01', 'only the empty box is filled');
select is((select phone from customers where name = 'John Abroad'), '+44 770 090 0123', 'a number with its own country keeps it');

-- ── 3. Carrying on, and answers ─────────────────────────────────────────────────────────────────────────────────────
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), current_setting('t.rows')::jsonb)),
  '1 already, 2 already, 3 ask, 4 already, 5 problem name_required, 6 problem invalid_phone, 7 problem invalid_email, 8 problem invalid_birthday, 9 already, 10 already',
  'the same rows again change nothing');
select is((select count(*)::int from customers), 5, 'nobody twice');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":3,"name":"Somebody Else","phone":"0501390002","decision":"new"}]')), '3 added', 'two people with one number');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), '[{"row":11,"name":"Too Far"}]') $$, '22023', 'invalid_rows', 'a row the file does not have');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), (select jsonb_agg(jsonb_build_object('row', 1)) from generate_series(1, 201))) $$, '22023', 'invalid_rows', '200 at a time');
select pg_temp.as_user('b1');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), '[{"row":5,"name":"Y"}]') $$, '42501', null, 'a manager can''t add rows to it');
select throws_ok($$ select import_finish(pg_temp.s('i')) $$, '42501', null, 'nor end it');
select is((select count(*)::int from imports), 0, 'nor see it');
select pg_temp.as_user('a0');
select throws_ok($$ select count(*) from import_rows $$, '42501', null, 'what each row made is not read from the app');
select throws_ok($$ insert into imports (business_id, branch_id, kind, source, rows_total) values (pg_temp.s('b'), pg_temp.s('br'), 'customers', 'file', 1) $$, '42501', null, 'imports are written only by the functions');
select is(import_finish(pg_temp.s('i')) - array['rows'], '{"left_out":4,"customers_added":4,"customers_filled":2,"services_added":0,"bookings_added":0,"visits_added":0,"already_here":0}'::jsonb, 'the counts');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), '[{"row":5,"name":"Y"}]') $$, '22023', 'invalid_status', 'ended');
select ok((select undo_until between now() + interval '6 days 23 hours' and now() + interval '7 days' from imports where id = pg_temp.s('i')), 'Undo for 7 days');
select pg_temp.as_admin();
select is((select summary from audit_log where entity_id = pg_temp.s('i')), 'Imported customers: 4, from 10 rows', 'one line in the activity log');
-- The same file carries on; another file does not.
select pg_temp.as_user('a0');
select pg_temp.start('customers', 3, jsonb_build_object('file_mark', repeat('a', 64)));
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Only A Name","decision":"merge"}]')), '1 problem not_found', 'merging needs a customer');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Only A Name"},{"row":2,"name":"Two Sample","phone":"0501390022","offers":true}]')), '1 ask, 2 added', 'a name alone is a question');
select ok((select not marketing_opt_in from customers where name = 'Two Sample'), 'without the owner''s tick, a yes in the file does not count');
select is(import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 3, 'file_mark', repeat('a', 64))) ->> 'next_row', '3', 'the same file carries on at row 3');
select throws_ok($$ select import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 3, 'file_mark', repeat('b', 64))) $$, '22023', 'import_running', 'another file does not');
select import_finish(pg_temp.s('i'));

-- ── 4. Services ─────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.start('services', 6, '{"currency":"AED"}');
select set_config('t.rows', '[
  {"row":1,"name":"haircut im","category":"Any","price_minor":5000,"duration_min":30},
  {"row":2,"name":"Shave IM","category":"Any","price_minor":3500},
  {"row":3,"name":"Beard Oil IM","category":"Beard Care IM","price_minor":2500,"duration_min":15},
  {"row":4,"name":"Beard Trim IM","category":"beard care im","price_minor":"2000"},
  {"row":5,"name":"No Price","category":"Any","price_minor":"12.5"},
  {"row":6,"name":"Too Long","category":"Any","price_minor":100,"duration_min":1000}]', false);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), current_setting('t.rows')::jsonb)),
  '1 same, 2 ask, 3 added, 4 added, 5 problem invalid_amount, 6 problem invalid_duration', 'services');
select is((select price_minor from services where id = pg_temp.s('sh')), 3000::bigint, 'a price in Saloqo is not replaced');
select is((select count(*)::int from service_categories where lower(name) = 'beard care im'), 1, 'one new category');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":2,"name":"Shave IM","category":"Any","price_minor":3500,"decision":"keep"}]')), '2 same', 'kept as it is');
select import_finish(pg_temp.s('i'));

-- ── 5. Bookings ─────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.start('bookings', 12);
select set_config('t.day', (branch_today(pg_temp.s('br')) + 4)::text, false);
create function pg_temp.bk(p_row int, p_time text, p_name text, p_phone text, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('row', p_row, 'at', current_setting('t.day') || ' ' || p_time, 'service_ids', jsonb_build_array(pg_temp.s('hc')),
    'employee_id', pg_temp.s('eb3'), 'customer', jsonb_build_object('name', p_name, 'phone', p_phone)) || p_more $$;
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  pg_temp.bk(1, '12:00', 'Rania Test', '0501390001', '{"price_minor":4000,"notes":"From before"}'),
  pg_temp.bk(2, '12:15', 'Later Sample', '0501390030'),
  pg_temp.bk(3, '13:00', 'New Sample', '0501390031', '{"service_ids":[]}'),
  pg_temp.bk(4, '14:00', 'Wrong Name', '0501390001'),
  pg_temp.bk(5, '15:00', 'New Sample', '0501390031', jsonb_build_object('employee_id', null, 'service_ids', jsonb_build_array(pg_temp.s('hc'), pg_temp.s('sh')), 'price_minor', 9900)),
  pg_temp.bk(6, '25:00', 'New Sample', '0501390031'),
  pg_temp.bk(7, '04:00', 'Night Sample', '0501390033'),
  jsonb_build_object('row', 8, 'at', '2025-03-04 11:00', 'what', 'Haircut and wash', 'staff', 'Someone Who Left', 'price_minor', 4500, 'customer', '{"name":"Past Sample","phone":"0501390034"}'::jsonb)))),
  '1 added, 2 clash slot_taken, 3 problem services_required, 4 ask, 5 added, 6 problem invalid_time, 7 clash outside_hours, 8 added', 'bookings');
select is((select concat_ws(' | ', a.status, a.duration_min, a.notes, s.price_minor, a.employee_id = pg_temp.s('eb3')) from appointments a
           join appointment_services s on s.appointment_id = a.id where a.customer_id = pg_temp.s('rania')), 'booked | 30 | From before | 4000 | t', 'on the calendar at the price the customer was told');
select is((select string_agg(s.price_minor::text, ' ' order by s.price_minor) from appointments a join customers c on c.id = a.customer_id
           join appointment_services s on s.appointment_id = a.id where c.name = 'New Sample'), '3000 5000', 'two services: the salon''s prices');
select is((select count(*)::int from customers where name = 'Later Sample'), 0, 'no customer for a booking that is still a question');
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(pg_temp.bk(2, '12:15', 'Later Sample', '0501390030', '{"decision":"keep"}'),
  pg_temp.bk(9, '12:00', 'Rania Test', '0501390001')))), '2 added, 9 same', 'kept although it clashes; the same booking is not made twice');
select is((select concat_ws(' | ', visited_on, what, staff_name, amount_minor) from old_visits), '2025-03-04 | Haircut and wash | Someone Who Left | 4500', 'a past visit is history');
select pg_temp.as_admin();
select is((select visit_count || ' ' || (select count(*) from appointments a where a.customer_id = c.id) || ' ' || (select count(*) from sales) || ' ' || (select count(*) from journal_entries where business_id = pg_temp.s('b'))
           from customers c where name = 'Past Sample'), '0 0 0 0', 'not a visit, a booking, a sale or money');
select is((select count(*)::int from notifications where business_id = pg_temp.s('b') and type in ('new_booking', 'online_booking')), 0, 'the team is not alerted for each');
select pg_temp.as_user('a0');
select is(import_finish(pg_temp.s('i')) - array['rows', 'left_out'], '{"customers_added":3,"customers_filled":0,"services_added":0,"bookings_added":3,"visits_added":1,"already_here":1}'::jsonb, 'the counts of bookings');
select pg_temp.as_user('b3');
select is((select count(*)::int from old_visits), 0, 'a stylist does not read old visits');
select pg_temp.as_user('b2');
select is((select count(*)::int from old_visits), 1, 'the front desk does');
select pg_temp.as_user('c0');
select is((select count(*)::int from old_visits) + (select count(*)::int from imports), 0, 'another salon sees nothing');

-- ── 5b. One bad row never stops the others ─────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
insert into services (business_id, category_id, name, price_minor, duration_min)
select pg_temp.s('b2'), (select id from service_categories where business_id = pg_temp.s('b2') order by id limit 1), 'Not Yours IM', 100, 30;
insert into customers (business_id, name, phone) values (pg_temp.s('b2'), 'Not Yours', '+971501390099');
select set_config('t.sx', (select id::text from services where name = 'Not Yours IM'), false),
       set_config('t.cx', (select id::text from customers where name = 'Not Yours'), false);
select pg_temp.as_user('a0');
select pg_temp.start('services', 4);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[
  {"row":1,"name":"Shave IM","category":"Any","price_minor":3000,"decision":"new"},
  {"row":2,"name":"Shave IM","category":"Any","price_minor":3000,"decision":"new"},
  {"row":3,"name":"Huge IM","category":"Any","price_minor":"99999999999999999999"},
  {"row":4,"name":"After IM","category":"Any","price_minor":100}]')), '1 added, 2 added, 3 problem invalid_amount, 4 added', 'the same service name again, by decision');
select import_finish(pg_temp.s('i'));
select pg_temp.start('customers', 9);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  '{"row":1,"name":"Shares One","phone":"0501390001","email":"rania@example.com","decision":"new"}'::jsonb,
  '{"row":2,"name":"Shares One","phone":"0501390001","decision":"new"}'::jsonb,
  '{"row":3,"name":"X","decision":"merge","customer_id":"not-an-id"}'::jsonb,
  jsonb_build_object('row', 4, 'name', 'X', 'decision', 'merge', 'customer_id', gen_random_uuid()),
  jsonb_build_object('row', 5, 'name', 'X', 'decision', 'merge', 'customer_id', pg_temp.s('cx')),
  '{"row":6,"name":"X","decision":"perhaps"}'::jsonb,
  '{"row":7,"name":"X","offers":"perhaps"}'::jsonb,
  '{"row":8,"name":"After Sample"}'::jsonb))),
  '1 added, 2 added, 3 problem invalid_rows, 4 problem not_found, 5 problem not_found, 6 problem invalid_decision, 7 added, 8 added',   -- 7: without the owner's tick the offers box isn't even read
  'a shared phone by decision; a customer id that is not one, is unknown, or is another salon''s');
select import_finish(pg_temp.s('i'));
select pg_temp.start('bookings', 6);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), jsonb_build_array(
  pg_temp.bk(1, '17:00', 'Row Sample', '0501390051', '{"service_ids":["not-an-id"]}'),
  pg_temp.bk(2, '17:00', 'Row Sample', '0501390051', jsonb_build_object('service_ids', jsonb_build_array(gen_random_uuid()))),
  pg_temp.bk(3, '17:00', 'Row Sample', '0501390051', jsonb_build_object('service_ids', jsonb_build_array(pg_temp.s('hc'), pg_temp.s('sx')))),
  pg_temp.bk(4, '17:00', 'Row Sample', '0501390051', jsonb_build_object('employee_id', gen_random_uuid())),
  pg_temp.bk(5, '17:00', 'Row Sample', '0501390051', '{"employee_id":"not-an-id"}'),
  pg_temp.bk(6, '17:00', 'Row Sample', '0501390051')))),
  '1 problem invalid_rows, 2 problem service_unavailable, 3 problem service_unavailable, 4 problem staff_not_found, 5 problem invalid_rows, 6 added',
  'the same for services and staff');
select import_finish(pg_temp.s('i'));
select pg_temp.as_admin();
select is((select name from customers where id = pg_temp.s('cx')), 'Not Yours', 'another salon''s customer is untouched');
-- Rules the import does not know, made up here: each kind of database refusal stays with its own row.
alter table customers add constraint t139_check check (name <> 'Break Check') not valid;
create unique index t139_unique on customers (business_id, name) where name like 'Break Unique%';
create function pg_temp.breaker() returns trigger language plpgsql as $$
begin
  if new.name = 'Break Number' then new.visit_count := 99999999999; end if;
  if new.name = 'Break Link' then new.preferred_employee_id := gen_random_uuid(); end if;
  if new.name = 'Break Plan' then raise exception 'plan_required' using errcode = 'PT402'; end if;
  if new.name = 'Break Empty' then new.tags := null; end if;
  return new;
end $$;
create trigger zz_t139 before insert on customers for each row execute function pg_temp.breaker();
select pg_temp.as_user('a0');
select pg_temp.start('customers', 9);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Break Check"},{"row":2,"name":"Break Unique"},
  {"row":3,"name":"Break Unique","decision":"new"},{"row":4,"name":"Break Number"},{"row":5,"name":"Break Link"},{"row":6,"name":"Still Fine"}]')),
  '1 problem not_saved, 2 added, 3 problem not_saved, 4 problem not_saved, 5 problem not_saved, 6 added', 'one row each, and the rest go in');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), '[{"row":7,"name":"Fine Too"},{"row":8,"name":"Break Plan"}]') $$, 'PT402', 'plan_required', 'an ended plan is not a bad row');
select throws_ok($$ select import_rows_add(pg_temp.s('i'), '[{"row":7,"name":"Fine Too"},{"row":8,"name":"Break Empty"}]') $$, '23502', null, 'nor is a fault of our own');
select is((select count(*)::int from customers where name = 'Fine Too'), 0, 'then nothing of those rows is kept');
select import_finish(pg_temp.s('i'));
select pg_temp.as_admin();
drop trigger zz_t139 on customers;

-- ── 6. Qatar: no allergy details ────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
update businesses set country_code = 'QA' where id = pg_temp.s('b2');
select pg_temp.as_user('c0');
select ok(not (import_lists(pg_temp.s('br2')) ->> 'allergies')::boolean, 'the app is told');
select set_config('t.i', import_start(jsonb_build_object('branch_id', pg_temp.s('br2'), 'kind', 'customers', 'source', 'file', 'rows', 1)) ->> 'import_id', false);
select is(pg_temp.short(import_rows_add(pg_temp.s('i'), '[{"row":1,"name":"Doha Sample","allergies":"Nuts"}]')), '1 added', 'the row comes in');
select is((select allergies || risk_flags::text from customers where name = 'Doha Sample'), null, 'without the allergy');
select throws_ok($$ update customers set allergies = 'Nuts' where name = 'Doha Sample' $$, '22023', 'allergies_not_kept', 'nor by hand');

-- ── 7. The new boxes elsewhere ──────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select lives_ok($$ update customers set email = ' New@Example.com ', tags = array['a', ' A ', ''] where id = pg_temp.s('rania') $$, 'the front desk fills the boxes');
select is((select email || ' ' || tags::text from customers where id = pg_temp.s('rania')), 'new@example.com {a}', 'tidied');
select throws_ok($$ update customers set email = 'x' where id = pg_temp.s('rania') $$, '23514', null, 'an email must be one');
select lives_ok($$ update customers set birthday = '1988-05-17' where id = pg_temp.s('rania') $$, 'a birthday');
select is((select birthday from customers where id = pg_temp.s('rania')), '1904-05-17'::date, 'is a day and a month, never a year');
select pg_temp.as_user('b3');
select is(client_card(pg_temp.s('br'), pg_temp.s('rania')) -> 'customer' -> 'tags', '["a"]'::jsonb, 'a stylist sees tags of their own client');
select is(client_card(pg_temp.s('br'), pg_temp.s('rania')) -> 'customer' ->> 'birthday', null, 'not the birthday');
select pg_temp.as_admin();
select set_config('t.past', (select id::text from customers where name = 'Past Sample'), false);
select pg_temp.as_user('a0');
select lives_ok(format($$ select merge_customers('%s', '%s', '%s') $$, pg_temp.s('br'), pg_temp.s('omar'), pg_temp.s('past')), 'two into one');
select pg_temp.as_admin();
select is((select count(*)::int from old_visits where customer_id = pg_temp.s('omar')), 1, 'the old visits go along');
select is((select allergies from customers where id = pg_temp.s('omar')), 'Nuts', 'and the allergy stays');
select pg_temp.as_user('a0');
select lives_ok(format($$ select delete_customer('%s', '%s', 'Asked for it') $$, pg_temp.s('br'), pg_temp.s('omar')), 'deleting a customer');
select pg_temp.as_admin();
select is((select concat_ws('|', email, birthday, allergies, tags) || (select count(*) from old_visits) from customers where id = pg_temp.s('omar')), '{}0', 'empties the new boxes and the old visits');
select is((select count(*)::int from export_files() where file in ('imports', 'old_visits')), 2, 'in the backup');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('imports'::regclass, 'import_rows'::regclass, 'import_requests'::regclass,
  'import_file_reads'::regclass, 'old_visits'::regclass)), 'every new table has row level security');
select * from finish();
rollback;
