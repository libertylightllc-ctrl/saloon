-- Safer cash counts: a reason in words, an empty drawer, and a big difference (A–Z fixes; migration 20261231000224).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001520' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'az152-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001520' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 152","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Corner Cuts 152","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.member(p_user text, p_role text, p_name text, p_rate int default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001520' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '152') returning id into v;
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
-- ── 1. What counts as words ─────────────────────────────────────────────────────────────────────────────────────────
select ok(public.has_words(t), 'words: ' || t) from unnest(array['Change given twice', 'Coins short 3.50', 'نقص الفكة', 'چھٹے کم تھے', 'छुट्टे कम थे', 'Faltó cambio', 'Erreur de caisse', 'Troco errado', 'ok2 no', '找错钱', 'Été']) t;
select ok(not public.has_words(t), 'not words: ' || coalesce(t, '(nothing)')) from unnest(array[null, '', '   ', '1209.11', '???', '. . .', '-----', '١٢٠٩٫١١', '۱۲۰۹', '१२०९', 'aaaa', 'x', 'ab', '😀😀😀😀', 'ــــــ', '(1)(2)(3)']) t;

-- ── 2. The new limit in Controls ────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select is((branch_controls(pg_temp.s('br')) ->> 'cash_big_minor')::bigint, 10000::bigint, 'about AED 100 to start with');
select pg_temp.as_admin();
select is(public.control_defaults(c) ->> 'cash_big_minor', public.starter_price(10000, c)::text, 'in the salon''s own money: ' || c) from unnest(array['QAR', 'PKR', 'KWD', 'JPY']) c;
select pg_temp.as_user('b1');
select throws_ok($$ select save_controls(pg_temp.s('br'), '{"cash_big_minor": 20000}') $$, '42501', 'not_allowed', 'only the owner changes it');
select pg_temp.as_user('a0');
select lives_ok($$ select save_controls(pg_temp.s('br'), '{"cash_big_minor": 20000}') $$, 'the owner does');
select throws_ok($$ select save_controls(pg_temp.s('br'), '{"cash_big_minor": -1}') $$, '22023', null, 'never below nothing');
select lives_ok($$ select save_controls(pg_temp.s('br'), '{"cash_big_minor": 10000}') $$, 'and back');

-- ── 3. Counting ─────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
create function pg_temp.count_as(p_user text, p_counted bigint, p_days int default 0, p_more jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return submit_cash_count(jsonb_build_object('branch_id', pg_temp.s('br'), 'business_date', pg_temp.today() - p_days, 'counted_cash_minor', p_counted,
    'submit', true, 'drawer_closed_confirmed', true) || p_more);
end $$;
create function pg_temp.kept(p_days int default 0) returns text language sql security definer as $$
  select concat_ws(' ', status, counted_cash_minor, expected_cash_minor, variance_minor, needs_owner, first_count_minor) from cash_closings
  where branch_id = pg_temp.s('br') and business_date = pg_temp.today() - p_days $$;
create function pg_temp.told(p_type text) returns text language sql security definer as $$
  select coalesce(string_agg(m.role::text, ' ' order by m.role::text), '-') from notifications n join members m on m.id = n.member_id
  where n.business_id = pg_temp.s('b') and n.type = p_type $$;
-- Four days with cash of 120.00, 120.00, 120.00 and today 1,209.11.
select pg_temp.as_user('b2');
select pg_temp.sell('d3', jsonb_build_array(pg_temp.line(12000, 'sami'))), pg_temp.sell('d2', jsonb_build_array(pg_temp.line(12000, 'sami'))),
       pg_temp.sell('d1', jsonb_build_array(pg_temp.line(12000, 'sami'))), pg_temp.sell('d0', jsonb_build_array(pg_temp.line(120911, 'sami')));
select pg_temp.as_admin();
select pg_temp.move('d3', 3), pg_temp.move('d2', 2), pg_temp.move('d1', 1);

select lives_ok($$ select pg_temp.count_as('b1', 0, 3, '{"submit":false}') $$, 'a draft asks nothing');
-- Small differences: as before, but the reason has to be words.
select throws_ok($$ select pg_temp.count_as('b1', 11000, 3) $$, '22023', 'reason_required', '10.00 short: a reason, as before');
select throws_ok($$ select pg_temp.count_as('b1', 11000, 3, '{"reason":"1000"}') $$, '22023', 'reason_required', 'a number is no reason');
select throws_ok($$ select pg_temp.count_as('b1', 11000, 3, '{"reason":"..."}') $$, '22023', 'reason_required', 'nor are dots');
select lives_ok($$ select pg_temp.count_as('b2', 11000, 3, '{"reason":"نقص الفكة"}') $$, 'words in Arabic are');
select is(pg_temp.kept(3), 'pending_approval 11000 12000 -1000 f', 'kept as before; no owner needed');
select pg_temp.as_admin();
select is(pg_temp.told('close_submitted'), 'manager owner', 'owner and manager are told it waits, as before');
delete from notifications where business_id = pg_temp.s('b');
select pg_temp.as_user('a0');
select lives_ok($$ select approve_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 3 and branch_id = pg_temp.s('br'))) $$, 'approved');
-- Under the reason limit nothing is asked. Two days ago the drawer has 110 + 120 = 230.00.
select lives_ok($$ select pg_temp.count_as('a0', 22600, 2, '{"approve":true}') $$, '4.00 short: no reason asked, as before');
select is(pg_temp.kept(2), 'approved 22600 23000 -400 f', 'and the owner approves in one go, as before');

