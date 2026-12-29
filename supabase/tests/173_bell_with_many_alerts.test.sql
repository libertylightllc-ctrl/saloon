-- The bell with 5,000 alerts for one owner (migration 20261231000243): every one can be reached, the number fits the list, and it is quick.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001730' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'bell-173-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001730' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 173","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-173', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001730' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '173') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501730001'), pg_temp.customer('co', 'Omar', '+971501730002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;

create function pg_temp.mem(p_role text, p_name text default null) returns uuid language sql security definer as $$
  select id from members where business_id = pg_temp.s('b') and role = p_role::member_role and (p_name is null or display_name = p_name) limit 1 $$;
create function pg_temp.book(p_key text, p_days int, p_staff text) returns void language plpgsql security definer as $$
declare v uuid;
begin
  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min, employee_id)
  values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'Rania', 'app', 'booked', pg_temp.at(p_days, '15:00'), pg_temp.today() + p_days, 30, pg_temp.s(p_staff)) returning id into v;
  insert into appointment_services (appointment_id, service_id, name_snapshot, duration_min, price_minor) values (v, pg_temp.s('hc'), 'Haircut', 30, 5000);
  perform pg_temp.put(p_key, v::text);
end $$;
-- What a login's bell says about one booking: "type service status", newest first.
create function pg_temp.bell(p_user text, p_member uuid, p_key text) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.as_user(p_user);
  select string_agg(concat_ws(' ', type, service, state), ', ' order by type) into r from my_alerts(p_member) where entity_id = pg_temp.s(p_key);
  perform pg_temp.as_admin();
  return coalesce(r, 'nothing');
end $$;
-- Alerts about one booking still to be sent to phones, by login type. Each new statement is a new change for the owner.
create function pg_temp.told(p_key text, p_type text default null) returns text language sql security definer as $$
  select coalesce(string_agg(x.role || ' ' || x.n, ', ' order by x.role), 'nobody') from (
    select m.role::text, count(*) n from notifications n join members m on m.id = n.member_id
    where n.entity_id = pg_temp.s(p_key) and n.pushed_at is null and (p_type is null or n.type = p_type) group by 1) x $$;
create function pg_temp.unread(p_user text, p_member uuid) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.as_user(p_user); r := my_unread_alerts(p_member)::text; perform pg_temp.as_admin(); return r;
end $$;
select pg_temp.as_admin();
select pg_temp.put('mo', pg_temp.mem('owner')::text), pg_temp.put('mm', pg_temp.mem('manager')::text), pg_temp.put('mc', pg_temp.mem('cashier')::text),
       pg_temp.put('ms', pg_temp.mem('staff', 'Sami')::text), pg_temp.put('mt', pg_temp.mem('staff', 'Tariq')::text);
delete from notifications where business_id = pg_temp.s('b');


-- 4,800 bookings with a service and 200 other alerts, spread over the last 29 days.
set local statement_timeout = '120s';
with a as (insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min)
           select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'Rania', 'staff', 'completed', pg_temp.at(-(g % 28), '10:00'), pg_temp.today() - (g % 28), 30
           from generate_series(1, 4800) g returning id)
insert into appointment_services (appointment_id, service_id, name_snapshot, duration_min, price_minor) select id, pg_temp.s('hc'), 'Haircut', 30, 5000 from a;
delete from notifications where business_id = pg_temp.s('b');
insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key, created_at, expires_at, pushed_at, read_at)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('mo'), 'new_booking', 'New booking', 'Rania', jsonb_build_object('customer', 'Rania', 'at', a.scheduled_at),
       'appointment', a.id, 'n' || a.id, now() - a.n * interval '8 minutes', now() - interval '1 minute', now(), case when a.n > 3000 then now() end
from (select id, scheduled_at, row_number() over (order by id) n from appointments where business_id = pg_temp.s('b')) a;
insert into notifications (business_id, branch_id, member_id, type, title, body, dedupe_key, created_at, pushed_at)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('mo'), 'low_stock', 'Low stock', '', 'o' || g, now() - g * interval '3 hours', now() from generate_series(1, 200) g;
-- Three with the very same time: none may fall between two steps.
update notifications set created_at = now() - interval '400 minutes' where dedupe_key in (select 'n' || entity_id from notifications where type = 'new_booking' order by created_at desc limit 3 offset 49);
analyze notifications; analyze appointments; analyze appointment_services;
select is((select count(*)::int from notifications where member_id = pg_temp.s('mo')), 5000, '5,000 alerts for one owner');
create function pg_temp.walk(p_kind text) returns table (steps int, rows int, different int, unread int) language plpgsql as $$
declare v_at timestamptz; v_id uuid; n int; v_ids uuid[] := '{}'; v_new uuid[]; v_steps int := 0; v_unread int := 0; u int;
begin
  loop
    select array_agg(id order by created_at desc, id desc), count(*) filter (where read_at is null),
           (array_agg(created_at order by created_at desc, id desc))[count(*)] into v_new, u, v_at from my_alerts(pg_temp.s('mo'), p_kind, v_at, v_id);
    n := coalesce(cardinality(v_new), 0);
    exit when n = 0;
    v_id := v_new[n]; v_ids := v_ids || v_new; v_steps := v_steps + 1; v_unread := v_unread + u;
  end loop;
  return query select v_steps, cardinality(v_ids), (select count(distinct x)::int from unnest(v_ids) x), v_unread;
end $$;
create function pg_temp.ms(p_sql text) returns numeric language plpgsql as $$
declare t0 timestamptz := clock_timestamp();
begin
  for i in 1 .. 5 loop execute p_sql; end loop;
  return round(extract(epoch from clock_timestamp() - t0)::numeric * 1000 / 5, 1);
end $$;
select pg_temp.as_user('a0');
select results_eq($$ select * from pg_temp.walk('bookings') $$, $$ values (96, 4800, 4800, 3000) $$, 'Show More reaches every booking alert, each once');
select results_eq($$ select * from pg_temp.walk('other') $$, $$ values (4, 200, 200, 200) $$, 'and every other one');
select is(my_unread_alerts(pg_temp.s('mo'))::text, '{"other": 200, "bookings": 3000}', 'the number is exactly the unread ones in the list');
select pg_temp.put('ms1', pg_temp.ms($$ select count(service) from my_alerts(pg_temp.s('mo'), 'bookings') $$)::text);
select pg_temp.put('ms2', pg_temp.ms($$ select count(service) from my_alerts(pg_temp.s('mo'), 'bookings', now() - interval '25 days', gen_random_uuid()) $$)::text);
select pg_temp.put('ms3', pg_temp.ms($$ select count(id) from my_alerts(pg_temp.s('mo'), 'other') $$)::text);
select pg_temp.put('ms4', pg_temp.ms($$ select my_unread_alerts(pg_temp.s('mo')) $$)::text);
select diag(format('5,000 alerts: first step %s ms, a step 25 days back %s ms, the others %s ms, the number %s ms', pg_temp.g('ms1'), pg_temp.g('ms2'), pg_temp.g('ms3'), pg_temp.g('ms4')));
select ok(greatest(pg_temp.g('ms1')::numeric, pg_temp.g('ms2')::numeric, pg_temp.g('ms3')::numeric, pg_temp.g('ms4')::numeric) < 400, 'each takes well under half a second');
select pg_temp.as_admin();
select * from finish();
rollback;
