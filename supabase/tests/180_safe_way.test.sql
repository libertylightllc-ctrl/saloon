-- The Safe Way (migrations 252 and 253): products to avoid instead of health, the day of a yes to offers, a birthday without
-- the year, papers with dates only, the WPS tick, the owner's list of old copies, and a reason from the list.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000002510' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'safe-251-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000002510' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 251","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Safe Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'safe-251', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000002510' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '251') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role = 'staff' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', 1000) returning id into e;
    perform pg_temp.put(lower(p_name), e::text);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');

-- What was saved before The Safe Way: written with the switch two merging customers use, as nobody can write it now.
select set_config('saloqo.keep_customer', '1', false);
alter table customers disable trigger customers_safe_way;
insert into customers (business_id, name, phone, allergies, risk_flags, marketing_opt_in, birthday)
values (pg_temp.s('b'), 'Old Note', '+971 50 111 0001', 'Nuts', '{allergy}', true, '1990-02-28'),
       (pg_temp.s('b'), 'Only Alert', '+971 50 111 0002', null, '{allergy}', false, null),
       (pg_temp.s('b'), 'Plain', '+971 50 111 0003', null, '{}', false, null);
alter table customers enable trigger customers_safe_way;
select set_config('saloqo.keep_customer', '', false);
select pg_temp.put('old', (select id::text from customers where name = 'Old Note')), pg_temp.put('alert', (select id::text from customers where name = 'Only Alert')),
       pg_temp.put('plain', (select id::text from customers where name = 'Plain'));
create function pg_temp.c(p text) returns text language sql security definer as $$
  select concat_ws(' | ', coalesce(avoid_products, '-'), coalesce(allergies, '-'), risk_flags::text) from public.customers where id = nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.o(p text) returns text language sql security definer as $$
  select concat_ws(' | ', marketing_opt_in, coalesce((offers_yes_on - pg_temp.today())::text, '-'), coalesce((select display_name from public.members where id = offers_yes_by), '-'),
    coalesce((offers_stopped_on - pg_temp.today())::text, '-')) from public.customers where id = nullif(current_setting('t.' || p, true), '')::uuid $$;

-- ── 1. Products to avoid ────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select throws_ok($$ update customers set allergies = 'Latex' where id = pg_temp.s('plain') $$, '22023', 'allergies_closed', 'no new allergy text');
select throws_ok($$ update customers set risk_flags = '{allergy}' where id = pg_temp.s('plain') $$, '22023', 'allergies_closed', 'and no new allergy alert');
select throws_ok($$ update customers set allergies = 'Nuts and more' where id = pg_temp.s('old') $$, '22023', 'allergies_closed', 'an old text cannot grow');
select lives_ok($$ update customers set notes = 'Window seat', risk_flags = '{allergy,patch_test}' where id = pg_temp.s('old') $$, 'the rest of that customer can still be saved');
select is(pg_temp.c('old'), '- | Nuts | {allergy,patch_test}', 'and the old warning stays');
select throws_ok($$ update customers set allergies = null where id = pg_temp.s('old') $$, '22023', 'avoid_first', 'nobody empties it, also not from an old open app');
select throws_ok($$ update customers set allergies = '  ' where id = pg_temp.s('old') $$, '22023', 'avoid_first', 'nor with spaces');
select throws_ok($$ update customers set risk_flags = '{patch_test}' where id = pg_temp.s('old') $$, '22023', 'avoid_first', 'nor switches its alert off');
select throws_ok($$ update customers set risk_flags = '{}' where id = pg_temp.s('alert') $$, '22023', 'avoid_first', 'nor an alert without a text');
select is(pg_temp.c('old') || ' / ' || pg_temp.c('alert'), '- | Nuts | {allergy,patch_test} / - | - | {allergy}', 'both still warn');
select throws_ok($$ select remove_old_allergy(pg_temp.s('br'), pg_temp.s('old')) $$, '22023', 'avoid_first', 'it goes only after a product is written');
select lives_ok($$ update customers set avoid_products = '  No ammonia colour ' where id = pg_temp.s('old') $$, 'the front desk writes the product');
select is(pg_temp.c('old'), 'No ammonia colour | Nuts | {allergy,patch_test}', 'tidied; the old note still warns');
select lives_ok($$ select remove_old_allergy(pg_temp.s('br'), pg_temp.s('old')) $$, 'now the old note may go');
select is(pg_temp.c('old'), 'No ammonia colour | - | {patch_test}', 'note and alert are gone, the product stays');
select lives_ok($$ update customers set risk_flags = '{ask_products}' where id = pg_temp.s('plain') $$, 'an alert to ask');
select lives_ok($$ update customers set avoid_products = 'No bleach' where id in (pg_temp.s('plain'), pg_temp.s('alert')) $$, 'the product is written');
select is(pg_temp.c('plain'), 'No bleach | - | {}', 'nobody has to ask any more');
select is(pg_temp.c('alert'), 'No bleach | - | {}', 'also where only the old alert was on');
select throws_ok($$ update customers set avoid_products = repeat('x', 301) where id = pg_temp.s('plain') $$, '22023', 'too_long', 'typed: 300 letters at most');
select is(client_card(pg_temp.s('br'), pg_temp.s('plain')) -> 'customer' ->> 'avoid_products', 'No bleach', 'on the customer''s card');
select pg_temp.as_user('b3');
select throws_ok($$ select remove_old_allergy(pg_temp.s('br'), pg_temp.s('old')) $$, '42501', null, 'a stylist removes no note');
select pg_temp.as_user('c0');
select throws_ok($$ select remove_old_allergy(pg_temp.s('br2'), pg_temp.s('old')) $$, 'P0002', 'not_found', 'nor another salon');
select pg_temp.as_admin();
select ok((select count(*) = 1 and not bool_or((summary || coalesce(before::text, '') || coalesce(after::text, '')) ~ 'Nuts') from audit_log where summary like 'Removed the old allergy note of %'),
  'the history says that it was removed, not what it said');
