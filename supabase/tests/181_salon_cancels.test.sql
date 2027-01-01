-- Who cancels (migration 254): the salon cancels, the advance payment always goes back in full; the customer cancels, the
-- salon's own hours decide; 24 hours for a new salon; and "Nothing To Avoid" for the old alert with no old text.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000002540' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'cancel-254-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}' from unnest(array['a0', 'b2', 'b3', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000002540' || p)::uuid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;

select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 254","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Cancel Salon","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select is((select settings ->> 'cancel_cutoff_hours' from branches where id = pg_temp.s('br')), '24', 'a new salon starts with 24 hours');
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}' where id = pg_temp.s('br');
do $$
declare v uuid; n text; r text;
begin
  foreach n in array array['b2:cashier:Dina', 'b3:staff:Sami'] loop
    r := split_part(n, ':', 2);
    insert into members (business_id, user_id, role, display_name, username) values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000002540' || split_part(n, ':', 1))::uuid,
      r::member_role, split_part(n, ':', 3), lower(split_part(n, ':', 3)) || '254') returning id into v;
    insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
    if r = 'staff' then
      insert into employees (business_id, branch_id, member_id, full_name, role_title) values (pg_temp.s('b'), pg_temp.s('br'), v, split_part(n, ':', 3), 'staff') returning id into v;
      perform pg_temp.put('e', v::text);
    end if;
  end loop;
end $$;
select pg_temp.put('svc', (select id::text from services where business_id = pg_temp.s('b') and status = 'active' order by name limit 1));
insert into customers (business_id, name, phone) values (pg_temp.s('b'), 'Sara', '+971501110254');
select pg_temp.put('c', (select id::text from customers where business_id = pg_temp.s('b') and name = 'Sara'));

-- Six bookings paid in advance; the late ones are moved to two hours from now, as if the day had come.
select pg_temp.as_user('a0');
do $$
declare i int;
begin
  for i in 1..6 loop
    perform pg_temp.put('v' || i, create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'customer_id', pg_temp.s('c'), 'employee_id', pg_temp.s('e'),
      'service_ids', jsonb_build_array(pg_temp.s('svc')), 'scheduled_at', (branch_today(pg_temp.s('br')) + 2 + i + time '12:00') at time zone 'Asia/Dubai', 'deposit_minor', 2000, 'deposit_method', 'cash'))::text);
  end loop;
end $$;
select pg_temp.as_admin();
update appointments set scheduled_at = now() + interval '2 hours' where id in (pg_temp.s('v1'), pg_temp.s('v2'), pg_temp.s('v3'));
create function pg_temp.v(p text) returns text language sql security definer as $$
  select concat_ws(' | ', status, deposit_status, coalesce(cancelled_by, '-')) from public.appointments where id = nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.books(p text) returns text language sql security definer as $$
  select string_agg(a.code || ':' || l.debit_minor || '/' || l.credit_minor, ' ' order by l.debit_minor desc) from public.journal_entries e join public.journal_lines l on l.entry_id = e.id
  join public.accounts a on a.id = l.account_id where e.source_id = nullif(current_setting('t.' || p, true), '')::uuid and e.source_type in ('deposit_refund', 'deposit_forfeit') $$;

