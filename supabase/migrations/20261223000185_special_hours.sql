-- Special Hours, part 2 of 3 (owner's brief and answers of 22 Dec 2026): Special Hours on dates (closed, or open at other
-- times), repeating breaks, and usual opening hours for those who want them. Every plan has them.
--
-- All three are empty for every salon, and while they are empty nothing works differently. The old opening and closing
-- times left in branches.opening_hours from before 7 Oct 2026 stay unused.
--
-- Times are minutes after the midnight the business day began with, so 8 PM to 2 AM is [1200, 1560].

insert into public.role_capabilities (capability, role, level) values
  ('manageHours', 'owner', 'yes'), ('manageHours', 'manager', 'yes');

-- One to four ranges in order, not touching, from midnight to 6 AM the next morning.
create function public.valid_hours(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  r jsonb;
  v_last int := -1;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 4 then
    return false;
  end if;
  for r in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(r) is distinct from 'array' or jsonb_array_length(r) <> 2
       or r ->> 0 !~ '^[0-9]{1,4}$' or r ->> 1 !~ '^[0-9]{1,4}$'
       or (r ->> 0)::int <= v_last or (r ->> 1)::int <= (r ->> 0)::int or (r ->> 1)::int > 1800 then
      return false;
    end if;
    v_last := (r ->> 1)::int;
  end loop;
  return true;
end;
$$;
-- A holiday's name in the app's languages, kept with the entry so the booking page needs no list of holidays.
create function public.valid_names(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
begin
  return jsonb_typeof(p) = 'object' and p ? 'en'
    and not exists (select 1 from jsonb_each(p) e where e.key not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')
                      or jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') not between 1 and 90);
end;
$$;
create function public.hours_ranges(p jsonb) returns int4multirange
language sql immutable set search_path = public as $$
  select coalesce(range_agg(int4range((r ->> 0)::int, (r ->> 1)::int)), '{}'::int4multirange) from jsonb_array_elements(p) r
$$;
create function public.hours_json(p int4multirange) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array(lower(r), upper(r)) order by lower(r)), '[]'::jsonb) from unnest(p) r
$$;

-- ── The tables ────────────────────────────────────────────────────────────────────────────────────────────────────
-- Special Hours of one branch. "All Branches" writes a row for each, with the same group_id.
create table public.special_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  group_id uuid not null,
  kind text not null check (kind in ('closed', 'open')),
  name text check (name is null or char_length(btrim(name)) between 1 and 60),
  -- A suggested holiday: its key, and its name in the seven languages, shown unless the owner typed another.
  holiday text check (holiday is null or holiday ~ '^[a-z0-9_]{2,60}$'),
  names jsonb check (names is null or public.valid_names(names)),
  from_date date not null,
  to_date date not null,
  hours jsonb,
  friday_hours jsonb,
  day_end_min int not null default 0 check (day_end_min between 0 and 360 and day_end_min % 30 = 0),
  estimated boolean not null default false,
  repeats boolean not null default false,
  repeat_until date,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (to_date >= from_date and to_date - from_date <= 366),
  check (not repeats or to_date - from_date <= 31),
  check ((kind = 'open') = (hours is not null)),
  check (kind = 'open' or (friday_hours is null and day_end_min = 0)),
  check (hours is null or public.valid_hours(hours)),
  check (friday_hours is null or public.valid_hours(friday_hours))
);
create index special_hours_by_branch on public.special_hours (branch_id, to_date) where removed_at is null;
create index special_hours_by_group on public.special_hours (group_id);

-- Someone with other hours on those dates, or off.
create table public.special_hours_staff (
  special_id uuid not null references public.special_hours (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  hours jsonb check (hours is null or public.valid_hours(hours)),  -- none = off
  primary key (special_id, employee_id)
);
create index special_hours_staff_person on public.special_hours_staff (employee_id);

-- Breaks every week: the branch's, or one person's.
create table public.branch_breaks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  employee_id uuid references public.employees (id) on delete cascade,
  key text not null check (key in ('friday_prayer', 'lunch', 'afternoon', 'own')),
  name text check (name is null or char_length(btrim(name)) between 1 and 40),
  weekdays int[] not null check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  from_min int not null check (from_min between 0 and 1799),
  to_min int not null check (to_min between 1 and 1800),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  check (to_min > from_min and to_min - from_min <= 480),
  check (key <> 'own' or name is not null)
);
create index branch_breaks_by_branch on public.branch_breaks (branch_id) where removed_at is null;

