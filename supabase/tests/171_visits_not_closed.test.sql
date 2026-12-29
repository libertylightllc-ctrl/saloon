-- Old visits nobody closed (migration 20261231000242), at a barber shop.
-- 1. Completed, No Bill. 2. An old walk-in is never a no-show. 3. Undo No-show on a later day. 4. The visit's day on the bill.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001710' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'old-171-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001710' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 171","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-171', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001710' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '171') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role = 'staff' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', 1000) returning id into e;
    perform pg_temp.put(lower(p_name), e::text);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');
-- The starter services make way for the ones below; two people work, the owner is not on the staff list here.
update services set status = 'archived' where business_id = pg_temp.s('b');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int, p_pets boolean default false) returns void language sql as $$
  with x as (insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets)
             values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), p_name, p_price, p_min,
                     case when p_pets then 'other_service' else 'hair_service' end, p_pets) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language sql as $$
  with x as (insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.cnt(p text) returns int language plpgsql security definer as $$ declare n int; begin execute 'select count(*)::int from ' || p into n; return n; end $$;
select pg_temp.service('hc', 'Haircut', 5000, 30);
select pg_temp.customer('cr', 'Rania', '+971501710001'), pg_temp.customer('co', 'Omar', '+971501710002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;
create function pg_temp.old(p_key text, p_status text, p_days int, p_more jsonb default '{}') returns void language plpgsql security definer as $$
declare v uuid;
begin
  insert into appointments (business_id, branch_id, customer_id, customer_name, employee_id, status, source, scheduled_at, duration_min, business_date)
  values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'Rania', pg_temp.s('sami'), p_status::appointment_status,
          coalesce(p_more ->> 'source', 'phone')::appointment_source, pg_temp.at(p_days, '11:00'), 30, pg_temp.today() + p_days) returning id into v;
  insert into appointment_services (appointment_id, service_id, name_snapshot, price_minor, duration_min)
  values (v, pg_temp.s('hc'), 'Haircut', 5000, 30);
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.st(p_key text) returns text language sql security definer as $$ select status::text from appointments where id = pg_temp.s(p_key) $$;
create function pg_temp.missed() returns int language sql security definer as $$ select no_show_count from customers where id = pg_temp.s('cr') $$;
create function pg_temp.said(p_key text, p_start text) returns text language sql security definer as $$
  select string_agg(summary, ' | ') from audit_log where entity_id::text = pg_temp.g(p_key) and starts_with(summary, p_start) $$;
create function pg_temp.money() returns text language sql security definer as $$
  select concat_ws(' ', (select count(*) from sales), (select count(*) from journal_entries), (select count(*) from stock_movements)) $$;
create function pg_temp.alerts() returns int language sql security definer as $$ select count(*)::int from notifications where business_id = pg_temp.s('b') $$;
create function pg_temp.no_bill(p_key text, p_reason text default 'Free correction of the last haircut') returns text language sql as $$ select format('select complete_without_bill(%L, %L)', pg_temp.s(p_key), p_reason) $$;
create function pg_temp.undo(p_key text, p_reason text) returns text language sql as $$ select format('select undo_no_show(%L, %L)', pg_temp.s(p_key), p_reason) $$;

-- ── 1. Completed, No Bill ───────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.old('a1', 'booked', -60), pg_temp.old('a2', 'waiting', -1, '{"source":"walk_in"}'), pg_temp.old('a3', 'in_progress', -2),
       pg_temp.old('a4', 'booked', 0), pg_temp.old('a5', 'booked', 1), pg_temp.old('a6', 'cancelled', -3), pg_temp.old('a7', 'booked', -3);
select pg_temp.put('money', pg_temp.money());
select pg_temp.as_user('b2');
select throws_ok(pg_temp.no_bill('a1'), '42501', 'not_allowed', 'not the front desk');
select pg_temp.as_user('b3');
select throws_ok(pg_temp.no_bill('a1'), '42501', 'not_allowed', 'not a stylist');
select pg_temp.as_user('b5');
select throws_ok(pg_temp.no_bill('a1'), '42501', 'not_allowed', 'not the accountant');
select pg_temp.as_user('c0');
select throws_ok(pg_temp.no_bill('a1'), '42501', 'not_allowed', 'not another salon');
select pg_temp.as_anon();
select throws_ok(pg_temp.no_bill('a1'), '42501', null, 'not a visitor');
select pg_temp.as_user('b1');
select throws_ok(pg_temp.no_bill('a1', '  x '), '22023', 'reason_required', 'a reason is needed');
select throws_ok(pg_temp.no_bill('a4'), '22023', 'invalid_status', 'not a visit of today');
select throws_ok(pg_temp.no_bill('a5'), '22023', 'invalid_status', 'not one still to come');
select throws_ok(pg_temp.no_bill('a6'), '22023', 'invalid_status', 'not a cancelled one');
select lives_ok(pg_temp.no_bill('a1'), 'a manager closes an old booking');
select pg_temp.as_user('a0');
select lives_ok(pg_temp.no_bill('a2'), 'the owner an old walk-in');
select lives_ok(pg_temp.no_bill('a3'), 'and one that was started');
select is(concat_ws(' ', pg_temp.st('a1'), pg_temp.st('a2'), pg_temp.st('a3')), 'completed completed completed', 'all three are completed');
select throws_ok(pg_temp.no_bill('a1'), '22023', 'invalid_status', 'only once');
select is(pg_temp.money(), pg_temp.g('money'), 'no sale, no entry in the books, no stock');
select is(pg_temp.missed(), 0, 'and no no-show');
-- Its own day in every number, never today.
select is((select string_agg(distinct (completed_at at time zone 'Asia/Dubai')::date::text, ' ' order by (completed_at at time zone 'Asia/Dubai')::date::text)
           from appointments where id in (pg_temp.s('a1'), pg_temp.s('a2'), pg_temp.s('a3'))),
          concat_ws(' ', (pg_temp.today() - 60)::text, (pg_temp.today() - 2)::text, (pg_temp.today() - 1)::text), 'finished on the day of the visit');
select is((select visit_count from customers where id = pg_temp.s('cr')), 3, 'three visits more for the customer');
select is((select (last_visit_at at time zone 'Asia/Dubai')::date from customers where id = pg_temp.s('cr')), pg_temp.today() - 1, 'the last visit is the newest of them, not today');
create function pg_temp.months(p_what text) returns text language sql security definer as $$
  select string_agg(n::text, ' ' order by mon) from (
    select mon, case p_what
      when 'customers' then (select month_visits from report_customers(pg_temp.s('b'), mon) where customer_id = pg_temp.s('cr'))
      when 'staff' then (select services::int from report_staff(pg_temp.s('br'), mon) where employee_id = pg_temp.s('sami'))
      when 'money' then (select (sales_minor + revenue_minor + commission_minor + tips_minor)::int from report_staff(pg_temp.s('br'), mon) where employee_id = pg_temp.s('sami'))
      when 'days' then (select sum((d ->> 'services')::int)::int from jsonb_array_elements(report_monthly(pg_temp.s('br'), mon) -> 'days') d)
      when 'no bill' then (select sum((d ->> 'no_bill')::int)::int from jsonb_array_elements(report_monthly(pg_temp.s('br'), mon) -> 'days') d)
      when 'sales' then (select sum((d ->> 'sales')::int + (d ->> 'sales_minor')::int)::int from jsonb_array_elements(report_monthly(pg_temp.s('br'), mon) -> 'days') d)
      end as n
    from (select distinct to_char(pg_temp.today() - x, 'YYYY-MM') as mon from unnest(array[60, 2, 1, 0]) x) m) z $$;
create function pg_temp.should(p_zero boolean default false) returns text language sql security definer as $$
  select string_agg(case when p_zero then '0' else n::text end, ' ' order by mon) from (
    select mon, (select count(*) from unnest(array[60, 2, 1]) y where to_char(pg_temp.today() - y, 'YYYY-MM') = mon) as n
    from (select distinct to_char(pg_temp.today() - x, 'YYYY-MM') as mon from unnest(array[60, 2, 1, 0]) x) m) z $$;
select is(pg_temp.months('customers'), pg_temp.should(), 'the customers report: in the month of each visit');
select is(pg_temp.months('staff'), pg_temp.should(), 'the stylist''s services: in the month of each visit');
select is(pg_temp.months('days'), pg_temp.should(), 'the monthly report: on the day of each visit');
select is(pg_temp.months('no bill'), pg_temp.should(), 'and how many were closed without a bill, for the owner');
select is(pg_temp.months('money'), pg_temp.should(true), 'never a sale, revenue, commission or tip of the stylist');
select is(pg_temp.months('sales'), pg_temp.should(true), 'never a sale of a day');
select is(jsonb_array_length(client_card(pg_temp.s('br'), pg_temp.s('cr')) -> 'no_bill_visits'), 3, 'and they are on the client''s page');
select matches(pg_temp.said('a1', 'Completed'), '^Completed without a bill: Rania \(.* 11:00\): Free correction of the last haircut$', 'the history has who, when and why');
select pg_temp.as_admin();
update appointments set deposit_minor = 2000, deposit_status = 'held', deposit_method = 'cash' where id = pg_temp.s('a7');
select pg_temp.as_user('a0');
select throws_ok(pg_temp.no_bill('a7'), '22023', 'visit_has_deposit', 'a deposit always needs the bill');

-- ── 2. An old walk-in is never a no-show ────────────────────────────────────────────────────────────────────────────
select pg_temp.old('w1', 'waiting', -1, '{"source":"walk_in"}'), pg_temp.old('w2', 'waiting', 0, '{"source":"walk_in"}'), pg_temp.old('w3', 'booked', -40);
select pg_temp.put('alerts', pg_temp.alerts()::text);
select pg_temp.as_user('b2');
select throws_ok(format('select mark_no_show(%L)', pg_temp.s('w1')), '22023', 'invalid_status', 'an old walk-in is refused');
select is(pg_temp.missed(), 0, 'and not counted');
select is(cancel_appointment(pg_temp.s('w1'), 'Left'), 'none', '"Left": the front desk, with no database change');
select lives_ok(format('select mark_no_show(%L)', pg_temp.s('w3')), 'an old booking can be a no-show');
select is(pg_temp.missed(), 1, 'counted once');
select is(pg_temp.alerts()::text, pg_temp.g('alerts'), 'closing old visits alerts nobody');
select lives_ok(format('select mark_no_show(%L)', pg_temp.s('w2')), 'a walk-in of today as now');
select is(pg_temp.missed(), 2, 'two');
select cmp_ok(pg_temp.alerts(), '>', pg_temp.g('alerts')::int, 'and today''s alert as now');

-- ── 3. Undo No-show ─────────────────────────────────────────────────────────────────────────────────────────────────
select lives_ok(format('select undo_no_show(%L)', pg_temp.s('w2')), 'the same day: the front desk, no reason, as the live app asks it');
select is(pg_temp.said('w2', 'Undid'), 'Undid no-show for Rania', 'the history as now');
select is(pg_temp.missed(), 1, 'one again');
select throws_ok(pg_temp.undo('w3', 'They were here'), '22023', 'invalid_status', 'a later day: not the front desk');
select pg_temp.as_user('b3');
select throws_ok(pg_temp.undo('w3', 'They were here'), '42501', 'not_allowed', 'nor a stylist');
select pg_temp.as_user('b1');
select throws_ok(format('select undo_no_show(%L)', pg_temp.s('w3')), '22023', 'reason_required', 'a manager needs a reason');
select lives_ok(pg_temp.undo('w3', 'They were here'), 'and can undo it');
select is(pg_temp.st('w3') || ' ' || pg_temp.missed(), 'booked 0', 'open again, and the number went down');
select matches(pg_temp.said('w3', 'Undid'), '^Undid no-show for Rania \(.* 11:00\): They were here$', 'with the reason in the history');
select throws_ok(pg_temp.undo('w3', 'Again'), '22023', 'invalid_status', 'only once');
-- A deposit kept in a month that is closed: the correction is a new entry of today; nothing of that month changes.
select mark_no_show(pg_temp.s('a7'));
select is((select deposit_status::text from appointments where id = pg_temp.s('a7')), 'forfeited', 'an old no-show keeps the deposit');
select pg_temp.as_admin();
-- As if it had been marked in an earlier month, closed since.
update journal_entries set business_date = (date_trunc('month', pg_temp.today()) - interval '10 days')::date where source_id = pg_temp.s('a7') and source_type = 'deposit_forfeit';
select pg_temp.as_user('a0');
select close_period(pg_temp.s('b'), to_char(date_trunc('month', pg_temp.today()) - interval '10 days', 'YYYY-MM'));
select pg_temp.as_admin();
create function pg_temp.books(p_from date, p_to date) returns text language sql security definer as $$
  select md5(coalesce(string_agg(concat_ws('|', e.id, e.business_date, e.source_type, e.memo, l.account_id, l.debit_minor, l.credit_minor), ',' order by e.id, l.id), ''))
  from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = pg_temp.s('b') and e.business_date between p_from and p_to $$;
select pg_temp.put('books', pg_temp.books('2000-01-01', pg_temp.today() - 1));
select pg_temp.put('entries', (select count(*)::text from journal_entries where business_id = pg_temp.s('b')));
select pg_temp.as_user('b1');
select lives_ok(pg_temp.undo('a7', 'Wrong person'), 'undone');
select is(pg_temp.books('2000-01-01', pg_temp.today() - 1), pg_temp.g('books'), 'nothing in any earlier day or closed month changed');
select is(pg_temp.cnt(format('journal_entries where business_id = %L', pg_temp.s('b'))), pg_temp.g('entries')::int + 1, 'one new entry');
select pg_temp.as_admin();
select is((select string_agg(e.source_type || ' ' || (e.business_date = pg_temp.today()) || ' ' || x.d || ' ' || x.c, ',') from journal_entries e,
             lateral (select sum(debit_minor) as d, sum(credit_minor) as c from journal_lines where entry_id = e.id) x
           where e.source_id = pg_temp.s('a7') and e.source_type = 'deposit_forfeit_reversal'), 'deposit_forfeit_reversal true 2000 2000', 'dated today, and balanced');
select pg_temp.as_user('b1');
select is((select deposit_status::text from appointments where id = pg_temp.s('a7')), 'held', 'the deposit is held again');

-- ── 4. The day of the visit on the bill ─────────────────────────────────────────────────────────────────────────────
create function pg_temp.bill(p_key text, p_visit text) returns void language sql as $$
  select pg_temp.put(p_key, create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_id', pg_temp.s(p_visit), 'customer_id', pg_temp.s('cr'),
    'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('hc'), 'qty', 1, 'unit_price_minor', 5000, 'employee_id', pg_temp.s('sami'))),
    'payments', jsonb_build_array(jsonb_build_object('method', 'card', 'amount_minor', 5000)))) ->> 'sale_id') $$;
