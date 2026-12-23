-- Release 4, Home Service, part 3 of 4: booking a visit at home.
-- * Travel before and after a home visit is busy time. Between two home visits it is counted once. It must fit in the
--   stylist's working hours.
-- * The travel fee is worked out from the customer's pin when the visit is booked, and again only if the address changes.
-- * On the booking page: At Salon or At Home, the address, then the fee, then the time.
-- * On My Way, Arrived and Done; a stylist's visits of the day in order.
-- A booking at the salon goes through the same lines as before, with no travel time.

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
  execute v_def;
end;
$patch$;

-- ── Travel time is busy time ────────────────────────────────────────────────────────────────────────────────────────
create function public.is_home_visit(p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from home_visits where appointment_id = p_appointment)
$$;
create function public.travel_before(p_appointment uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select travel_before_min from home_visits where appointment_id = p_appointment), 0)
$$;
create function public.travel_after(p_appointment uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select travel_after_min from home_visits where appointment_id = p_appointment), 0)
$$;
-- Two visits of one person that can't both happen. Between them they need the longer of the travel after the first and
-- the travel before the second: once between two homes, and nothing between two visits at the salon (as before).
create function public.visits_clash(p_at timestamptz, p_min int, p_before int, p_after int,
                                    p_at2 timestamptz, p_min2 int, p_before2 int, p_after2 int) returns boolean
language sql stable set search_path = public as $$
  select tstzrange(p_at, p_at + make_interval(mins => p_min + greatest(p_after, p_before2)))
         && tstzrange(p_at2, p_at2 + make_interval(mins => p_min2 + greatest(p_after2, p_before)))
$$;
-- A home visit whose travel falls outside the stylist's hours, a break or the salon's own hours when the stylist has no
-- roster. A visit booked anyway outside the stylist's hours is not stopped here.
create function public.travel_fits(p_employee uuid, p_branch uuid, p_at timestamptz, p_minutes int, p_before int, p_after int)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_day date := public.business_day(p_branch, p_at);
  v_min int := public.day_minute(p_branch, p_at);
  v_free int4multirange := public.works_on(p_employee, v_day);
begin
  if v_free = '{(,)}'::int4multirange then
    v_free := public.open_hours(p_branch, v_day);
  end if;
  v_free := v_free - public.breaks_on(p_branch, v_day, p_employee);
  return not int4range(v_min, v_min + p_minutes) <@ v_free
      or int4range(v_min - p_before, v_min + p_minutes + p_after) <@ v_free;
end;
$$;

-- The free times, now with travel minutes before and after (0 at the salon).
drop function public.book_slots(uuid, date, int, uuid, uuid, boolean);
create function public.book_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                  p_except uuid default null, p_day_off boolean default false,
                                  p_before int default 0, p_after int default 0)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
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
        select count(*) into v_busy from appointments a left join home_visits h on h.appointment_id = a.id
        where a.branch_id = p_branch and a.status in ('booked', 'waiting', 'in_progress')
          and (p_employee is null or a.employee_id = p_employee)
          and (p_except is null or a.id <> p_except)
          and public.visits_clash(a.scheduled_at, a.duration_min, coalesce(h.travel_before_min, 0),
                                  coalesce(h.travel_after_min, 0), starts_at, v_len, p_before, p_after);
        slot := to_char(p_date::timestamp + make_interval(mins => v_min), 'HH24:MI');
        available := v_busy < greatest(v_staff, 1);
        return next;
      end if;
    end if;
    v_min := v_min + 30;
  end loop;
end;
$$;

-- For the salon's own booking screen: p_travel is the minutes there and back again, 0 at the salon.
drop function public.available_slots(uuid, date, int, uuid, boolean);
create function public.available_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                       p_day_off boolean default false, p_travel int default 0)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_travel, 0) not between 0 and 240 then
    raise exception 'invalid_travel' using errcode = '22023';
  end if;
  return query select * from public.book_slots(p_branch, p_date, p_duration, p_employee, null,
    p_day_off and p_employee is not null
    and exists (select 1 from rosters r where r.employee_id = p_employee)
    and not exists (select 1 from rosters r where r.employee_id = p_employee
                      and r.weekday = extract(dow from p_date)::int),
    coalesce(p_travel, 0), coalesce(p_travel, 0));
end;
$$;

