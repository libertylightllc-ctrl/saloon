-- A visit started by mistake (migration 20261231000239), at a barber shop: Put Back and Cancel Visit.
-- 1. A walk-in. 2. A booking. 3. Who. 4. Cancel. 5. A deposit. 6. A bill. 7. A group and a repeat. 8. An old visit. 9. Starter.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001680' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a2-168-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001680' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 168","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-168', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001680' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '168') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501680001'), pg_temp.customer('co', 'Omar', '+971501680002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
-- "09:00 09:30 …": the free starts of a day, as the team sees them.
create function pg_temp.free(p_day int, p_min int, p_who text, p_from int default null, p_free int default null) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '') from available_slots(pg_temp.s('br'), pg_temp.today() + p_day, p_min, pg_temp.s(p_who), false, 0, p_from, p_free) where available $$;
create function pg_temp.has(p_list text, p_slot text) returns boolean language sql as $$ select p_slot = any (string_to_array(p_list, ' ')) $$;
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;
create function pg_temp.book(p_key text, p_user text, p_service text, p_who text, p_at timestamptz, p_more jsonb default '{}') returns void language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'guest_name', 'Guest', 'service_ids', pg_temp.ids(p_service),
    'employee_id', pg_temp.s(p_who), 'scheduled_at', p_at) || p_more);
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.row_of(p_key text) returns appointments language sql security definer as $$ select a from appointments a where id = pg_temp.s(p_key) $$;
create function pg_temp.plan(p text) returns void language plpgsql security definer as $$ begin
  update subscriptions set plan = p where business_id = pg_temp.s('b'); end $$;

select pg_temp.service('col', 'Colour', 20000, 90), pg_temp.service('cut', 'Cut', 5000, 30);
create function pg_temp.guest(p_name text, p_who text, variadic p_services text[]) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('name', p_name, 'employee_id', pg_temp.s(p_who), 'service_ids', pg_temp.ids(variadic p_services))) $$;
create function pg_temp.times(p_day int, p_how text, variadic p_guests jsonb[]) returns text language sql as $$
  select coalesce(string_agg(slot, ' ' order by starts_at), '') from guest_booking_times(jsonb_build_object('branch_id', pg_temp.s('br'), 'date', pg_temp.today() + p_day, 'how', p_how, 'guests', to_jsonb(p_guests))) $$;
create function pg_temp.group_in(p_key text, p_user text, p_customer text, p_how text, p_at timestamptz, p_more jsonb, variadic p_guests jsonb[]) returns void language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.as_user(p_user);
  r := save_guest_group(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s(p_customer), 'how', p_how, 'scheduled_at', p_at, 'guests', to_jsonb(p_guests)) || p_more);
  perform set_config('t.' || p_key, r ->> 'group_id', false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
-- "Sara Sami 10:00, Noor Tariq 10:00"
create function pg_temp.guests(p_key text) returns text language sql security definer as $$
  select string_agg(a.customer_name || ' ' || coalesce(e.full_name, '-') || ' ' || to_char(a.scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || case when a.status <> 'booked' then ' ' || a.status else '' end,
                    ', ' order by a.scheduled_at, a.customer_name) from appointments a left join employees e on e.id = a.employee_id where a.group_id = pg_temp.s(p_key) $$;
create function pg_temp.bill(p_ids text[], p_lines jsonb, p_cash bigint, p_more jsonb default '{}') returns uuid language plpgsql as $$ begin
  perform pg_temp.as_user('b2');
  return (create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'appointment_id', pg_temp.s(p_ids[1]), 'lines', p_lines, 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_cash)))
    || case when cardinality(p_ids) > 1 then jsonb_build_object('appointment_ids', pg_temp.ids(variadic p_ids)) else '{}' end || p_more) ->> 'sale_id')::uuid;
end $$;
create function pg_temp.line(p_booking text, p_service text, p_who text) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'service', 'service_id', pg_temp.s(p_service), 'qty', 1, 'employee_id', pg_temp.s(p_who), 'appointment_id', pg_temp.s(p_booking)) $$;

-- What happened to every other table of the salon: number of rows and their content. Only the visit, its home part, the history and
-- the alerts may change; money, stock, packages, points, commission and the customer may not.
create function pg_temp.rest() returns text language plpgsql security definer as $$
declare t text; v text; o text := ''; n int := 0;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
             and c.relname not in ('appointments', 'home_visits', 'audit_log', 'notifications') order by 1 loop
    execute format('select count(*) || md5(coalesce(string_agg(md5(x::text), \'\' order by md5(x::text)), \'\')) from public.%I x', t) into v;
    o := o || t || v; n := n + 1;
  end loop;
  if n < 100 then raise exception 'only % tables read', n; end if;
  return md5(o);
