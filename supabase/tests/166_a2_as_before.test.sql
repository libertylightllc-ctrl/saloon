-- Release 7 A-2 changes nothing for a salon with no free time set and no groups (the owner, 27 Dec 2026): the functions as
-- Release 7 A-1 left them are kept here as old_…; each is asked the same question as today's, and the two answers compared.
-- (162 does the same against the functions from before Release 7.) This file has done its work once A-2 is live.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001660' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7a2-166-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001660' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 166","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Same Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'same-166', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001660' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '166') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501660001'), pg_temp.customer('co', 'Omar', '+971501660002');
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

select pg_temp.service('col', 'Colour', 20000, 90), pg_temp.service('cut', 'Cut', 5000, 30), pg_temp.service('mid', 'Beard', 4000, 45), pg_temp.service('wax', 'Wax', 3000, 20);
CREATE OR REPLACE FUNCTION public.old_book_slots(p_branch uuid, p_date date, p_duration integer, p_employee uuid DEFAULT NULL::uuid, p_except uuid DEFAULT NULL::uuid, p_day_off boolean DEFAULT false, p_before integer DEFAULT 0, p_after integer DEFAULT 0, p_people integer DEFAULT 1, p_group uuid DEFAULT NULL::uuid)
 RETURNS TABLE(slot text, starts_at timestamp with time zone, available boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  tz text := public.branch_tz_on(p_branch, p_date);
  v_open int4multirange := public.open_hours(p_branch, p_date);
  v_breaks int4multirange := public.breaks_on(p_branch, p_date);
  v_min int;
  v_len int := greatest(coalesce(p_duration, 30), 5);
  v_ids uuid[];
  v_free int4multirange[];
  v_staff int;
  v_busy int;
  v_has_staff boolean;
begin
  if isempty(v_open) then
    return;
  end if;
  -- Each person's working time that day, less their own breaks. Book Anyway on a Day Off: any time the branch is open.
  -- For a home visit, someone without a roster works while the branch is open, so the travel stays inside those hours.
  select array_agg(e.id), array_agg((case when p_day_off and p_employee is not null then v_open
                                          when p_before + p_after > 0 and w.hours = '{(,)}'::int4multirange then v_open
                                          else w.hours end)
                                    - public.breaks_on(p_branch, p_date, e.id))
    into v_ids, v_free
  from employees e cross join lateral (select public.works_on(e.id, p_date) as hours) w
  where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
    and (p_employee is null or e.id = p_employee);
  v_has_staff := v_ids is not null;
  v_min := ((lower(v_open) + 29) / 30) * 30;
  while v_min + v_len <= upper(v_open) loop
    starts_at := (p_date::timestamp + make_interval(mins => v_min)) at time zone tz;
    if starts_at - make_interval(mins => p_before) > now()
       and (starts_at at time zone tz) = p_date::timestamp + make_interval(mins => v_min)
       and int4range(v_min, v_min + v_len) <@ v_open and not v_breaks && int4range(v_min, v_min + v_len) then
      select count(*) into v_staff from unnest(v_ids, v_free) p(id, free)
      where int4range(v_min - p_before, v_min + v_len + p_after) <@ p.free
        and not public.on_leave(p.id, p_date, v_min - p_before, v_min + v_len + p_after);
      -- A salon with nobody to book yet (only the owner) takes one booking at a time.
      if v_staff > 0 or (p_employee is null and not v_has_staff) then
        select count(distinct a.who) into v_busy from appointment_blocks a
        where a.branch_id = p_branch and a.status in ('booked', 'waiting', 'in_progress')
          and (p_employee is null or a.employee_id = p_employee)
          and (p_except is null or a.appointment_id <> p_except)
          and (p_group is null or a.group_id is distinct from p_group)
          and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                  old_book_slots.starts_at, v_len, p_before, p_after);
        slot := to_char(p_date::timestamp + make_interval(mins => v_min), 'HH24:MI');
        available := v_busy + greatest(coalesce(p_people, 1), 1) <= greatest(v_staff, 1);
        return next;
      end if;
    end if;
    v_min := v_min + 30;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.old_booking_times(p_branch uuid, p_date date, p_services uuid[], p_employee uuid, p_home boolean, p_options uuid[])
 RETURNS TABLE(slot text, starts_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b branches;
  v_len int;
  v_room boolean;
  v_rostered boolean;
  v_travel int := 0;
  v_notice int;
begin
  select * into b from branches where id = p_branch;
  if b.id is null or p_date is null or p_date < public.branch_today(b.id) or p_date > public.branch_today(b.id) + public.book_days(b.id) then
    return;
  end if;
  if p_home then
    if not public.home_on(b.id) then
      return;
    end if;
    v_travel := public.home_travel_min(b.id);
  end if;
  select l.minutes, l.needs_room into v_len, v_room
  from public.visit_length(b.business_id, p_services, coalesce(p_home, false), p_employee, p_options) l;
  if v_len is null then
    return;
  end if;
  if p_employee is not null and not exists (select 1 from employees e where e.id = p_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    return;
  end if;
  v_notice := public.book_notice(b.id);
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.old_book_slots(b.id, p_date, v_len, p_employee, null, false, v_travel, v_travel) s
    where s.available and s.starts_at >= now() + make_interval(mins => v_notice + v_travel)
      and (v_rostered or public.hours_known(b.id, p_date) or s.slot between '09:00' and '23:30')
      and (not (v_room and public.mode_uses_rooms(b.mode)) or public.free_room(b.id, s.starts_at, v_len) is not null)
    order by s.starts_at;
end;
$function$;

CREATE OR REPLACE FUNCTION public.old_available_slots(p_branch uuid, p_date date, p_duration integer, p_employee uuid DEFAULT NULL::uuid, p_day_off boolean DEFAULT false, p_travel integer DEFAULT 0)
 RETURNS TABLE(slot text, starts_at timestamp with time zone, available boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_travel, 0) not between 0 and 240 then
    raise exception 'invalid_travel' using errcode = '22023';
  end if;
  return query select * from public.old_book_slots(p_branch, p_date, p_duration, p_employee, null,
    p_day_off and p_employee is not null
    and exists (select 1 from rosters r where r.employee_id = p_employee)
    and not exists (select 1 from rosters r where r.employee_id = p_employee
                      and r.weekday = extract(dow from p_date)::int),
    coalesce(p_travel, 0), coalesce(p_travel, 0));
end;
$function$;

CREATE OR REPLACE FUNCTION public.old_move_slots(p_id uuid, p_date date, p_employee uuid DEFAULT NULL::uuid, p_bather uuid DEFAULT NULL::uuid)
 RETURNS TABLE(slot text, starts_at timestamp with time zone, available boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
begin
  select * into a from appointments where id = p_id;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.booking_mover(a, p_employee);
  if public.shares_visit(a) then
    return;
  end if;
  if a.bath_min is not null or p_bather is not null then
    return query select t.slot, t.starts_at, true from public.pet_times(a.branch_id, p_date, public.move_wants(a, p_employee, p_bather),
                                                                        array[a.id]) t;
    return;
  end if;
  return query select * from public.old_book_slots(a.branch_id, p_date, a.duration_min, p_employee, a.id, false,
                                              public.travel_before(a.id), public.travel_after(a.id));
end;
$function$;

CREATE OR REPLACE FUNCTION public.old_group_slots(p_branch uuid, p_date date, p_how text, p_lengths integer[], p_staff uuid[], p_group uuid DEFAULT NULL::uuid)
 RETURNS TABLE(slot text, starts_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ok timestamptz[];
begin
  if coalesce(cardinality(p_lengths), 0) = 0 then
    return;
  end if;
  if p_how = 'after' then
    return query select s.slot, s.starts_at
      from public.old_book_slots(p_branch, p_date, (select sum(x)::int from unnest(p_lengths) x), p_staff[1], null, false, 0, 0, 1, p_group) s
      where s.available;
    return;
  end if;
  v_ok := array(select s.starts_at from public.old_book_slots(p_branch, p_date, (select max(x) from unnest(p_lengths) x), null, null,
                                                          false, 0, 0, cardinality(p_lengths), p_group) s where s.available);
  for i in 1 .. cardinality(p_lengths) loop
    if p_staff[i] is not null then
      v_ok := array(select s.starts_at from public.old_book_slots(p_branch, p_date, p_lengths[i], p_staff[i], null, false, 0, 0, 1, p_group) s
                    where s.available and s.starts_at = any (v_ok));
    end if;
  end loop;
  return query select to_char(x at time zone public.branch_tz_on(p_branch, p_date), 'HH24:MI'), x from unnest(v_ok) x order by x;
end;
$function$;

CREATE OR REPLACE FUNCTION public.old_group_times(p_group uuid, p_date date)
 RETURNS TABLE(slot text, starts_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  g booking_groups;
  v_first timestamptz;
  v_lengths int[];
  v_staff uuid[];
begin
  select * into g from booking_groups where id = p_group;
  if g.id is null or p_date is null
     or exists (select 1 from appointments where group_id = g.id and status in ('waiting', 'in_progress', 'completed')) then
    return;
  end if;
  select min(a.scheduled_at), array_agg(a.duration_min order by a.scheduled_at, a.id), array_agg(a.employee_id order by a.scheduled_at, a.id)
    into v_first, v_lengths, v_staff from appointments a where a.group_id = g.id and a.status = 'booked';
  if v_first is null or (g.how = 'custom' and cardinality(v_lengths) > 1) then
    return;
  end if;
  if exists (select 1 from appointments a join home_visits h on h.appointment_id = a.id where a.group_id = g.id and a.status = 'booked') then
    return query select s.slot, s.starts_at from public.pet_home_slots(g.branch_id, p_date,
      (select (extract(epoch from max(a.scheduled_at + make_interval(mins => a.duration_min)) - v_first) / 60)::int
       from appointments a where a.group_id = g.id and a.status = 'booked'), v_staff[1],
      (select max(greatest(h.travel_before_min, h.travel_after_min)) from home_visits h join appointments a on a.id = h.appointment_id
       where a.group_id = g.id), g.id) s;
    return;
  end if;
  if exists (select 1 from appointments a where a.group_id = g.id and a.status = 'booked' and a.bath_min is not null) then
    return query select t.slot, t.starts_at from public.pet_times(g.branch_id, p_date,
      public.booked_wants(array(select a.id from appointments a where a.group_id = g.id and a.status = 'booked')),
      array(select a.id from appointments a where a.group_id = g.id)) t;
    return;
  end if;
  if g.how = 'after' then
    -- One block, from the first pet to the end of the last (a pet cancelled in the middle leaves its gap).
    select array[(extract(epoch from max(a.scheduled_at + make_interval(mins => a.duration_min)) - v_first) / 60)::int]
      into v_lengths from appointments a where a.group_id = g.id and a.status = 'booked';
  end if;
  return query select * from public.old_group_slots(g.branch_id, p_date, case when g.how = 'after' then 'after' else 'together' end,
                                                v_lengths, v_staff, g.id);
end;
$function$;

-- A busy fortnight: 220 bookings at odd minutes, some at home with travel, breaks, a holiday and a day of leave.
select pg_temp.as_admin();
select setseed(0.27);
with r as (insert into rooms (business_id, branch_id, name) values (pg_temp.s('b'), pg_temp.s('br'), 'Room 1') returning id) select pg_temp.put('room', (select id::text from r));
insert into appointments (business_id, branch_id, source, status, customer_name, employee_id, room_id, scheduled_at, duration_min, business_date)
select pg_temp.s('b'), pg_temp.s('br'), 'staff', (array['booked', 'booked', 'waiting', 'cancelled', 'in_progress'])[1 + floor(random() * 5)::int]::appointment_status, 'B' || n,
       (array[pg_temp.s('sami'), pg_temp.s('tariq'), null])[1 + floor(random() * 3)::int], case when random() < 0.2 then pg_temp.s('room') end,
       pg_temp.at(1 + n % 14, '00:00') + make_interval(mins => 480 + 5 * floor(random() * 150)::int), 10 + 5 * floor(random() * 20)::int, pg_temp.today() + 1 + n % 14
from generate_series(1, 220) n;
insert into home_visits (appointment_id, business_id, branch_id, travel_before_min, travel_after_min)
select id, business_id, branch_id, 30, 15 from appointments where branch_id = pg_temp.s('br') and room_id is null and right(customer_name, 1) = '7';
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date) select pg_temp.s('b'), pg_temp.s('br'), gen_random_uuid(), 'closed', 'Holiday', pg_temp.today() + 6, pg_temp.today() + 6;
insert into leave_types (business_id, name, pay) select pg_temp.s('b'), 'Test Leave', 'full' where not exists (select 1 from leave_types where business_id = pg_temp.s('b'));
insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, pay, status)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('sami'), (select id from leave_types where business_id = pg_temp.s('b') order by id limit 1), pg_temp.today() + 9, pg_temp.today() + 9, 'full', 'approved';
select is((select md5(string_agg(s::text, '|' order by d, l, e, t, n, s.starts_at)) from generate_series(0, 14) d, unnest(array[5, 20, 30, 45, 60, 90, 150]) l, unnest(array[pg_temp.s('sami'), pg_temp.s('tariq'), null]) e,
             unnest(array[0, 20]) t, generate_series(1, 2) n, book_slots(pg_temp.s('br'), pg_temp.today() + d, l, e, null, false, t, t, n) s),
          (select md5(string_agg(s::text, '|' order by d, l, e, t, n, s.starts_at)) from generate_series(0, 14) d, unnest(array[5, 20, 30, 45, 60, 90, 150]) l, unnest(array[pg_temp.s('sami'), pg_temp.s('tariq'), null]) e,
             unnest(array[0, 20]) t, generate_series(1, 2) n, old_book_slots(pg_temp.s('br'), pg_temp.today() + d, l, e, null, false, t, t, n) s), 'every free time of 15 days: the same');
select ok((select count(*) filter (where s.available) > 100 and count(*) filter (where not s.available) > 100 from generate_series(0, 14) d, book_slots(pg_temp.s('br'), pg_temp.today() + d, 30, pg_temp.s('sami')) s), 'with free and taken ones among them');
select is((select md5(string_agg(s::text, '|' order by d, v, e, s.starts_at)) from generate_series(0, 14) d, unnest(array['col', 'cut', 'mid', 'wax']) v, unnest(array[pg_temp.s('sami'), null]) e, booking_times(pg_temp.s('br'), pg_temp.today() + d, array[pg_temp.s(v)], e, false, '{}') s),
          (select md5(string_agg(s::text, '|' order by d, v, e, s.starts_at)) from generate_series(0, 14) d, unnest(array['col', 'cut', 'mid', 'wax']) v, unnest(array[pg_temp.s('sami'), null]) e, old_booking_times(pg_temp.s('br'), pg_temp.today() + d, array[pg_temp.s(v)], e, false, '{}') s), 'the booking page: the same');
select ok((select count(*) > 100 from generate_series(0, 14) d, booking_times(pg_temp.s('br'), pg_temp.today() + d, array[pg_temp.s('cut')], null, false, '{}') s), 'with many times in it');
select set_config('role', 'postgres', true), set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000001660b2","role":"authenticated"}', true);
select is((select md5(string_agg(s::text, '|' order by d, s.starts_at)) from generate_series(1, 14) d, available_slots(pg_temp.s('br'), pg_temp.today() + d, 45, pg_temp.s('sami')) s),
          (select md5(string_agg(s::text, '|' order by d, s.starts_at)) from generate_series(1, 14) d, old_available_slots(pg_temp.s('br'), pg_temp.today() + d, 45, pg_temp.s('sami')) s), 'the team''s times: the same');
select is((select md5(string_agg(s::text, '|' order by a.id, s.starts_at)) from (select id from appointments where branch_id = pg_temp.s('br') and status = 'booked' order by id limit 25) a, move_slots(a.id, pg_temp.today() + 5, pg_temp.s('tariq'), null) s),
          (select md5(string_agg(s::text, '|' order by a.id, s.starts_at)) from (select id from appointments where branch_id = pg_temp.s('br') and status = 'booked' order by id limit 25) a, old_move_slots(a.id, pg_temp.today() + 5, pg_temp.s('tariq'), null) s), 'moving a booking: the same');
select is((select count(*)::int from appointments where free_min is not null or series_id is not null) + (select count(*)::int from booking_groups where guests is not null), 0, 'and no row has anything new in it');

select * from finish();
rollback;
