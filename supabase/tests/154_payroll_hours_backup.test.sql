-- Payroll now and in the draft, hours that are set, and the records added to the backup file (A–Z fixes; migrations
-- 20261231000223, 226 and 227).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001540' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'az154-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001540' || p)::uuid,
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
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, v, false) $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 154","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Corner Cuts 154","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.member(p_user text, p_role text, p_name text, p_rate int default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001540' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '154') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_rate is not null then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', p_rate) returning id into e;
    perform set_config('t.' || lower(p_name), e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sami', 2000), pg_temp.member('b4', 'staff', 'Tariq', 1500), pg_temp.member('b5', 'accountant', 'Amal');
-- The owner is not on the staff list here: a sale nobody is named on stays nobody's.
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('tariq'));
update branches set settings = settings || '{"staff_can_sell":true}' where id = pg_temp.s('br');
create function pg_temp.pay(p_method text, p bigint) returns jsonb language sql as $$
  select case when p = 0 then '[]'::jsonb else jsonb_build_array(jsonb_build_object('method', p_method, 'amount_minor', p)) end $$;
create function pg_temp.line(p_price bigint, p_employee text default null) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'custom', 'name', 'Cut', 'unit_price_minor', p_price, 'employee_id', pg_temp.s(p_employee)) $$;
-- One sale; its key is kept. The payment covers the lines and the tip.
create function pg_temp.sell(p_key text, p_lines jsonb, p_more jsonb default '{}', p_method text default 'cash') returns void language sql as $$
  select pg_temp.put(p_key, create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'lines', p_lines,
    'payments', pg_temp.pay(p_method, (select sum((l ->> 'unit_price_minor')::bigint)::bigint from jsonb_array_elements(p_lines) l)
                                      + coalesce((p_more ->> 'tip_minor')::bigint, 0))) || p_more) ->> 'sale_id') $$;
create function pg_temp.name_of(p uuid) returns text language sql security definer as $$ select full_name from employees where id = p $$;
-- A sale with its books, moved to an earlier day.
create function pg_temp.move(p_key text, p_days int) returns void language plpgsql security definer as $$
begin
  update sales set business_date = pg_temp.today() - p_days where id = pg_temp.s(p_key);
  update journal_entries set business_date = pg_temp.today() - p_days where source_id = pg_temp.s(p_key);
end $$;
-- ── 1. Payroll ──────────────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.box() returns text language sql as $$
  select concat_ws(' ', x ->> 'commission_draft_minor', x ->> 'commission_now_minor', x ->> 'net_draft_minor', x ->> 'net_now_minor', x ->> 'stale') from payroll_changes(pg_temp.s('run')) x $$;
create function pg_temp.month() returns text language sql as $$ select to_char(pg_temp.today(), 'YYYY-MM') $$;
select pg_temp.as_user('b2');
select pg_temp.sell('p1', jsonb_build_array(pg_temp.line(10000, 'sami')));
select pg_temp.as_user('a0');
select pg_temp.put('run', generate_payroll(pg_temp.s('b'), pg_temp.month())::text);
select is(pg_temp.box(), '2000 2000 2000 2000 false', 'just worked out: the draft is what the month comes to');
select pg_temp.as_user('b2');
select pg_temp.sell('p2', jsonb_build_array(pg_temp.line(20000, 'sami'), pg_temp.line(10000, 'tariq')));
select pg_temp.as_user('a0');
select is(pg_temp.box(), '2000 7500 2000 7500 true', 'a sale later: out of date, with both amounts');
select throws_ok($$ select approve_payroll(pg_temp.s('run')) $$, '22023', 'payroll_changed', 'approving it is refused, as before');
select pg_temp.as_user('b5');
select is(pg_temp.box(), '2000 7500 2000 7500 true', 'the accountant sees the same');
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.box() $$, '42501', 'not_allowed', 'a manager does not');
select pg_temp.as_user('a0');
select generate_payroll(pg_temp.s('b'), pg_temp.month());
select is(pg_temp.box(), '7500 7500 7500 7500 false', 'worked out again: up to date');
select lives_ok($$ select approve_payroll(pg_temp.s('run'), 'Paid before the holiday') $$, 'and it can be approved');
select is(pg_temp.box(), 'false', 'an approved month has no draft to compare');