-- The calendar's busy times, with the travel around home visits (never whose home).
drop function public.busy_times(uuid, date);
create function public.busy_times(p_branch uuid, p_date date default null)
returns table (appointment_id uuid, employee_id uuid, scheduled_at timestamptz, duration_min int,
               status public.appointment_status, travel_before_min int, travel_after_min int)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
  v_date date := coalesce(p_date, public.branch_today(p_branch));
begin
  return query
    select a.id, a.employee_id, a.scheduled_at, a.duration_min, a.status, coalesce(h.travel_before_min, 0),
           coalesce(h.travel_after_min, 0)
    from appointments a left join home_visits h on h.appointment_id = a.id
    where a.branch_id = p_branch and a.business_date = v_date
      and a.status in ('booked', 'waiting', 'in_progress', 'completed')
    order by a.scheduled_at;
end;
$$;

-- How long a booking takes and whether it needs a room; nothing when a service can't be booked there. All services of
-- one booking are at the same place. A visit at home needs no room.
drop function public.booking_length(uuid, uuid[]);
create function public.booking_length(p_business uuid, p_services uuid[], p_home boolean default false)
returns table (minutes int, needs_room boolean)
language sql stable security definer set search_path = public as $$
  select case when sum(x.len) > 0 then sum(x.len)::int else 30 end, bool_or(x.room)
  from (select coalesce(case when p_home then s.home_duration_min end, s.duration_min, 0) + s.buffer_min as len,
               s.requires_room and not p_home as room
        from services s
        where s.id = any (p_services) and s.business_id = p_business and s.status = 'active'
          and s.place in ('both', case when p_home then 'home' else 'salon' end)) x
  having count(*) = cardinality(p_services) and cardinality(p_services) > 0
$$;