end $$;
create function pg_temp.state(p_key text) returns text language sql security definer as $$
  select a.status || ' ' || coalesce((select full_name from employees where id = a.employee_id), '-') || case when a.checked_in_at is null then '' else ' in' end
    || case when a.started_at is null then '' else ' started' end from appointments a where a.id = pg_temp.s(p_key) $$;
create function pg_temp.said(p_key text) returns text language sql security definer as $$
  select summary from audit_log where entity_id = pg_temp.s(p_key) and (summary like 'Put back%' or summary like 'Cancelled%') order by ctid desc limit 1 $$;
create function pg_temp.start(p_key text) returns void language sql as $$ select start_service(pg_temp.s(p_key)) $$;
create function pg_temp.back(p_key text) returns void language sql as $$ select put_back_visit(pg_temp.s(p_key)) $$;
create function pg_temp.stop(p_key text, p_why text default 'Wrong person') returns void language sql as $$ select cancel_started_visit(pg_temp.s(p_key), p_why) $$;
create function pg_temp.keep() returns void language sql as $$ select pg_temp.put('rest', pg_temp.rest()) $$;
create function pg_temp.walk_in(p_key text, p_who text) returns void language sql as $$
  select pg_temp.put(p_key, create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'walk_in', 'guest_name', 'Guest ' || p_key,
    'service_ids', pg_temp.ids('cut'), 'employee_id', pg_temp.s(p_who)))::text) $$;

-- 1. A walk-in ----------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select pg_temp.walk_in('w1', null), pg_temp.walk_in('w2', 'tariq');
select pg_temp.as_user('b3');
select pg_temp.start('w1');
select pg_temp.as_user('b4');
select pg_temp.start('w2');
select is(pg_temp.state('w1') || ', ' || pg_temp.state('w2'), 'in_progress Sami in started, in_progress Tariq in started', 'Sami took the one nobody had');
select pg_temp.as_user('b1');
select pg_temp.keep();
select lives_ok($$ select pg_temp.back('w1'), pg_temp.back('w2') $$, 'a manager puts both back');
select is(pg_temp.state('w1'), 'waiting - in', 'waiting again, and nobody''s again');
select is(pg_temp.state('w2'), 'waiting Tariq in', 'Tariq was chosen before Start: he stays');
select is(pg_temp.rest(), pg_temp.g('rest'), 'no other table changed');
select matches(pg_temp.said('w1'), '^Put back Guest w1, started [A-Z][a-z]{2} [0-9]{1,2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}$', 'the history keeps who, and when it had started');
select throws_ok($$ select pg_temp.back('w1') $$, '22023', 'invalid_status', 'a second tap does nothing');
select throws_ok($$ select pg_temp.stop('w1') $$, '22023', 'invalid_status', 'a visit that is not started is cancelled the usual way');
select pg_temp.as_user('b4');
select lives_ok($$ select pg_temp.start('w1') $$, 'and someone else can start it');

-- 2. A booking ----------------------------------------------------------------------------------------------------------
select pg_temp.book('k1', 'b2', 'cut', 'sami', pg_temp.at(2, '10:00')), pg_temp.book('k2', 'b2', 'cut', 'sami', pg_temp.at(2, '11:00'));
select check_in(pg_temp.s('k2'));
select pg_temp.as_admin();
update appointments set checked_in_at = now() - interval '5 minutes' where id = pg_temp.s('k2');
select pg_temp.as_user('b2');
select pg_temp.start('k1'), pg_temp.start('k2');
select pg_temp.as_user('a0');
select pg_temp.keep();
select lives_ok($$ select pg_temp.back('k1'), pg_temp.back('k2') $$, 'the owner puts two bookings back');
select is(pg_temp.state('k1'), 'booked Sami', 'started without Check In: booked again');
select is(pg_temp.state('k2'), 'waiting Sami in', 'checked in before Start: waiting again');
select is((select now() - checked_in_at from appointments where id = pg_temp.s('k2')), interval '5 minutes', 'since the same minute');
select is(pg_temp.rest(), pg_temp.g('rest'), 'no other table changed');
select pg_temp.as_user('b2');
select lives_ok($$ select check_in(pg_temp.s('k1')), pg_temp.start('k1') $$, 'it goes on as usual');

-- 3. Who ----------------------------------------------------------------------------------------------------------------
create function pg_temp.refused(p_user text) returns text language plpgsql as $$
declare o text := '';
begin
  perform pg_temp.as_user(p_user);
  begin perform pg_temp.back('k1'); o := 'yes'; exception when others then o := sqlstate; end;
  begin perform pg_temp.stop('k1'); o := o || ' yes'; exception when others then o := o || ' ' || sqlstate; end;
  return o;
