-- One rule for the days without a cash closing (A–Z fixes; migration 20261231000225).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001530' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'az153-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001530' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 153","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Corner Cuts 153","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.member(p_user text, p_role text, p_name text, p_rate int default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001530' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '153') returning id into v;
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
create function pg_temp.d(p int) returns text language sql as $$ select (pg_temp.today() - p)::text $$;
create function pg_temp.shut(p int, p_status text) returns void language sql security definer as $$
  insert into cash_closings (business_id, branch_id, business_date, status, counted_cash_minor, expected_cash_minor, variance_minor)
  values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.today() - p, p_status, 0, 0, 0) $$;
create function pg_temp.days(p_from int default 29, p_to int default 1) returns text language sql security definer as $$
  select coalesce(string_agg((pg_temp.today() - x.day) || ':' || x.state || coalesce('>' || (pg_temp.today() - x.counted_with), ''), ' ' order by x.day), '-')
  from public.closing_days(pg_temp.s('br'), pg_temp.today() - p_from, pg_temp.today() - p_to) x $$;
create function pg_temp.home() returns text language sql as $$
  select (select coalesce(string_agg((pg_temp.today() - v::date)::text, ' ' order by v), '-') from jsonb_array_elements_text(c -> 'unclosed_days') v)
         || ' | ' || (c #>> '{unclosed_older,count}') from (select dashboard_today(pg_temp.s('br')) -> 'closing' as c) x $$;
create function pg_temp.summary() returns text language sql as $$
  select (select coalesce(string_agg((pg_temp.today() - v::date)::text, ' '), '-') from jsonb_array_elements_text(owner_control(pg_temp.s('br')) -> 'unclosed_days') v) $$;
create function pg_temp.notes() returns text language sql as $$
  select coalesce(string_agg((pg_temp.today() - (n ->> 'day')::date) || ':' || (n ->> 'state') || coalesce('>' || (pg_temp.today() - (n ->> 'counted_with')::date), '')
    || coalesce('=' || nullif(concat_ws('/', n ->> 'card_minor', n ->> 'wallet_minor', n ->> 'gift_card_minor', n ->> 'deposit_minor'), ''), ''), ' '), '-')
  from jsonb_array_elements(owner_control(pg_temp.s('br')) -> 'day_notes') n $$;
create function pg_temp.history() returns text language sql as $$
  select string_agg((pg_temp.today() - business_date) || ':' || status || ':' || coalesce(day_state, '-') || coalesce('>' || (pg_temp.today() - counted_with), ''), ' ') from closing_history(pg_temp.s('br'), 30) $$;
create function pg_temp.yesterday() returns boolean language sql security definer as $$
  select 'no_closing_yesterday' = any (public.help_setup_checks_for(pg_temp.s('br'), 'owner')) $$;

-- Cash 12, 9, 5 and 2 days ago; card only 4 days ago and yesterday; one of the cash days has card as well. Nothing 3 days ago.
select pg_temp.as_user('b2');
select pg_temp.sell('c40', jsonb_build_array(pg_temp.line(1000, 'sami'))), pg_temp.sell('c12', jsonb_build_array(pg_temp.line(1000, 'sami'))),
       pg_temp.sell('c9', jsonb_build_array(pg_temp.line(1000, 'sami'))), pg_temp.sell('c5', jsonb_build_array(pg_temp.line(1000, 'sami'))),
       pg_temp.sell('k5', jsonb_build_array(pg_temp.line(700, 'sami')), '{}', 'card'), pg_temp.sell('k4', jsonb_build_array(pg_temp.line(3000, 'sami')), '{"tip_minor":500}', 'card'),
       pg_temp.sell('w4', jsonb_build_array(pg_temp.line(2000, 'sami')), '{}', 'wallet'), pg_temp.sell('c2', jsonb_build_array(pg_temp.line(1000, 'sami'))),
       pg_temp.sell('k1', jsonb_build_array(pg_temp.line(900, 'sami')), '{}', 'card'), pg_temp.sell('k0', jsonb_build_array(pg_temp.line(900, 'sami')), '{}', 'card');
select pg_temp.as_admin();
select pg_temp.move('c40', 40), pg_temp.move('c12', 12), pg_temp.move('c9', 9), pg_temp.move('c5', 5), pg_temp.move('k5', 5), pg_temp.move('k4', 4), pg_temp.move('w4', 4),
       pg_temp.move('c2', 2), pg_temp.move('k1', 1);

select is(pg_temp.days(), '12:open 9:open 5:open 4:no_cash 2:open 1:no_cash', 'nothing closed yet: cash days are open, card days have nothing to count');
select pg_temp.as_user('a0');
select is(pg_temp.home(), '5 2 | 3', 'Home: the week''s open days, and three older');
select is(pg_temp.summary(), '2 5 9 12', 'the Summary: the same days, of 30');
select is(pg_temp.notes(), '1:no_cash=900/0/0/0 4:no_cash=3500/2000/0/0', 'and the days without cash, with how they were paid');
select is(pg_temp.yesterday(), false, 'Help: yesterday was card only, so nothing is said');

-- Five days ago was closed first: the two before it were counted there.
select pg_temp.as_admin();
select pg_temp.shut(5, 'pending_approval');
select is(pg_temp.days(), '12:counted_with>5 9:counted_with>5 5:sent 4:no_cash 2:open 1:no_cash', 'counted with the first close after them');
select pg_temp.as_user('a0');
select is(pg_temp.home(), '2 | 0', 'Home: only the day that can still be closed');
select is(pg_temp.summary(), '2', 'the Summary now says the same');
select is(pg_temp.notes(), '1:no_cash=900/0/0/0 4:no_cash=3500/2000/0/0 9:counted_with>5 12:counted_with>5', 'and why the others need nothing');
select is(pg_temp.history(), '1:open:no_cash 2:open:open 4:open:no_cash 5:pending_approval:sent 9:open:counted_with>5 12:open:counted_with>5', 'Cash Closing''s list has them all; today (card so far) is not in it yet');
select is((select string_agg(k || '=' || coalesce(v #>> '{}', 'null'), ' ' order by k) from jsonb_each(closing_preview(pg_temp.s('br'), pg_temp.today() - 9)) x(k, v) where k in ('day_state', 'counted_with')),
  'counted_with=' || pg_temp.d(5) || ' day_state=counted_with', 'one day: counted with');
select is(closing_preview(pg_temp.s('br'), pg_temp.today() - 4) ->> 'day_state', 'no_cash', 'one day: no cash');
select is(closing_preview(pg_temp.s('br'), pg_temp.today() - 3) ->> 'day_state', null, 'one day: nothing happened');
select is(closing_preview(pg_temp.s('br')) ->> 'day_state', null, 'today: nothing is said yet');
-- The next close after: not the last one.
select pg_temp.as_admin();
select pg_temp.shut(9, 'draft');
select is(pg_temp.days(), '12:counted_with>5 9:counted_with>5 5:sent 4:no_cash 2:open 1:no_cash', 'a draft is no close');
select pg_temp.shut(2, 'approved');
select is(pg_temp.days(12, 5), '12:counted_with>5 9:counted_with>5 5:sent', 'still the first close after, not the last');
select is(pg_temp.days(), '12:counted_with>5 9:counted_with>5 5:sent 4:no_cash 2:sent 1:no_cash', 'everything is accounted for');
select pg_temp.as_user('b1');
select is(pg_temp.home(), '- | 0', 'the manager''s Home: nothing waits');
select is(pg_temp.summary(), '-', 'and the Summary');

-- Yesterday with cash: Help says so, until it is in.
select pg_temp.as_user('b2');
select pg_temp.sell('c1', jsonb_build_array(pg_temp.line(1000, 'sami')));
select pg_temp.as_admin();
select pg_temp.move('c1', 1);
select is(pg_temp.yesterday(), true, 'yesterday with cash: Help says it was not closed');
select pg_temp.as_user('a0');
select is(pg_temp.home() || ' / ' || pg_temp.summary(), '1 | 0 / 1', 'and so do Home and the Summary');
-- A Special Hours closed day: with cash sales it is an open day, without it is not needed.
select pg_temp.as_admin();
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date) values (pg_temp.s('b'), pg_temp.s('br'), gen_random_uuid(), 'closed', 'Repairs', pg_temp.today() - 1, pg_temp.today() - 1);
select is(pg_temp.days(1, 1), '1:open', 'a closed day with cash sales still has to be counted, as before');
update sale_payments set method = 'card' where sale_id = pg_temp.s('c1');
select is(pg_temp.days(1, 1), '1:not_needed', 'without cash sales it does not, as before');
select is(pg_temp.yesterday(), false, 'and Help says nothing');

-- The month's closing report: every day of the month, as before, and the reason.
select pg_temp.as_user('a0');
select is((select count(*)::int from report_closing(pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM'))), extract(day from pg_temp.today())::int, 'the report still has every day of the month');
select is((select count(*)::int from report_closing(pg_temp.s('br'), to_char(pg_temp.today() - 12, 'YYYY-MM')) where business_date = pg_temp.today() - 12 and day_state = 'counted_with' and counted_with = pg_temp.today() - 5 and status = 'open'), 1, 'and says where a day was counted');

-- Who may ask.
select throws_ok($$ select * from closing_days(pg_temp.s('br'), current_date, current_date) $$, '42501', null, 'the shared rule itself is not callable');
select pg_temp.as_user('c0');
select throws_ok($$ select * from closing_history(pg_temp.s('br'), 30) $$, '42501', null, 'another salon cannot read the days');
select throws_ok($$ select * from report_closing(pg_temp.s('br'), '2026-12') $$, '42501', null, 'nor the report');
select throws_ok($$ select owner_control(pg_temp.s('br')) $$, '42501', null, 'nor the Summary');
select pg_temp.as_anon();
select throws_ok($$ select * from closing_history(pg_temp.s('br'), 30) $$, '42501', null, 'nor somebody signed out');
select * from finish();
rollback;