-- Usual opening hours of a weekday (0 = Sunday), for branches that want them. No row = any time that day, as before.
create table public.branch_week_hours (
  branch_id uuid not null references public.branches (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  business_id uuid not null references public.businesses (id) on delete cascade,
  hours jsonb not null check (public.valid_hours(hours)),
  primary key (branch_id, weekday)
);

alter table public.special_hours enable row level security;
alter table public.special_hours_staff enable row level security;
alter table public.branch_breaks enable row level security;
alter table public.branch_week_hours enable row level security;
-- Everyone who works at the branch sees them; only the functions below write them.
create policy "branch reads special hours" on public.special_hours for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
create policy "branch reads special hours of people" on public.special_hours_staff for select to authenticated
  using (exists (select 1 from public.special_hours s where s.id = special_id));
create policy "branch reads breaks" on public.branch_breaks for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
create policy "branch reads week hours" on public.branch_week_hours for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
revoke all on public.special_hours, public.special_hours_staff, public.branch_breaks, public.branch_week_hours from anon;
revoke insert, update, delete, truncate, references, trigger on public.special_hours, public.special_hours_staff,
  public.branch_breaks, public.branch_week_hours from authenticated;

create trigger special_hours_broadcast after insert or update or delete on public.special_hours
  for each row execute function public.broadcast_change('business');
create trigger branch_breaks_broadcast after insert or update or delete on public.branch_breaks
  for each row execute function public.broadcast_change('business');
create trigger branch_week_hours_broadcast after insert or update or delete on public.branch_week_hours
  for each row execute function public.broadcast_change('business');
create trigger special_hours_plan before insert or update on public.special_hours
  for each row execute function public.gate_plan();
create trigger branch_breaks_plan before insert or update on public.branch_breaks
  for each row execute function public.gate_plan();
create trigger branch_week_hours_plan before insert or update on public.branch_week_hours
  for each row execute function public.gate_plan();

-- ── What counts on a day ──────────────────────────────────────────────────────────────────────────────────────────
-- The dates an entry covers around a day: its own, or the same dates in a later year when it repeats.
create function public.special_span(s public.special_hours, p_date date, out from_date date, out to_date date) returns record
language sql immutable set search_path = public as $$
  select x.f, x.t from (
    select (s.from_date + make_interval(years => n))::date as f,
           least((s.to_date + make_interval(years => n))::date, coalesce(s.repeat_until, 'infinity'::date)) as t
    from generate_series(0, case when s.repeats then greatest(extract(year from p_date)::int - extract(year from s.from_date)::int, 0)
                                 else 0 end) n) x
  where p_date between x.f and x.t
  limit 1
$$;

-- The entry that counts on a day: the shortest one covering it, the newest of two as short.
create function public.special_on(p_branch uuid, p_date date) returns public.special_hours
language sql stable security definer set search_path = public as $$
  select s.* from special_hours s cross join lateral public.special_span(s, p_date) x
  where s.branch_id = p_branch and s.removed_at is null and x.from_date is not null
  order by s.to_date - s.from_date, s.created_at desc, s.id limit 1
$$;

create or replace function public.day_end_on(p_branch uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select greatest(coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = p_branch and r.from_date <= p_date
                            order by r.from_date desc limit 1), 0),
                  coalesce((public.special_on(p_branch, p_date)).day_end_min, 0))
$$;
create or replace function public.own_day_rules(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from branch_day_rules r where r.branch_id = p_branch)
      or exists (select 1 from special_hours s where s.branch_id = p_branch and s.day_end_min > 0 and s.removed_at is null)
