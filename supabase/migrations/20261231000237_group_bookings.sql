-- Release 7 A-2, part 2 of 3: Group Bookings (the owner's plan, 27 Dec 2026). Advanced and Team. Pet groups stay as they are.
--   Up to 6 guests booked by the team, up to 4 on the booking page: each with a first name, services and a person, at the same
--   time or one after the other. Each guest has a booking of their own in one group. The first guest's booking carries the
--   customer (the person who books); the others only their first name, so nobody else becomes a customer.
--   Moving and cancelling: one guest or all. At checkout: one bill, or a bill for each guest.
-- No row is changed. On the booking page groups are off until the owner turns them on in Booking Rules.

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
create or replace function pg_temp.patch(p_fn text, variadic p_edits text[]) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int;
begin
  for i in 1 .. array_length(p_edits, 1) by 2 loop
    v_times := (length(v_def) - length(replace(v_def, p_edits[i], ''))) / length(p_edits[i]);
    if v_times <> 1 then
      raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_edits[i], 80);
    end if;
    v_def := replace(v_def, p_edits[i], p_edits[i + 1]);
  end loop;
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

alter table public.booking_groups add column guests int check (guests between 2 and 6);   -- empty: several pets of one customer
grant select (guests) on public.booking_groups to authenticated;
insert into public.advanced_features (feature, sort) values ('group_bookings', 18);
create trigger booking_groups_feature before insert on public.booking_groups for each row
  when (new.guests is not null) execute function public.gate_feature('group_bookings');
alter table public.booking_rules add column groups_on boolean not null default false;   -- Group Bookings on the booking page
select pg_temp.patch('public.book_rules_json(uuid)',
  $o$'approve_first', r.approve_first,$o$,
  $n$'approve_first', r.approve_first, 'groups', r.groups_on and public.plan_has(r.business_id, 'group_bookings'),$n$);
select pg_temp.patch('public.save_booking_rules(uuid,jsonb)',
  $o$  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on)$o$,
  $n$  if coalesce((p ->> 'groups_on')::boolean, false) and o.groups_on is not true
     and public.plan_locks_apply() and not public.plan_has(m.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on)$n$,
  $o$          coalesce((p ->> 'waitlist_on')::boolean, false))$o$,
  -- An app opened before this update does not send it: it stays as it is.
  $n$          coalesce((p ->> 'waitlist_on')::boolean, false), coalesce((p ->> 'groups_on')::boolean, o.groups_on, false))$n$,
  $o$waitlist_on = excluded.waitlist_on, updated_at$o$, $n$waitlist_on = excluded.waitlist_on, groups_on = excluded.groups_on, updated_at$n$);

-- ── 1. Which times fit everyone ─────────────────────────────────────────────────────────────────────────────────────
-- What each guest needs: when they start after the first one, how long, with whom, the free time inside, a room.
create function public.guest_wants(p_branch uuid, p_how text, p_guests jsonb, p_online boolean, p_most int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  x jsonb;
  l record;
  f record;
  v_services uuid[];
  v_options uuid[];
  v_employee uuid;
  v_off int := 0;
  v_out jsonb := '[]';
begin
  select * into b from branches where id = p_branch;
  if b.id is null or b.mode::text = 'pets' or p_how is null or p_how not in ('together', 'after')
     or jsonb_typeof(p_guests) is distinct from 'array' or jsonb_array_length(p_guests) not between 2 and p_most then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p_guests) loop
    v_services := public.json_ids(x -> 'service_ids');
    v_options := public.json_ids(x -> 'option_ids');
    v_employee := nullif(x ->> 'employee_id', '')::uuid;
    if cardinality(v_services) = 0 then
      raise exception 'services_required' using errcode = '22023';
    end if;
    if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active
                                                and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    select * into l from public.visit_length(b.business_id, v_services, false, v_employee, v_options);
    if l.minutes is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    perform public.check_options(b.business_id, v_services, v_options, p_online);
    select * into f from public.visit_free(b.business_id, v_services, v_employee, false, v_options);
    -- "min": the free time kept on the booking. "use": counted when looking for a time (not when customers may not use it).
    v_out := v_out || jsonb_build_object('off', v_off, 'len', l.minutes, 'employee', v_employee, 'from', f.free_from, 'min', f.free_min,
      'use', case when not p_online or f.online then f.free_min end, 'room', l.needs_room and public.mode_uses_rooms(b.mode));
    if p_how = 'after' then
      v_off := v_off + l.minutes;
    end if;
  end loop;
  if p_how = 'together' and (select count(*) <> count(distinct y ->> 'employee') from jsonb_array_elements(v_out) y where y ->> 'employee' is not null) then
    raise exception 'guest_same_person' using errcode = '22023';
  end if;
  return v_out;
