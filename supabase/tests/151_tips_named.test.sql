-- Tips have a name, and are counted the same way everywhere (A–Z fixes; migration 20261231000222).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001510' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'az151-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001510' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 151","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Corner Cuts 151","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.member(p_user text, p_role text, p_name text, p_rate int default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001510' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '151') returning id into v;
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
create function pg_temp.tip_of(p_key text) returns text language sql security definer as $$
  select coalesce(pg_temp.name_of(tip_employee_id), 'nobody') from sales where id = pg_temp.s(p_key) $$;
create function pg_temp.owed() returns text language sql as $$
  select coalesce(string_agg(full_name || ' ' || owed_minor, ', ' order by full_name), '-') from tips_owed(pg_temp.s('br')) where owed_minor <> 0 $$;
create function pg_temp.waiting() returns text language sql as $$
  select coalesce(string_agg(left_minor || ' ' || coalesce(pg_temp.name_of(suggested_id), '-'), ', ' order by number), '-') from unnamed_tips(pg_temp.s('br')) $$;

-- ── 1. A new tip ────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.sell('n1', jsonb_build_array(pg_temp.line(5000, 'sami')), jsonb_build_object('tip_minor', 1000, 'tip_employee_id', pg_temp.s('tariq')));
select is(pg_temp.tip_of('n1'), 'Tariq', 'the person named has it, as before');
select pg_temp.sell('n2', jsonb_build_array(pg_temp.line(5000, 'sami')), jsonb_build_object('tip_minor', 500, 'employee_id', pg_temp.s('sami')));
select is(pg_temp.tip_of('n2'), 'Sami', 'else the person of the sale, as before');
select pg_temp.sell('n3', jsonb_build_array(pg_temp.line(3000, 'sami'), pg_temp.line(7000, 'tariq')), '{"tip_minor":700}');
select is(pg_temp.tip_of('n3'), 'Tariq', 'new: nobody named, so whoever did the most on the sale');
select pg_temp.sell('n4', jsonb_build_array(pg_temp.line(3000, 'sami'), pg_temp.line(3000, 'tariq')), '{"tip_minor":100}');
select is(pg_temp.tip_of('n4'), 'Sami', 'a draw: the first line');
select throws_ok($$ select pg_temp.sell('x', jsonb_build_array(pg_temp.line(3000)), '{"tip_minor":200,"tip_named":true}') $$, '22023', 'tip_person_required', 'nobody on the sale: the app now has to ask');
select pg_temp.sell('u1', jsonb_build_array(pg_temp.line(3000)), '{"tip_minor":200}');
select is(pg_temp.tip_of('u1'), 'nobody', 'an older app can still sell; that tip waits for its name');
select pg_temp.sell('u2', jsonb_build_array(pg_temp.line(3000)), '{"tip_named":true}');
select is(pg_temp.tip_of('u2'), 'nobody', 'without a tip nobody is asked for');
select pg_temp.as_user('b3');
select pg_temp.sell('n5', jsonb_build_array(pg_temp.line(4000)), '{"tip_minor":300,"tip_named":true}');
select is(pg_temp.tip_of('n5'), 'Sami', 'on a stylist''s own phone it is theirs');

-- ── 2. Tips without a name ──────────────────────────────────────────────────────────────────────────────────────────
-- An old sale: the work was Tariq's, the tip was given to nobody.
select pg_temp.as_admin();
update sales set tip_employee_id = null where id = pg_temp.s('n3');
select pg_temp.as_user('b2');
select is(pg_temp.waiting(), '700 Tariq, 200 -', 'the front desk sees them, with who did the most');
select pg_temp.as_user('b4');
select throws_ok($$ select * from unnamed_tips(pg_temp.s('br')) $$, '42501', null, 'a stylist does not');
select pg_temp.as_user('c0');
select throws_ok($$ select * from unnamed_tips(pg_temp.s('br')) $$, '42501', null, 'nor another salon');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '42501', null, 'nor may it name them');
select pg_temp.as_user('b1');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '42501', 'not_allowed', 'a manager cannot name them');
select pg_temp.as_user('b2');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '42501', null, 'nor the front desk');
select pg_temp.as_anon();
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '42501', null, 'nor somebody signed out');
select pg_temp.as_user('a0');
select is(pg_temp.owed(), 'Sami 900, Tariq 1000', 'before: only the named tips can be paid out');
select pg_temp.as_admin();
create temp table before as select to_jsonb(s) - 'tip_employee_id' - 'tip_given_at' as sale, (select jsonb_agg(to_jsonb(l) order by l.id) from journal_lines l join journal_entries e on e.id = l.entry_id where e.business_id = s.business_id) as books,
  (select count(*) from journal_entries e where e.business_id = s.business_id) as entries, (select jsonb_agg(to_jsonb(y) order by y.id) from sale_lines y where y.sale_id = s.id) as lines
  from sales s where s.id = pg_temp.s('n3');