$$;
create or replace function public.week_hours_end(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(max(greatest(upper(public.hours_ranges(w.hours)) - 1440, 0)), 0) from branch_week_hours w
  where w.branch_id = p_branch
$$;

-- An entry's hours on a weekday (Fridays may have their own).
create function public.special_hours_of(s public.special_hours, p_date date) returns int4multirange
language sql immutable set search_path = public as $$
  select case when s.kind = 'open' then public.hours_ranges(case when extract(dow from p_date) = 5
                                                                 then coalesce(s.friday_hours, s.hours) else s.hours end)
              else '{}'::int4multirange end
$$;

-- When a branch is open for bookings on a day: Special Hours, else its open weekdays with their usual hours, else the
-- whole day. Always inside the business day.
create function public.open_hours(p_branch uuid, p_date date) returns int4multirange
language plpgsql stable security definer set search_path = public as $$
declare
  s special_hours := public.special_on(p_branch, p_date);
  v_day int4multirange := int4multirange(int4range(public.day_end_on(p_branch, p_date - 1),
                                                   1440 + public.day_end_on(p_branch, p_date)));
  v_week jsonb;
begin
  if s.id is not null then
    return public.special_hours_of(s, p_date) * v_day;
  end if;
  if not exists (select 1 from branches b, jsonb_array_elements_text(b.opening_hours -> 'days') d
                 where b.id = p_branch and d::int = extract(dow from p_date)::int) then
    return '{}';
  end if;
  select w.hours into v_week from branch_week_hours w
  where w.branch_id = p_branch and w.weekday = extract(dow from p_date)::int;
  return case when v_week is null then v_day else public.hours_ranges(v_week) * v_day end;
end;
$$;

-- Whether a branch has said its hours for a day (Special Hours or usual hours), so times need no other limit.
create function public.hours_known(p_branch uuid, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.special_on(p_branch, p_date)).id is not null
      or exists (select 1 from branch_week_hours w where w.branch_id = p_branch and w.weekday = extract(dow from p_date)::int)
$$;

-- The branch's breaks on a day, with one person's own when a person is given.
create function public.breaks_on(p_branch uuid, p_date date, p_employee uuid default null) returns int4multirange
language sql stable security definer set search_path = public as $$
  select coalesce(range_agg(int4range(k.from_min, k.to_min)), '{}'::int4multirange) from branch_breaks k
  where k.branch_id = p_branch and k.removed_at is null and extract(dow from p_date)::int = any (k.weekdays)
    and (k.employee_id is null or k.employee_id = p_employee)
$$;
create function public.on_break_now(p_branch uuid, p_at timestamptz default now()) returns boolean
language sql stable security definer set search_path = public as $$
  select public.day_minute(p_branch, p_at) <@ public.breaks_on(p_branch, public.business_day(p_branch, p_at))
$$;

-- When someone works on a day. Special Hours take the place of the shift for everyone who works that weekday (a Day Off
-- stays off), unless they have hours of their own on those dates. No shifts set at all: any time the branch is open.
create function public.works_on(p_employee uuid, p_date date) returns int4multirange
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := (select branch_id from employees where id = p_employee);
  s special_hours := public.special_on(v_branch, p_date);
  v_none boolean := not exists (select 1 from rosters where employee_id = p_employee);
  own special_hours_staff;
begin
  if s.id is not null then
    select * into own from special_hours_staff x where x.special_id = s.id and x.employee_id = p_employee;
    if own.special_id is not null then
      return case when own.hours is null then '{}'::int4multirange else public.hours_ranges(own.hours) end;
    end if;
    if v_none or exists (select 1 from rosters r where r.employee_id = p_employee
                         and r.weekday = extract(dow from p_date)::int) then
      return public.special_hours_of(s, p_date);
    end if;
    return '{}';
  end if;
  if v_none then
    return '{(,)}';
  end if;
  return coalesce((
    select range_agg(x.r) from (
      select int4range(m.from_min, m.to_min) as r
      from rosters r, public.shift_minutes(r.start_time, r.end_time) m
      where r.employee_id = p_employee and r.weekday = extract(dow from p_date)::int
      union all
      -- The end of the night before's shift, unless Special Hours took its place.
      select int4range(0, m.to_min - 1440)
      from rosters r, public.shift_minutes(r.start_time, r.end_time) m
      where r.employee_id = p_employee and r.weekday = extract(dow from p_date - 1)::int and m.to_min > 1440
        and (public.special_on(v_branch, p_date - 1)).id is null) x), '{}'::int4multirange);
end;
$$;

create or replace function public.rostered(p_employee uuid, p_date date, p_from int, p_to int) returns boolean
language sql stable security definer set search_path = public as $$
  select int4range(p_from, p_to) <@ public.works_on(p_employee, p_date)
$$;

-- Someone's shift on a day, first minute to last: their roster, or Special Hours in its place. None without a roster,
-- unless they were given hours of their own on those dates.
create function public.shift_on(p_employee uuid, p_date date, out from_min int, out to_min int) returns record
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := (select branch_id from employees where id = p_employee);
  s special_hours := public.special_on(v_branch, p_date);
  v int4multirange;
begin
  if s.id is null then
    select m.from_min, m.to_min into from_min, to_min
    from rosters r, public.shift_minutes(r.start_time, r.end_time) m
    where r.employee_id = p_employee and r.weekday = extract(dow from p_date)::int;
    return;
  end if;
  if not exists (select 1 from rosters where employee_id = p_employee)
     and not exists (select 1 from special_hours_staff x where x.special_id = s.id and x.employee_id = p_employee) then
    return;
  end if;
  v := public.works_on(p_employee, p_date);
  from_min := lower(v);
  to_min := upper(v);
end;
$$;

-- Where a half day splits: the middle of that day's shift, 14:00 with no shift.
create or replace function public.leave_split(p_employee uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (s.from_min + s.to_min) / 2 from public.shift_on(p_employee, p_date) s), 840)
$$;