end;
$$;

-- A room for each guest who needs one, from start to end: the one they had if it is free, else the first free one. Null when
-- there are not enough; the list has an empty place for a guest without a room.
create function public.guest_rooms(p_branch uuid, p_at timestamptz, p_wants jsonb, p_group uuid default null) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_span tstzrange;
  v_room uuid;
  v_out uuid[] := '{}';
  v_rooms uuid[] := '{}';
  v_spans tstzrange[] := '{}';
begin
  for x in select * from jsonb_array_elements(p_wants) loop
    v_room := null;
    if (x ->> 'room')::boolean then
      v_span := tstzrange(p_at + make_interval(mins => (x ->> 'off')::int), p_at + make_interval(mins => (x ->> 'off')::int + (x ->> 'len')::int));
      select r.id into v_room from rooms r
      where r.branch_id = p_branch and r.active
        and not exists (select 1 from unnest(v_rooms, v_spans) u (id, span) where u.id = r.id and u.span && v_span)
        and not exists (select 1 from appointments a where a.room_id = r.id and a.status in ('booked', 'waiting', 'in_progress')
                          and (p_group is null or a.group_id is distinct from p_group)
                          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min)) && v_span)
      order by r.id is not distinct from nullif(x ->> 'room_id', '')::uuid desc, r.name, r.id limit 1;
      if v_room is null then
        return null;
      end if;
      v_rooms := v_rooms || v_room;
      v_spans := v_spans || v_span;
    end if;
    v_out := array_append(v_out, v_room);
  end loop;
  return v_out;
end;
$$;

-- Start times at which every guest's own time is free. Each guest is asked of book_slots(), the one function that knows free
-- times. For a guest without a person, the others of the group who are there at the same time count as people already taken.
create function public.guest_times(p_branch uuid, p_date date, p_wants jsonb, p_group uuid default null, p_online boolean default false)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_ok timestamptz[];
  v_mine timestamptz[];
  v_people int;
begin
  for x in select * from jsonb_array_elements(p_wants) y order by (y ->> 'off')::int loop
    select count(*) into v_people from jsonb_array_elements(p_wants) y
    where int4range((y ->> 'off')::int, (y ->> 'off')::int + (y ->> 'len')::int)
          && int4range((x ->> 'off')::int, (x ->> 'off')::int + (x ->> 'len')::int);
    v_mine := array(
      select s.starts_at - make_interval(mins => (x ->> 'off')::int)
      from public.book_slots(p_branch, p_date, (x ->> 'len')::int, (x ->> 'employee')::uuid, null, false, 0, 0,
                             case when x ->> 'employee' is null then v_people else 1 end, p_group,
                             (x ->> 'from')::int, (x ->> 'use')::int, p_online, (x ->> 'off')::int % 30) s
      where s.available);
    v_ok := case when v_ok is null then v_mine else array(select t from unnest(v_ok) t where t = any (v_mine)) end;
    if cardinality(v_ok) = 0 then
      return;
    end if;
  end loop;
  return query
    select to_char(t at time zone public.branch_tz_on(p_branch, p_date), 'HH24:MI'), t from unnest(v_ok) t
    where not exists (select 1 from jsonb_array_elements(p_wants) y where (y ->> 'room')::boolean)
       or public.guest_rooms(p_branch, t, p_wants, p_group) is not null
    order by t;
end;
$$;