select pg_temp.as_user('b2');
select throws_ok(format($$ select cancel_appointment('%s', 'Broken chair', p_by => 'nobody') $$, pg_temp.s('v1')), '22023', 'invalid_input', 'only the customer or the salon');
select throws_ok(format($$ select cancel_appointment('%s', '', p_by => 'salon') $$, pg_temp.s('v1')), '22023', 'reason_required', 'a reason is still asked');
select is(cancel_appointment(pg_temp.s('v1'), 'Broken chair', p_by => 'salon'), 'refund', 'two hours before, the salon cancels: the money goes back');
select is(pg_temp.v('v1'), 'cancelled | refunded | salon', 'and who cancelled is saved');
select is(cancel_appointment(pg_temp.s('v2'), 'Is ill', p_by => 'customer'), 'forfeit', 'two hours before, the customer cancels: the salon keeps it');
select is(pg_temp.v('v2'), 'cancelled | forfeited | customer', 'saved too');
select is(cancel_appointment(pg_temp.s('v3'), 'Old app'), 'forfeit', 'an app still open from before: the rule as it was');
select is(pg_temp.v('v3'), 'cancelled | forfeited | -', 'with no answer');
select is(cancel_appointment(pg_temp.s('v4'), 'Travelling', p_by => 'customer'), 'refund', 'the customer in time: the money goes back');
select is(cancel_appointment(pg_temp.s('v5'), 'Closed that day', p_by => 'salon'), 'refund', 'the salon in time: the money goes back');
select pg_temp.as_user('b3');
select throws_ok(format($$ select cancel_appointment('%s', 'Not me', p_by => 'salon') $$, pg_temp.s('v6')), '42501', 'not_allowed', 'a barber cannot cancel');
select pg_temp.as_admin();
select is((select count(*)::int from journal_entries e where e.source_id = pg_temp.s('v1') and e.source_type = 'deposit_refund'), 1, 'one entry in the books for the money that goes back');
select is((select sum(l.debit_minor - l.credit_minor)::bigint from journal_entries e join journal_lines l on l.entry_id = e.id where e.source_id = pg_temp.s('v1')), 0::bigint, 'and the books balance');
select is((select count(*)::int from audit_log where business_id = pg_temp.s('b') and summary = 'The salon cancelled Sara and gave back AED 20.00 it could have kept: Broken chair'), 1, 'the history says what the salon gave back');
select is((select count(*)::int from audit_log where business_id = pg_temp.s('b') and summary = 'The salon cancelled Sara: Closed that day'), 1, 'in time: only that the salon cancelled');

-- The owner's bell: who cancelled, which customer, how much. Only when the salon could have kept the money, and nobody has to agree.
create function pg_temp.told(p text) returns text language sql security definer as $$
  select string_agg(n.title || ' / ' || n.body || ' / ' || (n.data - 'service')::text, ' ## ' order by n.created_at) from public.notifications n join public.members m on m.id = n.member_id
  where n.type = 'advance_returned' and n.entity_id = nullif(current_setting('t.' || p, true), '')::uuid and m.role = 'owner' $$;
select is(pg_temp.told('v1'), 'Advance payment given back: AED 20.00 / Sara · cancelled for the salon by Dina / {"by": "Dina", "customer": "Sara", "amount_minor": 2000}', 'the owner is told who, which customer and how much');
select is((select count(*)::int from notifications where business_id = pg_temp.s('b') and type = 'advance_returned'), 1, 'only the owner, only this one: not when the customer cancels, and not in time');
select is((select count(*)::int from approvals where business_id = pg_temp.s('b')), 0, 'no approval was needed');
select is((select count(*)::int from audit_log where business_id = pg_temp.s('b') and summary = 'Cancelled Sara: Is ill'), 1, 'and as before for the customer');
select throws_ok(format($$ update appointments set cancelled_by = 'x' where id = '%s' $$, pg_temp.s('v6')), '23514', null, 'nothing else can be written there');

-- Repeat bookings: the same answer for this one and all after it.
select pg_temp.as_user('a0');
select pg_temp.put('r1', save_repeat(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('c'), 'service_ids', jsonb_build_array(pg_temp.s('svc')), 'employee_id', pg_temp.s('e'),
  'every_weeks', 1, 'dates', to_jsonb(array[(branch_today(pg_temp.s('br')) + 20 + time '15:00') at time zone 'Asia/Dubai', (branch_today(pg_temp.s('br')) + 27 + time '15:00') at time zone 'Asia/Dubai',
  (branch_today(pg_temp.s('br')) + 34 + time '15:00') at time zone 'Asia/Dubai']))) -> 'ids' ->> 0);
select pg_temp.as_admin();
update appointments set deposit_minor = 2000, deposit_method = 'cash', deposit_status = 'held' where id = pg_temp.s('r1');
select pg_temp.as_user('a0');
select is(cancel_series(pg_temp.s('r1'), 'Moving shop', p_by => 'salon') ->> 'deposit', 'refund', 'all of them: the money goes back');
select is((select count(*)::int from appointments where series_id = (select series_id from appointments where id = pg_temp.s('r1')) and cancelled_by = 'salon'), 3, 'and who cancelled is saved with each');

