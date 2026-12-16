-- Staff leave (the owner's Release 2, Part A, 16 Dec 2026). Rules differ by country, so Saloqo sets none: the owner
-- names the leave types, their pay and the days per year. Approved leave keeps the person off the booking page and
-- the staff booking times (a half day only that half), is never "absent" or "late", and unpaid or half-paid days lower
-- the base pay at the day rate (salary ÷ days in that month), worked out with the rest of it and rounded once.
-- The owner's choices (16 Dec): every day from a leave's first to its last counts for pay; each type counts its
-- yearly days on "Every Day" (default) or "Working Days Only" (not the person's Day Off); new bookings and walk-ins for
-- someone on leave are refused; a Day Off stays a warning with "Book Anyway" in the app. Months whose pay is approved
-- are locked: their leave is not added, changed or cancelled. Nothing is deleted: leave is declined or cancelled.

-- ── When the leave year starts ─────────────────────────────────────────────────────────────────────────────────
alter table public.businesses add column leave_year_from text not null default 'january'
  check (leave_year_from in ('january', 'joining'));

-- ── Leave types (as expense categories: a key for the starters, named in the reader's language until renamed) ──────
create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  key text check (key in ('annual', 'sick', 'unpaid', 'other')),
  name text check (name is null or char_length(btrim(name)) between 1 and 40),
  pay text not null default 'full' check (pay in ('full', 'half', 'none')),
  counts text not null default 'every_day' check (counts in ('every_day', 'working_days')),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  check (key is not null or name is not null),
  unique (business_id, key)
);
create unique index leave_types_name on public.leave_types (business_id, lower(btrim(name))) where name is not null;

-- Days per year for a person and type (none = nothing counted), and this leave year's change by hand (+ or −).
create table public.leave_allowances (
  employee_id uuid not null references public.employees (id) on delete cascade,
  leave_type_id uuid not null references public.leave_types (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  days numeric(4, 1) not null check (days >= 0 and days <= 366 and days * 2 = floor(days * 2)),
  primary key (employee_id, leave_type_id)
);
create table public.leave_adjustments (
  employee_id uuid not null references public.employees (id) on delete cascade,
  leave_type_id uuid not null references public.leave_types (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  year_from date not null,
  days numeric(4, 1) not null check (days between -366 and 366 and days * 2 = floor(days * 2)),
  primary key (employee_id, leave_type_id, year_from)
);

-- A leave: asked for by the person (requested) or added by the owner or a manager (approved straight away).
create table public.leaves (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  leave_type_id uuid not null references public.leave_types (id),
  start_date date not null,
  end_date date not null,
  half text check (half in ('morning', 'afternoon')),
  pay text not null check (pay in ('full', 'half', 'none')),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined', 'cancelled')),
  note text check (note is null or char_length(note) <= 300),
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  requested_by uuid references public.members (id) on delete set null,
  decided_by uuid references public.members (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date <= 365),
  check (half is null or end_date = start_date)
);
create index leaves_by_person on public.leaves (employee_id, start_date) where status in ('requested', 'approved');
create index leaves_by_branch on public.leaves (branch_id, start_date);

-- Read: leave types by everyone in the salon; leave by the person, the owner and managers of the branch, and payroll
-- (owner, accountant); days per year by the person and payroll (managers see them through leave_balances()). Front
-- desk sees who is off through leave_day(), without the notes. Writes only through the functions below.
alter table public.leave_types enable row level security;
alter table public.leave_allowances enable row level security;
alter table public.leave_adjustments enable row level security;
alter table public.leaves enable row level security;
create policy "salon reads leave types" on public.leave_types for select to authenticated
  using (business_id in (select public.my_business_ids(null)));
create policy "leave by login type" on public.leaves for select to authenticated
  using (employee_id in (select public.my_employee_ids())
         or (business_id in (select public.my_business_ids_at('manageRoster', 'yes'))
             and branch_id in (select public.my_branch_ids()))
         or business_id in (select public.my_business_ids_at('viewPayroll', 'yes')));
create policy "own and payroll read days per year" on public.leave_allowances for select to authenticated
  using (employee_id in (select public.my_employee_ids())
         or business_id in (select public.my_business_ids_at('viewPayroll', 'yes')));
create policy "own and payroll read day changes" on public.leave_adjustments for select to authenticated
  using (employee_id in (select public.my_employee_ids())
         or business_id in (select public.my_business_ids_at('viewPayroll', 'yes')));
revoke all on public.leave_types, public.leave_allowances, public.leave_adjustments, public.leaves from anon;
revoke insert, update, delete, truncate on public.leave_types, public.leave_allowances, public.leave_adjustments,
  public.leaves from authenticated;

create trigger leave_types_broadcast after insert or update or delete on public.leave_types
  for each row execute function public.broadcast_change('business');
create trigger leaves_broadcast after insert or update or delete on public.leaves
  for each row execute function public.broadcast_change('business');
create trigger leaves_plan before insert or update on public.leaves for each row execute function public.gate_plan();

-- The four starters for every salon, now and when one is set up.
create function public.seed_leave_types(p_business uuid) returns void
language sql security definer set search_path = public as $$
  insert into leave_types (business_id, key, pay, sort)
  select p_business, v.key, v.pay, v.sort
  from (values ('annual', 'full', 1), ('sick', 'full', 2), ('unpaid', 'none', 3), ('other', 'none', 4)) v(key, pay, sort)
  on conflict (business_id, key) do nothing
$$;
create function public.on_business_leave_types() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_leave_types(new.id);
  return new;
end;
$$;
create trigger businesses_leave_types after insert on public.businesses
  for each row execute function public.on_business_leave_types();
select public.seed_leave_types(b.id) from public.businesses b;
revoke execute on function public.seed_leave_types(uuid), public.on_business_leave_types() from public, anon, authenticated;

-- ── Helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
-- A type's English name (activity and alerts; the app shows a starter in the reader's language).
create function public.leave_type_label(t public.leave_types) returns text
language sql immutable set search_path = public as $$
  select coalesce(t.name, case t.key when 'annual' then 'Annual' when 'sick' then 'Sick' when 'unpaid' then 'Unpaid'
                                     else 'Other' end)
$$;

-- Where a half day splits (minutes from midnight): the middle of that day's shift, 14:00 with no shift that day.
create function public.leave_split(p_employee uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (s.from_min + s.to_min) / 2
                   from rosters r, public.shift_minutes(r.start_time, r.end_time) s
                   where r.employee_id = p_employee and r.weekday = extract(dow from p_date)::int), 840)
$$;

-- Approved leave on a day: 'day', 'morning', 'afternoon' or null.
create function public.leave_on(p_employee uuid, p_date date) returns text
language sql stable security definer set search_path = public as $$
  select case when bool_or(l.half is null) or (bool_or(l.half = 'morning') and bool_or(l.half = 'afternoon')) then 'day'
              else max(l.half) end
  from leaves l
  where l.employee_id = p_employee and l.status = 'approved' and p_date between l.start_date and l.end_date
$$;

-- On approved leave for minutes [p_from, p_to) of a day?
create function public.on_leave(p_employee uuid, p_date date, p_from int, p_to int) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.leave_on(p_employee, p_date)
           when 'day' then true
           when 'morning' then p_from < public.leave_split(p_employee, p_date)
           when 'afternoon' then p_to > public.leave_split(p_employee, p_date)
           else false end
$$;

-- Is a month's pay approved between two days (its leave is then fixed)?
create function public.leave_pay_locked(p_business uuid, p_from date, p_to date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from payroll_runs r
                 where r.business_id = p_business and r.status <> 'generated'
                   and r.period between to_char(p_from, 'YYYY-MM') and to_char(p_to, 'YYYY-MM'))
$$;

-- May the signed-in person see this person's leave? Themselves, the owner and managers of their branch, payroll.
create function public.can_see_leave(p_employee uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from employees e join members m on m.id = e.member_id
                 where e.id = p_employee and m.user_id = auth.uid() and m.active)
      or exists (select 1 from employees e
                 join members m on m.business_id = e.business_id and m.user_id = auth.uid() and m.active
                 where e.id = p_employee
                   and (public.role_level(m.role, 'viewPayroll') is not null
                        or (public.role_level(m.role, 'manageRoster') is not null
                            and e.branch_id in (select public.my_branch_ids()))))
$$;

-- The owner, or a manager of the person's branch, deciding someone else's leave (a manager's own goes to the owner).
create function public.leave_manager(e public.employees) returns public.members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(e.branch_id, 'manageRoster');
begin
  if m.role <> 'owner' and e.member_id = m.id then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return m;
end;
$$;

-- The leave year a day falls in: from 1 January, or from the person's joining date each year when the salon picked it.
create function public.leave_year(p_employee uuid, p_on date, out year_from date, out year_to date)
language plpgsql stable security definer set search_path = public as $$
declare
  e employees;
  v_mode text;
  n int;
begin
  select * into e from employees where id = p_employee;
  select leave_year_from into v_mode from businesses where id = e.business_id;
  if v_mode = 'joining' and p_on >= e.started_on then
    n := extract(year from p_on)::int - extract(year from e.started_on)::int;
    if (e.started_on + make_interval(years => n))::date > p_on then
      n := n - 1;
    end if;
    year_from := (e.started_on + make_interval(years => n))::date;
    year_to := (e.started_on + make_interval(years => n + 1))::date - 1;
  else
    year_from := date_trunc('year', p_on)::date;
    year_to := (date_trunc('year', p_on) + interval '1 year - 1 day')::date;
  end if;
end;
$$;

-- Days of a leave between two days that count towards the yearly days: every day, or (Working Days Only) the days
-- that are not the person's Day Off. Someone with no roster has no Day Off. A half day is half.
create function public.leave_days(l public.leaves, p_counts text, p_from date, p_to date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when l.half is null then 1.0 else 0.5 end), 0)
  from generate_series(greatest(l.start_date, p_from), least(l.end_date, p_to), interval '1 day') g(d)
  where p_counts = 'every_day'
     or not exists (select 1 from rosters r where r.employee_id = l.employee_id)
     or exists (select 1 from rosters r where r.employee_id = l.employee_id and r.weekday = extract(dow from g.d)::int)
$$;

-- A new or changed leave's checks: a type that is on, days in the person's time with the salon (up to a year ahead),
-- a half day on one day, no other leave on those days (a morning and an afternoon may share one), and no approved pay.
create function public.leave_checked(e public.employees, p_type uuid, p_start date, p_end date, p_half text,
                                     p_except uuid) returns public.leave_types
language plpgsql stable security definer set search_path = public as $$
declare
  t leave_types;
begin
  select * into t from leave_types where id = p_type and business_id = e.business_id;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not t.active then
    raise exception 'leave_type_off' using errcode = '22023';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 365 or p_start < e.started_on
     or (e.left_on is not null and p_end > e.left_on) or p_start > public.business_today(e.business_id) + 366
     or (p_half is not null and (p_half not in ('morning', 'afternoon') or p_end <> p_start)) then
    raise exception 'leave_dates' using errcode = '22023';
  end if;
  if exists (select 1 from leaves l
             where l.employee_id = e.id and l.status in ('requested', 'approved') and l.id is distinct from p_except
               and l.start_date <= p_end and l.end_date >= p_start
               and not (l.half is not null and p_half is not null and l.half <> p_half)) then
    raise exception 'leave_overlaps' using errcode = '23P01';
  end if;
  if public.leave_pay_locked(e.business_id, p_start, p_end) then
    raise exception 'leave_pay_approved' using errcode = '22023';
  end if;
  return t;
end;
$$;

-- What alerts and the activity say about a leave.
create function public.leave_alert_data(l public.leaves) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', e.full_name, 'type_key', case when t.name is null then t.key end,
                            'type', public.leave_type_label(t), 'from', l.start_date, 'to', l.end_date, 'half', l.half)
  from employees e, leave_types t where e.id = l.employee_id and t.id = l.leave_type_id
$$;

revoke execute on function public.leave_type_label(public.leave_types), public.leave_split(uuid, date),
  public.leave_on(uuid, date), public.on_leave(uuid, date, int, int), public.leave_pay_locked(uuid, date, date),
  public.can_see_leave(uuid), public.leave_manager(public.employees), public.leave_year(uuid, date),
  public.leave_days(public.leaves, text, date, date),
  public.leave_checked(public.employees, uuid, date, date, text, uuid), public.leave_alert_data(public.leaves)
  from public, anon, authenticated;

-- ── Settings (owner) ─────────────────────────────────────────────────────────────────────────────────────────
-- Add or change a leave type: name (a starter with no name keeps its name in each reader's language), pay, how its
-- yearly days count, on or off. Types are never deleted (past leave points at them); one switched off is not offered.
create function public.save_leave_type(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t leave_types;
  m members;
  v_name text;
  v_pay text;
  v_counts text;
begin
  if nullif(p ->> 'id', '') is not null then
    select * into t from leave_types where id = (p ->> 'id')::uuid for update;
    if t.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    m := public.require_can_business(t.business_id, 'manageStaff');
  else
    m := public.require_can_business((p ->> 'business_id')::uuid, 'manageStaff');
  end if;
  -- What is left out stays as it is; an empty name gives a starter back its name in each reader's language.
  v_name := case when p ? 'name' then nullif(btrim(p ->> 'name'), '') else t.name end;
  v_pay := coalesce(p ->> 'pay', t.pay, 'full');
  v_counts := coalesce(p ->> 'counts', t.counts, 'every_day');
  if v_pay not in ('full', 'half', 'none') or v_counts not in ('every_day', 'working_days') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if (t.id is null or t.key is null) and v_name is null then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if char_length(v_name) > 40 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  if v_name is not null and exists (select 1 from leave_types x where x.business_id = m.business_id
                                     and lower(btrim(x.name)) = lower(v_name) and x.id is distinct from t.id) then
    raise exception 'leave_type_exists' using errcode = '23505';
  end if;
  if t.id is null then
    insert into leave_types (business_id, name, pay, counts, sort)
    values (m.business_id, v_name, v_pay, v_counts,
            coalesce((select max(sort) from leave_types where business_id = m.business_id), 0) + 1)
    returning * into t;
  else
    update leave_types set name = v_name, pay = v_pay, counts = v_counts,
                           active = coalesce((p ->> 'active')::boolean, active)
    where id = t.id returning * into t;
  end if;
  perform public.write_audit(m.business_id, null, m.id, 'save', 'leave_type', t.id,
    'Saved leave type ' || public.leave_type_label(t));
  return t.id;
end;
$$;

-- When the leave year starts: 1 January, or each person's joining date.
create function public.set_leave_year(p_business uuid, p_from text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'manageStaff');
begin
  if p_from not in ('january', 'joining') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update businesses set leave_year_from = p_from where id = p_business;
  perform public.write_audit(p_business, null, m.id, 'update', 'business', p_business,
    case when p_from = 'joining' then 'Leave year starts on each person''s joining date'
         else 'Leave year starts on 1 January' end);
end;
$$;

-- Days per year for a person and type (null: nothing counted), and this leave year's change by hand.
create function public.set_leave_allowance(p_employee uuid, p_type uuid, p_days numeric, p_adjust numeric default 0)
returns void
language plpgsql security definer set search_path = public as $$
declare
  e employees;
  t leave_types;
  m members;
  y record;
  v_old numeric;
begin
  select * into e from employees where id = p_employee;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(e.business_id, 'manageStaff');
  select * into t from leave_types where id = p_type and business_id = e.business_id;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if (p_days is not null and (p_days < 0 or p_days > 366 or p_days * 2 <> floor(p_days * 2)))
     or coalesce(p_adjust, 0) not between -366 and 366 or coalesce(p_adjust, 0) * 2 <> floor(coalesce(p_adjust, 0) * 2) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  select days into v_old from leave_allowances where employee_id = e.id and leave_type_id = t.id;
  if p_days is null then
    delete from leave_allowances where employee_id = e.id and leave_type_id = t.id;
  else
    insert into leave_allowances (employee_id, leave_type_id, business_id, days) values (e.id, t.id, e.business_id, p_days)
    on conflict (employee_id, leave_type_id) do update set days = excluded.days;
  end if;
  if p_days is distinct from v_old then
    perform public.write_audit(e.business_id, e.branch_id, m.id, 'update', 'employee', e.id,
      case when p_days is null then 'Stopped counting ' || public.leave_type_label(t) || ' days for ' || e.full_name
           else 'Set ' || public.leave_type_label(t) || ' days per year for ' || e.full_name || ': '
                || trim_scale(p_days)::text end);
  end if;
  y := public.leave_year(e.id, public.business_today(e.business_id));
  select days into v_old from leave_adjustments where employee_id = e.id and leave_type_id = t.id and year_from = y.year_from;
  if coalesce(p_adjust, 0) = 0 then
    delete from leave_adjustments where employee_id = e.id and leave_type_id = t.id and year_from = y.year_from;
  else
    insert into leave_adjustments (employee_id, leave_type_id, business_id, year_from, days)
    values (e.id, t.id, e.business_id, y.year_from, p_adjust)
    on conflict (employee_id, leave_type_id, year_from) do update set days = excluded.days;
  end if;
  if coalesce(p_adjust, 0) <> coalesce(v_old, 0) then
    perform public.write_audit(e.business_id, e.branch_id, m.id, 'update', 'employee', e.id,
      'Changed ' || public.leave_type_label(t) || ' days for ' || e.full_name || ' this leave year by '
      || trim_scale(coalesce(p_adjust, 0))::text);
  end if;
end;
$$;

-- ── Days used and left ───────────────────────────────────────────────────────────────────────────────────────
-- Per type, in the leave year of a day (today by default): days per year, the change by hand, days used (approved),
-- days asked for and not decided, and days left (null when the type has no days per year for this person).
create function public.leave_balances(p_employee uuid, p_on date default null)
returns table (leave_type_id uuid, key text, name text, pay text, counts text, active boolean, allowance numeric,
               adjust numeric, used numeric, requested numeric, remaining numeric, year_from date, year_to date)
language plpgsql stable security definer set search_path = public as $$
declare
  e employees;
  y record;
begin
  select * into e from employees x where x.id = p_employee;
  if e.id is null or not public.can_see_leave(e.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  y := public.leave_year(e.id, coalesce(p_on, public.business_today(e.business_id)));
  return query
    select t.id, t.key, t.name, t.pay, t.counts, t.active, a.days, coalesce(j.days, 0), u.used, u.requested,
           case when a.days is not null then a.days + coalesce(j.days, 0) - u.used end, y.year_from, y.year_to
    from leave_types t
    left join leave_allowances a on a.employee_id = e.id and a.leave_type_id = t.id
    left join leave_adjustments j on j.employee_id = e.id and j.leave_type_id = t.id and j.year_from = y.year_from
    cross join lateral (
      select coalesce(sum(public.leave_days(l, t.counts, y.year_from, y.year_to)) filter (where l.status = 'approved'), 0)
               as used,
             coalesce(sum(public.leave_days(l, t.counts, y.year_from, y.year_to)) filter (where l.status = 'requested'), 0)
               as requested
      from leaves l
      where l.employee_id = e.id and l.leave_type_id = t.id and l.status in ('approved', 'requested')
        and l.start_date <= y.year_to and l.end_date >= y.year_from) u
    where t.business_id = e.business_id and (t.active or a.days is not null or u.used > 0 or u.requested > 0)
    order by t.sort, t.created_at;
end;
$$;

-- ── Asking for, adding and deciding leave ────────────────────────────────────────────────────────────────────
-- The signed-in person's own request: type, first and last day, a half day (morning or afternoon), a note. It alerts
-- the owner and the managers of their branch; a manager's own request goes to the owner only.
create function public.request_leave(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e employees;
  m members;
  t leave_types;
  l leaves;
begin
  select x.* into e from employees x join members mm on mm.id = x.member_id
  where mm.user_id = auth.uid() and mm.active and x.active
    and (nullif(p ->> 'business_id', '') is null or x.business_id = (p ->> 'business_id')::uuid)
  limit 1;
  if e.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into m from members where id = e.member_id;
  t := public.leave_checked(e, (p ->> 'leave_type_id')::uuid, (p ->> 'start_date')::date,
                            coalesce((p ->> 'end_date')::date, (p ->> 'start_date')::date),
                            nullif(p ->> 'half', ''), null);
  insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, half, pay, status, note,
                      requested_by)
  values (e.business_id, e.branch_id, e.id, t.id, (p ->> 'start_date')::date,
          coalesce((p ->> 'end_date')::date, (p ->> 'start_date')::date), nullif(p ->> 'half', ''), t.pay, 'requested',
          nullif(btrim(p ->> 'note'), ''), m.id)
  returning * into l;
  perform public.notify(e.business_id, e.branch_id,
    case when m.role = 'manager' then array['owner']::member_role[] else array['owner', 'manager']::member_role[] end,
    'leave_requested', 'Leave request', e.full_name || ': ' || public.leave_type_label(t), 'leave', l.id,
    public.leave_alert_data(l), 'leave:' || l.id || ':requested');
  perform public.write_audit(e.business_id, e.branch_id, m.id, 'create', 'leave', l.id,
    'Asked for leave: ' || public.leave_type_label(t) || ', ' || to_char(l.start_date, 'YYYY-MM-DD') || ' to '
    || to_char(l.end_date, 'YYYY-MM-DD')
    || case l.half when 'morning' then ' (morning)' when 'afternoon' then ' (afternoon)' else '' end);
  return l.id;
end;
$$;

-- The person's bookings and waiting visits on a leave's days (that half only for a half day), to move them.
create function public.leave_bookings(p_id uuid)
returns table (appointment_id uuid, scheduled_at timestamptz, duration_min int, customer_name text, status text)
language plpgsql stable security definer set search_path = public as $$
declare
  l leaves;
  tz text;
begin
  select * into l from leaves where id = p_id;
  if l.id is null or not public.can_see_leave(l.employee_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  tz := public.branch_tz(l.branch_id);
  return query
    select a.id, a.scheduled_at, a.duration_min, a.customer_name, a.status::text
    from appointments a
    cross join lateral (select (a.scheduled_at at time zone tz) as at_local) x
    where a.employee_id = l.employee_id and a.status in ('booked', 'waiting')
      and x.at_local::date between l.start_date and l.end_date
      and (l.half is null
           or (l.half = 'morning' and extract(hour from x.at_local) * 60 + extract(minute from x.at_local)
                                      < public.leave_split(l.employee_id, l.start_date))
           or (l.half = 'afternoon' and extract(hour from x.at_local) * 60 + extract(minute from x.at_local) + a.duration_min
                                        > public.leave_split(l.employee_id, l.start_date)))
    order by a.scheduled_at;
end;
$$;

-- The owner or a manager adds leave for someone (approved at once; pay as the type unless set). The answer lists the
-- person's bookings on those days, to move.
create function public.add_leave(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e employees;
  m members;
  t leave_types;
  l leaves;
  v_pay text;
begin
  select * into e from employees where id = (p ->> 'employee_id')::uuid and active;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.leave_manager(e);
  t := public.leave_checked(e, (p ->> 'leave_type_id')::uuid, (p ->> 'start_date')::date,
                            coalesce((p ->> 'end_date')::date, (p ->> 'start_date')::date),
                            nullif(p ->> 'half', ''), null);
  v_pay := coalesce(nullif(p ->> 'pay', ''), t.pay);
  if v_pay not in ('full', 'half', 'none') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, half, pay, status, note,
                      requested_by, decided_by, decided_at)
  values (e.business_id, e.branch_id, e.id, t.id, (p ->> 'start_date')::date,
          coalesce((p ->> 'end_date')::date, (p ->> 'start_date')::date), nullif(p ->> 'half', ''), v_pay, 'approved',
          nullif(btrim(p ->> 'note'), ''), m.id, m.id, now())
  returning * into l;
  perform public.notify_member(e.member_id, e.branch_id, 'leave_added', 'Leave added for you',
    public.leave_type_label(t), 'leave', l.id, public.leave_alert_data(l), 'leave:' || l.id || ':added', null);
  perform public.write_audit(e.business_id, e.branch_id, m.id, 'create', 'leave', l.id,
    'Added leave for ' || e.full_name || ': ' || public.leave_type_label(t) || ', ' || to_char(l.start_date, 'YYYY-MM-DD')
    || ' to ' || to_char(l.end_date, 'YYYY-MM-DD')
    || case l.half when 'morning' then ' (morning)' when 'afternoon' then ' (afternoon)' else '' end
    || case l.pay when 'half' then ' — half pay' when 'none' then ' — no pay' else '' end);
  return jsonb_build_object('id', l.id,
    'bookings', coalesce((select jsonb_agg(to_jsonb(b)) from public.leave_bookings(l.id) b), '[]'));
end;
$$;

-- Approve (pay as asked, or changed here) or decline a request, with an alert back to the person.
create function public.decide_leave(p_id uuid, p_approve boolean, p_pay text default null, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l leaves;
  e employees;
  m members;
  t leave_types;
begin
  select * into l from leaves where id = p_id for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into e from employees where id = l.employee_id;
  m := public.leave_manager(e);
  if l.status <> 'requested' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_approve then
    -- The type may have been switched off since; the days are checked again.
    select * into t from leave_types where id = l.leave_type_id;
    if public.leave_pay_locked(l.business_id, l.start_date, l.end_date) then
      raise exception 'leave_pay_approved' using errcode = '22023';
    end if;
    if exists (select 1 from leaves x where x.employee_id = l.employee_id and x.status = 'approved' and x.id <> l.id
                 and x.start_date <= l.end_date and x.end_date >= l.start_date
                 and not (x.half is not null and l.half is not null and x.half <> l.half)) then
      raise exception 'leave_overlaps' using errcode = '23P01';
    end if;
    if coalesce(p_pay, l.pay) not in ('full', 'half', 'none') then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
    update leaves set status = 'approved', pay = coalesce(p_pay, l.pay), decided_by = m.id, decided_at = now(),
                      decision_note = nullif(btrim(p_note), ''), updated_at = now()
    where id = l.id returning * into l;
  else
    select * into t from leave_types where id = l.leave_type_id;
    update leaves set status = 'declined', decided_by = m.id, decided_at = now(),
                      decision_note = nullif(btrim(p_note), ''), updated_at = now()
    where id = l.id returning * into l;
  end if;
  perform public.end_alerts('leave', l.id, array['leave_requested']);
  perform public.notify_member(e.member_id, e.branch_id,
    case when p_approve then 'leave_approved' else 'leave_declined' end,
    case when p_approve then 'Leave approved' else 'Leave declined' end, public.leave_type_label(t), 'leave', l.id,
    public.leave_alert_data(l) || jsonb_build_object('note', l.decision_note),
    'leave:' || l.id || ':' || l.status, null);
  perform public.write_audit(e.business_id, e.branch_id, m.id, case when p_approve then 'approve' else 'decline' end,
    'leave', l.id,
    case when p_approve then 'Approved leave for ' else 'Declined leave for ' end || e.full_name || ': '
    || public.leave_type_label(t) || ', ' || to_char(l.start_date, 'YYYY-MM-DD') || ' to '
    || to_char(l.end_date, 'YYYY-MM-DD')
    || case l.half when 'morning' then ' (morning)' when 'afternoon' then ' (afternoon)' else '' end
    || case when not p_approve then '' when l.pay = 'half' then ' — half pay' when l.pay = 'none' then ' — no pay'
            else '' end);
  return jsonb_build_object('id', l.id, 'bookings',
    case when p_approve then coalesce((select jsonb_agg(to_jsonb(b)) from public.leave_bookings(l.id) b), '[]')
         else '[]'::jsonb end);
end;
$$;

-- Pay on one leave (full, half or none), so "first days full pay, then half" can be followed by hand.
create function public.change_leave_pay(p_id uuid, p_pay text) returns void
language plpgsql security definer set search_path = public as $$
declare
  l leaves;
  e employees;
  m members;
  t leave_types;
begin
  select * into l from leaves where id = p_id for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into e from employees where id = l.employee_id;
  m := public.leave_manager(e);
  if p_pay not in ('full', 'half', 'none') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if l.status not in ('requested', 'approved') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if l.pay = p_pay then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;
  if public.leave_pay_locked(l.business_id, l.start_date, l.end_date) then
    raise exception 'leave_pay_approved' using errcode = '22023';
  end if;
  select * into t from leave_types where id = l.leave_type_id;
  update leaves set pay = p_pay, updated_at = now() where id = l.id returning * into l;
  perform public.write_audit(e.business_id, e.branch_id, m.id, 'update', 'leave', l.id,
    'Changed leave pay for ' || e.full_name || ': ' || public.leave_type_label(t) || ', '
    || to_char(l.start_date, 'YYYY-MM-DD') || ' to ' || to_char(l.end_date, 'YYYY-MM-DD')
    || case l.pay when 'half' then ' — half pay' when 'none' then ' — no pay' else ' — full pay' end);
end;
$$;

-- Withdraw a request (the person), or cancel a leave (the owner or a manager; the person is told). Kept, not deleted.
create function public.cancel_leave(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  l leaves;
  e employees;
  m members;
  t leave_types;
  v_own boolean;
begin
  select * into l from leaves where id = p_id for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into e from employees where id = l.employee_id;
  select * into m from members where business_id = l.business_id and user_id = auth.uid() and active;
  v_own := m.id is not null and e.member_id = m.id;
  if not (v_own and l.status = 'requested') then
    m := public.leave_manager(e);
  end if;
  if l.status not in ('requested', 'approved') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if l.status = 'approved' and public.leave_pay_locked(l.business_id, l.start_date, l.end_date) then
    raise exception 'leave_pay_approved' using errcode = '22023';
  end if;
  select * into t from leave_types where id = l.leave_type_id;
  update leaves set status = 'cancelled', decided_by = m.id, decided_at = now(),
                    decision_note = coalesce(nullif(btrim(p_reason), ''), decision_note), updated_at = now()
  where id = l.id returning * into l;
  perform public.end_alerts('leave', l.id, array['leave_requested']);
  if not v_own then
    perform public.notify_member(e.member_id, e.branch_id, 'leave_cancelled', 'Leave cancelled',
      public.leave_type_label(t), 'leave', l.id, public.leave_alert_data(l), 'leave:' || l.id || ':cancelled', null);
  end if;
  perform public.write_audit(e.business_id, e.branch_id, m.id, 'cancel', 'leave', l.id,
    case when v_own then 'Withdrew a leave request: ' else 'Cancelled leave for ' || e.full_name || ': ' end
    || public.leave_type_label(t) || ', ' || to_char(l.start_date, 'YYYY-MM-DD') || ' to '
    || to_char(l.end_date, 'YYYY-MM-DD'));
end;
$$;

-- Who is on leave in a branch on a day (anyone working there: the calendar and booking), without types or notes.
create function public.leave_day(p_branch uuid, p_date date)
returns table (employee_id uuid, leave text, split_min int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select e.id, x.leave, public.leave_split(e.id, p_date)
    from employees e cross join lateral (select public.leave_on(e.id, p_date) as leave) x
    where e.branch_id = p_branch and e.active and x.leave is not null;
end;
$$;

-- Reports → Leave (owner and accountant): per person and type, days taken in the month and in its leave year, the
-- days per year and the days left.
create function public.report_leave(p_branch uuid, p_month text)
returns table (employee_id uuid, full_name text, leave_type_id uuid, key text, name text, month_days numeric,
               year_days numeric, allowance numeric, remaining numeric, unpaid_days numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_report(p_branch);
  b record;
begin
  if public.role_level(m.role, 'viewPayroll') is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_month !~ '^\d{4}-\d{2}$' then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  b := public.month_bounds(p_month);
  return query
    select e.id, e.full_name, t.id, t.key, t.name,
           coalesce(sum(public.leave_days(l, t.counts, b.d_from, b.d_to)) filter (where l.start_date <= b.d_to
             and l.end_date >= b.d_from), 0),
           coalesce(sum(public.leave_days(l, t.counts, y.year_from, y.year_to)), 0),
           a.days,
           case when a.days is not null then a.days + coalesce(j.days, 0)
                - coalesce(sum(public.leave_days(l, t.counts, y.year_from, y.year_to)), 0) end,
           coalesce(sum(public.leave_days(l, 'every_day', b.d_from, b.d_to)
                        * case l.pay when 'none' then 1 when 'half' then 0.5 else 0 end)
                    filter (where l.start_date <= b.d_to and l.end_date >= b.d_from), 0)
    from employees e
    cross join lateral public.leave_year(e.id, b.d_to) y
    join leaves l on l.employee_id = e.id and l.status = 'approved' and l.start_date <= y.year_to
                 and l.end_date >= least(y.year_from, b.d_from)
    join leave_types t on t.id = l.leave_type_id
    left join leave_allowances a on a.employee_id = e.id and a.leave_type_id = t.id
    left join leave_adjustments j on j.employee_id = e.id and j.leave_type_id = t.id and j.year_from = y.year_from
    where e.branch_id = p_branch
    group by e.id, e.full_name, t.id, t.key, t.name, t.sort, a.days, j.days
    order by e.full_name, t.sort;
end;
$$;

-- ── Bookings: nobody on leave is offered; Day Off can be booked anyway from the staff app ─────────────────────────
-- As in migration 158, plus: someone on leave for the slot is not counted; p_day_off counts the named person as working
-- all day (a Day Off booked anyway; leave still counts).
drop function public.book_slots(uuid, date, int, uuid, uuid);
create function public.book_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                  p_except uuid default null, p_day_off boolean default false)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  tz text := public.branch_tz(p_branch);
  v_min int := 0;
  v_len int := greatest(coalesce(p_duration, 30), 5);
  v_staff int;
  v_busy int;
  v_has_staff boolean;
begin
  select * into b from branches where id = p_branch;
  if not (extract(dow from p_date)::int in (select jsonb_array_elements_text(b.opening_hours -> 'days')::int)) then
    return;
  end if;
  v_has_staff := exists (select 1 from employees e where e.branch_id = p_branch and e.active
                           and public.takes_clients(e.role_title) and (p_employee is null or e.id = p_employee));
  while v_min + v_len <= 1440 loop
    starts_at := (p_date::timestamp + make_interval(mins => v_min)) at time zone tz;
    if starts_at > now() then
      select count(*) into v_staff from employees e
      where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
        and (p_employee is null or e.id = p_employee)
        and ((p_day_off and p_employee is not null) or public.rostered(e.id, p_date, v_min, v_min + v_len))
        and not public.on_leave(e.id, p_date, v_min, v_min + v_len);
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
revoke execute on function public.book_slots(uuid, date, int, uuid, uuid, boolean) from public, anon, authenticated;

-- Staff booking times; p_day_off: the named person's Day Off, booked anyway after the app's warning (only on a Day Off).
drop function public.available_slots(uuid, date, int, uuid);
create function public.available_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                       p_day_off boolean default false)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select * from public.book_slots(p_branch, p_date, p_duration, p_employee, null,
    p_day_off and p_employee is not null
    and exists (select 1 from rosters r where r.employee_id = p_employee)
    and not exists (select 1 from rosters r where r.employee_id = p_employee
                      and r.weekday = extract(dow from p_date)::int));
end;
$$;
revoke execute on function public.available_slots(uuid, date, int, uuid, boolean) from public, anon;
grant execute on function public.available_slots(uuid, date, int, uuid, boolean) to authenticated;

-- ── Attendance: a shift on leave is no shift (a half day keeps the other half), so nobody on leave is late or absent
-- As in migration 15, with the leave of the shift's own day taken off.
create or replace function public.shift_at(p_employee uuid, p_local timestamp, out shift_start timestamp,
                                           out shift_end timestamp)
language sql stable security definer set search_path = public as $$
  with x as (
    select x.s, x.e, x.d from (
      select (p_local::date - 1) + r.start_time as s, p_local::date + r.end_time as e, p_local::date - 1 as d, 0 as pref
      from rosters r
      where r.employee_id = p_employee and r.weekday = extract(dow from p_local::date - 1)::int
        and r.end_time <= r.start_time and p_local < p_local::date + r.end_time
      union all
      select p_local::date + r.start_time,
             p_local::date + r.end_time + case when r.end_time <= r.start_time then interval '1 day' else interval '0' end,
             p_local::date, 1
      from rosters r
      where r.employee_id = p_employee and r.weekday = extract(dow from p_local::date)::int
    ) x
    order by x.pref
    limit 1
  )
  select case when y.lv = 'morning' then greatest(x.s, x.d + make_interval(mins => y.sp)) else x.s end,
         case when y.lv = 'afternoon' then least(x.e, x.d + make_interval(mins => y.sp)) else x.e end
  from x cross join lateral (select public.leave_on(p_employee, x.d) as lv, public.leave_split(p_employee, x.d) as sp) y
  where y.lv is distinct from 'day'
$$;

-- A day's attendance (as in migration 101): "On Leave" for someone on approved leave who has not clocked in (a half
-- day: while that half lasts today); `leave` says which ('day', 'morning', 'afternoon').
drop function public.attendance_day(uuid, date);
create function public.attendance_day(p_branch uuid, p_date date default null)
returns table (employee_id uuid, full_name text, role_title text, colour text, shift_start text, shift_end text,
               status text, clock_in timestamptz, clock_out timestamptz, late boolean, late_minutes int,
               break_started_at timestamptz, break_minutes int, leave text)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager', 'cashier', 'staff', 'accountant']::member_role[]);
  v_today date := public.branch_today(p_branch);
  v_date date := coalesce(p_date, v_today);
  -- Today: the shift running now (it may have started yesterday). Other days: that day's shift.
  v_at timestamp := case when v_date = v_today then (now() at time zone public.branch_tz(p_branch))
                         else v_date + time '12:00' end;
  v_now_min int := extract(hour from v_at)::int * 60 + extract(minute from v_at)::int;
  v_grace int := coalesce((public.branch_setting(p_branch, 'late_grace_min', '10'))::text::int, 10);
begin
  return query
    select e.id, e.full_name, e.role_title, e.colour, to_char(sh.shift_start, 'HH24:MI'), to_char(sh.shift_end, 'HH24:MI'),
           case when a.no_clock_out then 'no_clock_out'
                when a.clock_out is not null then 'done'
                when br.open_since is not null then 'on_break'
                when a.id is not null then 'on_shift'
                when lv.leave = 'day'
                     or (v_date = v_today and lv.leave = 'morning' and v_now_min < lv.split)
                     or (v_date = v_today and lv.leave = 'afternoon' and v_now_min >= lv.split) then 'on_leave'
                when exists (select 1 from rosters x where x.employee_id = e.id) and sh.shift_start is null then 'off'
                -- A shift with no clock-in (owner's app check D3): absent once it has ended (or on an earlier day), late
                -- once it has started by more than the grace minutes, otherwise not in yet.
                when sh.shift_start is not null and (v_date < v_today or v_at >= sh.shift_end) then 'absent'
                when sh.shift_start is not null and v_date = v_today
                     and v_at > sh.shift_start + make_interval(mins => v_grace) then 'late_not_in'
                else 'not_in' end,
           a.clock_in, a.clock_out, coalesce(a.late, false), coalesce(a.late_minutes, 0),
           br.open_since, coalesce(br.minutes, 0), lv.leave
    from employees e
    left join lateral public.shift_at(e.id, v_at) sh on true
    left join lateral (select public.leave_on(e.id, v_date) as leave, public.leave_split(e.id, v_date) as split) lv on true
    left join attendance a on a.employee_id = e.id and a.business_date = v_date
    left join lateral (
      select max(b.started_at) filter (where b.ended_at is null) as open_since,
             floor(sum(extract(epoch from coalesce(b.ended_at, now()) - b.started_at)) / 60)::int as minutes
      from attendance_breaks b where b.attendance_id = a.id) br on true
    where e.branch_id = p_branch and e.active
      and (m.role <> 'staff' or e.member_id = m.id)
    order by e.full_name;
end;
$$;

-- ── New bookings and walk-ins refuse someone on leave (as in migration 97, plus that check) ───────────────────────
CREATE OR REPLACE FUNCTION public.create_appointment(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, case when p ->> 'kind' = 'booking' then 'book' else 'addToQueue' end);
  b branches;
  v_kind text := coalesce(p ->> 'kind', 'walk_in');
  v_id uuid;
  v_customer customers;
  v_name text;
  v_at timestamptz;
  v_local timestamp;
  v_duration int := 0;
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_room uuid := nullif(p ->> 'room_id', '')::uuid;
  v_deposit bigint := coalesce((p ->> 'deposit_minor')::bigint, 0);
  v_method payment_method := nullif(p ->> 'deposit_method', '')::payment_method;
  v_needs_room boolean := false;
  s record;
  v_service_ids uuid[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'service_ids', '[]'))::uuid), '{}');
begin
  select * into b from branches where id = v_branch;
  if v_kind not in ('walk_in', 'booking') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  -- A stylist's own (brief B2, B3): bookings for themselves while "Stylists can add bookings for themselves" is on,
  -- walk-ins for themselves or for whoever is free; no deposits.
  if m.role = 'staff' then
    if (v_kind = 'booking' and not (public.branch_control(v_branch, 'staff_book_self') #>> '{}')::boolean)
       or v_deposit > 0 then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if v_kind = 'booking' or v_employee is not null then
      v_employee := (select id from employees where member_id = m.id and active);
      if v_employee is null then
        raise exception 'not_allowed' using errcode = '42501';
      end if;
    end if;
  end if;

  if nullif(p ->> 'customer_id', '') is not null then
    -- A merged customer's booking goes to the customer kept; a deleted one is not found.
    select * into v_customer from customers
    where id = public.customer_now(b.business_id, (p ->> 'customer_id')::uuid);
    if v_customer.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_name := v_customer.name;
  else
    v_name := nullif(btrim(p ->> 'guest_name'), '');
  end if;

  for s in
    select * from services where id = any (v_service_ids) and business_id = b.business_id and status = 'active'
  loop
    v_duration := v_duration + coalesce(s.duration_min, 0) + s.buffer_min;
    v_needs_room := v_needs_room or s.requires_room;
  end loop;
  if (select count(*) from services where id = any (v_service_ids) and business_id = b.business_id and status = 'active')
     <> coalesce(array_length(v_service_ids, 1), 0) then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  if v_kind = 'booking' and coalesce(array_length(v_service_ids, 1), 0) = 0 then
    raise exception 'services_required' using errcode = '22023';
  end if;
  if v_duration = 0 then
    v_duration := 30;
  end if;

  if v_employee is not null
     and not exists (select 1 from employees where id = v_employee and branch_id = v_branch and active) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_room is not null and not exists (select 1 from rooms where id = v_room and branch_id = v_branch and active) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if public.mode_uses_rooms(b.mode) and v_needs_room and v_room is null then
    raise exception 'room_required' using errcode = '22023';
  end if;

  if v_kind = 'booking' then
    v_at := (p ->> 'scheduled_at')::timestamptz;
    if v_at is null then
      raise exception 'time_required' using errcode = '22023';
    end if;
    if exists (
      select 1 from appointments a
      where a.branch_id = v_branch and a.status in ('booked', 'waiting', 'in_progress')
        and ((v_employee is not null and a.employee_id = v_employee) or (v_room is not null and a.room_id = v_room))
        and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min))
            && tstzrange(v_at, v_at + make_interval(mins => v_duration))
    ) then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
  else
    v_at := now();
    v_deposit := 0;
  end if;

  -- Someone on approved leave then (a half day: that half) takes no new booking or walk-in (owner, Release 2).
  if v_employee is not null then
    v_local := v_at at time zone public.branch_tz(v_branch);
    if public.on_leave(v_employee, v_local::date, extract(hour from v_local)::int * 60 + extract(minute from v_local)::int,
                       extract(hour from v_local)::int * 60 + extract(minute from v_local)::int + v_duration) then
      raise exception 'on_leave' using errcode = '22023';
    end if;
  end if;

  if v_deposit < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_deposit > 0 and (v_method is null or v_method = 'bank') then
    raise exception 'deposit_method_required' using errcode = '22023';
  end if;

  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at,
                            business_date, duration_min, checked_in_at, employee_id, room_id, notes,
                            deposit_minor, deposit_status, deposit_method, created_by)
  values (b.business_id, v_branch, v_customer.id, v_name,
          case when v_kind = 'walk_in' then 'walk_in' else coalesce(nullif(p ->> 'source', ''), 'staff') end::appointment_source,
          case when v_kind = 'walk_in' then 'waiting' else 'booked' end::appointment_status,
          v_at, (v_at at time zone public.branch_tz(v_branch))::date, v_duration,
          case when v_kind = 'walk_in' then now() end, v_employee, v_room, nullif(btrim(p ->> 'notes'), ''),
          v_deposit, case when v_deposit > 0 then 'held' else 'none' end::deposit_status,
          case when v_deposit > 0 then v_method end, m.id)
  returning id into v_id;

  insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
  select v_id, s2.id, s2.name, v_employee, coalesce(s2.duration_min, 0), s2.price_minor
  from services s2 where s2.id = any (v_service_ids);

  if v_deposit > 0 then
    perform public.post_journal(b.business_id, v_branch, public.branch_today(v_branch), 'deposit', v_id,
      'Deposit taken', m.id,
      jsonb_build_array(jsonb_build_object('account', public.method_account(v_method), 'debit', v_deposit),
                        jsonb_build_object('account', 'deposits_held', 'credit', v_deposit)));
  end if;

  perform public.write_audit(b.business_id, v_branch, m.id, 'create', 'appointment', v_id,
    case when v_kind = 'walk_in' then 'Added walk-in ' else 'Booked ' end || coalesce(v_name, 'guest'));
  return v_id;
end;
$function$;

-- ── Pay: unpaid and half-paid leave days lower the base pay at the day rate ──────────────────────────────────────
alter table public.payroll_lines add column leave_minor bigint not null default 0 check (leave_minor >= 0);

-- Quarter days of base pay a person's approved leave takes in a month (a day with no pay 4, with half pay 2; a half day
-- half that), only on days they were with the salon.
create function public.leave_quarters(e public.employees, p_period text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((case l.pay when 'none' then 4 when 'half' then 2 else 0 end / case when l.half is null then 1 else 2 end)
                      * greatest(0, least(l.end_date, b.d_to, coalesce(e.left_on, b.d_to))
                                    - greatest(l.start_date, b.d_from, e.started_on) + 1)), 0)::int
  from leaves l, public.month_bounds(p_period) b
  where l.employee_id = e.id and l.status = 'approved' and l.pay <> 'full'
    and l.start_date <= b.d_to and l.end_date >= b.d_from
$$;
revoke execute on function public.leave_quarters(public.employees, text) from public, anon, authenticated;

-- As in migration 98, with leave: base = salary × (days employed − days lost to leave) ÷ days in the month, rounded half
-- up once; leave_minor is what leave took (the base for the days employed less the base paid).
drop function public.payroll_figures(uuid, text);
create function public.payroll_figures(p_business uuid, p_period text)
returns table (employee_id uuid, branch_id uuid, base_minor bigint, commission_minor bigint, bonus_minor bigint,
               deductions_minor bigint, advances_minor bigint, net_minor bigint, wps_status text,
               days_employed int, days_in_month int, leave_minor bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  e employees;
  v_days int;
  v_quarters int;
  v_month_days int := extract(day from (to_date(p_period, 'YYYY-MM') + interval '1 month - 1 day'))::int;
  v_full bigint;
  v_base bigint;
  v_comm bigint;
  v_bonus bigint;
  v_ded bigint;
  v_outstanding bigint;
  v_adv bigint;
  v_gross bigint;
begin
  for e in select * from employees where business_id = p_business order by full_name loop
    v_days := public.days_employed(e, p_period);
    v_quarters := greatest(0, v_days * 4 - case when v_days > 0 then public.leave_quarters(e, p_period) else 0 end);
    -- Salary × days ÷ days in the month, rounded half up (whole months pay the salary exactly).
    v_full := (e.base_salary_minor * v_days * 2 + v_month_days) / (2 * v_month_days);
    v_base := (e.base_salary_minor * v_quarters * 2 + 4 * v_month_days) / (8 * v_month_days);
    v_comm := public.commission_for(e.id, p_period);
    select coalesce(sum(a.amount_minor) filter (where a.kind = 'bonus'), 0),
           coalesce(sum(a.amount_minor) filter (where a.kind = 'deduction'), 0)
      into v_bonus, v_ded
    from payroll_adjustments a where a.employee_id = e.id and a.period = p_period and a.status = 'posted';
    -- Advances not yet recovered by an approved month (this one's included).
    v_outstanding := coalesce((select sum(a.amount_minor) from payroll_adjustments a
                               where a.employee_id = e.id and a.kind = 'advance' and a.status = 'posted'
                                 and a.period <= p_period), 0)
                   - coalesce((select sum(l.advances_minor) from payroll_lines l join payroll_runs x on x.id = l.run_id
                               where l.employee_id = e.id and x.status <> 'generated' and x.period < p_period), 0);
    -- A whole month of unpaid leave still has its line, so the payslip shows it.
    continue when v_full = 0 and v_comm = 0 and v_bonus = 0 and v_ded = 0 and v_outstanding <= 0;
    v_ded := least(v_ded, v_base + v_comm + v_bonus);
    v_gross := v_base + v_comm + v_bonus - v_ded;
    v_adv := least(greatest(v_outstanding, 0), v_gross);
    employee_id := e.id; branch_id := e.branch_id; base_minor := v_base; commission_minor := v_comm;
    bonus_minor := v_bonus; deductions_minor := v_ded; advances_minor := v_adv; net_minor := v_gross - v_adv;
    wps_status := case when e.wps_required then 'required' else 'na' end;
    days_employed := v_days; days_in_month := v_month_days; leave_minor := v_full - v_base;
    return next;
  end loop;
end;
$$;
revoke execute on function public.payroll_figures(uuid, text) from public, anon, authenticated;

create or replace function public.generate_payroll(p_business uuid, p_period text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members;
  r payroll_runs;
begin
  m := public.require_can_business(p_business, 'runPayroll');
  if p_period !~ '^\d{4}-\d{2}$' or p_period > to_char(public.business_today(p_business), 'YYYY-MM') then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  select * into r from payroll_runs where business_id = p_business and period = p_period for update;
  if r.status in ('approved', 'paid') then
    raise exception 'payroll_approved' using errcode = '22023';
  end if;
  if r.id is null then
    insert into payroll_runs (business_id, period, generated_by) values (p_business, p_period, m.id) returning * into r;
  else
    -- A draft is only figures: replace them.
    delete from payroll_lines where run_id = r.id;
    update payroll_runs set generated_by = m.id, generated_at = now() where id = r.id;
  end if;
  insert into payroll_lines (run_id, business_id, branch_id, employee_id, base_minor, commission_minor, bonus_minor,
                             deductions_minor, advances_minor, net_minor, wps_status, days_employed, days_in_month,
                             leave_minor)
  select r.id, p_business, f.branch_id, f.employee_id, f.base_minor, f.commission_minor, f.bonus_minor,
         f.deductions_minor, f.advances_minor, f.net_minor, f.wps_status, f.days_employed, f.days_in_month, f.leave_minor
  from public.payroll_figures(p_business, p_period) f;
  perform public.write_audit(p_business, null, m.id, 'generate', 'payroll_run', r.id,
    'Generated payroll ' || p_period || ': net ' || public.fmt_money(
      coalesce((select sum(net_minor) from payroll_lines where run_id = r.id), 0)::bigint));
  return r.id;
end;
$function$;

-- The stored lines no longer match what the month comes to now (leave included).
create or replace function public.payroll_stale(p_run uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select * from payroll_runs where id = p_run),
  now_ as (select f.employee_id, f.base_minor, f.commission_minor, f.bonus_minor, f.deductions_minor, f.advances_minor,
                  f.net_minor, f.leave_minor
           from r, public.payroll_figures(r.business_id, r.period) f),
  saved as (select l.employee_id, l.base_minor, l.commission_minor, l.bonus_minor, l.deductions_minor, l.advances_minor,
                   l.net_minor, l.leave_minor
            from payroll_lines l where l.run_id = p_run)
  select exists (select * from now_ except select * from saved) or exists (select * from saved except select * from now_)
$$;

-- As in migration 80, counting leave decided or changed after the work-out among the changes.
create or replace function public.payroll_changes(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r payroll_runs;
  v_changes int;
  v_missed jsonb;
begin
  select * into r from payroll_runs where id = p_run;
  if r.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not public.has_role(r.business_id, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- What came in after the work-out: the month's sales and refunds, its pay changes and its leave.
  v_changes := (select count(*) from sales s where s.business_id = r.business_id and s.created_at > r.generated_at
                  and to_char(s.business_date, 'YYYY-MM') = r.period)
             + (select count(*) from refunds f where f.business_id = r.business_id and f.created_at > r.generated_at
                  and to_char(f.business_date, 'YYYY-MM') = r.period)
             + (select count(*) from payroll_adjustments a where a.business_id = r.business_id
                  and a.created_at > r.generated_at and a.period <= r.period)
             + (select count(*) from leaves l where l.business_id = r.business_id and l.updated_at > r.generated_at
                  and l.status in ('approved', 'cancelled') and l.decided_at is not null
                  and to_char(l.start_date, 'YYYY-MM') <= r.period and to_char(l.end_date, 'YYYY-MM') >= r.period);
  -- An approved month: the commission on its sales saved after the work-out, by person.
  select coalesce(jsonb_agg(jsonb_build_object('employee_id', x.employee_id, 'full_name', x.full_name,
                                               'commission_minor', x.missed) order by x.full_name), '[]')
    into v_missed
  from (select e.id as employee_id, e.full_name, sum(sl.commission_minor)::bigint as missed
        from sale_lines sl join sales s on s.id = sl.sale_id join employees e on e.id = sl.employee_id
        where r.status <> 'generated' and s.business_id = r.business_id and s.created_at > r.generated_at
          and to_char(s.business_date, 'YYYY-MM') = r.period
        group by e.id, e.full_name having sum(sl.commission_minor) > 0) x;
  return jsonb_build_object(
    'generated_at', r.generated_at,
    'stale', r.status = 'generated' and public.payroll_stale(r.id),
    'changes', v_changes,
    'missed', v_missed,
    'missed_minor', (select coalesce(sum((m ->> 'commission_minor')::bigint), 0) from jsonb_array_elements(v_missed) m));
end;
$$;

-- The payslip's extras (as in migration 99), plus the month's approved leave by type and pay (every day counts).
create or replace function public.pay_extras(p_employee uuid, p_period text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b record;
begin
  if p_period !~ '^\d{4}-\d{2}$' then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if not public.can_see_pay(p_employee) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  b := public.month_bounds(p_period);
  return jsonb_build_object(
    'tips_minor',
      coalesce((select sum(s.tip_minor) from sales s where s.tip_employee_id = p_employee
                and s.business_date between b.d_from and b.d_to), 0)
      - coalesce((select sum(r.tip_minor) from refunds r join sales s on s.id = r.sale_id
                  where s.tip_employee_id = p_employee and r.business_date between b.d_from and b.d_to), 0),
    'days_worked', (select count(*) from attendance a where a.employee_id = p_employee
                    and a.business_date between b.d_from and b.d_to),
    'late_days', (select count(*) from attendance a where a.employee_id = p_employee and a.late
                  and a.business_date between b.d_from and b.d_to),
    'leave', coalesce((
      select jsonb_agg(jsonb_build_object('key', t.key, 'name', t.name, 'pay', x.pay, 'days', x.days)
                       order by t.sort, t.created_at, x.pay)
      from (select l.leave_type_id, l.pay, sum(public.leave_days(l, 'every_day', b.d_from, b.d_to)) as days
            from leaves l
            where l.employee_id = p_employee and l.status = 'approved' and l.start_date <= b.d_to
              and l.end_date >= b.d_from
            group by l.leave_type_id, l.pay) x
      join leave_types t on t.id = x.leave_type_id), '[]'));
end;
$$;

-- ── The salon's backup and a person's data ────────────────────────────────────────────────────────────────────
-- As in migration 150, with the leave tables.
create or replace function public.export_files()
returns table (file text, parent text, fk text, sort text)
language sql immutable set search_path = public as $$
  select * from (values
    ('businesses', null, null, 'id'),
    ('branches', null, null, 'id'), ('members', null, null, 'id'), ('customers', null, null, 'id'),
    ('service_categories', null, null, 'id'), ('services', null, null, 'id'), ('rooms', null, null, 'id'),
    ('appointments', null, null, 'id'), ('sales', null, null, 'id'), ('refunds', null, null, 'id'),
    ('refund_requests', null, null, 'id'), ('expense_categories', null, null, 'id'), ('expenses', null, null, 'id'),
    ('suppliers', null, null, 'id'), ('purchase_bills', null, null, 'id'), ('supplier_payments', null, null, 'id'),
    ('stock_movements', null, null, 'id'), ('stock_counts', null, null, 'id'), ('rosters', null, null, 'employee_id'),
    ('attendance', null, null, 'id'), ('payroll_runs', null, null, 'id'), ('payroll_lines', null, null, 'id'),
    ('payroll_adjustments', null, null, 'id'), ('tip_payouts', null, null, 'id'), ('cash_closings', null, null, 'id'),
    ('compliance_documents', null, null, 'id'), ('hygiene_logs', null, null, 'id'), ('accounts', null, null, 'id'),
    ('journal_entries', null, null, 'id'), ('periods', null, null, 'month'), ('audit_log', null, null, 'id'),
    ('access_history', null, null, 'id'),
    -- Gift cards and full tax invoices (global tax brief, Part B).
    ('gift_cards', null, null, 'id'), ('gift_card_uses', null, null, 'id'), ('tax_invoices', null, null, 'id'),
    -- Staff leave (Release 2, Part A).
    ('leave_types', null, null, 'id'), ('leaves', null, null, 'id'), ('leave_allowances', null, null, 'employee_id'),
    ('leave_adjustments', null, null, 'employee_id'),
    ('sale_lines', 'sales', 'sale_id', 'id'), ('sale_payments', 'sales', 'sale_id', 'id'),
    ('appointment_services', 'appointments', 'appointment_id', 'id'),
    ('service_recipe_items', 'services', 'service_id', 'service_id'),
    ('purchase_bill_lines', 'purchase_bills', 'bill_id', 'id'), ('journal_lines', 'journal_entries', 'entry_id', 'id'),
    ('employees', null, null, null), ('inventory', null, null, null)
  ) f(file, parent, fk, sort)
$$;

-- As in migration 150; a staff member's file has their leave too.
create or replace function public.admin_person_export(p_business uuid, p_kind text, p_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  e employees;
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_kind = 'customer' then
    if not exists (select 1 from customers c where c.id = p_id and c.business_id = p_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'customer', (select jsonb_agg(to_jsonb(c)) from customers c where c.id = p_id),
      'customer_notes', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]'::jsonb) from customer_notes n where n.customer_id = p_id),
      'appointments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.scheduled_at), '[]'::jsonb) from appointments a where a.customer_id = p_id),
      'appointment_services', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from appointment_services s
                               join appointments a on a.id = s.appointment_id where a.customer_id = p_id),
      'sales', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb) from sales s where s.customer_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l join sales s on s.id = l.sale_id where s.customer_id = p_id),
      -- Full tax invoices of their sales, and gift cards in their name (global tax brief, Part B).
      'tax_invoices', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb) from tax_invoices t
                       join sales s on s.id = t.sale_id where s.customer_id = p_id),
      'gift_cards', (select coalesce(jsonb_agg(to_jsonb(g) order by g.created_at), '[]'::jsonb) from gift_cards g where g.customer_id = p_id),
      'gift_card_uses', (select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at), '[]'::jsonb) from gift_card_uses u
                         join gift_cards g on g.id = u.gift_card_id where g.customer_id = p_id));
  elsif p_kind = 'staff' then
    select * into e from employees x where x.id = p_id and x.business_id = p_business;
    if e.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'employee', jsonb_build_array(to_jsonb(e)),
      'login', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'username', m.username, 'role', m.role,
                  'display_name', m.display_name, 'phone', m.phone, 'active', m.active, 'created_at', m.created_at)), '[]'::jsonb)
                from members m where m.id = e.member_id),
      'rosters', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from rosters r where r.employee_id = p_id),
      'attendance', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from attendance a where a.employee_id = p_id),
      'payroll_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from payroll_lines l where l.employee_id = p_id),
      'payroll_adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from payroll_adjustments a where a.employee_id = p_id),
      'tip_payouts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from tip_payouts t where t.employee_id = p_id),
      'compliance_documents', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from compliance_documents d where d.employee_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l where l.employee_id = p_id),
      'access_history', (select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from access_history h
                         where e.member_id is not null and h.member_id = e.member_id),
      'leaves', (select coalesce(jsonb_agg(to_jsonb(l) order by l.start_date), '[]'::jsonb) from leaves l where l.employee_id = p_id),
      'leave_allowances', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from leave_allowances a where a.employee_id = p_id),
      'leave_adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from leave_adjustments a where a.employee_id = p_id));
  else
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  perform public.platform_audit_write('data:person_export', p_business, p_kind || ' ' || left(p_id::text, 8), null,
    jsonb_build_object('kind', p_kind, 'reason', v_reason));
  return v_out;