-- The same for a group already booked: every guest keeps their own person, length and place in the row.
create function public.booked_guests(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', a.id, 'off', (extract(epoch from a.scheduled_at - f.first_at) / 60)::int, 'len', a.duration_min,
           'employee', a.employee_id, 'from', a.free_from_min, 'min', a.free_min,
           'use', case when a.free_min is not null and (auth.uid() is not null or public.free_online(a.id)) then a.free_min end, 'room_id', a.room_id,
           'room', public.mode_uses_rooms(b.mode) and (a.room_id is not null or exists (
             select 1 from appointment_services x join services s on s.id = x.service_id where x.appointment_id = a.id and s.requires_room)))
           order by a.scheduled_at, a.id)
  from appointments a join branches b on b.id = a.branch_id,
       (select min(scheduled_at) as first_at from appointments where group_id = p_group and status = 'booked') f
  where a.group_id = p_group and a.status = 'booked'
$$;
select pg_temp.patch('public.group_times(uuid,date)',
  $o$  select min(a.scheduled_at), array_agg(a.duration_min order by$o$,
  $n$  if g.guests is not null then
    if public.booked_guests(g.id) is not null then
      return query select * from public.guest_times(g.branch_id, p_date, public.booked_guests(g.id), g.id, auth.uid() is null);
    end if;
    return;
  end if;
  select min(a.scheduled_at), array_agg(a.duration_min order by$n$);
select pg_temp.patch('public.shift_group(uuid,timestamp with time zone)',
  $o$  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$o$,
  $n$  if g.guests is not null then
    v_wants := public.booked_guests(g.id);
    v_fits := to_jsonb(public.guest_rooms(g.branch_id, p_at, v_wants, g.id));
    update appointments a set scheduled_at = a.scheduled_at + (p_at - v_first), room_id = r.room,
      business_date = public.business_day(a.branch_id, a.scheduled_at + (p_at - v_first)), updated_at = now()
    from (select (x ->> 'id')::uuid as id, (v_fits ->> (o - 1)::int)::uuid as room
          from jsonb_array_elements(v_wants) with ordinality t (x, o)) r
    where a.id = r.id;
    return v_first;
  end if;
  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$n$);
select pg_temp.patch('public.move_group(uuid,timestamp with time zone)',
  $o$    'Moved all pets of '$o$,
  $n$    case when (select guests from booking_groups where id = p_group) is null then 'Moved all pets of ' else 'Moved all guests of ' end$n$);

-- ── 2. The team books a group ───────────────────────────────────────────────────────────────────────────────────────
create function public.guest_booking_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can((p ->> 'branch_id')::uuid, 'book');
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select * from public.guest_times((p ->> 'branch_id')::uuid, (p ->> 'date')::date,
    public.guest_wants((p ->> 'branch_id')::uuid, p ->> 'how', p -> 'guests', false, 6));
end;
$$;

-- A guest's booking has a first name and no customer; the group knows who booked.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$    v_name := v_customer.name;$o$,
  $n$    v_name := coalesce(case when v_group is not null then nullif(btrim(p ->> 'guest_name'), '') end, v_customer.name);$n$,
  $o$                                           and g.customer_id = v_customer.id) then$o$,
  $n$                                           and (g.customer_id = v_customer.id
                                                or (g.guests is not null and v_customer.id is null
                                                    and (select count(*) from appointments x where x.group_id = g.id) < g.guests))) then$n$);