-- The shift running at a local time (it may have started the day before), else that business day's. A shift that starts
-- during a break starts when the break ends, so nobody is late for a break.
create or replace function public.shift_at(p_employee uuid, p_local timestamp, out shift_start timestamp, out shift_end timestamp)
returns record
language sql stable security definer set search_path = public as $$
  with e as (
    select x.branch_id, public.business_day(x.branch_id, p_local at time zone public.branch_tz(x.branch_id)) as day
    from employees x where x.id = p_employee
  ), x as (
    select y.d, y.s, y.e from (
      select e.day - 1 as d, m.from_min as s, m.to_min as e, 0 as pref
      from e, public.shift_on(p_employee, e.day - 1) m
      where m.to_min > 1440 and p_local < (e.day - 1)::timestamp + make_interval(mins => m.to_min)
      union all
      select e.day, m.from_min, m.to_min, 1 from e, public.shift_on(p_employee, e.day) m where m.from_min is not null
    ) y order by y.pref limit 1
  ), z as (
    select x.d, x.e, coalesce((select upper(b) from e, unnest(public.breaks_on(e.branch_id, x.d, p_employee)) b
                               where x.s <@ b and upper(b) < x.e), x.s) as s
    from x
  )
  select z.d + make_interval(mins => case when y.lv = 'morning' then greatest(z.s, y.sp) else z.s end),
         z.d + make_interval(mins => case when y.lv = 'afternoon' then least(z.e, y.sp) else z.e end)
  from z cross join lateral (select public.leave_on(p_employee, z.d) as lv, public.leave_split(p_employee, z.d) as sp) y
  where y.lv is distinct from 'day'
$$;

-- ── Free times ────────────────────────────────────────────────────────────────────────────────────────────────────
-- As before (open days, rosters, leave, other visits), now also Special Hours, usual hours and breaks, and nights past
-- midnight. On the night the clocks go forward, times that do not exist are left out (2:30 used to be offered twice).
create or replace function public.book_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                             p_except uuid default null, p_day_off boolean default false)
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
  select array_agg(e.id), array_agg((case when p_day_off and p_employee is not null then v_open
                                          else public.works_on(e.id, p_date) end)
                                    - public.breaks_on(p_branch, p_date, e.id))
    into v_ids, v_free
  from employees e where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
                     and (p_employee is null or e.id = p_employee);
  v_has_staff := v_ids is not null;
  v_min := ((lower(v_open) + 29) / 30) * 30;
  while v_min + v_len <= upper(v_open) loop
    starts_at := (p_date::timestamp + make_interval(mins => v_min)) at time zone tz;
    if starts_at > now() and (starts_at at time zone tz) = p_date::timestamp + make_interval(mins => v_min)
       and int4range(v_min, v_min + v_len) <@ v_open and not v_breaks && int4range(v_min, v_min + v_len) then
      select count(*) into v_staff from unnest(v_ids, v_free) p(id, free)
      where int4range(v_min, v_min + v_len) <@ p.free and not public.on_leave(p.id, p_date, v_min, v_min + v_len);
      -- A salon with nobody to book yet (only the owner) takes one booking at a time.
      if v_staff > 0 or (p_employee is null and not v_has_staff) then
        select count(*) into v_busy from appointments a
        where a.branch_id = p_branch and a.status in ('booked', 'waiting', 'in_progress')
          and (p_employee is null or a.employee_id = p_employee)
          and (p_except is null or a.id <> p_except)
          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min))
              && tstzrange(starts_at, starts_at + make_interval(mins => v_len));
        slot := to_char(p_date::timestamp + make_interval(mins => v_min), 'HH24:MI');
        available := v_busy < greatest(v_staff, 1);
        return next;
      end if;
    end if;
    v_min := v_min + 30;
  end loop;