select pg_temp.as_admin();
-- Two paid in advance in the same row, both too late: one alert for each payment. Then the owner does it: no alert to themselves.
create function pg_temp.again(p_key text, p_hour text) returns void language sql as $$
  select pg_temp.put(p_key, save_repeat(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('c'), 'service_ids', jsonb_build_array(pg_temp.s('svc')), 'employee_id', pg_temp.s('e'),
    'every_weeks', 1, 'dates', to_jsonb(array[(branch_today(pg_temp.s('br')) + 41 + p_hour::time) at time zone 'Asia/Dubai', (branch_today(pg_temp.s('br')) + 48 + p_hour::time) at time zone 'Asia/Dubai']))) -> 'ids' ->> 0) $$;
create function pg_temp.make_late(p_ids uuid[]) returns void language sql security definer as $$
  update public.appointments a set deposit_minor = 1500, deposit_method = 'card', deposit_status = 'held', scheduled_at = now() + make_interval(hours => 2 + x.n::int)
  from (select id, row_number() over (order by scheduled_at, id) n from public.appointments where id = any (p_ids)) x where a.id = x.id $$;
select pg_temp.as_user('a0'); select pg_temp.again('r2', '16:00'); select pg_temp.again('r3', '18:00');
select pg_temp.as_admin();
select pg_temp.make_late(array(select id from appointments where series_id = (select series_id from appointments where id = pg_temp.s('r2'))));
select pg_temp.make_late(array(select id from appointments where series_id = (select series_id from appointments where id = pg_temp.s('r3'))));
select pg_temp.as_user('b2');
select is(cancel_series(pg_temp.s('r2'), 'Barber is ill', p_by => 'salon') ->> 'deposit', 'refund', 'a late series: all the money goes back');
select pg_temp.as_user('a0');
select is(cancel_series(pg_temp.s('r3'), 'Barber is ill', p_by => 'salon') ->> 'deposit', 'refund', 'the owner does the same');
select pg_temp.as_admin();
select is((select count(*)::int || ' ' || sum((n.data ->> 'amount_minor')::int) from notifications n where n.type = 'advance_returned'
  and n.entity_id in (select id from appointments where series_id = (select series_id from appointments where id = pg_temp.s('r2')))), '2 3000', 'one alert for each payment');
select is((select count(*)::int from notifications n where n.type = 'advance_returned'
  and n.entity_id in (select id from appointments where series_id = (select series_id from appointments where id = pg_temp.s('r3')))), 0, 'the owner is not told about their own');
select is((select count(*)::int from audit_log where business_id = pg_temp.s('b') and summary like 'The salon cancelled Sara and gave back AED 15.00 it could have kept:%'), 4, 'but all four stand in the history');

-- A group: one payment, one alert, in the name of the person who booked.
select pg_temp.as_user('a0');
select pg_temp.put('g', save_guest_group(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('c'), 'how', 'after', 'scheduled_at', (branch_today(pg_temp.s('br')) + 12 + time '11:00') at time zone 'Asia/Dubai',
  'deposit_minor', 4000, 'deposit_method', 'cash', 'guests', jsonb_build_array(
    jsonb_build_object('name', 'Sara', 'employee_id', pg_temp.s('e'), 'service_ids', jsonb_build_array(pg_temp.s('svc'))),
    jsonb_build_object('name', 'Noor', 'employee_id', pg_temp.s('e'), 'service_ids', jsonb_build_array(pg_temp.s('svc')))))) ->> 'group_id');
select pg_temp.as_admin();
update appointments a set scheduled_at = now() + make_interval(hours => 5 + x.n::int) from (select id, row_number() over (order by scheduled_at, id) n from appointments where group_id = pg_temp.s('g')) x where a.id = x.id;
select pg_temp.as_user('b2');
select is(cancel_group(pg_temp.s('g'), 'No water today', p_by => 'salon'), 'refund', 'a late group: all the money goes back');
select pg_temp.as_admin();
select is((select string_agg(n.data ->> 'customer' || ' ' || (n.data ->> 'amount_minor'), ',') from notifications n join appointments a on a.id = n.entity_id where n.type = 'advance_returned' and a.group_id = pg_temp.s('g')),
  'Sara +1 4000', 'one alert for the group');

