-- Platform console, still-open brief of 29 Nov (migration 150), Part 3.2: data requests on a salon's page. Export all
-- data (a reason first, written in Changes; that line is the key for 2 hours, for the same platform owner); find a
-- person; export or delete one person's data (typed DELETE): personal details go, sales, bookings, attendance and pay
-- stay, the books do not move, and Changes names which record, never who. Only platform owners. Made-up names;
-- everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001110' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', case when x = 'c0' then 'sami@palm111.staff.internal' else 'data-' || x || '@test.local' end,
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
       jsonb_build_object('display_name', case x when 'b1' then 'Layla Palm' when 'c0' then 'Sami Cashier' else 'Platform' end)
from unnest(array['a0', 'a1', 'b1', 'c0']) x;
insert into auth.identities (id, user_id, provider, provider_id, identity_data, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-0000001110c0', 'email', '00000000-0000-0000-0000-0000001110c0',
        '{"sub": "00000000-0000-0000-0000-0000001110c0", "email": "sami@palm111.staff.internal"}', now(), now());
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001110' || p)::uuid $$;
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
create function pg_temp.b() returns uuid language sql as $$ select current_setting('t.palm')::uuid $$;
-- Everything the salon still holds that mentions a text.
create function pg_temp.mentions(p text) returns int language sql as $$
  select (select count(*) from audit_log where business_id = pg_temp.b() and (summary || coalesce(before::text, '') || coalesce(after::text, '')) like '%' || p || '%')::int
       + (select count(*) from customers where business_id = pg_temp.b() and (name || coalesce(phone, '') || coalesce(notes, '')) like '%' || p || '%')::int
       + (select count(*) from sales where business_id = pg_temp.b() and coalesce(customer_name, '') like '%' || p || '%')::int
       + (select count(*) from appointments where business_id = pg_temp.b() and coalesce(customer_name, '') like '%' || p || '%')::int
       + (select count(*) from employees where business_id = pg_temp.b() and full_name like '%' || p || '%')::int
       + (select count(*) from members where business_id = pg_temp.b() and (display_name || coalesce(username, '')) like '%' || p || '%')::int
       + (select count(*) from notifications where business_id = pg_temp.b() and (title || body || data::text) like '%' || p || '%')::int
       + (select count(*) from platform_audit where business_id = pg_temp.b() and coalesce(subject || before::text || after::text, '') like '%' || p || '%')::int
       + (select count(*) from tax_invoices where business_id = pg_temp.b() and (customer_name || coalesce(customer_address, '') || coalesce(customer_tax_id, '')
                                                                                || coalesce(customer_contact, '') || snapshot::text) like '%' || p || '%')::int