end;
$$;

-- Why a booking no longer fits the hours: 'closed', 'hours', 'break' or 'staff'; none when it fits, or when the branch
-- has said nothing about that day (then every time stays allowed, as before).
create function public.hours_problem(p_branch uuid, p_employee uuid, p_at timestamptz, p_minutes int) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_day date := public.business_day(p_branch, p_at);
  v_min int := public.day_minute(p_branch, p_at);
  v_slot int4range := int4range(v_min, v_min + greatest(coalesce(p_minutes, 30), 5));
  s special_hours := public.special_on(p_branch, v_day);
begin
  if s.kind = 'closed' then
    return 'closed';
  end if;
  if public.hours_known(p_branch, v_day) and not v_slot <@ public.open_hours(p_branch, v_day) then
    return case when isempty(public.open_hours(p_branch, v_day)) then 'closed' else 'hours' end;
  end if;
  if public.breaks_on(p_branch, v_day, p_employee) && v_slot then
    return 'break';
  end if;
  if p_employee is not null and s.id is not null
     and exists (select 1 from special_hours_staff x where x.special_id = s.id and x.employee_id = p_employee)
     and not v_slot <@ public.works_on(p_employee, v_day) then
    return 'staff';
  end if;
  return null;
end;
$$;

revoke execute on function public.valid_hours(jsonb), public.valid_names(jsonb), public.hours_ranges(jsonb), public.hours_json(int4multirange),
  public.special_span(public.special_hours, date), public.special_on(uuid, date),
  public.special_hours_of(public.special_hours, date), public.open_hours(uuid, date), public.hours_known(uuid, date),
  public.breaks_on(uuid, date, uuid), public.on_break_now(uuid, timestamptz), public.works_on(uuid, date),
  public.shift_on(uuid, date), public.hours_problem(uuid, uuid, timestamptz, int) from public, anon, authenticated;

-- ── Adding, changing, removing ────────────────────────────────────────────────────────────────────────────────────
-- Days that are over never change: an entry already running is ended yesterday and goes on as a new one from today.
-- {group_id (when changing), branch_ids, kind, name, holiday, from, to, hours, friday_hours, day_end_min, estimated,
--  repeats, staff: [{employee_id, hours}]}
create function public.save_special_hours(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid := coalesce(nullif(p ->> 'group_id', '')::uuid, gen_random_uuid());
  v_branches uuid[] := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p -> 'branch_ids', '[]')) x order by 1);
  v_kind text := p ->> 'kind';
  v_from date := nullif(p ->> 'from', '')::date;
  v_to date := coalesce(nullif(p ->> 'to', '')::date, nullif(p ->> 'from', '')::date);
  v_hours jsonb := case when p ->> 'kind' = 'open' then p -> 'hours' end;
  v_friday jsonb := case when p ->> 'kind' = 'open' then nullif(p -> 'friday_hours', 'null'::jsonb) end;
  v_end int := case when p ->> 'kind' = 'open' then coalesce((p ->> 'day_end_min')::int, 0) else 0 end;
  v_name text := nullif(btrim(coalesce(p ->> 'name', '')), '');
  v_names jsonb := nullif(p -> 'names', 'null'::jsonb);
  v_branch uuid;
  m members;
  v_business uuid;
  o special_hours;
  v_today date;
  v_started timestamptz;
  v_start date;
  v_id uuid;
  v_rule int;
  v_day_end int;
  x jsonb;