-- ── The address and the fee of a visit ──────────────────────────────────────────────────────────────────────────────
-- Writes where a visit is and what the travel costs: when it is booked, or when its address changes. p_home:
--   address_id, or address {country_code, lines, note, label, lat, lng, save}; fee_minor (typed by the front desk);
--   travel_min.
-- Online (p_member null) the pin must be inside an area and the order reach its minimum. The front desk can type a fee
-- for any address; a stylist can't.
create function public.set_home_visit(p_appointment uuid, p_home jsonb, p_member uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  b branches;
  v_old home_visits;
  v_saved customer_addresses;
  ar record;
  v_customer uuid;
  v_address jsonb;
  v_country text;
  v_lines jsonb;
  v_note text;
  v_label text;
  v_lat numeric;
  v_lng numeric;
  v_order bigint;
  v_fee bigint := nullif(p_home ->> 'fee_minor', '')::bigint;
  v_by_hand boolean := false;
  v_travel int;
begin
  select * into a from appointments where id = p_appointment;
  select * into b from branches where id = a.branch_id;
  select * into v_old from home_visits where appointment_id = a.id;
  v_customer := public.customer_now(a.business_id, a.customer_id);
  if nullif(p_home ->> 'address_id', '') is not null then
    select * into v_saved from customer_addresses
    where id = (p_home ->> 'address_id')::uuid and customer_id = v_customer and removed_at is null;
    if v_saved.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_country := v_saved.country_code;
    v_lines := v_saved.lines;
    v_note := v_saved.note;
    v_label := v_saved.label;
    v_lat := v_saved.lat;
    v_lng := v_saved.lng;
  else
    v_address := p_home -> 'address';
    v_lines := public.clean_address(v_address -> 'lines');
    v_country := upper(coalesce(nullif(v_address ->> 'country_code', ''),
                                (select country_code from businesses where id = a.business_id)));
    v_note := nullif(btrim(v_address ->> 'note'), '');
    v_label := coalesce(nullif(btrim(v_address ->> 'label'), ''), 'home');
    v_lat := nullif(v_address ->> 'lat', '')::numeric;
    v_lng := nullif(v_address ->> 'lng', '')::numeric;
    if coalesce(v_country, '') !~ '^[A-Z]{2}$' or length(v_label) > 30 or length(coalesce(v_note, '')) > 300 then
      raise exception 'invalid_address' using errcode = '22023';
    end if;
    if not public.pin_ok(v_lat, v_lng) then
      raise exception 'invalid_pin' using errcode = '22023';
    end if;
  end if;

  select * into ar from public.area_for(a.branch_id, v_lat, v_lng);
  select coalesce(sum(price_minor), 0) into v_order from appointment_services where appointment_id = a.id;
  if p_member is null then
    if v_lat is null then
      raise exception 'pin_required' using errcode = '22023';
    end if;
    if ar.area_id is null then
      raise exception 'outside_area' using errcode = '22023';
    end if;
    -- The page showed another fee (the owner changed it meanwhile): the customer sees the new one first.
    if v_fee is not null and v_fee <> ar.fee_minor then
      raise exception 'fee_changed' using errcode = '22023';
    end if;
    v_fee := null;
  elsif v_fee is not null then
    if p_role = 'staff' then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if v_fee < 0 then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_by_hand := v_fee is distinct from ar.fee_minor;
  elsif ar.area_id is null then
    raise exception 'fee_required' using errcode = '22023';
  end if;
  if v_fee is null then
    if v_order < ar.min_order_minor then
      raise exception 'min_order: %', ar.min_order_minor using errcode = '22023';
    end if;
    v_fee := ar.fee_minor;
  end if;
  v_travel := coalesce(case when p_member is not null then nullif(p_home ->> 'travel_min', '')::int end,
                       v_old.travel_before_min, public.home_travel_min(a.branch_id));
  if v_travel not between 0 and 240 then
    raise exception 'invalid_travel' using errcode = '22023';
  end if;

  -- A new address is kept for next time, unless it is there already or the person booking chose not to.
  if v_saved.id is null and v_customer is not null and coalesce((v_address ->> 'save')::boolean, true)
     and public.plan_has(a.business_id, 'home_service') then
    select * into v_saved from customer_addresses
    where customer_id = v_customer and removed_at is null and lines = v_lines and lat is not distinct from v_lat
      and lng is not distinct from v_lng limit 1;
    if v_saved.id is null
       and (select count(*) from customer_addresses where customer_id = v_customer and removed_at is null) < 20 then
      insert into customer_addresses (business_id, customer_id, label, country_code, lines, note, lat, lng)
      values (a.business_id, v_customer, v_label, v_country, v_lines, v_note, v_lat, v_lng) returning * into v_saved;
    end if;
  end if;

  v_address := jsonb_strip_nulls(jsonb_build_object('country_code', v_country, 'lines', v_lines, 'note', v_note, 'label', v_label));
  if v_old.appointment_id is null then
    insert into home_visits (appointment_id, business_id, branch_id, address_id, address, lat, lng, area_id, distance_m,
                             fee_minor, fee_by_hand, travel_before_min, travel_after_min)
    values (a.id, a.business_id, a.branch_id, v_saved.id, v_address, v_lat, v_lng, ar.area_id,
            coalesce(ar.distance_m, public.distance_m(b.lat, b.lng, v_lat, v_lng)), v_fee, v_by_hand, v_travel, v_travel);
  else
    update home_visits set address_id = v_saved.id, address = v_address, lat = v_lat, lng = v_lng, area_id = ar.area_id,
      distance_m = coalesce(ar.distance_m, public.distance_m(b.lat, b.lng, v_lat, v_lng)), fee_minor = v_fee,
      fee_by_hand = v_by_hand
    where appointment_id = a.id;
  end if;
end;
$$;

-- ── Booked by the salon ─────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$  v_needs_room boolean := false;
$o$, $n$  v_needs_room boolean := false;
  -- Release 4: at the customer's home, with the minutes of travel there and back.
  v_home boolean := coalesce(jsonb_typeof(p -> 'home'), 'null') = 'object';
  v_travel int := 0;
$n$,
  $o$    raise exception 'invalid_kind' using errcode = '22023';
  end if;
$o$, $n$    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if v_home then
    if v_kind <> 'booking' then
      raise exception 'invalid_kind' using errcode = '22023';
    end if;
    if not public.home_on(v_branch) then
      if not public.plan_has(b.business_id, 'home_service') then
        raise exception 'plan_feature: home_service' using errcode = 'PT402';
      end if;
      raise exception 'home_off' using errcode = '22023';
    end if;
    v_travel := coalesce(nullif(p #>> '{home,travel_min}', '')::int, public.home_travel_min(v_branch));
    if v_travel not between 0 and 240 then
      raise exception 'invalid_travel' using errcode = '22023';
    end if;
    v_room := null;
  end if;
$n$,
  $o$    v_duration := v_duration + coalesce(s.duration_min, 0) + s.buffer_min;
    v_needs_room := v_needs_room or s.requires_room;
$o$, $n$    v_duration := v_duration + coalesce(case when v_home then s.home_duration_min end, s.duration_min, 0) + s.buffer_min;
    v_needs_room := v_needs_room or (s.requires_room and not v_home);
$n$,
  $o$  if v_kind = 'booking' and coalesce(array_length(v_service_ids, 1), 0) = 0 then
$o$, $n$  if exists (select 1 from services where id = any (v_service_ids)
             and place not in ('both', case when v_home then 'home' else 'salon' end)) then
    raise exception 'service_place' using errcode = '22023';
  end if;
  if v_kind = 'booking' and coalesce(array_length(v_service_ids, 1), 0) = 0 then
$n$,
  $o$        and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min))
            && tstzrange(v_at, v_at + make_interval(mins => v_duration))
$o$, $n$        and public.visits_clash(a.scheduled_at, a.duration_min, public.travel_before(a.id), public.travel_after(a.id),
                                v_at, v_duration, v_travel, v_travel)
$n$,
  $o$public.business_day(v_branch, v_at), public.day_minute(v_branch, v_at),
                       public.day_minute(v_branch, v_at) + v_duration) then$o$,
  $n$public.business_day(v_branch, v_at), public.day_minute(v_branch, v_at) - v_travel,
                       public.day_minute(v_branch, v_at) + v_duration + v_travel) then$n$,
  $o$  if v_deposit < 0 then