$$;
create function pg_temp.books() returns text language sql as $$
  select coalesce(sum(l.debit_minor), 0) || '/' || coalesce(sum(l.credit_minor), 0) || '/' ||
         (select coalesce(sum(total_minor), 0) from sales where business_id = pg_temp.b())
  from journal_lines l join journal_entries j on j.id = l.entry_id where j.business_id = pg_temp.b()
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0')), (pg_temp.u('a1'));
select pg_temp.as_user('b1');
select set_config('t.palm', (create_business(json_build_object('business_name', 'Palm Salon', 'owner_name', 'Layla Palm',
  'mode', 'ladies', 'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = pg_temp.b()), false);
-- A customer with a note, a booking and a sale.
insert into customers (business_id, name, phone, notes, preferences)
values (pg_temp.b(), 'Rania Haddad', '+971 50 123 4567', 'Likes the window seat', 'Likes a quiet chair');
select set_config('t.cust', (select id::text from customers where business_id = pg_temp.b() and name = 'Rania Haddad'), false);
select add_service_note(current_setting('t.br')::uuid, current_setting('t.cust')::uuid, 'Prefers mornings');
select create_sale(jsonb_build_object('branch_id', current_setting('t.br'), 'customer_id', current_setting('t.cust'),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', 'Colour', 'unit_price_minor', 25000)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', 25000))));
select pg_temp.as_admin();
-- A full tax invoice for that sale with her details, and a gift card bought in her name (global tax brief, Part B).
insert into tax_invoices (sale_id, business_id, branch_id, version, customer_name, customer_address, customer_tax_id, customer_contact, snapshot)
select s.id, s.business_id, s.branch_id, 1, 'Rania Haddad', 'Villa 12, Al Wasl Road', '100234567800003', '+971 50 123 4567',
       jsonb_build_object('kind', 'full_invoice', 'buyer', jsonb_build_object('name', 'Rania Haddad', 'address', 'Villa 12, Al Wasl Road', 'tax_id', '100234567800003'))
from sales s where s.customer_id = current_setting('t.cust')::uuid;
insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id)
select s.business_id, s.branch_id, 'PALM-0001', 10000, 10000, s.id, s.customer_id from sales s where s.customer_id = current_setting('t.cust')::uuid;
insert into appointments (business_id, branch_id, customer_id, customer_name, scheduled_at, status, notes, source, business_date)
values (pg_temp.b(), current_setting('t.br')::uuid, current_setting('t.cust')::uuid, 'Rania Haddad', now() + interval '1 day', 'booked', 'Bring photos', 'phone', current_date + 1);
-- A cashier with a login, a PIN, a document with its file, and a day's attendance.
insert into members (business_id, user_id, role, display_name, username, phone)
values (pg_temp.b(), pg_temp.u('c0'), 'cashier', 'Sami Cashier', 'sami', '+971 55 765 4321');
select set_config('t.member', (select id::text from members where user_id = pg_temp.u('c0')), false);
insert into employees (business_id, branch_id, member_id, full_name, phone, base_salary_minor, started_on)
values (pg_temp.b(), current_setting('t.br')::uuid, current_setting('t.member')::uuid, 'Sami Cashier', '+971 55 765 4321', 300000, current_date - 30);
select set_config('t.emp', (select id::text from employees where member_id = current_setting('t.member')::uuid), false);
insert into member_pins (member_id, business_id, pin_hash) values (current_setting('t.member')::uuid, pg_temp.b(), crypt('1234', gen_salt('bf')));
insert into compliance_documents (business_id, branch_id, doc_type, holder_type, employee_id, number, evidence_path)
values (pg_temp.b(), current_setting('t.br')::uuid, 'visa', 'employee', current_setting('t.emp')::uuid, 'V-778899',
        pg_temp.b() || '/compliance/visa-sami.jpg');
insert into attendance (business_id, branch_id, employee_id, business_date, clock_in, clock_out)
values (pg_temp.b(), current_setting('t.br')::uuid, current_setting('t.emp')::uuid, current_date, now() - interval '8 hours', now());
select public.write_audit(pg_temp.b(), null, null, 'create', 'employee', current_setting('t.emp')::uuid,
  'Added Sami Cashier to the team', null, jsonb_build_object('full_name', 'Sami Cashier'));
select set_config('t.books', pg_temp.books(), false);

-- 1. Only platform owners.
select pg_temp.as_user('b1');
select throws_ok(format($$ select admin_export_start('%s', 'my copy') $$, pg_temp.b()), '42501', 'not_allowed', 'a salon owner cannot export from the console');
select throws_ok(format($$ select * from admin_people('%s', 'Rania') $$, pg_temp.b()), '42501', 'not_allowed', 'nor look people up');
select throws_ok(format($$ select admin_person_erase('%s', 'customer', '%s', 'because', 'DELETE') $$, pg_temp.b(), current_setting('t.cust')),
  '42501', 'not_allowed', 'nor delete anyone');

-- 2. Export all data.
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_export_start('%s', ' x ') $$, pg_temp.b()), '22023', 'reason_required', 'a reason first');
select set_config('t.export', admin_export_start(pg_temp.b(), 'The owner asked by email') ->> 'export_id', false);
select pg_temp.as_admin();
select is((select action || ' · ' || subject || ' · ' || (after ->> 'reason') from platform_audit where id = current_setting('t.export')::uuid),
  'data:export · ' || (select code from businesses where id = pg_temp.b()) || ' · The owner asked by email', 'written in Changes, with the reason');