begin
  if cardinality(v_branches) = 0 or v_kind is null or v_kind not in ('closed', 'open') or v_from is null then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  if v_to < v_from or v_to - v_from > 366 or (coalesce((p ->> 'repeats')::boolean, false) and v_to - v_from > 31) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if v_kind = 'open' and (not public.valid_hours(v_hours) or (v_friday is not null and not public.valid_hours(v_friday))) then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  if v_end not between 0 and 360 or v_end % 30 <> 0 then
    raise exception 'invalid_day_end' using errcode = '22023';
  end if;
  if char_length(coalesce(v_name, '')) > 60 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  if v_names is not null and not public.valid_names(v_names) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  foreach v_branch in array v_branches loop
    m := public.require_can(v_branch, 'manageHours');
    if v_business is distinct from m.business_id and v_business is not null then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    v_business := m.business_id;
    perform public.require_plan(m.business_id);
    perform 1 from branches where id = v_branch for update;
    v_today := public.branch_today(v_branch);
    v_started := public.day_starts_at(v_branch, v_today);
    -- The day must last until the salon closes. Hours past midnight keep the day end they rely on, so they stay whole if
    -- the branch's own day end is moved back later.
    v_day_end := v_end;
    if v_kind = 'open' and (upper(public.hours_ranges(v_hours)) > 1440 or upper(public.hours_ranges(v_friday)) > 1440
         or exists (select 1 from jsonb_array_elements(coalesce(p -> 'staff', '[]')) y
                    where upper(public.hours_ranges(nullif(y -> 'hours', 'null'::jsonb))) > 1440)) then
      v_rule := coalesce((select r.day_end_min from branch_day_rules r
                          where r.branch_id = v_branch and r.from_date <= v_from order by r.from_date desc limit 1), 0);
      v_day_end := greatest(v_end, v_rule);
    end if;
    if v_kind = 'open' and greatest(upper(public.hours_ranges(v_hours)), upper(public.hours_ranges(coalesce(v_friday, v_hours))))
                           > 1440 + v_day_end then
      raise exception 'day_end_too_early' using errcode = '22023';
    end if;

    o := null;
    if nullif(p ->> 'group_id', '') is not null then
      select * into o from special_hours s where s.group_id = v_group and s.branch_id = v_branch and s.removed_at is null
      order by s.from_date desc, s.created_at desc limit 1 for update;
      if o.id is null and not exists (select 1 from special_hours s where s.group_id = v_group and s.business_id = m.business_id) then
        raise exception 'not_found' using errcode = 'P0002';
      end if;
      if o.id is not null and not o.repeats and o.to_date < v_today then
        raise exception 'already_over' using errcode = '22023';
      end if;
    end if;
    v_start := v_from;
    if o.id is not null and o.from_date < v_today then
      v_start := greatest(v_from, v_today);
    end if;
    if v_start < v_today or v_to < v_start then
      raise exception 'date_past' using errcode = '22023';
    end if;

    if o.id is not null and o.from_date >= v_today then
      update special_hours set kind = v_kind, name = v_name, holiday = nullif(p ->> 'holiday', ''), names = v_names, from_date = v_start,
        to_date = v_to, hours = v_hours, friday_hours = v_friday, day_end_min = v_day_end,
        estimated = coalesce((p ->> 'estimated')::boolean, false), repeats = coalesce((p ->> 'repeats')::boolean, false),
        repeat_until = null, updated_at = now()
      where id = o.id;
      delete from special_hours_staff where special_id = o.id;
      v_id := o.id;
    else
      if o.id is not null then
        perform public.end_special(o, v_today);
      end if;
      insert into special_hours (business_id, branch_id, group_id, kind, name, holiday, names, from_date, to_date, hours,
                                 friday_hours, day_end_min, estimated, repeats, created_by)
      values (m.business_id, v_branch, v_group, v_kind, v_name, nullif(p ->> 'holiday', ''), v_names, v_start, v_to, v_hours,
              v_friday, v_day_end, coalesce((p ->> 'estimated')::boolean, false), coalesce((p ->> 'repeats')::boolean, false), m.id)
      returning id into v_id;
    end if;
    if v_kind = 'open' then
      for x in select * from jsonb_array_elements(coalesce(p -> 'staff', '[]')) loop
        -- With All Branches, each branch takes its own people.
        insert into special_hours_staff (special_id, employee_id, business_id, hours)
        select v_id, e.id, m.business_id, nullif(x -> 'hours', 'null'::jsonb)
        from employees e where e.id = (x ->> 'employee_id')::uuid and e.branch_id = v_branch and e.active;
      end loop;
      if exists (select 1 from special_hours_staff y where y.special_id = v_id
                 and upper(public.hours_ranges(coalesce(y.hours, '[]'))) > 1440 + public.day_end_on(v_branch, v_start)) then
        raise exception 'day_end_too_early' using errcode = '22023';
      end if;
    end if;
    perform public.hours_changed(v_branch, v_today, v_started);
    perform public.write_audit(m.business_id, v_branch, m.id, case when o.id is null then 'create' else 'update' end,
      'special_hours', v_id, 'Special Hours ' || to_char(v_start, 'FMDD Mon YYYY')
      || case when v_to > v_start then ' to ' || to_char(v_to, 'FMDD Mon YYYY') else '' end || ': '
      || case when v_kind = 'closed' then 'closed' else public.hours_text(v_hours) end || coalesce(' (' || coalesce(v_name, v_names ->> 'en', p ->> 'holiday') || ')', ''));
  end loop;
  return jsonb_build_object('group_id', v_group);