end;
$$;

-- A staff member's data erased: the notes on their leave go too (the days stay, as their pay does).
create function public.on_employee_erased_leave() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update leaves set note = null, decision_note = null where employee_id = new.id;
  return null;
end;
$$;
create trigger employees_erased_leave after update of erased_at on public.employees
  for each row when (old.erased_at is null and new.erased_at is not null)
  execute function public.on_employee_erased_leave();
revoke execute on function public.on_employee_erased_leave() from public, anon, authenticated;

-- ── Function access ────────────────────────────────────────────────────────────────────────────────────────────
revoke execute on function public.save_leave_type(jsonb), public.set_leave_year(uuid, text),
  public.set_leave_allowance(uuid, uuid, numeric, numeric), public.leave_balances(uuid, date),
  public.request_leave(jsonb), public.leave_bookings(uuid), public.add_leave(jsonb),
  public.decide_leave(uuid, boolean, text, text), public.change_leave_pay(uuid, text), public.cancel_leave(uuid, text),
  public.leave_day(uuid, date), public.report_leave(uuid, text), public.attendance_day(uuid, date) from public, anon;
grant execute on function public.save_leave_type(jsonb), public.set_leave_year(uuid, text),
  public.set_leave_allowance(uuid, uuid, numeric, numeric), public.leave_balances(uuid, date),
  public.request_leave(jsonb), public.leave_bookings(uuid), public.add_leave(jsonb),
  public.decide_leave(uuid, boolean, text, text), public.change_leave_pay(uuid, text), public.cancel_leave(uuid, text),
  public.leave_day(uuid, date), public.report_leave(uuid, text), public.attendance_day(uuid, date) to authenticated;