-- ── 2. Hours that are set ───────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
update branches set booking_slug = 'corner-154', settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
select pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), 'Trim', 3000, 30, 'hair_service';
create function pg_temp.page(p_key text) returns text language sql as $$ select public_booking_page('corner-154') #>> array['salon', p_key] $$;
create function pg_temp.asked() returns boolean language sql security definer as $$ select 'hours_missing' = any (public.help_setup_checks_for(pg_temp.s('br'), 'owner')) $$;
select pg_temp.as_anon();
select is(pg_temp.page('hours_set'), 'false', 'no usual hours: the page is told so');
select isnt(pg_temp.page('open_days'), null, 'the days stay for the times it offers');
select is(pg_temp.asked(), true, 'Help and its assistant tell the owner');
select pg_temp.as_user('b2');
select pg_temp.put('ap', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'customer_name', 'Rania', 'employee_id', pg_temp.s('sami'),
  'service_ids', jsonb_build_array((select id from services where business_id = pg_temp.s('b') and name = 'Trim')),
  'scheduled_at', ((pg_temp.today() + 2)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai'))::text);
select pg_temp.as_admin();
select pg_temp.put('token', (select booking_token::text from appointments where id = pg_temp.s('ap')));
select pg_temp.as_anon();
select is(public_booking(current_setting('t.token')) #>> '{salon,hours_set}', 'false', 'a customer''s own booking page knows too');
select pg_temp.as_admin();
insert into branch_week_hours (business_id, branch_id, weekday, hours) values (pg_temp.s('b'), pg_temp.s('br'), 1, '[[600, 1200]]');
select pg_temp.as_anon();
select is(pg_temp.page('hours_set') || ' ' || (public_booking(current_setting('t.token')) #>> '{salon,hours_set}'), 'true true', 'one day set: the hours are set');
select is(pg_temp.asked(), false, 'and Help stops asking');

-- ── 3. The backup file ──────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
select is((select string_agg(file, ' ' order by file) from export_files() where file in ('approvals', 'attendance_breaks', 'booking_messages', 'compliance_removals', 'customer_notes',
  'deliveries', 'delivery_lines', 'member_branches', 'membership_pauses')), 'approvals attendance_breaks booking_messages compliance_removals customer_notes deliveries delivery_lines member_branches membership_pauses', 'nine files more');
select is((select count(*)::int from export_files() f where f.file not in ('inventory') and not exists (select 1 from information_schema.tables t where t.table_schema = 'public' and t.table_name = f.file)), 0, 'each is a table');
select is((select string_agg(f.file || '.' || f.sort, ' ') from export_files() f where f.sort is not null and not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = f.file and c.column_name = f.sort)), null, 'sorted by a column it has');
-- The owner can read every one of them; a private link in none of them is new: booking_groups.token stays closed.
select ok(has_table_privilege('authenticated', 'public.' || file, 'select') or has_any_column_privilege('authenticated', 'public.' || file, 'select'), 'the owner''s app may ask for ' || file)
from export_files() where file not in ('inventory');
select ok(not has_column_privilege('authenticated', 'public.booking_groups', 'token', 'select'), 'the private link of a visit is not readable');
insert into booking_groups (business_id, branch_id, customer_id, how) values (pg_temp.s('b'), pg_temp.s('br'), null, 'together') on conflict do nothing;
select pg_temp.as_user('a0');
select is((select count(id)::int from booking_groups), 1, 'the owner reads which bookings belong together');
select throws_ok($$ select token from booking_groups $$, '42501', null, 'not the link');
select is((select count(*)::int from member_branches), 6, 'and who works where');
select pg_temp.as_user('b1');
select is((select count(id)::int from booking_groups), 0, 'a manager does not read them this way');
select pg_temp.as_user('c0');
select is((select count(id)::int from booking_groups), 0, 'nor another salon');
select pg_temp.as_anon();
select throws_ok($$ select id from booking_groups $$, '42501', null, 'nor somebody signed out');
select * from finish();
rollback;