end;
$$;

-- Ends an entry yesterday, or takes it off when it had not started.
create function public.end_special(s public.special_hours, p_today date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if s.from_date >= p_today then
    update special_hours set removed_at = now(), updated_at = now() where id = s.id;
  elsif s.repeats then
    update special_hours set repeat_until = p_today - 1, updated_at = now() where id = s.id;
  else
    update special_hours set to_date = p_today - 1, updated_at = now() where id = s.id and to_date >= p_today;
  end if;
end;
$$;

-- After any change: today is still today and started when it did, and bookings to come go on their right day.
create function public.hours_changed(p_branch uuid, p_today date, p_started timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.branch_today(p_branch) <> p_today or public.day_starts_at(p_branch, p_today) <> p_started then
    raise exception 'day_would_move' using errcode = '22023';
  end if;
  perform public.redate_bookings(p_branch);
end;
$$;

-- '20:00–02:00, 13:00–17:00' for the activity list.
create function public.hours_text(p jsonb) returns text
language sql immutable set search_path = public as $$
  select string_agg(to_char(time '00:00' + make_interval(mins => (r ->> 0)::int), 'HH24:MI') || '–'
                    || to_char(time '00:00' + make_interval(mins => (r ->> 1)::int), 'HH24:MI'), ', ' order by (r ->> 0)::int)
  from jsonb_array_elements(p) r
$$;

create function public.remove_special_hours(p_group uuid, p_branches uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  s special_hours;
  m members;
  v_today date;
  v_started timestamptz;
  n int := 0;
begin
  for s in select * from special_hours x where x.group_id = p_group and x.branch_id = any (p_branches) and x.removed_at is null
           order by x.branch_id, x.from_date for update loop
    m := public.require_can(s.branch_id, 'manageHours');
    v_today := public.branch_today(s.branch_id);
    continue when (not s.repeats and s.to_date < v_today) or s.repeat_until < v_today;
    v_started := public.day_starts_at(s.branch_id, v_today);
    perform public.end_special(s, v_today);
    perform public.hours_changed(s.branch_id, v_today, v_started);
    perform public.write_audit(m.business_id, s.branch_id, m.id, 'delete', 'special_hours', s.id,
      'Removed Special Hours from ' || to_char(greatest(s.from_date, v_today), 'FMDD Mon YYYY')
      || coalesce(' (' || coalesce(s.name, s.names ->> 'en', s.holiday) || ')', ''));
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- A break: {id (when changing), branch_ids, employee_id, key, name, weekdays, from_min, to_min}
create function public.save_break(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_branches uuid[] := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p -> 'branch_ids', '[]')) x order by 1);
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_days int[] := array(select distinct x::int from jsonb_array_elements_text(coalesce(p -> 'weekdays', '[]')) x order by 1);
  v_from int := (p ->> 'from_min')::int;
  v_to int := (p ->> 'to_min')::int;
  v_name text := nullif(btrim(coalesce(p ->> 'name', '')), '');
  v_key text := coalesce(p ->> 'key', 'own');
  v_branch uuid;
  v_new uuid;
  o branch_breaks;
  m members;
begin
  if v_id is not null then
    select * into o from branch_breaks k where k.id = v_id and k.removed_at is null for update;
    if o.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_branches := array[o.branch_id];
  end if;
  if cardinality(v_branches) = 0 or cardinality(v_days) = 0 or not v_days <@ array[0, 1, 2, 3, 4, 5, 6]
     or v_key not in ('friday_prayer', 'lunch', 'afternoon', 'own') then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  if v_from is null or v_to is null or v_from not between 0 and 1799 or v_to <= v_from or v_to > 1800 or v_to - v_from > 480 then
    raise exception 'invalid_break' using errcode = '22023';
  end if;
  if v_key = 'own' and v_name is null then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if char_length(coalesce(v_name, '')) > 40 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  foreach v_branch in array v_branches loop
    m := public.require_can(v_branch, 'manageHours');
    perform public.require_plan(m.business_id);
    if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = v_branch) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if o.id is not null then
      update branch_breaks set employee_id = v_employee, key = v_key, name = v_name, weekdays = v_days, from_min = v_from,
        to_min = v_to where id = o.id;
    else
      insert into branch_breaks (business_id, branch_id, employee_id, key, name, weekdays, from_min, to_min, created_by)
      values (m.business_id, v_branch, v_employee, v_key, v_name, v_days, v_from, v_to, m.id)
      returning id into v_new;
    end if;
    perform public.write_audit(m.business_id, v_branch, m.id, case when o.id is null then 'create' else 'update' end,
      'break', coalesce(o.id, v_new), 'Break ' || coalesce(v_name, replace(v_key, '_', ' ')) || ' ' || public.hours_text(jsonb_build_array(jsonb_build_array(v_from, v_to)))
      || coalesce(' for ' || (select full_name from employees where id = v_employee), ''));
  end loop;