end $$;
select is(pg_temp.refused('b2'), '42501 42501', 'not the front desk');
select is(pg_temp.refused('b3'), '42501 42501', 'not the stylist, also for their own');
select is(pg_temp.refused('b5'), '42501 42501', 'not the accountant');
select is(pg_temp.refused('c0'), '42501 42501', 'not another salon');
select pg_temp.as_anon();
select throws_ok($$ select pg_temp.back('k1') $$, '42501', null, 'nobody without a sign-in');
select pg_temp.as_admin();
select ok(not has_function_privilege('authenticated', 'public.started_visit(uuid)', 'execute'), 'the check itself is not for the app');

-- 4. Cancel -------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b1');
select pg_temp.keep();
select throws_ok($$ select pg_temp.stop('k1', ' x ') $$, '22023', 'reason_required', 'a reason of 3 letters');
select throws_ok($$ select pg_temp.stop('k1', null) $$, '22023', 'reason_required', 'or none at all');
select lives_ok($$ select pg_temp.stop('k1', ' Wrong person ') $$, 'the manager cancels it');
select is(pg_temp.state('k1'), 'cancelled Sami in started', 'cancelled, and it keeps its start time');
select is((select cancel_reason from appointments where id = pg_temp.s('k1')), 'Wrong person', 'with the reason');
select is(pg_temp.rest(), pg_temp.g('rest'), 'no other table changed');
select matches(pg_temp.said('k1'), '^Cancelled the started visit of Guest \([A-Z][a-z]{2} [0-9]{1,2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}\): Wrong person$', 'the history says who, when and why');
select throws_ok($$ select pg_temp.stop('k1') $$, '22023', 'invalid_status', 'a second tap does nothing');
select throws_ok($$ select pg_temp.back('k1') $$, '22023', 'invalid_status', 'and it is not put back');
select throws_ok($$ select pg_temp.bill(array['k1'], jsonb_build_array(pg_temp.line('k1', 'cut', 'sami')), 5000) $$, null, null, 'no bill for it afterwards');
select pg_temp.as_admin();
select is((select count(*)::int from notifications n join members m on m.id = n.member_id where n.entity_id = pg_temp.s('k1') and n.type = 'booking_cancelled' and m.display_name = 'Sami'), 1, 'the stylist is told once');
select is((select status::text from appointments where id = pg_temp.s('w1')), 'in_progress', 'no other visit changed');

-- 5. A deposit ----------------------------------------------------------------------------------------------------------
select pg_temp.book('d1', 'b2', 'cut', 'sami', pg_temp.at(3, '10:00'), '{"deposit_minor":2000,"deposit_method":"cash"}');
select pg_temp.start('d1');
select pg_temp.as_user('b1');
select pg_temp.keep();
select throws_ok($$ select pg_temp.stop('d1') $$, '22023', 'visit_has_deposit', 'not cancelled in one step');
select lives_ok($$ select pg_temp.back('d1') $$, 'put back');
select is((select deposit_status || ' ' || deposit_minor from appointments where id = pg_temp.s('d1')), 'held 2000', 'the deposit is held as before');
select is(pg_temp.rest(), pg_temp.g('rest'), 'and no money moved');
select is(cancel_appointment(pg_temp.s('d1'), 'Not coming'), 'refund', 'then today''s Cancel decides about the deposit');

-- 6. A bill -------------------------------------------------------------------------------------------------------------
select pg_temp.book('s1', 'b2', 'cut', 'sami', pg_temp.at(3, '12:00')), pg_temp.book('s2', 'b2', 'cut', 'sami', pg_temp.at(3, '13:00'));
select pg_temp.start('s1'), pg_temp.start('s2');
select pg_temp.put('bill1', pg_temp.bill(array['s1'], jsonb_build_array(pg_temp.line('s1', 'cut', 'sami')), 5000)::text);
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.back('s1') $$, '22023', 'visit_has_bill', 'a paid visit is not put back');
select throws_ok($$ select pg_temp.stop('s1') $$, '22023', 'visit_has_bill', 'nor cancelled');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('bill1'), 'amount_minor', 5000, 'method', 'cash', 'reason', 'All back'));
select pg_temp.keep();
select throws_ok($$ select pg_temp.back('s1') $$, '22023', 'visit_has_bill', 'also when all of it was refunded');
select throws_ok($$ select pg_temp.stop('s1') $$, '22023', 'visit_has_bill', 'both of them');
select is(pg_temp.rest(), pg_temp.g('rest'), 'a refusal changes nothing');
-- Even if the visit itself lost its link to the bill.
select pg_temp.as_admin();
update appointments set status = 'in_progress', sale_id = null where id = pg_temp.s('s1');
select pg_temp.as_user('a0');
select throws_ok($$ select pg_temp.stop('s1') $$, '22023', 'visit_has_bill', 'the bill itself still knows its visit');
select pg_temp.back('s2');
select lives_ok($$ select pg_temp.bill(array['s2'], jsonb_build_array(pg_temp.line('s2', 'cut', 'sami')), 5000) $$, 'a visit put back is paid as usual');

