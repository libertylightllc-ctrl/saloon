-- Release 7 A-2, part 3 of 3: Repeat Bookings (the owner's plan, 27 Dec 2026). Every plan. The team only.
--   Every 1 to 12 weeks, 2 to 12 visits. The team sees every date first: Free, Closed, Day Off or Busy. A date that does not fit
--   gets the nearest free time (up to three days before or after) or is skipped; then all visits are saved together, or none.
--   Every visit is a booking like any other and keeps the salon's clock time: 10:00 stays 10:00 when the clocks change.
--   Later: cancel one visit, or that one and all after it.
-- No row is changed.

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

create table public.booking_series (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  every_weeks int not null check (every_weeks between 1 and 12),
  visits int not null check (visits between 2 and 12),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index booking_series_branch on public.booking_series (branch_id);
alter table public.booking_series enable row level security;
revoke all on public.booking_series from public, anon, authenticated;
grant select on public.booking_series to authenticated;
-- No name and no time is in it; whoever works at the branch may read how often a visit repeats.
create policy "members read repeats" on public.booking_series for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
alter table public.appointments add column series_id uuid references public.booking_series (id) on delete set null;
create index appointments_series on public.appointments (series_id) where series_id is not null;

-- ── 1. What a repeated visit needs, and the free times of a day for it ──────────────────────────────────────────────
create function public.repeat_need(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  v_services uuid[] := public.json_ids(p -> 'service_ids');
  v_options uuid[] := public.json_ids(p -> 'option_ids');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_home boolean := coalesce(jsonb_typeof(p -> 'home'), 'null') = 'object';
  v_travel int := 0;
  v_pet jsonb;
  t pets;
  l record;
  f record;
  v_wants jsonb;
begin
  select * into b from branches where id = (p ->> 'branch_id')::uuid;
  if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_home then
    v_travel := coalesce(nullif(p #>> '{home,travel_min}', '')::int, public.home_travel_min(b.id));
    if v_travel not between 0 and 240 then
      raise exception 'invalid_travel' using errcode = '22023';
    end if;
  end if;
  perform public.check_options(b.business_id, v_services, v_options, false);
  if b.mode::text = 'pets' then
    if nullif(p ->> 'pet_id', '') is not null then
      select * into t from pets where id = (p ->> 'pet_id')::uuid and business_id = b.business_id;
    end if;
    v_pet := jsonb_build_object('service_ids', to_jsonb(v_services), 'option_ids', to_jsonb(v_options), 'employee_id', v_employee,
      'bather_id', nullif(p ->> 'bather_id', ''), 'one_person', coalesce((p ->> 'one_person')::boolean, false),
      'size', coalesce(nullif(p ->> 'pet_size', ''), t.size), 'coat', coalesce(nullif(p ->> 'pet_coat', ''), t.coat));
    if public.pet_lengths(b.business_id, jsonb_build_array(v_pet), v_home) is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    if not v_home and not (v_pet ->> 'one_person')::boolean then
      v_wants := public.pet_wants(b.business_id, jsonb_build_array(v_pet), 'after');
    end if;
    return jsonb_build_object('len', (public.pet_lengths(b.business_id, jsonb_build_array(v_pet), v_home))[1], 'employee', v_employee,
      'travel', v_travel, 'room', false, 'wants', case when v_wants is not null and public.pets_split(b.id, v_wants) then v_wants end);
  end if;
  select * into l from public.visit_length(b.business_id, v_services, v_home, v_employee, v_options);
  if l.minutes is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  select * into f from public.visit_free(b.business_id, v_services, v_employee, v_home, v_options);
  return jsonb_build_object('len', l.minutes, 'employee', v_employee, 'travel', v_travel, 'from', f.free_from, 'min', f.free_min,
    'room', l.needs_room and public.mode_uses_rooms(b.mode));
end;
$$;

create function public.repeat_times(p_branch uuid, p_date date, p_need jsonb, p_shift int) returns setof timestamptz
language plpgsql stable security definer set search_path = public as $$
begin
  if jsonb_typeof(p_need -> 'wants') = 'array' then
    return query select t.starts_at from public.pet_times(p_branch, p_date, p_need -> 'wants') t;
    return;
  end if;
  return query
    select s.starts_at
    from public.book_slots(p_branch, p_date, (p_need ->> 'len')::int, (p_need ->> 'employee')::uuid, null, false, (p_need ->> 'travel')::int,
                           (p_need ->> 'travel')::int, 1, null, (p_need ->> 'from')::int, (p_need ->> 'min')::int, false, p_shift) s
    where s.available and (not (p_need ->> 'room')::boolean or public.free_room(p_branch, s.starts_at, (p_need ->> 'len')::int) is not null);
end;
$$;

-- The salon's clock time, this many weeks later.
create function public.weeks_later(p_branch uuid, p_at timestamptz, p_weeks int) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((p_at at time zone tz) + make_interval(days => 7 * p_weeks)) at time zone tz from (select public.branch_tz(p_branch) as tz) x
$$;

-- ── 2. The dates, before anything is saved ──────────────────────────────────────────────────────────────────────────
create function public.repeat_dates(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  v_at timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_every int := nullif(p ->> 'every_weeks', '')::int;
  v_visits int := nullif(p ->> 'visits', '')::int;
  n jsonb;
  v_employee uuid;
  v_len int;
  v_then timestamptz;
  v_day date;
  v_shift int;
  v_state text;
  v_near timestamptz;
  v_why text;
  v_out jsonb := '[]';
begin
  if m.role = 'staff' then
    -- A stylist repeats their own bookings only, as they book.
    p := p || jsonb_build_object('employee_id', (select id from employees where member_id = m.id and active), 'bather_id', null);
  end if;
  if v_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if coalesce(v_every, 0) not between 1 and 12 or coalesce(v_visits, 0) not between 2 and 12 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  n := public.repeat_need(p);
  v_employee := (n ->> 'employee')::uuid;
  v_len := (n ->> 'len')::int;
  for k in 0 .. v_visits - 1 loop
    v_then := public.weeks_later(v_branch, v_at, k * v_every);
    v_day := public.business_day(v_branch, v_then);
    v_shift := public.day_minute(v_branch, v_then) % 30;
    v_near := null;
    if k = 0 or exists (select 1 from public.repeat_times(v_branch, v_day, n, v_shift) t where t = v_then) then
      v_state := 'free';   -- the first visit is the time already chosen
    else
      v_why := public.hours_problem(v_branch, v_employee, v_then, v_len);
      v_state := case
        when v_why = 'staff' then 'day_off'
        when v_why is not null then 'closed'
        when v_employee is not null and (public.on_leave(v_employee, v_day, public.day_minute(v_branch, v_then), public.day_minute(v_branch, v_then) + v_len)
             or not int4range(public.day_minute(v_branch, v_then), public.day_minute(v_branch, v_then) + v_len) <@ public.works_on(v_employee, v_day)) then 'day_off'
        when not exists (select 1 from public.book_slots(v_branch, v_day, 5, v_employee)) then 'closed'
        else 'busy' end;
      -- The nearest free time: that day first, then one, two and three days before and after, at the clock time nearest to it.
      for d in 0 .. 3 loop
        select t into v_near
        from (select distinct v_day + s * d as day from unnest(array[-1, 1]) s) x cross join lateral public.repeat_times(v_branch, x.day, n, 0) t
        where t > v_at and t <> v_then
        order by abs(public.day_minute(v_branch, t) - public.day_minute(v_branch, v_then)), t limit 1;
        exit when v_near is not null;
      end loop;
    end if;
    v_out := v_out || jsonb_build_object('at', v_then, 'state', v_state, 'nearest', v_near);
  end loop;
  return v_out;
end;
$$;

-- ── 3. Saving all of them ───────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$  v_let_in text := nullif(btrim(p ->> 'let_in_reason'), '');$o$,
  $n$  v_let_in text := nullif(btrim(p ->> 'let_in_reason'), '');
  v_series uuid := nullif(p ->> 'series_id', '')::uuid;   -- Release 7: one of several visits booked together$n$,
  $o$  if v_let_in is not null and m.role not in$o$,
  $n$  if v_series is not null and not exists (select 1 from booking_series x where x.id = v_series and x.branch_id = v_branch and x.created_by = m.id
                                            and (select count(*) from appointments y where y.series_id = x.id) < x.visits) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_let_in is not null and m.role not in$n$,
  $o$bather_any, groomer_any, free_from_min, free_min)$o$, $n$bather_any, groomer_any, free_from_min, free_min, series_id)$n$,
  $o$and v_groomer_any, v_free_from, v_free)$o$, $n$and v_groomer_any, v_free_from, v_free, v_series)$n$);

-- p: a booking as create_appointment takes it, and dates: every visit's exact start, the first one first.
create function public.save_repeat(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  b branches;
  v_every int := nullif(p ->> 'every_weeks', '')::int;
  v_dates timestamptz[] := case when jsonb_typeof(p -> 'dates') = 'array'
                                then array(select distinct x::timestamptz from jsonb_array_elements_text(p -> 'dates') x order by 1) else '{}' end;
  n jsonb;
  v_series uuid;
  v_ids uuid[] := '{}';
  v_room uuid;
  v_at timestamptz;
  v_one jsonb;
begin
  select * into b from branches where id = v_branch;
  perform public.require_plan(b.business_id);
  if m.role = 'staff' then
    p := p || jsonb_build_object('employee_id', (select id from employees where member_id = m.id and active), 'bather_id', null);
  end if;
  if coalesce(v_every, 0) not between 1 and 12 or cardinality(v_dates) not between 2 and 12
     or cardinality(v_dates) <> jsonb_array_length(p -> 'dates')
     -- Every visit is on its own week, at most three days and some hours from the planned one.
     or v_dates[cardinality(v_dates)] > public.weeks_later(v_branch, v_dates[1], 11 * v_every) + interval '4 days' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if coalesce(p ->> 'kind', 'booking') <> 'booking' or nullif(p ->> 'group_id', '') is not null then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = v_branch for update;
  n := public.repeat_need(p);
  insert into booking_series (business_id, branch_id, every_weeks, visits, created_by)
  values (b.business_id, v_branch, v_every, cardinality(v_dates), m.id) returning id into v_series;
  for i in 1 .. cardinality(v_dates) loop
    v_at := v_dates[i];
    -- The first visit is booked as any booking is. The others only at a time that is free now, for everyone.
    if i > 1 and not exists (select 1 from public.repeat_times(v_branch, public.business_day(v_branch, v_at), n, public.day_minute(v_branch, v_at) % 30) t
                             where t = v_at) then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
    v_room := nullif(p ->> 'room_id', '')::uuid;
    if i > 1 and (n ->> 'room')::boolean then
      -- The same room when it is free, else another one.
      if v_room is null or exists (select 1 from appointments x where x.room_id = v_room and x.status in ('booked', 'waiting', 'in_progress')
                                     and tstzrange(x.scheduled_at, x.scheduled_at + make_interval(mins => x.duration_min))
                                         && tstzrange(v_at, v_at + make_interval(mins => (n ->> 'len')::int))) then
        v_room := public.free_room(v_branch, v_at, (n ->> 'len')::int);
      end if;
    end if;
    v_one := (p - 'dates' - 'every_weeks' - 'room_id') || jsonb_build_object('kind', 'booking', 'scheduled_at', v_at, 'series_id', v_series, 'room_id', v_room);
    if i > 1 then
      v_one := v_one - 'deposit_minor' - 'deposit_method';   -- one deposit, on the first visit
    end if;
    v_ids := v_ids || public.create_appointment(v_one);
  end loop;
  return jsonb_build_object('series_id', v_series, 'ids', to_jsonb(v_ids));
end;
$$;

-- ── 4. Cancel this one and all after it ─────────────────────────────────────────────────────────────────────────────
create function public.cancel_series(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  perform public.require_can(a.branch_id, 'noShowOrCancel');
  if a.series_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  for v_id in select id from appointments where series_id = a.series_id and scheduled_at >= a.scheduled_at and status in ('booked', 'waiting')
              order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
    -- The team is told once, about the first one.
    perform set_config('saloqo.quiet_alerts', 'on', true);
  end loop;
  perform set_config('saloqo.quiet_alerts', 'off', true);
  if n = 0 then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  return jsonb_build_object('cancelled', n, 'deposit', v_out);
end;
$$;

-- One alert for all visits: "Sara ×6", when the first is booked.
select pg_temp.patch('public.on_booking_created()',
  $o$  if new.import_id is not null then
    return new;
  end if;$o$,
  $n$  if new.import_id is not null then
    return new;
  end if;
  if new.series_id is not null then
    if exists (select 1 from appointments x where x.series_id = new.series_id and x.id <> new.id) then
      return new;
    end if;
    v_who := v_who || ' ×' || (select visits from booking_series where id = new.series_id);
    v_data := v_data || jsonb_build_object('customer', v_who);
  end if;$n$);
select pg_temp.patch('public.on_appointment_changed()',
  $o$    elsif new.status = 'cancelled' then
      if v_online then$o$,
  $n$    elsif new.status = 'cancelled' and current_setting('saloqo.quiet_alerts', true) is not distinct from 'on' then
      null;   -- the visits after this one of a repeat, cancelled with it
    elsif new.status = 'cancelled' then
      if v_online then$n$);

-- ── 5. Records ──────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.export_files()',
  $o$('service_staff_prices', null, null, 'service_id'), ('waitlist', null, null, 'id'),$o$,
  $n$('service_staff_prices', null, null, 'service_id'), ('waitlist', null, null, 'id'), ('booking_series', null, null, 'id'),$n$);
select pg_temp.patch('public.purge_salon(uuid)',
  $o$  delete from booking_groups where business_id = b.id;$o$,
  $n$  delete from booking_groups where business_id = b.id;
  update appointments set series_id = null where business_id = b.id and series_id is not null;
  delete from booking_series where business_id = b.id;$n$);

revoke execute on function public.repeat_need(jsonb), public.repeat_times(uuid, date, jsonb, int), public.weeks_later(uuid, timestamptz, int)
  from public, anon, authenticated;
revoke execute on function public.repeat_dates(jsonb), public.save_repeat(jsonb), public.cancel_series(uuid, text) from public, anon;
grant execute on function public.repeat_dates(jsonb), public.save_repeat(jsonb), public.cancel_series(uuid, text) to authenticated;