select pg_temp.old('d1', 'booked', -60), pg_temp.old('d2', 'booked', 0);
select pg_temp.bill('s1', 'd1'), pg_temp.bill('s2', 'd2');
select is((select tax_snapshot ->> 'visit_date' from sales where id = pg_temp.s('s1')), (pg_temp.today() - 60)::text, 'the bill keeps the day of the visit');
select is((select business_date from sales where id = pg_temp.s('s1')), pg_temp.today(), 'and is dated today');
select is((select tax_snapshot ->> 'date' from sales where id = pg_temp.s('s1')), pg_temp.today()::text, 'on the receipt too');
select ok((select not tax_snapshot ? 'visit_date' from sales where id = pg_temp.s('s2')), 'a visit of today: nothing new on the bill');
select is(pg_temp.st('d1'), 'completed', 'the old visit is completed');
select is((select sum(commission_minor)::int from sale_lines where sale_id = pg_temp.s('s1')) > 0
          and (select sum(commission_minor) from sale_lines where sale_id = pg_temp.s('s1')) = (select sum(commission_minor) from sale_lines where sale_id = pg_temp.s('s2')),
          true, 'the commission is the same, on the day of the bill');

-- ── 5. Visits brought in from another app ───────────────────────────────────────────────────────────────────────────
-- Past ones are history to read, in a table of their own: no number counts them. Only a coming one is a booking here.
select pg_temp.as_admin();
create function pg_temp.numbers() returns text language sql security definer as $$
  select concat_ws(' # ', (select visit_count || ' ' || last_visit_at from customers where id = pg_temp.s('co')),
    (select string_agg(m || ' ' || coalesce((select sum(month_visits) from report_customers(pg_temp.s('b'), m)), 0) || ' ' || (select sum(services) from report_staff(pg_temp.s('br'), m))
       || ' ' || (select sum((d ->> 'services')::numeric + (d ->> 'no_bill')::int) from jsonb_array_elements(report_monthly(pg_temp.s('br'), m) -> 'days') d), ', ' order by m)
     from (select distinct to_char(pg_temp.today() - x, 'YYYY-MM') as m from generate_series(0, 60, 5) x) z),
    (select md5(coalesce(string_agg(h::text, ','), '')) from report_home_visits(pg_temp.s('br'), pg_temp.today() - 90, pg_temp.today()) h),
    (select count(*) from appointments where branch_id = pg_temp.s('br') and status = 'completed')) $$;