select is((select count(*)::int from export_files()), 101, 'the backup''s files: 99 tables, staff and stock');
select is((select string_agg(file, ' ' order by file) from export_files() where file in ('gift_cards', 'gift_card_uses', 'tax_invoices')),
  'gift_card_uses gift_cards tax_invoices', 'gift cards and full tax invoices among them');
select pg_temp.as_user('a0');
select is((select jsonb_agg(c ->> 'name') from jsonb_array_elements(admin_export_page(current_setting('t.export')::uuid, 'customers', 0)) c),
  '["Rania Haddad"]', 'the salon''s customers');
select is(jsonb_array_length(admin_export_page(current_setting('t.export')::uuid, 'sale_lines', 0)), 1, 'its sale lines, through their sale');
select is((select (e ->> 'base_salary_minor')::int from jsonb_array_elements(admin_export_page(current_setting('t.export')::uuid, 'employees', 0)) e
           where e ->> 'full_name' = 'Sami Cashier'), 300000, 'staff with their pay, as the owner sees them');
select ok(jsonb_array_length(admin_export_page(current_setting('t.export')::uuid, 'inventory', 0, current_setting('t.br')::uuid)) >= 0, 'stock per branch');
select is(jsonb_array_length(admin_export_page(current_setting('t.export')::uuid, 'sales', 1000)), 0, 'page by page');
select throws_ok(format($$ select admin_export_page('%s', 'platform_admins', 0) $$, current_setting('t.export')), '22023', 'invalid_setting',
  'only the backup''s files');
select pg_temp.as_user('a1');
select throws_ok(format($$ select admin_export_page('%s', 'customers', 0) $$, current_setting('t.export')), '42501', 'not_allowed',
  'another platform owner cannot use the key');
select pg_temp.as_admin();
update platform_audit set created_at = now() - interval '3 hours' where id = current_setting('t.export')::uuid;
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_export_page('%s', 'customers', 0) $$, current_setting('t.export')), '42501', 'not_allowed',
  'nor anyone after 2 hours');

-- 3. Finding a person.
select is((select array_agg(kind || ' ' || name) from admin_people(pg_temp.b(), 'rania')), array['customer Rania Haddad'], 'by name');
select is((select array_agg(kind || ' ' || name) from admin_people(pg_temp.b(), '050 123')), array['customer Rania Haddad'], 'by phone');
select is((select array_agg(kind || ' ' || name) from admin_people(pg_temp.b(), 'Sami')), array['staff Sami Cashier'], 'staff too');

-- 4. One person's export.
select throws_ok(format($$ select admin_person_export('%s', 'customer', '%s', '') $$, pg_temp.b(), current_setting('t.cust')),
  '22023', 'reason_required', 'a reason first');
select set_config('t.pexp', admin_person_export(pg_temp.b(), 'customer', current_setting('t.cust')::uuid, 'Asked in the salon')::text, false);
select is((select jsonb_array_length(current_setting('t.pexp')::jsonb -> k) from unnest(array['customer', 'customer_notes', 'sales', 'sale_lines', 'appointments']) k
           limit 1), 1, 'their record');
select is((select string_agg(k || '=' || jsonb_array_length(current_setting('t.pexp')::jsonb -> k), ' ' order by k)
           from unnest(array['appointments', 'customer_notes', 'sale_lines', 'sales']) k), 'appointments=1 customer_notes=1 sale_lines=1 sales=1',
  'their notes, bookings and sales');
select is((select string_agg(k || '=' || jsonb_array_length(current_setting('t.pexp')::jsonb -> k), ' ' order by k)
           from unnest(array['gift_card_uses', 'gift_cards', 'tax_invoices']) k), 'gift_card_uses=0 gift_cards=1 tax_invoices=1',
  'their full tax invoices and gift cards');
select ok((admin_person_export(pg_temp.b(), 'staff', current_setting('t.emp')::uuid, 'Asked by the staff member') -> 'attendance') <> '[]'::jsonb,
  'a staff member''s attendance');