update businesses set country_code = 'QA' where id = pg_temp.s('b2');
select pg_temp.as_user('c0');
insert into customers (business_id, name) values (pg_temp.s('b2'), 'Doha');
select throws_ok($$ update customers set avoid_products = 'No bleach' where name = 'Doha' $$, '22023', 'allergies_not_kept', 'not kept in Qatar');

-- Two long texts into one: nothing is cut, and the long text can be kept, shortened, but not typed longer.
select pg_temp.as_admin();
select set_config('saloqo.keep_customer', '1', false);
insert into customers (business_id, name, allergies, risk_flags, avoid_products)
values (pg_temp.s('b'), 'Long One', 'A' || repeat('a', 298) || 'Z', '{allergy}', 'B' || repeat('b', 298) || 'Y'),
       (pg_temp.s('b'), 'Long Two', 'C' || repeat('c', 298) || 'X', '{allergy}', 'D' || repeat('d', 298) || 'W'),
       (pg_temp.s('b'), 'Gone Note', 'Latex', '{allergy}', null);
select set_config('saloqo.keep_customer', '', false);
select pg_temp.put('l1', (select id::text from customers where name = 'Long One')), pg_temp.put('l2', (select id::text from customers where name = 'Long Two')),
       pg_temp.put('gone', (select id::text from customers where name = 'Gone Note'));
select pg_temp.as_user('a0');
select lives_ok($$ select merge_customers(pg_temp.s('br'), pg_temp.s('l1'), pg_temp.s('l2')) $$, 'two customers with long texts become one');
select is((select length(avoid_products) || ' ' || right(avoid_products, 1) || ' ' || length(allergies) || ' ' || right(allergies, 1) from customers where id = pg_temp.s('l1')),
  '602 W 602 X', 'every letter of both warnings is there');
select lives_ok($$ update customers set notes = 'Tea', avoid_products = avoid_products where id = pg_temp.s('l1') $$, 'that customer can still be saved');
select throws_ok($$ update customers set avoid_products = avoid_products || '!' where id = pg_temp.s('l1') $$, '22023', 'too_long', 'but nobody types it longer');
select lives_ok($$ update customers set avoid_products = 'No ammonia' where id = pg_temp.s('l1') $$, 'shorter is fine');
select lives_ok($$ select delete_customer(pg_temp.s('br'), pg_temp.s('gone'), 'Asked for it') $$, 'a customer with an old note can be deleted on request');
select is(pg_temp.c('gone'), '- | - | {}', 'and the old note goes along');
select pg_temp.as_admin();

-- ── 2. A birthday is a day and a month ──────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select is((select birthday from customers where id = pg_temp.s('old')), '1990-02-28'::date, 'an old one is not changed by us');
update customers set birthday = '1996-02-29' where id = pg_temp.s('plain');
select is((select birthday from customers where id = pg_temp.s('plain')), '1904-02-29'::date, 'a new one has no year');