select pg_temp.as_user('a0');
select pg_temp.put('numbers', pg_temp.numbers());
select pg_temp.put('i', import_start(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'bookings', 'source', 'file', 'rows', 3)) ->> 'import_id');
select is((select string_agg(concat_ws(' ', x ->> 'result', x ->> 'visit'), ', ' order by x ->> 'row') from jsonb_array_elements(import_rows_add(pg_temp.s('i'), (
    select jsonb_agg(jsonb_build_object('row', n, 'at', to_char(pg_temp.today() - days, 'YYYY-MM-DD') || ' 11:00', 'what', 'Haircut', 'staff', 'Sami', 'price_minor', 4500,
                                        'customer', '{"name":"Omar","phone":"0501710002"}'::jsonb) order by n)
    from (values (1, 40), (2, 10), (3, 2)) v (n, days)))) x), 'added past, added past, added past', 'three past visits of a customer are brought in');
select import_finish(pg_temp.s('i'));
select is(pg_temp.numbers(), pg_temp.g('numbers'), 'no report, no stylist''s number and no number of visits counts them');
select is(client_card(pg_temp.s('br'), pg_temp.s('co')) -> 'no_bill_visits', '[]'::jsonb, 'they are not among "Completed, No Bill" on the client''s page');
select pg_temp.as_admin();
select is(pg_temp.cnt(format('old_visits where customer_id = %L', pg_temp.s('co'))), 3, 'but kept as history to read');
select is(pg_temp.cnt('appointments where import_id is not null and (status = ''completed'' or business_date < pg_temp.today())'), 0, 'never saved as a visit of this salon');