-- 5. Deleting a customer's personal data, after the salon was closed.
select admin_close_salon(pg_temp.b(), 'Closing for the test');
select throws_ok(format($$ select admin_person_erase('%s', 'customer', '%s', 'Asked in writing', 'delete') $$, pg_temp.b(), current_setting('t.cust')),
  '22023', 'confirm_required', 'DELETE, typed exactly');
select lives_ok(format($$ select admin_person_erase('%s', 'customer', '%s', 'Asked in writing', 'DELETE') $$, pg_temp.b(), current_setting('t.cust')),
  'deleted, even with the salon closed');
select pg_temp.as_admin();
select is((select name || ' · ' || coalesce(phone, '-') || ' · ' || coalesce(notes, '-') || ' · ' || coalesce(preferences, '-') || ' · ' ||
                  (erased_at is not null) || ' · ' || (deleted_at is not null) from customers where id = current_setting('t.cust')::uuid),
  'Deleted customer · - · - · - · true · true', 'name, phone, notes and preferences gone; off the salon''s list');
select is(pg_temp.mentions('Rania'), 0, 'the name is nowhere in the salon any more');
select is(pg_temp.mentions('123 4567'), 0, 'nor the phone number');
select is((select count(*)::int from customer_notes where customer_id = current_setting('t.cust')::uuid), 0, 'the notes are removed');
select is((select count(*)::int from sales where customer_id = current_setting('t.cust')::uuid and customer_name = 'Deleted customer'), 1, 'the sale stays');
select is((select customer_name || ' · ' || coalesce(customer_address, '-') || ' · ' || coalesce(customer_tax_id, '-') || ' · ' ||
                  coalesce(customer_contact, '-') || ' · ' || (snapshot -> 'buyer')::text || ' · ' || (snapshot ->> 'kind')
           from tax_invoices where business_id = pg_temp.b()),
  'Deleted customer · - · - · - · {"name": "Deleted customer"} · full_invoice', 'the tax invoice stays, without her details');
select is(pg_temp.books(), current_setting('t.books'), 'and the books do not move');
select is((select subject || ' · ' || (after ->> 'kind') from platform_audit where action = 'data:person_erase' and business_id = pg_temp.b()),
  'customer ' || left(current_setting('t.cust'), 8) || ' · customer', 'Changes names which record, not who');
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_person_erase('%s', 'customer', '%s', 'Again', 'DELETE') $$, pg_temp.b(), current_setting('t.cust')),
  '22023', 'invalid_status', 'only once');

-- 6. Deleting a staff member's personal data.
select is(admin_person_erase(pg_temp.b(), 'staff', current_setting('t.emp')::uuid, 'Asked by email', 'DELETE') ->> 'files', '1', 'one file to remove');
select pg_temp.as_admin();
select is(pg_temp.mentions('Sami'), 0, 'the name is nowhere in the salon any more');
select is((select bucket || ':' || path from file_deletions where done_at is null), 'documents:' || pg_temp.b() || '/compliance/visa-sami.jpg',
  'the document''s file is queued for removal');
select is((select coalesce(number, '-') || ' · ' || coalesce(evidence_path, '-') || ' · ' || active from compliance_documents where employee_id = current_setting('t.emp')::uuid),
  '- · - · false', 'the document''s number is gone');
select is((select count(*)::int from attendance where employee_id = current_setting('t.emp')::uuid), 1, 'attendance stays');
select is((select base_salary_minor::int from employees where id = current_setting('t.emp')::uuid), 300000, 'and their pay');
select is((select email || ' · ' || (banned_until = 'infinity') || ' · ' || raw_user_meta_data::text from auth.users where id = pg_temp.u('c0')),
  'erased-' || current_setting('t.member') || '@erased.staff.internal · true · {}', 'their login cannot sign in and has no name');
select is((select count(*)::int from member_pins where member_id = current_setting('t.member')::uuid), 0, 'nor a PIN');
select is((select count(*)::int from platform_audit where action like 'data:%' and created_at >= now() and (coalesce(subject, '') || coalesce(after::text, '')) ~ '(Rania|Sami|Haddad)'), 0,
  'Changes never names them');

select * from finish();
rollback;