$o$, $n$  if v_home and v_employee is not null and not public.travel_fits(v_employee, v_branch, v_at, v_duration, v_travel, v_travel) then
    raise exception 'travel_outside_hours' using errcode = '22023';
  end if;

  if v_deposit < 0 then
$n$,
  $o$  select v_id, s2.id, s2.name, v_employee, coalesce(s2.duration_min, 0), s2.price_minor
  from services s2 where s2.id = any (v_service_ids);
$o$, $n$  select v_id, s2.id, s2.name, v_employee, coalesce(case when v_home then s2.home_duration_min end, s2.duration_min, 0),
         coalesce(case when v_home then s2.home_price_minor end, s2.price_minor)
  from services s2 where s2.id = any (v_service_ids);
  if v_home then
    perform public.set_home_visit(v_id, p -> 'home', m.id, m.role);
  end if;
$n$);

-- A new address for a visit still to come: by the front desk. The fee is worked out again, or typed.
create function public.set_visit_address(p_id uuid, p_home jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'manageCustomers');
begin
  if a.status not in ('booked', 'waiting') or not public.is_home_visit(a.id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform public.set_home_visit(a.id, p_home - 'travel_min', m.id, m.role);
  update appointments set updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Changed the address of the home visit for ' || coalesce(a.customer_name, 'guest'), null,
    (select jsonb_build_object('travel_fee_minor', fee_minor, 'by_hand', fee_by_hand) from home_visits where appointment_id = a.id));
end;
$$;

-- Moving a visit keeps its address, fee and travel time.
select pg_temp.patch('public.move_slots(uuid, date, uuid)',
  $o$public.book_slots(a.branch_id, p_date, a.duration_min, p_employee, a.id);$o$,
  $n$public.book_slots(a.branch_id, p_date, a.duration_min, p_employee, a.id, false,
                                              public.travel_before(a.id), public.travel_after(a.id));$n$);