-- ── 6. A no-show of two months ago, its deposit kept, that month closed, undone today ───────────────────────────────
-- As 27 October, undone on 29 December: always the 27th of the month before last.
select pg_temp.put('month', (date_trunc('month', pg_temp.today()) - interval '2 months')::date::text);
create function pg_temp.d27() returns int language sql as $$ select (pg_temp.g('month')::date + 26) - pg_temp.today() $$;
create function pg_temp.ym() returns text language sql as $$ select left(pg_temp.g('month'), 7) $$;
create function pg_temp.end_of() returns date language sql as $$ select (pg_temp.g('month')::date + interval '1 month' - interval '1 day')::date $$;
create function pg_temp.cash() returns text language sql security definer as $$
  select string_agg(d::date || ' ' || drawer_cash_on(pg_temp.s('br'), d::date), ',' order by d) from generate_series(pg_temp.g('month')::date, pg_temp.today(), interval '1 day') d $$;
select pg_temp.old('o1', 'booked', pg_temp.d27());
update appointments set deposit_minor = 3000, deposit_status = 'held', deposit_method = 'cash' where id = pg_temp.s('o1');
-- The deposit was paid in cash the day before.
select post_journal(pg_temp.s('b'), pg_temp.s('br'), pg_temp.today() + pg_temp.d27() - 1, 'deposit', pg_temp.s('o1'), 'Deposit taken',
  (select id from members where business_id = pg_temp.s('b') and role = 'owner'), '[{"account":"cash","debit":3000},{"account":"deposits_held","credit":3000}]');