-- An empty drawer. Yesterday it should hold 226 + 120 = 346.00.
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"Taken to the bank"}') $$, '22023', 'empty_drawer_check', 'a count of 0 while cash is expected is asked about');
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"0","empty_confirmed":true}') $$, '22023', 'reason_required', 'then a real reason');
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true}') $$, '22023', 'count_again', '346.00 is a big difference: count again');
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true,"counted_again_minor":100}') $$, '22023', 'count_again', 'the two counts have to agree');
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true,"counted_again_minor":0}') $$, '22023', 'confirm_difference', 'then the missing amount is confirmed');
select throws_ok($$ select pg_temp.count_as('a0', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true,"counted_again_minor":0,"difference_minor":-34500}') $$, '22023', 'confirm_difference', 'the right amount: the drawer may have changed meanwhile');
select pg_temp.as_admin();
select is(pg_temp.kept(1), null, 'nothing was kept until then');
select lives_ok($$ select pg_temp.count_as('b1', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true,"counted_again_minor":0,"difference_minor":-34600,"first_count_minor":500}') $$, 'the manager sends it with everything confirmed');
select is(pg_temp.kept(1), 'pending_approval 0 34600 -34600 t 500', 'it waits for the owner; the first count is kept');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where business_id = pg_temp.s('b') and summary like 'Submitted cash close %: counted AED 0.00, expected AED 346.00, difference -AED 346.00, first count AED 5.00'), 1, 'the first count is in the history');
select pg_temp.as_user('b1');
select lives_ok($$ select return_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 1 and branch_id = pg_temp.s('br')), 'Count it with Dina') $$, 'the manager may send it back');
select pg_temp.as_admin();
delete from notifications where business_id = pg_temp.s('b');
select lives_ok($$ select pg_temp.count_as('b2', 0, 1, '{"reason":"Taken to the bank","empty_confirmed":true,"counted_again_minor":0}') $$, 'the front desk counts the same');
select is(pg_temp.kept(1), 'pending_approval 0 34600 -34600 t', 'still for the owner; no first count this time');
select pg_temp.as_admin();
select is(pg_temp.told('close_submitted'), 'owner', 'only the owner is told it waits');
select pg_temp.as_user('b1');
select is((dashboard_today(pg_temp.s('br')) #> '{closing,pending,0,needs_owner}'), 'true'::jsonb, 'Home knows it is the owner''s to approve');
select throws_ok($$ select approve_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 1 and branch_id = pg_temp.s('br'))) $$, '42501', 'owner_must_approve', 'a manager cannot approve it');
select pg_temp.as_user('b2');
select throws_ok($$ select approve_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 1 and branch_id = pg_temp.s('br'))) $$, '42501', null, 'nor the front desk');
-- Sent back and counted right: an ordinary close again.
select pg_temp.as_user('b1');
select lives_ok($$ select return_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 1 and branch_id = pg_temp.s('br')), 'Look in the safe') $$, 'and sent back once more');
select lives_ok($$ select pg_temp.count_as('b1', 34600, 1) $$, 'counted again, all there: nothing asked');
select is(pg_temp.kept(1), 'pending_approval 34600 34600 0 f', 'and no owner needed any more');
select pg_temp.as_user('a0');
select approve_cash_closing((select id from cash_closings where business_date = pg_temp.today() - 1 and branch_id = pg_temp.s('br')));

-- The front desk with the blind count: today the drawer should hold 346.00 + 1,209.11 = 1,555.11.
select throws_ok($$ select pg_temp.count_as('b2', 30000, 0, '{"reason":"Not sure, counted twice"}') $$, '22023', 'count_again', 'asked to count again');
select lives_ok($$ select pg_temp.count_as('b2', 30000, 0, '{"reason":"Not sure, counted twice","counted_again_minor":30000}') $$, 'the amount is not asked: they are not told it before the count is in');
select is(pg_temp.kept(0), 'pending_approval 30000 155511 -125511 t', 'it waits for the owner');
select pg_temp.as_user('a0');
select return_cash_closing((select id from cash_closings where business_date = pg_temp.today() and branch_id = pg_temp.s('br')), 'Count with me');
select pg_temp.as_admin();
update branches set settings = settings || '{"blind_count":false}' where id = pg_temp.s('br');
select throws_ok($$ select pg_temp.count_as('b2', 30000, 0, '{"reason":"Not sure, counted twice","counted_again_minor":30000}') $$, '22023', 'confirm_difference', 'with the blind count off they see it, so they confirm it');
-- Too much in the drawer is a difference too; the owner may count and approve in one go.
select throws_ok($$ select pg_temp.count_as('a0', 165511, 0, '{"approve":true,"reason":"Change from the bank"}') $$, '22023', 'count_again', '100.00 too much: exactly at the limit');
select lives_ok($$ select pg_temp.count_as('a0', 165510, 0, '{"reason":"Change from the bank"}') $$, 'one fils under it: as before');
select pg_temp.as_user('a0');
select return_cash_closing((select id from cash_closings where business_date = pg_temp.today() and branch_id = pg_temp.s('br')), 'Once more');
select lives_ok($$ select pg_temp.count_as('a0', 165511, 0, '{"approve":true,"reason":"Change from the bank","counted_again_minor":165511,"difference_minor":10000,"first_count_minor":165511}') $$, 'the owner confirms and approves');
select is(pg_temp.kept(0), 'approved 165511 155511 10000 t', 'approved; a first count that was the same is not kept twice');
select * from finish();
rollback;