-- No money was there: asked for but never paid, or given back before. The salon cancels late: no alert, and the history speaks of no money.
select pg_temp.as_user('a0');
select pg_temp.put(k, create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'customer_id', pg_temp.s('c'), 'employee_id', pg_temp.s('e'),
  'service_ids', jsonb_build_array(pg_temp.s('svc')), 'scheduled_at', (branch_today(pg_temp.s('br')) + 20 + h) at time zone 'Asia/Dubai'))::text)
from (values ('asked', time '11:00'), ('back', time '15:00')) x(k, h);
select pg_temp.as_admin();
insert into customer_flags (business_id, customer_id, kind, reason, set_by) select pg_temp.s('b'), pg_temp.s('c'), 'deposit', 'other', id from members where business_id = pg_temp.s('b') and role = 'owner';
update appointments set scheduled_at = now() + interval '3 hours' where id = pg_temp.s('asked');
update appointments set scheduled_at = now() + interval '6 hours', deposit_minor = 2000, deposit_method = 'cash', deposit_status = 'refunded' where id = pg_temp.s('back');
select pg_temp.put('books', (select count(*)::text from journal_entries where business_id = pg_temp.s('b')));
select pg_temp.as_user('b2');
select is(cancel_appointment(pg_temp.s('asked'), 'Barber is ill', p_by => 'salon'), 'none', 'asked for, never paid: no money goes back');
select is(cancel_appointment(pg_temp.s('back'), 'Barber is ill', p_by => 'salon'), 'none', 'given back before: it does not go back twice');
select pg_temp.as_admin();
select is((select count(*)::int from notifications where type = 'advance_returned' and entity_id in (pg_temp.s('asked'), pg_temp.s('back'))), 0, 'the owner gets no alert about money');
select is((select string_agg(summary, '|' order by summary) from audit_log where entity_id in (pg_temp.s('asked'), pg_temp.s('back')) and summary like 'The salon cancelled%'),
  'The salon cancelled Sara: Barber is ill|The salon cancelled Sara: Barber is ill', 'the history says who cancelled, and nothing about money');
select is((select count(*)::text from journal_entries where business_id = pg_temp.s('b')), current_setting('t.books'), 'and nothing is written in the books');
delete from customer_flags where business_id = pg_temp.s('b');

-- When the salon cancels, nothing is held against the customer: one visit, a series and a group were all cancelled late above.
select is((select concat_ws(' ', no_show_count, risk_flags::text) from customers where id = pg_temp.s('c')), '0 {}', 'no missed visit counted and no mark');
select is((select count(*)::int from customer_flags where business_id = pg_temp.s('b')), 0, 'and no "late cancellation" or any other mark');
select is((select count(*)::int from appointments where customer_id = pg_temp.s('c') and status = 'no_show'), 0, 'none of them is a missed visit');

-- A new branch: 24 hours, whatever the first branch has; the first branch keeps its own.
update branches set settings = settings || '{"cancel_cutoff_hours": 12, "waiting_target_min": 17}' where id = pg_temp.s('br');
select pg_temp.as_user('a0');
select pg_temp.put('nb', create_branch(jsonb_build_object('business_id', pg_temp.s('b'), 'name', 'Second Branch'))::text);
select pg_temp.as_admin();
select is((select (settings ->> 'cancel_cutoff_hours') || ' ' || (settings ->> 'waiting_target_min') from branches where id = pg_temp.s('nb')), '24 17', 'a new branch starts with 24 hours, the rest as in the first branch');
select is((select settings ->> 'cancel_cutoff_hours' from branches where id = pg_temp.s('br')), '12', 'the first branch keeps its 12');