select pg_temp.as_user('b1');
select mark_no_show(pg_temp.s('o1'));
select pg_temp.as_admin();
update journal_entries set business_date = pg_temp.today() + pg_temp.d27() where source_id = pg_temp.s('o1') and source_type = 'deposit_forfeit';
select pg_temp.as_user('a0');
select close_period(pg_temp.s('b'), pg_temp.ym());
select is((report_monthly(pg_temp.s('br'), pg_temp.ym()) ->> 'revenue_minor')::int, 3000, 'the closed month has the kept deposit as income');
select pg_temp.put('month_before', md5(report_monthly(pg_temp.s('br'), pg_temp.ym())::text));
select pg_temp.put('now_before', report_monthly(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')) ->> 'revenue_minor');
select pg_temp.as_admin();
select matches(pg_temp.cash(), (pg_temp.today() + pg_temp.d27())::text || ' 3000', 'the cash of that day has the deposit');
select pg_temp.put('cash', pg_temp.cash());
select pg_temp.put('books', pg_temp.books(pg_temp.g('month')::date, pg_temp.end_of()));
select pg_temp.put('all_old', pg_temp.books('2000-01-01', pg_temp.today() - 1));
select pg_temp.as_user('b1');
select lives_ok(pg_temp.undo('o1', 'They came, wrong name'), 'undone two months later');
select pg_temp.as_admin();
select is((select string_agg(concat_ws(' ', e.business_date = pg_temp.today(), k.key, l.debit_minor, l.credit_minor), ', ' order by l.debit_minor desc)
           from journal_entries e join journal_lines l on l.entry_id = e.id
           join (select unnest(array['other_income', 'deposits_held']) as key) k on acct(pg_temp.s('b'), k.key) = l.account_id
           where e.source_id = pg_temp.s('o1') and e.source_type = 'deposit_forfeit_reversal'),
          't other_income 3000 0, t deposits_held 0 3000', 'the deposit is moved back today, from the income to the deposits held');
select is(pg_temp.cnt(format('journal_entries e join journal_lines l on l.entry_id = e.id where e.source_id = %L and e.source_type = ''deposit_forfeit_reversal''', pg_temp.s('o1'))), 2, 'these two lines only, none of them cash');
select is(pg_temp.books(pg_temp.g('month')::date, pg_temp.end_of()), pg_temp.g('books'), 'the closed month: not one line changed');
select is(pg_temp.books('2000-01-01', pg_temp.today() - 1), pg_temp.g('all_old'), 'nor any other earlier day');
select is(pg_temp.cash(), pg_temp.g('cash'), 'the cash of every day since then, and of today, is the same');
select pg_temp.as_user('a0');
select is(md5(report_monthly(pg_temp.s('br'), pg_temp.ym())::text), pg_temp.g('month_before'), 'the report of the closed month is the same');
select is((report_monthly(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')) ->> 'revenue_minor')::int, pg_temp.g('now_before')::int - 3000, 'this month has the correction');

-- ── 7. Two branches: the customers report is for the whole salon, the monthly one for one branch ────────────────────
select pg_temp.as_admin();
with x as (insert into branches (business_id, name, mode, created_at) values (pg_temp.s('b'), 'Second', 'gents', clock_timestamp()) returning id)
select pg_temp.put('second', id::text) from x;
create function pg_temp.day_no_bill(p_branch text) returns int language sql as $$
  select (d ->> 'no_bill')::int from jsonb_array_elements(report_monthly(pg_temp.s(p_branch), to_char(pg_temp.today() - 2, 'YYYY-MM')) -> 'days') d where (d ->> 'date')::date = pg_temp.today() - 2 $$;
create function pg_temp.omar() returns int language sql as $$ select month_visits from report_customers(pg_temp.s('b'), to_char(pg_temp.today() - 2, 'YYYY-MM')) where customer_id = pg_temp.s('co') $$;
select pg_temp.as_user('a0');
select pg_temp.put('one', pg_temp.day_no_bill('br')::text);
select is(pg_temp.omar(), 0, 'the customer has no visit yet');
select pg_temp.as_admin();
select pg_temp.old('m1', 'booked', -2), pg_temp.old('m2', 'booked', -2);
update appointments set customer_id = pg_temp.s('co'), customer_name = 'Omar' where id in (pg_temp.s('m1'), pg_temp.s('m2'));
update appointments set branch_id = pg_temp.s('second'), employee_id = null where id = pg_temp.s('m2');
select pg_temp.as_user('a0');
select complete_without_bill(pg_temp.s('m1'), 'Closed late'), complete_without_bill(pg_temp.s('m2'), 'Closed late');
select is(pg_temp.omar(), 2, 'the customers report: one visit in each branch are two visits of the salon');
select is(concat_ws(' ', pg_temp.day_no_bill('br') - pg_temp.g('one')::int, pg_temp.day_no_bill('second')), '1 1', 'the monthly report: each branch has its own one');

-- ── 8. The No-show alert: never for an old visit, as now for one of today ───────────────────────────────────────────
select pg_temp.as_admin();
create function pg_temp.told(p_key text, p_type text) returns int language sql security definer as $$ select count(*)::int from notifications where entity_id = pg_temp.s(p_key) and type = p_type $$;
select pg_temp.old('n1', 'booked', -1), pg_temp.old('n2', 'booked', 0), pg_temp.old('n3', 'booked', -60);
select pg_temp.as_user('b2');
select mark_no_show(pg_temp.s('n1')), mark_no_show(pg_temp.s('n2')), mark_no_show(pg_temp.s('n3'));
select is(pg_temp.st('n1') || ' ' || pg_temp.st('n3'), 'no_show no_show', 'yesterday''s and an older booking are no-shows');
select is(pg_temp.told('n1', 'no_show') + pg_temp.told('n3', 'no_show'), 0, 'and send no No-show alert to anyone');
select cmp_ok(pg_temp.told('n2', 'no_show'), '>', 0, 'one of today does, to the manager');

-- ── 9. People who have left and only helped in a colleague's visit ──────────────────────────────────────────────────
select pg_temp.as_admin();
create function pg_temp.helper(p_key text, p_name text) returns void language sql as $$
  with x as (insert into employees (business_id, branch_id, full_name, role_title) values (pg_temp.s('b'), pg_temp.s('br'), p_name, 'staff') returning id)
  select pg_temp.put(p_key, id::text) from x $$;
select pg_temp.helper('zaid', 'Zaid'), pg_temp.helper('bina', 'Bina'), pg_temp.helper('lina', 'Lina');
select pg_temp.service('gr', 'Full Groom', 9000, 60, true);
update services set bath_time_bps = 4000, bath_price_bps = 4000 where id = pg_temp.s('gr');
create function pg_temp.row_of(p_key text, p_month text) returns text language sql as $$
  select services::int || ' ' || (sales_minor + revenue_minor + commission_minor + tips_minor) from report_staff(pg_temp.s('br'), p_month) where employee_id = pg_temp.s(p_key) $$;
select pg_temp.as_user('a0');
select pg_temp.put('sami_before', split_part(pg_temp.row_of('sami', pg_temp.ym()), ' ', 1));
select pg_temp.as_admin();
-- z1: Sami's visit, one of its two services by Zaid. z2: Sami grooms, Bina baths, and a haircut without a bath part.
select pg_temp.old('z1', 'booked', pg_temp.d27()), pg_temp.old('z2', 'booked', pg_temp.d27());
insert into appointment_services (appointment_id, service_id, name_snapshot, price_minor, duration_min, employee_id)
values (pg_temp.s('z1'), pg_temp.s('hc'), 'Haircut', 5000, 30, pg_temp.s('zaid')), (pg_temp.s('z2'), pg_temp.s('gr'), 'Full Groom', 9000, 60, null);
update appointments set bather_id = pg_temp.s('bina'), bath_min = 20 where id = pg_temp.s('z2');
select pg_temp.as_user('a0');
select complete_without_bill(pg_temp.s('z1'), 'Closed late'), complete_without_bill(pg_temp.s('z2'), 'Closed late');
select pg_temp.as_admin();
update employees set active = false where id in (pg_temp.s('zaid'), pg_temp.s('bina'), pg_temp.s('lina'));
select pg_temp.as_user('a0');
select is(pg_temp.row_of('zaid', pg_temp.ym()), '1 0', 'left, and did one service in a colleague''s visit: in the month of the visit, no money');
select is(pg_temp.row_of('bina', pg_temp.ym()), '1 0', 'the bather too: one, for the service with a bath part');
select is(split_part(pg_temp.row_of('sami', pg_temp.ym()), ' ', 1)::int - pg_temp.g('sami_before')::int, 3, 'Sami has the other three');
select is(pg_temp.row_of('lina', pg_temp.ym()), null, 'someone who left and did nothing is not listed');
select is(pg_temp.row_of('zaid', to_char(pg_temp.today(), 'YYYY-MM')), null, 'nor Zaid in another month');

select * from finish();
rollback;