end;
$$;

create function public.remove_break(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k branch_breaks;
  m members;
begin
  select * into k from branch_breaks where id = p_id and removed_at is null for update;
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(k.branch_id, 'manageHours');
  update branch_breaks set removed_at = now() where id = k.id;
  perform public.write_audit(m.business_id, k.branch_id, m.id, 'delete', 'break', k.id,
    'Removed the break ' || coalesce(k.name, replace(k.key, '_', ' ')));
end;
$$;

-- The usual hours (owner): [{weekday, hours}]; a weekday left out has none.
create function public.set_week_hours(p_branch uuid, p_days jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageBranch');
  d jsonb;
begin
  perform public.require_plan(m.business_id);
  delete from branch_week_hours where branch_id = p_branch;
  for d in select * from jsonb_array_elements(coalesce(p_days, '[]')) loop
    if coalesce(d ->> 'weekday', '') !~ '^[0-6]$' or not public.valid_hours(d -> 'hours') then
      raise exception 'invalid_hours' using errcode = '22023';
    end if;
    insert into branch_week_hours (branch_id, weekday, business_id, hours)
    values (p_branch, (d ->> 'weekday')::int, m.business_id, d -> 'hours')
    on conflict (branch_id, weekday) do update set hours = excluded.hours;
  end loop;
  if public.week_hours_end(p_branch) > coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = p_branch
                                                 order by r.from_date desc limit 1), 0) then
    raise exception 'day_end_too_early' using errcode = '22023';
  end if;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Updated the usual opening hours');
end;
$$;

revoke execute on function public.end_special(public.special_hours, date), public.hours_changed(uuid, date, timestamptz),
  public.hours_text(jsonb) from public, anon, authenticated;
revoke execute on function public.save_special_hours(jsonb), public.remove_special_hours(uuid, uuid[]),
  public.save_break(jsonb), public.remove_break(uuid), public.set_week_hours(uuid, jsonb) from public, anon;
grant execute on function public.save_special_hours(jsonb), public.remove_special_hours(uuid, uuid[]),
  public.save_break(jsonb), public.remove_break(uuid), public.set_week_hours(uuid, jsonb) to authenticated;