create temp table others as select md5(string_agg(to_jsonb(s)::text, '' order by s.id)) as h from sales s where s.id <> pg_temp.s('n3');
select pg_temp.as_user('a0');
select throws_ok($$ select name_sale_tip(pg_temp.s('n1'), pg_temp.s('sami')) $$, '22023', 'tip_has_name', 'a tip that had its name from the sale keeps it');
select throws_ok($$ select name_sale_tip(pg_temp.s('u2'), pg_temp.s('sami')) $$, '22023', 'invalid_tip', 'a sale without a tip has nothing to give');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), null) $$, 'P0002', 'not_found', 'somebody has to be named');
select throws_ok($$ select name_sale_tip(gen_random_uuid(), pg_temp.s('sami')) $$, 'P0002', 'not_found', 'an unknown sale');
select lives_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, 'the owner gives it to Tariq');
select is(pg_temp.owed(), 'Sami 900, Tariq 1700', 'now it can be paid out');
select is(pg_temp.waiting(), '200 -', 'and is off the list');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '22023', 'nothing_changed', 'the same person again is no change');
select pg_temp.as_admin();
select is((select to_jsonb(s) - 'tip_employee_id' - 'tip_given_at' from sales s where s.id = pg_temp.s('n3')), (select sale from before), 'only whose the tip is, and when it was given, were written on the sale');
select is((select jsonb_agg(to_jsonb(y) order by y.id) from sale_lines y where y.sale_id = pg_temp.s('n3')), (select lines from before), 'its lines are as they were');
select is((select jsonb_agg(to_jsonb(l) order by l.id) from journal_lines l join journal_entries e on e.id = l.entry_id where e.business_id = pg_temp.s('b')), (select books from before), 'the books are as they were');
select is((select md5(string_agg(to_jsonb(s)::text, '' order by s.id)) from sales s where s.id <> pg_temp.s('n3')), (select h from others), 'and every other sale');
select is((select count(*)::int from audit_log where entity_id = pg_temp.s('n3') and summary like 'Gave the unnamed tip % of % to Tariq' and before = '{"tip_employee_id": null}'), 1, 'it is in the history, once');

-- Changed again, until it is paid out (owner, 26 Dec 2026).
select pg_temp.as_user('b1');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('sami')) $$, '42501', 'not_allowed', 'a manager cannot move it either');
select pg_temp.as_user('a0');
select lives_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('sami')) $$, 'the owner gives it to Sami instead');
select is(pg_temp.owed(), 'Sami 1600, Tariq 1000', 'it is Sami''s now, and no longer Tariq''s');
select pg_temp.as_admin();
select is((select summary from audit_log where entity_id = pg_temp.s('n3') and summary like 'Moved the tip %'), 'Moved the tip ' || fmt_money(700) || ' of ' || (select coalesce(receipt_no, '#' || number) from sales where id = pg_temp.s('n3')) || ' from Tariq to Sami', 'the history says from whom to whom');
select is((select jsonb_build_array(before, after) from audit_log where entity_id = pg_temp.s('n3') and summary like 'Moved the tip %'),
  jsonb_build_array(jsonb_build_object('tip_employee_id', pg_temp.s('tariq')), jsonb_build_object('tip_employee_id', pg_temp.s('sami'))), 'and keeps both');
select is((select to_jsonb(s) - 'tip_employee_id' - 'tip_given_at' from sales s where s.id = pg_temp.s('n3')), (select sale from before), 'nothing else on the sale, still');
select is((select jsonb_agg(to_jsonb(l) order by l.id) from journal_lines l join journal_entries e on e.id = l.entry_id where e.business_id = pg_temp.s('b')), (select books from before), 'nor in the books');
-- Payouts: the oldest tips first. Sami's own 9.00 came before, 1.50 after. Everything is undone at the end.
savepoint paid;
update sales set created_at = now() - interval '3 days' where branch_id = pg_temp.s('br');
update sales set tip_given_at = now() - interval '2 days' where id = pg_temp.s('n3');
select pg_temp.as_user('b2');
select pg_temp.sell('n6', jsonb_build_array(pg_temp.line(4000, 'sami')), '{"tip_minor":150}');
create function pg_temp.pay_sami(p bigint) returns void language sql as $$
  select pay_tips(jsonb_build_object('branch_id', pg_temp.s('br'), 'employee_id', pg_temp.s('sami'), 'amount_minor', p)) $$;