select pg_temp.patch('public.move_appointment(uuid, timestamp with time zone, uuid, uuid)',
  $o$  if p_room is not null and not exists ($o$, $n$  if p_room is not null and (public.is_home_visit(a.id) or not exists ($n$,
  $o$r.id = p_room and r.branch_id = b.id and r.active) then$o$, $n$r.id = p_room and r.branch_id = b.id and r.active)) then$n$,
  $o$  if public.mode_uses_rooms(b.mode) and p_room is null and exists ($o$,
  $n$  if public.mode_uses_rooms(b.mode) and p_room is null and not public.is_home_visit(a.id) and exists ($n$,
  $o$public.book_slots(b.id, v_date, a.duration_min, p_employee, a.id) s$o$,
  $n$public.book_slots(b.id, v_date, a.duration_min, p_employee, a.id, false,
                                       public.travel_before(a.id), public.travel_after(a.id)) s$n$);

-- ── Booked by the customer ──────────────────────────────────────────────────────────────────────────────────────────
drop function public.public_booking_slots(text, date, uuid[], uuid);
create function public.public_booking_slots(p_slug text, p_date date, p_services uuid[], p_employee uuid default null,
                                            p_home boolean default false)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p_slug);
  v_len int;
  v_room boolean;
  v_rostered boolean;
  v_travel int := 0;
begin
  if b.id is null or p_date is null or p_date < public.branch_today(b.id) or p_date > public.branch_today(b.id) + 30 then
    return;
  end if;
  if p_home then
    if not public.home_on(b.id) then
      return;
    end if;
    v_travel := public.home_travel_min(b.id);
  end if;
  select l.minutes, l.needs_room into v_len, v_room from public.booking_length(b.business_id, p_services, coalesce(p_home, false)) l;
  if v_len is null then
    return;
  end if;
  if p_employee is not null and not exists (select 1 from employees e where e.id = p_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    return;
  end if;
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.book_slots(b.id, p_date, v_len, p_employee, null, false, v_travel, v_travel) s
    where s.available and s.starts_at >= now() + make_interval(mins => 30 + v_travel)
      and (v_rostered or public.hours_known(b.id, p_date) or s.slot between '09:00' and '23:30')
      and (not (v_room and public.mode_uses_rooms(b.mode)) or public.free_room(b.id, s.starts_at, v_len) is not null)
    order by s.starts_at;
end;
$$;

select pg_temp.patch('public.public_booking_move_slots(text, date)',
  $o$  v_room := public.mode_uses_rooms(b.mode) and exists ($o$,
  $n$  v_room := public.mode_uses_rooms(b.mode) and not public.is_home_visit(a.id) and exists ($n$,
  $o$public.book_slots(b.id, p_date, a.duration_min, a.employee_id, a.id) s
    where s.available and s.starts_at >= now() + interval '30 minutes' and$o$,
  $n$public.book_slots(b.id, p_date, a.duration_min, a.employee_id, a.id, false,
                                                            public.travel_before(a.id), public.travel_after(a.id)) s
    where s.available and s.starts_at >= now() + make_interval(mins => 30 + public.travel_before(a.id)) and$n$);
select pg_temp.patch('public.public_booking_move(text, timestamp with time zone)',
  $o$  if public.mode_uses_rooms(b.mode) and exists ($o$,
  $n$  if public.mode_uses_rooms(b.mode) and not public.is_home_visit(a.id) and exists ($n$);

select pg_temp.patch('public.public_book(jsonb)',
  $o$  v_len int;
$o$, $n$  v_len int;
  v_home boolean := coalesce(jsonb_typeof(p -> 'home'), 'null') = 'object';
$n$,
  $o$    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
$o$, $n$    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  if v_home and not public.home_on(b.id) then
    raise exception 'home_unavailable' using errcode = '22023';
  end if;
$n$,
  $o$public.booking_length(b.business_id, v_services) l;$o$, $n$public.booking_length(b.business_id, v_services, v_home) l;$n$,
  $o$public.business_day(b.id, v_at), v_services, v_employee) s$o$,
  $n$public.business_day(b.id, v_at), v_services, v_employee, v_home) s$n$,
  $o$  select v_id, s.id, s.name, v_employee, coalesce(s.duration_min, 0), s.price_minor
  from services s where s.id = any (v_services);
$o$, $n$  select v_id, s.id, s.name, v_employee, coalesce(case when v_home then s.home_duration_min end, s.duration_min, 0),
         coalesce(case when v_home then s.home_price_minor end, s.price_minor)
  from services s where s.id = any (v_services);
  if v_home then
    perform public.set_home_visit(v_id, p -> 'home', null, null);
  end if;
$n$);

-- The booking page: which services are at home, and the areas for its map. Nothing extra while Home Service is off.
select pg_temp.patch('public.public_booking_page(text)',
  $o$  bu businesses;
begin
  if b.id is null then
    return null;
  end if;
$o$, $n$  bu businesses;
  v_home boolean;
begin
  if b.id is null then
    return null;
  end if;
  v_home := public.home_on(b.id);
$n$,
  $o$s.category_id = c.id and s.status = 'active')), '[]'),$o$,
  $n$s.category_id = c.id and s.status = 'active'
                                            and (v_home or s.place <> 'home'))), '[]'),$n$,
  $o$'duration_min', s.duration_min) order by s.name)
                          from services s where s.business_id = b.business_id and s.status = 'active'), '[]'),$o$,
  $n$'duration_min', s.duration_min)
                                             || case when v_home then jsonb_build_object('place', s.place,
                                               'home_price_minor', coalesce(s.home_price_minor, s.price_minor),
                                               'home_duration_min', coalesce(s.home_duration_min, s.duration_min))
                                                else '{}'::jsonb end order by s.name)
                          from services s where s.business_id = b.business_id and s.status = 'active'
                            and (v_home or s.place <> 'home')), '[]'),$n$,
  $o$where e.branch_id = b.id and e.active and public.takes_clients(e.role_title)), '[]'));$o$,
  $n$where e.branch_id = b.id and e.active and public.takes_clients(e.role_title)), '[]'))
    || case when v_home then jsonb_build_object('home', jsonb_build_object('lat', b.lat, 'lng', b.lng,
         'areas', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'shape', x.shape, 'radius_m', x.radius_m,
                              'points', x.points, 'fee_kind', x.fee_kind, 'fee_minor', x.fee_minor,
                              'min_order_minor', x.min_order_minor) order by x.created_at, x.id)
                            from service_areas x where x.branch_id = b.id and x.active), '[]'))) else '{}'::jsonb end;$n$);