-- 7. A group and a repeat -----------------------------------------------------------------------------------------------
select pg_temp.group_in('g', 'b2', 'cr', 'together', pg_temp.at(4, '10:00'), '{"deposit_minor":4000,"deposit_method":"cash"}', pg_temp.guest('Sara', 'sami', 'cut'), pg_temp.guest('Noor', 'tariq', 'cut'));
select pg_temp.start('g1'), pg_temp.start('g2');
select pg_temp.as_admin();
select pg_temp.put('with', case when (select deposit_status from appointments where id = pg_temp.s('g1')) = 'held' then 'g1' else 'g2' end);
select pg_temp.put('without', case when pg_temp.g('with') = 'g1' then 'g2' else 'g1' end);
select pg_temp.as_user('b1');
select pg_temp.keep();
select throws_ok($$ select pg_temp.stop(pg_temp.g('with')) $$, '22023', 'visit_has_deposit', 'the guest who holds the group''s deposit is put back first');
select lives_ok($$ select pg_temp.stop(pg_temp.g('without')) $$, 'the other guest is cancelled');
select is((select status || ' ' || deposit_status || ' ' || deposit_minor from appointments where id = pg_temp.s(pg_temp.g('with'))), 'in_progress held 4000', 'the first guest goes on, with the deposit');
select is(pg_temp.rest(), pg_temp.g('rest'), 'no other table changed');
select pg_temp.back(pg_temp.g('with'));
select is((select string_agg(status::text, ' ' order by status::text) from appointments where group_id = pg_temp.s('g')), 'booked cancelled', 'only that one is put back');
select pg_temp.as_user('b2');
select save_repeat(jsonb_build_object('branch_id', pg_temp.s('br'), 'customer_id', pg_temp.s('cr'), 'service_ids', pg_temp.ids('cut'), 'employee_id', pg_temp.s('tariq'), 'every_weeks', 1,
  'dates', to_jsonb(array[pg_temp.at(5, '10:00'), pg_temp.at(12, '10:00'), pg_temp.at(19, '10:00')])));
select pg_temp.as_admin();
select pg_temp.put('r1', (select id::text from appointments where series_id is not null and branch_id = pg_temp.s('br') order by scheduled_at limit 1));
select pg_temp.as_user('b2');
select pg_temp.start('r1');
select pg_temp.as_user('b1');
select pg_temp.stop('r1');
select is((select string_agg(status::text, ' ' order by scheduled_at) from appointments where series_id is not null), 'cancelled booked booked', 'the rest of a repeat stays');

-- 8. An old visit -------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select pg_temp.walk_in('o1', 'sami'), pg_temp.walk_in('o2', 'sami');
select pg_temp.start('o1'), pg_temp.start('o2');
select pg_temp.as_admin();
update appointments set scheduled_at = scheduled_at - interval '9 days', checked_in_at = now() - interval '9 days', started_at = now() - interval '9 days' + interval '4 minutes',
  business_date = business_date - 9 where id in (pg_temp.s('o1'), pg_temp.s('o2'));
select pg_temp.as_user('a0');
select lives_ok($$ select pg_temp.back('o1'), pg_temp.stop('o2', 'Forgotten') $$, 'a visit of last week is put back or cancelled');
select pg_temp.as_admin();
select ok((select status = 'waiting' and wait_notified_at is not null from appointments where id = pg_temp.s('o1')), 'and does not count as waiting too long');
select is((select wait_notified_at from appointments where id = pg_temp.s('w2')), null, 'one of today still does');

-- 9. Starter ------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('b2');
select pg_temp.walk_in('p1', 'sami'), pg_temp.walk_in('p2', 'sami');
select pg_temp.start('p1'), pg_temp.start('p2');
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
update subscriptions set plan = 'starter', access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b');
select pg_temp.as_user('b1');
select lives_ok($$ select pg_temp.back('p1'), pg_temp.stop('p2') $$, 'every plan has both');

select pg_temp.as_admin();
select is((select count(*)::int from (select e.id from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = pg_temp.s('b')
  group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) x), 0, 'every entry in the books balances');
select * from finish();
rollback;