create function public.save_guest_group(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  b branches;
  v_customer uuid;
  v_how text := p ->> 'how';
  v_at timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_wants jsonb;
  v_rooms uuid[];
  v_group uuid;
  v_ids uuid[] := '{}';
  x jsonb;
  i int := 0;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from branches where id = v_branch;
  if public.plan_locks_apply() and not public.plan_has(b.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  v_customer := public.customer_now(b.business_id, nullif(p ->> 'customer_id', '')::uuid);
  if v_customer is null then
    raise exception 'customer_required' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(v_branch, v_how, p -> 'guests', false, 6);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = v_branch for update;
  if v_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.guest_times(v_branch, public.business_day(v_branch, v_at), v_wants) s where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  v_rooms := public.guest_rooms(v_branch, v_at, v_wants);
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, v_branch, v_customer, v_how, jsonb_array_length(v_wants)) returning id into v_group;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    i := i + 1;
    v_ids := v_ids || public.create_appointment(jsonb_strip_nulls(jsonb_build_object(
      'branch_id', v_branch, 'kind', 'booking', 'source', p ->> 'source', 'group_id', v_group,
      'customer_id', case when i = 1 then v_customer end, 'guest_name', btrim(x ->> 'name'),
      'service_ids', x -> 'service_ids', 'option_ids', x -> 'option_ids', 'employee_id', x ->> 'employee_id', 'room_id', v_rooms[i],
      'scheduled_at', v_at + make_interval(mins => (v_wants #>> array[(i - 1)::text, 'off'])::int),
      -- One note and one deposit for the group, on its first booking.
      'notes', case when i = 1 then p ->> 'notes' end, 'deposit_minor', case when i = 1 then p -> 'deposit_minor' end,
      'deposit_method', case when i = 1 then p ->> 'deposit_method' end)));
  end loop;
  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));
end;
$$;

-- The guests of a booking, for the page of the person who booked and for the team.
create function public.guests_json(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.customer_name, 'status', x.status, 'scheduled_at', x.scheduled_at,
           'duration_min', x.duration_min, 'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = x.employee_id),
           'services', coalesce((select jsonb_agg(jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor) || public.booked_options_json(l)
                                                  order by l.name_snapshot) from appointment_services l where l.appointment_id = x.id), '[]'))
         order by x.scheduled_at, x.customer_id is null, x.customer_name, x.id), '[]')
  from appointments x where x.group_id = p_group
$$;
create function public.guest_group(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  m members;
begin
  select * into g from booking_groups where id = p_group and guests is not null;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(g.branch_id, 'viewQueue');
  if public.role_level(m.role, 'viewQueue') <> 'yes'
     and not exists (select 1 from appointments a join employees e on e.id = a.employee_id where a.group_id = g.id and e.member_id = m.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object('customer_id', g.customer_id, 'customer_name', (select name from customers where id = g.customer_id),
    'how', g.how, 'guests', public.guests_json(g.id));
end;
$$;

-- ── 3. On the booking page ──────────────────────────────────────────────────────────────────────────────────────────
create function public.public_guest_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_date date := nullif(p ->> 'date', '')::date;
  v_rostered boolean;
begin
  if b.id is null or v_date is null or v_date < public.branch_today(b.id) or v_date > public.branch_today(b.id) + public.book_days(b.id)
     or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    return;
  end if;
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.guest_times(b.id, v_date, public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4), null, true) s
    where s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))
      and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;
create function public.public_book_guests(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_at timestamptz := nullif(p ->> 'starts_at', '')::timestamptz;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text;
  v_right text;
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_wants jsonb;
  w jsonb;
  v_rooms uuid[];
  c customers;
  g booking_groups;
  x jsonb;
  v_start timestamptz;
  v_id uuid;
  i int := 0;
begin
  if b.id is null or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  v_phone := public.phone_or_null(btrim(coalesce(p ->> 'phone', '')), (select country_code from businesses where id = b.business_id));
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_right := right(regexp_replace(v_phone, '\D', '', 'g'), 9);
  if char_length(coalesce(v_notes, '')) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if v_at is null or not exists (select 1 from public.public_guest_times(p || jsonb_build_object('date', public.business_day(b.id, v_at))) s
                                 where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  -- Against floods, as today: 3 upcoming online bookings per phone number (a group is one), 30 guests an hour per branch.
  if (select count(distinct coalesce(a.group_id, a.id)) from appointments a left join booking_groups y on y.id = a.group_id
      join customers cu on cu.id = coalesce(a.customer_id, y.customer_id)
      where a.business_id = b.business_id and a.source = 'app' and a.status = 'booked' and a.scheduled_at > now()
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = v_right) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from appointments a where a.branch_id = b.id and a.source = 'app'
      and a.created_at > now() - interval '1 hour') + jsonb_array_length(v_wants) > 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  v_rooms := public.guest_rooms(b.id, v_at, v_wants);

  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = v_right
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language) returning * into c;
  elsif v_language is not null and c.language is distinct from v_language then
    update customers set language = v_language where id = c.id;
  end if;
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, b.id, c.id, p ->> 'how', jsonb_array_length(v_wants)) returning * into g;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    w := v_wants -> i;
    i := i + 1;
    v_start := v_at + make_interval(mins => (w ->> 'off')::int);
    insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min,
                              employee_id, room_id, notes, language, group_id, free_from_min, free_min)
    values (b.business_id, b.id, case when i = 1 then c.id end, btrim(x ->> 'name'), 'app', 'booked', v_start, public.business_day(b.id, v_start),
            (w ->> 'len')::int, (w ->> 'employee')::uuid, v_rooms[i], case when i = 1 then v_notes end, v_language, g.id,
            case when w ->> 'min' is not null then (w ->> 'from')::int end, (w ->> 'min')::int)
    returning id into v_id;
    insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
    select v_id, s.id, s.name, (w ->> 'employee')::uuid, q.minutes, q.price_minor
    from services s cross join lateral public.service_quote(s.id, (w ->> 'employee')::uuid, false) q where s.id = any (public.json_ids(x -> 'service_ids'));
    perform public.add_booking_options(v_id, public.json_ids(x -> 'option_ids'));
    perform public.write_audit(b.business_id, b.id, null, 'create', 'appointment', v_id, 'Booked online: ' || btrim(x ->> 'name') || ' (group of ' || c.name || ')');
  end loop;
  return jsonb_build_object('token', g.token, 'scheduled_at', v_at, 'group', true);