select pg_temp.as_user('a0');
select is(pg_temp.owed(), 'Sami 1750, Tariq 1000', 'before any payout');
select pg_temp.pay_sami(900);
savepoint older;
select lives_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, 'only older tips were paid out: it can still move');
select is(pg_temp.owed(), 'Sami 150, Tariq 1700', 'and Sami keeps the newer one');
rollback to older;
select pg_temp.pay_sami(1);
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '22023', 'tip_paid_out', 'a part of it was paid out: it stays');
select pg_temp.pay_sami(849);
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '22023', 'tip_paid_out', 'all of it was');
select pg_temp.as_user('b2');
select pg_temp.sell('n7', jsonb_build_array(pg_temp.line(4000, 'sami')), '{"tip_minor":900}');
select pg_temp.as_user('a0');
select throws_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, '22023', 'tip_paid_out', 'a newer tip does not bring it back');
rollback to paid;
-- A payout before the tip was given does not count, even when that person was paid too much then.
select pg_temp.as_user('a0');
select pay_tips(jsonb_build_object('branch_id', pg_temp.s('br'), 'employee_id', pg_temp.s('sami'), 'amount_minor', 1000));
select pg_temp.as_admin();
update tip_payouts set created_at = now() - interval '1 day' where employee_id = pg_temp.s('sami');
select pg_temp.as_user('a0');
select is(pg_temp.owed(), 'Sami 600, Tariq 1000', 'less than the tip is owed, because of an older payout');
select lives_ok($$ select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq')) $$, 'it can still move');
rollback to paid;
-- Back with Tariq, as the rest of this test expects.
select pg_temp.as_user('a0');
select name_sale_tip(pg_temp.s('n3'), pg_temp.s('tariq'));
select is(pg_temp.owed(), 'Sami 900, Tariq 1700', 'moved back');

-- Refunded tips: nothing left to give, or only the rest.
select pg_temp.as_user('b2');
select pg_temp.sell('u3', jsonb_build_array(pg_temp.line(3000)), '{"tip_minor":400}');
select pg_temp.as_user('a0');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('u3'), 'amount_minor', 3400, 'method', 'cash', 'reason', 'All back', 'refund_tip', true));
select throws_ok($$ select name_sale_tip(pg_temp.s('u3'), pg_temp.s('sami')) $$, '22023', 'tip_refunded', 'a tip given back is nobody''s');
-- One given to someone and then given back: nothing left to move.
savepoint back;
select name_sale_tip(pg_temp.s('u1'), pg_temp.s('sami'));
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('u1'), 'amount_minor', 3200, 'method', 'cash', 'reason', 'All back', 'refund_tip', true));
select throws_ok($$ select name_sale_tip(pg_temp.s('u1'), pg_temp.s('tariq')) $$, '22023', 'tip_refunded', 'nor can one given back be moved');
rollback to back;
select is(pg_temp.waiting(), '200 -', 'and does not wait');

-- ── 3. Reports and Accounting ───────────────────────────────────────────────────────────────────────────────────────
-- Collected 1000 + 500 + 700 + 100 + 200 + 300 + 400 = 3200; given back 400.
create function pg_temp.report(p_key text) returns bigint language sql as $$
  select sum((d ->> p_key)::bigint)::bigint from jsonb_array_elements(report_monthly(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')) -> 'days') d $$;
create function pg_temp.acc(p_from int default 0, p_to int default 0) returns text language sql as $$
  select concat_ws(' ', x ->> 'before_minor', x ->> 'collected_minor', x ->> 'refunded_minor', x ->> 'paid_out_minor', x ->> 'other_minor', x ->> 'owed_minor', x ->> 'unnamed_minor')
  from tips_account(pg_temp.s('b'), pg_temp.today() - p_from, pg_temp.today() - p_to) x $$;
select pg_temp.as_admin();
select pg_temp.as_user('a0');
select is(pg_temp.report('tips_minor'), 3200::bigint, 'Reports: collected, as before');
select is(pg_temp.report('tips_refunded_minor'), 400::bigint, 'Reports: given back');
select is(pg_temp.acc(), '0 3200 400 0 0 2800 200', 'Accounting: the same collected and given back; 28.00 still owed, 2.00 of it without a name');
select pay_tips(jsonb_build_object('branch_id', pg_temp.s('br'), 'employee_id', pg_temp.s('sami'), 'amount_minor', 900, 'method', 'cash'));
select is(pg_temp.acc(), '0 3200 400 900 0 1900 200', 'paid out: less is owed, collected stays');
select is((select sum(owed_minor)::bigint from tips_owed(pg_temp.s('br'))), 1700::bigint, 'Pay Out Tips: the rest with a name; with the 2.00 it is the same 19.00');
select is((select credit_minor - debit_minor from account_totals(pg_temp.s('b'), pg_temp.today(), pg_temp.today()) where system_key = 'tips_payable'), 1900::bigint, 'and the month''s books say so too');
-- An earlier month carries over.
select pg_temp.move('n1', 40);
select is(pg_temp.acc(), '1000 2200 400 900 0 1900 200', 'a tip from before the month: in "before", still owed');
select is(pg_temp.acc(60, 30), '0 1000 0 0 0 1000 0', 'and that month on its own');
select pg_temp.as_user('b5');
select is(pg_temp.acc(), '1000 2200 400 900 0 1900 200', 'the accountant reads it');
select pg_temp.as_user('b1');
select throws_ok($$ select pg_temp.acc() $$, '42501', 'not_allowed', 'a manager does not');
select pg_temp.as_user('c0');
select throws_ok($$ select pg_temp.acc() $$, '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_user('a0');
select throws_ok($$ select tips_account(pg_temp.s('b'), pg_temp.today(), pg_temp.today() - 1) $$, '22023', 'invalid_date', 'the dates the right way round');
select * from finish();
rollback;