-- ── Nothing To Avoid ────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
select set_config('saloqo.keep_customer', '1', false);
alter table customers disable trigger customers_safe_way;
insert into customers (business_id, name, allergies, risk_flags) values (pg_temp.s('b'), 'Only Alert', null, '{allergy,patch_test}'), (pg_temp.s('b'), 'Old Note', 'Nuts', '{allergy}');
alter table customers enable trigger customers_safe_way;
select set_config('saloqo.keep_customer', '', false);
select pg_temp.put('al', (select id::text from customers where name = 'Only Alert' and business_id = pg_temp.s('b'))), pg_temp.put('on', (select id::text from customers where name = 'Old Note' and business_id = pg_temp.s('b')));
select pg_temp.as_user('b3');
select throws_ok(format($$ select nothing_to_avoid('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('al')), '42501', 'not_allowed', 'not for a barber');
select pg_temp.as_user('c0');
select throws_ok(format($$ select nothing_to_avoid('%s', '%s') $$, pg_temp.s('br2'), pg_temp.s('al')), 'P0002', 'not_found', 'not for another salon');
select pg_temp.as_user('b2');
select throws_ok(format($$ update customers set risk_flags = '{patch_test}' where id = '%s' $$, pg_temp.s('al')), '22023', 'avoid_first', 'the alert cannot just be taken off');
select throws_ok(format($$ select nothing_to_avoid('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('on')), '22023', 'avoid_first', 'an old text stays until a product is written');
select lives_ok(format($$ select nothing_to_avoid('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('al')), 'Nothing To Avoid');
select lives_ok(format($$ select nothing_to_avoid('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('al')), 'a second tap does no harm');
select throws_ok(format($$ update customers set risk_flags = '{allergy,patch_test}' where id = '%s' $$, pg_temp.s('al')), '22023', 'allergies_closed', 'and the switch is closed again behind it');
select pg_temp.as_admin();
select is((select risk_flags::text || ' ' || coalesce(avoid_products, '-') from customers where id = pg_temp.s('al')), '{patch_test} -', 'only the old alert is gone');
select is((select allergies || ' ' || risk_flags::text from customers where id = pg_temp.s('on')), 'Nuts {allergy}', 'the other customer is as before');
select is((select count(*)::int from audit_log a join members m on m.id = a.actor_member_id where a.business_id = pg_temp.s('b') and a.summary = 'Nothing to avoid for Only Alert' and m.display_name = 'Dina'), 1, 'who did it is saved, once');
select ok(not has_function_privilege('anon', 'public.nothing_to_avoid(uuid,uuid)', 'execute') and not has_function_privilege('anon', 'public.cancel_appointment(uuid,text,boolean,uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.cancel_group(uuid,text,boolean,uuid,text)', 'execute') and not has_function_privilege('anon', 'public.cancel_series(uuid,text,text)', 'execute'), 'nothing for visitors');

-- ── WPS: the right month ────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.month(n int) returns text language sql as $$ select to_char(branch_today(pg_temp.s('br')) - make_interval(months => n), 'YYYY-MM') $$;
create function pg_temp.wps() returns text language sql as $$
  select concat_ws(' ', w ->> 'period', w ->> 'salaries', w ->> 'required', w ->> 'proven') from wps_status(pg_temp.s('b')) w $$;
create function pg_temp.pay(p_key text, p_months int, p_status text, p_wps text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into payroll_runs (business_id, period, status) values (pg_temp.s('b'), pg_temp.month(p_months), p_status) returning id into v;
  insert into payroll_lines (run_id, business_id, branch_id, employee_id, base_minor, net_minor, wps_status) values (v, pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('e'), 300000, 300000, p_wps);
  perform pg_temp.put(p_key, v::text);
end $$;
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(1) || ' 0 0 0', 'no payroll at all: last month, nothing to count');
select pg_temp.as_admin(); select pg_temp.pay('old', 4, 'approved', 'proven');
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(1) || ' 0 0 0', 'an old payroll is not shown as now');
select pg_temp.as_admin(); select pg_temp.pay('last', 1, 'generated', 'na');
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(1) || ' 0 0 0', 'a payroll that is not approved does not count');
select pg_temp.as_admin(); update payroll_runs set status = 'approved' where id = pg_temp.s('last');
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(1) || ' 1 0 0', 'last month approved, nobody on WPS');
select pg_temp.as_admin(); update payroll_lines set wps_status = 'proven' where run_id = pg_temp.s('last'); select pg_temp.pay('now', 0, 'generated', 'required');
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(1) || ' 1 1 1', 'one salary ticked; this month not approved yet');
select pg_temp.as_admin(); update payroll_runs set status = 'paid' where id = pg_temp.s('now');
select pg_temp.as_user('a0');
select is(pg_temp.wps(), pg_temp.month(0) || ' 1 1 0', 'this month, once it is approved');
select pg_temp.as_user('b2');
select throws_ok(format($$ select wps_status('%s') $$, pg_temp.s('b')), '42501', 'not_allowed', 'not for the front desk');
select pg_temp.as_admin();
select * from finish();
rollback;