-- The fee for a pin, before the time is chosen. Only the fee, distance and minimum; null when home visits are off.
create function public.public_home_quote(p_slug text, p_lat numeric, p_lng numeric, p_services uuid[] default '{}') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p_slug);
  ar record;
  v_order bigint;
begin
  if b.id is null or not public.home_on(b.id) then
    return null;
  end if;
  if p_lat is null or not public.pin_ok(p_lat, p_lng) then
    raise exception 'invalid_pin' using errcode = '22023';
  end if;
  select * into ar from public.area_for(b.id, p_lat, p_lng);
  if ar.area_id is null then
    return jsonb_build_object('inside', false);
  end if;
  select coalesce(sum(coalesce(s.home_price_minor, s.price_minor)), 0) into v_order from services s
  where s.id = any (p_services) and s.business_id = b.business_id and s.status = 'active' and s.place in ('home', 'both');
  return jsonb_build_object('inside', true, 'distance_m', ar.distance_m, 'fee_minor', ar.fee_minor,
    'min_order_minor', ar.min_order_minor, 'order_minor', v_order, 'enough', v_order >= ar.min_order_minor);
end;
$$;

-- The customer's own booking link: where the visit is, the fee, and whether the stylist is on the way.
select pg_temp.patch('public.public_booking(text)',
  $o$      'notices', public.hours_ahead(b.id, 14)));$o$, $n$      'notices', public.hours_ahead(b.id, 14)))
    || coalesce((select jsonb_build_object('home', jsonb_build_object('address', h.address, 'fee_minor', h.fee_minor,
                   'on_my_way_at', h.on_my_way_at, 'arrived_at', h.arrived_at))
                 from home_visits h where h.appointment_id = a.id), '{}'::jsonb);$n$);

-- ── The day of the visit ────────────────────────────────────────────────────────────────────────────────────────────
-- On My Way, Arrived, Done: the visit's own stylist, or the front desk. Each time is kept once. The answer has what the
-- app needs for the ready WhatsApp message; the phone only for someone who may see phone numbers.
create function public.visit_step(p_id uuid, p_step text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'addToQueue');
  h home_visits;
  c customers;
begin
  if m.role = 'staff' and a.employee_id is distinct from (select id from employees where member_id = m.id and active) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into h from home_visits where appointment_id = a.id;
  if h.appointment_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_step = 'on_my_way' and a.status in ('booked', 'waiting') then
    update home_visits set on_my_way_at = coalesce(on_my_way_at, now()) where appointment_id = a.id returning * into h;
  elsif p_step = 'arrived' and a.status in ('booked', 'waiting', 'in_progress') then
    update home_visits set arrived_at = coalesce(arrived_at, now()) where appointment_id = a.id returning * into h;
    update appointments set status = 'in_progress', started_at = coalesce(started_at, now()),
      checked_in_at = coalesce(checked_in_at, now()), updated_at = now()
    where id = a.id returning * into a;
  elsif p_step = 'done' and a.status = 'in_progress' then
    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id returning * into h;
  else
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into c from customers where id = a.customer_id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    case p_step when 'on_my_way' then 'On the way to ' when 'arrived' then 'Arrived at ' else 'Finished the visit at ' end
    || coalesce(a.customer_name, 'guest'));
  return jsonb_build_object('status', a.status, 'on_my_way_at', h.on_my_way_at, 'arrived_at', h.arrived_at, 'done_at', h.done_at,
    'customer_name', coalesce(c.name, a.customer_name), 'language', coalesce(a.language, c.language),
    'phone', case when public.sees_phones(m, a.branch_id) then c.phone end,
    'phone_hidden', not public.sees_phones(m, a.branch_id));
