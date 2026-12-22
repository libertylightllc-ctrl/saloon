-- Commission paid (owner's answer 10, 22 Dec 2026): one person and one month, once, on every plan; the money and the
-- expense leave the books together; a pay run leaves it out; a mistake is undone with a reason; commission by day adds up
-- to the month, and a stylist sees only their own.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-000000008103' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'plansc-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from generate_series(1, 40) n;

create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-000000008103' || lpad(p::text, 2, '0'),
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;

select set_config('salon.plan_check', 'off', false);
select pg_temp.as_user(1);
select set_config('t.b', (create_business('{"business_name":"Commission Salon","owner_name":"Owner","mode":"ladies","vat_mode":"off","opening_cash_minor":50000}') ->> 'business_id'), false);
select pg_temp.as_admin();
select set_config('t.br', (select id::text from branches where business_id = pg_temp.s('b')), false);
select set_config('t.today', branch_today(pg_temp.s('br'))::text, false);
select set_config('t.last', to_char(date_trunc('month', current_setting('t.today')::date) - interval '1 day', 'YYYY-MM'), false);
select set_config('t.this', to_char(current_setting('t.today')::date, 'YYYY-MM'), false);
create function pg_temp.login(p_user int, p_role text) returns text language sql as $$
  select register_staff_member(jsonb_build_object('business_id', pg_temp.s('b'), 'branch_id', pg_temp.s('br'),
    'user_id', '00000000-0000-0000-0000-00000000' || '8103' || lpad(p_user::text, 2, '0'), 'username', 'commstaff' || p_user,
    'display_name', 'Stylist ' || p_user, 'role', p_role, 'commission_bps', 1000)) ->> 'employee_id' $$;
select pg_temp.as_service();
select set_config('t.e', pg_temp.login(2, 'staff'), false);
select set_config('t.f', pg_temp.login(3, 'staff'), false);
select pg_temp.login(4, 'cashier');
create function pg_temp.sale(p_emp uuid, p_amount int) returns uuid language sql as $$
  select (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'employee_id', p_emp,
    'lines', jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', 'Colour', 'unit_price_minor', p_amount, 'employee_id', p_emp)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_amount)))) ->> 'sale_id')::uuid $$;

-- Two sales last month on two days (made today, then moved back as rows), one today.
select pg_temp.as_user(1);
select set_config('t.s1', pg_temp.sale(pg_temp.s('e'), 20000)::text, false);
select set_config('t.s2', pg_temp.sale(pg_temp.s('e'), 10000)::text, false);
select set_config('t.s3', pg_temp.sale(pg_temp.s('e'), 5000)::text, false);
select set_config('t.s4', pg_temp.sale(pg_temp.s('f'), 8000)::text, false);
select pg_temp.as_admin();
update sales set business_date = (current_setting('t.last') || '-05')::date where id in (pg_temp.s('s1'), pg_temp.s('s4'));
update sales set business_date = (current_setting('t.last') || '-06')::date where id = pg_temp.s('s2');

-- 1. Commission by day.
select pg_temp.as_user(1);
select results_eq(format($$ select day::text, sales_minor, commission_minor from commission_by_day('%s', '%s-01', '%s-20') where employee_id = '%s' order by day $$,
    pg_temp.s('br'), current_setting('t.last'), current_setting('t.last'), pg_temp.s('e')),
  format($$ values ('%s-05', 20000::bigint, 2000::bigint), ('%s-06', 10000::bigint, 1000::bigint) $$, current_setting('t.last'), current_setting('t.last')),
  'by day: 10%% of each day''s sales');
select pg_temp.as_user(2);
select is((select count(distinct employee_id) from commission_by_day(pg_temp.s('br'), (current_setting('t.last') || '-01')::date, current_setting('t.today')::date)), 1::bigint, 'a stylist sees their own days only');
select is((select count(*) from commission_month(pg_temp.s('br'), current_setting('t.last'))), 1::bigint, 'and their own month only');
select is((select can_pay from commission_month(pg_temp.s('br'), current_setting('t.last'))), false, 'and cannot mark it paid');
select throws_ok(format($$ select mark_commission_paid('%s', '%s', 'cash') $$, pg_temp.s('e'), current_setting('t.last')), '42501', null, 'a stylist cannot pay themselves');
select pg_temp.as_user(4);
select throws_ok(format($$ select mark_commission_paid('%s', '%s', 'cash') $$, pg_temp.s('e'), current_setting('t.last')), '42501', null, 'nor the front desk');

-- 2. Paid once.
select pg_temp.as_user(1);
select throws_ok(format($$ select mark_commission_paid('%s', '%s', 'cash') $$, pg_temp.s('e'), current_setting('t.this')), '22023', 'month_not_over', 'not while the month is running');
select is((mark_commission_paid(pg_temp.s('e'), current_setting('t.last'), 'cash') ->> 'amount_minor')::bigint, 3000::bigint, 'last month: 30.00');
select throws_ok(format($$ select mark_commission_paid('%s', '%s', 'bank') $$, pg_temp.s('e'), current_setting('t.last')), '22023', 'commission_already_paid', 'never twice');
select pg_temp.as_admin();
select results_eq($$ select a.system_key, l.debit_minor, l.credit_minor from journal_entries j join journal_lines l on l.entry_id = j.id join accounts a on a.id = l.account_id
  where j.business_id = pg_temp.s('b') and j.source_type = 'commission_payment' order by l.debit_minor desc $$,
  $$ values ('commission_expense', 3000::bigint, 0::bigint), ('cash', 0::bigint, 3000::bigint) $$, 'the expense and the cash');
select pg_temp.as_user(2);
select is((select count(*) from commission_payments), 1::bigint, 'the stylist sees they were paid');
select pg_temp.as_user(3);
select is((select count(*) from commission_payments), 0::bigint, 'another stylist does not');

-- 3. The pay run leaves it out, and what the run paid cannot be marked.
select pg_temp.as_user(1);
select set_config('t.run', generate_payroll(pg_temp.s('b'), current_setting('t.last'))::text, false);
select pg_temp.as_admin();
select is((select count(*) from payroll_lines where run_id = pg_temp.s('run') and employee_id = pg_temp.s('e')), 0::bigint, 'nothing left for the first stylist');
select is((select commission_minor from payroll_lines where run_id = pg_temp.s('run') and employee_id = pg_temp.s('f')), 800::bigint, 'the second is in the run');
select pg_temp.as_user(1);
select approve_payroll(pg_temp.s('run'));
select throws_ok(format($$ select mark_commission_paid('%s', '%s', 'cash') $$, pg_temp.s('f'), current_setting('t.last')), '22023', 'commission_in_payroll', 'the run pays it');
select is((select in_payroll from commission_month(pg_temp.s('br'), current_setting('t.last')) where employee_id = pg_temp.s('f')), true, 'and the list says so');

-- 4. A mistake: undone with a reason, the row stays, and it can be paid again.
select pg_temp.as_admin();
select set_config('t.p', (select id::text from commission_payments), false);
select pg_temp.as_user(1);
select throws_ok(format($$ select undo_commission_paid('%s', '') $$, pg_temp.s('p')), '22023', 'reason_required', 'a reason is needed');
select lives_ok(format($$ select undo_commission_paid('%s', 'Wrong person') $$, pg_temp.s('p')), 'undone');
select is((select paid_minor from commission_month(pg_temp.s('br'), current_setting('t.last')) where employee_id = pg_temp.s('e')), 0::bigint, 'not paid any more');
select pg_temp.as_admin();
select is((select sum(l.debit_minor - l.credit_minor) from journal_entries j join journal_lines l on l.entry_id = j.id join accounts a on a.id = l.account_id
  where j.business_id = pg_temp.s('b') and j.source_type like 'commission_payment%' and a.system_key = 'cash'), 0::numeric, 'the cash is back');
select pg_temp.as_user(1);
select lives_ok(format($$ select mark_commission_paid('%s', '%s', 'bank') $$, pg_temp.s('e'), current_setting('t.last')), 'paid again, by bank');
select pg_temp.as_admin();
select is((select count(*) from commission_payments), 2::bigint, 'both rows are kept');

select * from finish();
rollback;