-- ── 3. The day of a yes ─────────────────────────────────────────────────────────────────────────────────────────────
update customers set marketing_opt_in = true where id = pg_temp.s('plain');
select is(pg_temp.o('plain'), 't | - | - | -', 'before the new Privacy page nothing about the day is kept');
select throws_ok($$ select set_offers(pg_temp.s('br'), pg_temp.s('plain'), true) $$, '22023', 'invalid_input', 'and the button does not work yet');
select throws_ok($$ update customers set offers_yes_on = '2026-01-01' where id = pg_temp.s('plain') $$, '42501', null, 'nobody writes the day by hand');
select pg_temp.as_admin();
update platform_settings set offers_day_on = true where id;
select pg_temp.as_user('b2');
select ok((select offers_day_on from platform_settings), 'the app may ask whether it is on');
select lives_ok($$ select set_offers(pg_temp.s('br'), pg_temp.s('plain'), true) $$, 'They Said Yes, for a yes without its day');
select is(pg_temp.o('plain'), 't | 0 | Dina | -', 'today, saved by the front desk');
select lives_ok($$ select set_offers(pg_temp.s('br'), pg_temp.s('plain'), false) $$, 'Stop Offers');
select is(pg_temp.o('plain'), 'f | 0 | Dina | 0', 'the no has its day too');
insert into customers (business_id, name, marketing_opt_in) values (pg_temp.s('b'), 'New Yes', true);
select pg_temp.put('yes', (select id::text from customers where name = 'New Yes'));
select is(pg_temp.o('yes'), 't | 0 | Dina | -', 'a new customer with a yes');
select pg_temp.as_user('b3');
select throws_ok($$ select set_offers(pg_temp.s('br'), pg_temp.s('yes'), false) $$, '42501', null, 'a stylist changes none');
-- Two into one: the "no" wins, both products stay.
select pg_temp.as_user('a0');
select lives_ok($$ select merge_customers(pg_temp.s('br'), pg_temp.s('yes'), pg_temp.s('plain')) $$, 'one customer twice');
select is(pg_temp.o('yes'), 'f | 0 | Dina | 0', 'somebody who said no gets no offers through a merge');
select lives_ok($$ select merge_customers(pg_temp.s('br'), pg_temp.s('yes'), pg_temp.s('old')) $$, 'and a third');
select is(pg_temp.c('yes'), 'No bleach; No ammonia colour | - | {patch_test}', 'both products stay');
-- From a file: with a day, without one, with a day to come.
select pg_temp.put('i', import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'customers', 'source', 'file', 'rows', 3, 'offers_ok', true)) ->> 'import_id');
select import_rows_add(pg_temp.s('i'), jsonb_build_array(
  jsonb_build_object('row', 1, 'name', 'File Day', 'offers', true, 'offers_on', pg_temp.today() - 40, 'allergies', 'Latex'),
  jsonb_build_object('row', 2, 'name', 'File None', 'offers', true),
  jsonb_build_object('row', 3, 'name', 'File Later', 'offers', true, 'offers_on', pg_temp.today() + 1)));
select is((select string_agg(name || ' ' || marketing_opt_in || ' ' || coalesce((offers_yes_on - pg_temp.today())::text, '-'), ', ' order by name) from customers where name like 'File %'),
  'File Day true -40, File Later false -, File None false -', 'only a yes with a real day comes in');
select is((select allergies from customers where name = 'File Day'), null, 'health stays out of the file');
select lives_ok($$ select delete_customer(pg_temp.s('br'), pg_temp.s('yes'), 'Asked for it') $$, 'a customer deleted');
select pg_temp.as_admin();
select is((select concat_ws('|', avoid_products, offers_yes_on, offers_yes_by) from customers where id = pg_temp.s('yes')), '', 'takes the product and the yes along');

-- ── 4. A reason from the list ───────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b1');
select throws_ok($$ select set_customer_flag(pg_temp.s('br'), pg_temp.s('alert'), 'blocked', 'Was rude') $$, '22023', 'reason_from_list', 'no own words');
select lives_ok($$ select set_customer_flag(pg_temp.s('br'), pg_temp.s('alert'), 'blocked', 'late_cancellation') $$, 'one of three');
select pg_temp.as_admin();
select ok(exists (select 1 from audit_log where summary like '%Only Alert (late cancellation)'), 'in words in the history');