end;
$$;

-- Takes the payment at the customer's home: the visit's own stylist, when the owner allows it.
create function public.takes_home_payment(p_member uuid, p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from home_visits h join appointments a on a.id = h.appointment_id join branches b on b.id = a.branch_id
                 join employees e on e.id = a.employee_id
                 where a.id = p_appointment and e.member_id = p_member and e.active
                   and coalesce((b.settings ->> 'staff_home_pay')::boolean, false))
$$;

-- A day's home visits in order: a stylist their own, the front desk everyone's or one person's.
create function public.home_visits_on(p_branch uuid, p_date date default null, p_employee uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
  v_all boolean := public.role_level(m.role, 'viewQueue') = 'yes';
  v_date date := coalesce(p_date, public.branch_today(p_branch));
  v_phones boolean := public.sees_phones(m, p_branch);
  v_sells boolean := public.role_level(m.role, 'sell') is not null
                     and (m.role <> 'staff' or coalesce((public.branch_control(p_branch, 'staff_can_sell') #>> '{}')::boolean, false));
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'status', a.status, 'scheduled_at', a.scheduled_at, 'duration_min', a.duration_min,
      'employee_id', a.employee_id, 'staff_name', e.full_name, 'customer_name', coalesce(c.name, a.customer_name),
      'phone', case when v_phones then c.phone end, 'notes', a.notes, 'address', h.address, 'lat', h.lat, 'lng', h.lng,
      'distance_m', h.distance_m, 'fee_minor', h.fee_minor, 'travel_min', h.travel_before_min,
      'on_my_way_at', h.on_my_way_at, 'arrived_at', h.arrived_at, 'done_at', h.done_at, 'sale_id', a.sale_id,
      'services', coalesce((select jsonb_agg(jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor)
                                             order by x.name_snapshot)
                            from appointment_services x where x.appointment_id = a.id), '[]'),
      'can_take_payment', a.status in ('booked', 'waiting', 'in_progress') and (v_sells or public.takes_home_payment(m.id, a.id)))
      order by a.scheduled_at, a.id)
    from home_visits h
    join appointments a on a.id = h.appointment_id
    left join employees e on e.id = a.employee_id
    left join customers c on c.id = a.customer_id
    where a.branch_id = p_branch and a.business_date = v_date and a.status not in ('cancelled', 'no_show')
      and (case when v_all then p_employee is null or a.employee_id = p_employee
                else public.stylist_home_visit(a.id) end)), '[]'::jsonb);
end;
$$;

revoke execute on function public.is_home_visit(uuid), public.travel_before(uuid), public.travel_after(uuid),
  public.visits_clash(timestamptz, int, int, int, timestamptz, int, int, int),
  public.travel_fits(uuid, uuid, timestamptz, int, int, int),
  public.book_slots(uuid, date, int, uuid, uuid, boolean, int, int), public.booking_length(uuid, uuid[], boolean),
  public.set_home_visit(uuid, jsonb, uuid, public.member_role), public.takes_home_payment(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.available_slots(uuid, date, int, uuid, boolean, int), public.busy_times(uuid, date),
  public.set_visit_address(uuid, jsonb), public.visit_step(uuid, text), public.home_visits_on(uuid, date, uuid) from public, anon;
grant execute on function public.available_slots(uuid, date, int, uuid, boolean, int), public.busy_times(uuid, date),
  public.set_visit_address(uuid, jsonb), public.visit_step(uuid, text), public.home_visits_on(uuid, date, uuid) to authenticated;
revoke execute on function public.public_booking_slots(text, date, uuid[], uuid, boolean),
  public.public_home_quote(text, numeric, numeric, uuid[]) from public;
grant execute on function public.public_booking_slots(text, date, uuid[], uuid, boolean),
  public.public_home_quote(text, numeric, numeric, uuid[]) to anon, authenticated;