end;
$$;

-- The group's own page: every guest, for the person who booked.
select pg_temp.patch('public.public_group(text)',
  $o$    || jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'),
         'can_change', g.how <> 'custom' and$o$,
  $n$    || case when g.guests is null then jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'))
            else jsonb_build_object('guests', public.guests_json(g.id), 'customer_name', (select name from customers where id = g.customer_id),
                                    'balances', public.public_balances(g.customer_id, g.branch_id)) end
    || jsonb_build_object(
         'can_change', (g.how <> 'custom' or g.guests is not null) and$n$);
select pg_temp.patch('public.public_group_move(text,timestamp with time zone)',
  $o$    'All pets moved online by ' || coalesce(a.customer_name, 'the customer')$o$,
  $n$    case when g.guests is null then 'All pets moved online by ' || coalesce(a.customer_name, 'the customer')
         else 'All guests moved online by ' || coalesce((select name from customers where id = g.customer_id), 'the customer') end$n$);
-- One guest of the group, changed by the person who booked: the same rules as Change Time of a booking.
create function public.guest_token(p_token text, p_booking uuid) returns text
language sql stable security definer set search_path = public as $$
  select a.booking_token from booking_groups g join appointments a on a.group_id = g.id
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and g.token = p_token and g.guests is not null and a.id = p_booking and a.status = 'booked'
$$;
create function public.public_guest_move_times(p_token text, p_booking uuid, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query select * from public.public_booking_move_slots(public.guest_token(p_token, p_booking), p_date);
end;
$$;
create function public.public_guest_move(p_token text, p_booking uuid, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return public.public_booking_move(public.guest_token(p_token, p_booking), p_at);
end;
$$;

-- ── 4. Alerts and messages: one for the group, to and about the person who booked ───────────────────────────────────
create function public.group_booker(p_group uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select customer_id from booking_groups where id = p_group and guests is not null
$$;
-- "Sara +3": who booked and how many come along. Null when it is not such a group.
create function public.group_label(p_group uuid) returns text
language sql stable security definer set search_path = public as $$
  select c.name || ' +' || (g.guests - 1) from booking_groups g join customers c on c.id = g.customer_id where g.id = p_group and g.guests is not null
$$;
select pg_temp.patch('public.on_booking_created()',
  $o$  if new.status = 'booked' then
    if new.approval = 'waiting' then$o$,
  $n$  if new.group_id is not null and new.source = 'app' and public.group_booker(new.group_id) is not null then
    -- One alert for the group, whoever the guests are.
    v_who := public.group_label(new.group_id);
    v_data := v_data || jsonb_build_object('customer', v_who);
  end if;
  if new.status = 'booked' then
    if new.approval = 'waiting' then$n$);
-- A request nobody answered in time ends for the whole group: the alert says so too, not one guest's name.
select pg_temp.patch('public.on_appointment_changed()',
  $o$      if new.approval = 'timed_out' then
$o$, $n$      if new.approval = 'timed_out' then
        v_who := coalesce(public.group_label(new.group_id), v_who);
        v_data := v_data || jsonb_build_object('customer', v_who);
$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$  select * into c from customers where id = a.customer_id;$o$,
  $n$  select * into c from customers where id = coalesce(public.group_booker(a.group_id), a.customer_id);$n$,
  $o$    'pets', public.booking_pets(a),$o$,
  $n$    'pets', public.booking_pets(a),
    'guests', case when public.group_booker(a.group_id) is not null then public.guests_json(a.group_id) end,$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);
select pg_temp.patch('public.hours_bookings(uuid)',
  $o$coalesce(c.name, a.customer_name), e.full_name,$o$,
  $n$case when public.group_booker(a.group_id) is not null then coalesce(a.customer_name, c.name) else coalesce(c.name, a.customer_name) end, e.full_name,$n$,
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);

-- Whose no-show it is. The booker who did not come counts, once, also when guests did not come either. A guest who did not
-- come is nobody's no-show while the booker still comes; when the booker cancelled only their own place, it is the booker's.
create function public.no_show_customer(a public.appointments) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(a.customer_id, (select g.customer_id from booking_groups g where g.id = a.group_id and g.guests is not null
    and not exists (select 1 from appointments x where x.group_id = g.id and x.customer_id is not null and x.status <> 'cancelled')))
$$;
select pg_temp.patch('public.group_has_no_show(appointments)',
  $o$x.status = 'no_show')$o$, $n$x.status = 'no_show' and public.no_show_customer(x) is not null)$n$);
select pg_temp.patch('public.mark_no_show(uuid,boolean,uuid,text)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);
select pg_temp.patch('public.undo_no_show(uuid)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);

-- ── 5. Checkout ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- One bill for the group is the bill of the person who booked, whichever guest's booking leads it. A guest's own bill has the
-- guest's name and no customer.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$      raise exception 'invalid_group' using errcode = '22023';
    end if;$o$,
  $n$      raise exception 'invalid_group' using errcode = '22023';
    end if;
    a.customer_id := coalesce(public.group_booker(a.group_id), a.customer_id);   -- Release 7$n$);

-- ── 6. Records ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- A deleted customer's guests lose their names too.
create function public.forget_guests(p_customer uuid, p_name text, p_sales boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_sales then
    update sales s set customer_name = p_name from appointments a join booking_groups g on g.id = a.group_id
    where s.appointment_id = a.id and s.customer_id is null and g.customer_id = p_customer and g.guests is not null;
  end if;
  update appointments a set customer_name = p_name, notes = case when p_sales then null else a.notes end
  from booking_groups g where g.id = a.group_id and g.customer_id = p_customer and g.guests is not null and a.customer_id is null;
end;
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  perform public.forget_guests(c.id, 'Deleted customer', false);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_guests(c.id, v_new, true);$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
  $o$      -- Release 7: the waitlist, and the add-ons of their bookings.$o$,
  $n$      -- Release 7: the guests they booked for.
      'booked_guests', (select coalesce(jsonb_agg(jsonb_build_object('group_id', a.group_id, 'name', a.customer_name, 'scheduled_at', a.scheduled_at,
                                                                     'status', a.status) order by a.scheduled_at, a.customer_id is null, a.customer_name, a.id), '[]'::jsonb)
                        from appointments a join booking_groups g on g.id = a.group_id where g.customer_id = p_id and g.guests is not null),
      -- Release 7: the waitlist, and the add-ons of their bookings.$n$);
select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'free_time' end
$o$, $n$then 'free_time' end,
    case when exists (select 1 from booking_groups where business_id = p_business and guests is not null) then 'group_bookings' end
$n$);

revoke execute on function public.guest_wants(uuid, text, jsonb, boolean, int), public.guest_rooms(uuid, timestamptz, jsonb, uuid),
  public.guest_times(uuid, date, jsonb, uuid, boolean), public.booked_guests(uuid), public.guests_json(uuid), public.guest_token(text, uuid),
  public.group_booker(uuid), public.group_label(uuid), public.no_show_customer(public.appointments), public.forget_guests(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid),
  public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) from public, anon;
grant execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid) to authenticated;
grant execute on function public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) to anon, authenticated;