-- ── 5. Papers: dates only ───────────────────────────────────────────────────────────────────────────────────────────
-- One record and three files from before.
insert into compliance_documents (business_id, branch_id, doc_type, holder_type, number, evidence_path, expires_on)
values (pg_temp.s('b'), pg_temp.s('br'), 'trade_licence', 'company', 'CN-1', pg_temp.g('b') || '/compliance/lic.jpg', pg_temp.today() + 200);
insert into storage.objects (bucket_id, name) values ('documents', pg_temp.g('b') || '/compliance/lic.jpg'), ('documents', pg_temp.g('b') || '/hygiene/day.jpg'),
  ('documents', pg_temp.g('b') || '/wps/pay.pdf'), ('documents', pg_temp.g('b2') || '/wps/theirs.pdf');
select pg_temp.put('doc', (select id::text from compliance_documents where number = 'CN-1'));
select pg_temp.as_user('b1');
select lives_ok($$ select update_document(jsonb_build_object('id', pg_temp.s('doc'), 'expires_on', pg_temp.today() + 300)) $$, 'a manager changes a date');
select is((select number || ' ' || (expires_on - pg_temp.today()) from compliance_documents where id = pg_temp.s('doc')), 'CN-1 300', 'the old number stays until it is downloaded');
select throws_ok($$ select update_document(jsonb_build_object('id', pg_temp.s('doc'), 'number', 'CN-2', 'expires_on', pg_temp.today() + 300)) $$, '22023', 'papers_closed', 'no new number');
select throws_ok($$ select old_papers(pg_temp.s('b')) $$, '42501', null, 'the old copies are for the owner');
select pg_temp.as_user('c0');
select throws_ok($$ select old_papers(pg_temp.s('b')) $$, '42501', null, 'not for another salon');
select pg_temp.as_user('a0');
select is((select string_agg((x ->> 'kind') || ' ' || coalesce(x ->> 'number', '-') || ' ' || split_part(x ->> 'path', '/', 3), ', ' order by x ->> 'kind') from jsonb_array_elements(old_papers(pg_temp.s('b')) -> 'papers') x),
  'hygiene - day.jpg, paper CN-1 lic.jpg, wps - pay.pdf', 'the owner sees every old copy, once, and only their own');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 3, 'and can open them');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner) values ('documents', pg_temp.g('b') || '/compliance/new.jpg', auth.uid()) $$, '42501', null, 'no new copy goes in');
update storage.objects set metadata = '{"size":1}'::jsonb where name = pg_temp.g('b') || '/compliance/lic.jpg';
update storage.objects set name = pg_temp.g('b') || '/compliance/other.jpg' where name = pg_temp.g('b') || '/compliance/lic.jpg';
select is((select count(*)::int from storage.objects where name = pg_temp.g('b') || '/compliance/lic.jpg' and metadata is null), 1, 'an old copy is not replaced or renamed');
-- Everything else a salon uploads still goes in.
select lives_ok(format($$ insert into storage.objects (bucket_id, name, owner) values ('%s', '%s/%s', auth.uid()) $$, x.bucket, pg_temp.g('b'), x.path), x.what || ' still go in')
from (values ('receipts', 'expenses/a.jpg', 'expense photos'), ('receipts', 'bills/a.jpg', 'supplier bills'), ('receipts', 'deliveries/a.jpg', 'delivery photos'),
             ('logos', 'logo.jpg', 'a logo'), ('logos', 'cover-a.jpg', 'a cover')) x(bucket, path, what);
-- A customer's own copy of their data, and the salon's own file.
select pg_temp.as_admin();
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000002510c0');
update customers set avoid_products = 'No bleach', marketing_opt_in = true where id = pg_temp.s('l1');
select pg_temp.as_user('a0');
select is((select to_jsonb(c) ->> 'avoid_products' || ' ' || (to_jsonb(c) ->> 'offers_yes_on') from (select * from customers where id = pg_temp.s('l1')) c), 'No bleach ' || pg_temp.today(), 'the salon''s export has the product and the day of the yes');
select pg_temp.as_user('c0');
select is((select x -> 'customer' -> 0 ->> 'avoid_products' || ' ' || (x -> 'customer' -> 0 ->> 'offers_yes_on') from admin_person_export(pg_temp.s('b'), 'customer', pg_temp.s('l1'), 'Asked for a copy') x),
  'No bleach ' || pg_temp.today(), 'and so has the copy a customer asks for');
select lives_ok($$ select admin_person_erase(pg_temp.s('b'), 'customer', pg_temp.s('l1'), 'Asked for it', 'DELETE') $$, 'and the Console can delete that customer');
select pg_temp.as_admin();
select is((select papers_until from platform_settings where id), (now() at time zone 'Asia/Dubai')::date + 30, '30 days from the day it went live');
select * from finish();
rollback;
