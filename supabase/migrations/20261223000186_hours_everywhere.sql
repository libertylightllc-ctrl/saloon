-- Special Hours, part 3 of 3 (owner's brief and answers of 22 Dec 2026): everything that follows the hours. New bookings
-- on a closed day or in a break are refused, bookings that no longer fit are listed, the booking page tells customers,
-- closed days raise no "not closed" alert and take no leave day of a "Working Days Only" type, and the calendar, the
-- roster and Home can read the hours. Nothing recorded changes, and nothing cancels a booking by itself.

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

-- ── New bookings ──────────────────────────────────────────────────────────────────────────────────────────────────
-- Staff bookings are refused on a closed day, outside hours that were set, or in a break. Walk-ins never are.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$  if v_deposit < 0 then$o$,
  $n$  if v_kind = 'booking' and public.hours_problem(v_branch, v_employee, v_at, v_duration) is not null then
    raise exception '%', case public.hours_problem(v_branch, v_employee, v_at, v_duration)
      when 'closed' then 'salon_closed' when 'break' then 'salon_break' else 'outside_hours' end using errcode = '22023';
  end if;

  if v_deposit < 0 then$n$);

-- Without rosters the booking page offers 09:00 to 23:30, unless the branch has said its hours for that day.
select pg_temp.patch('public.public_booking_slots(text, date, uuid[], uuid)',
  $o$and (v_rostered or s.slot between$o$,
  $n$and (v_rostered or public.hours_known(b.id, p_date) or s.slot between$n$);
select pg_temp.patch('public.public_booking_move_slots(text, date)',
  $o$and (v_rostered or s.slot between$o$,
  $n$and (v_rostered or public.hours_known(b.id, p_date) or s.slot between$n$);

-- ── What is coming ────────────────────────────────────────────────────────────────────────────────────────────────
-- The Special Hours running now or starting within p_days, each with its own dates (a yearly one: this time's dates).
-- No staff names, so the booking page can show it.
create function public.hours_ahead(p_branch uuid, p_days int) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select public.branch_today(p_branch) as d)
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'group_id', s.group_id, 'kind', s.kind, 'name', s.name,
                              'holiday', s.holiday, 'names', s.names, 'from', x.f, 'to', x.t, 'hours', s.hours, 'friday_hours', s.friday_hours,
                              'day_end_min', s.day_end_min, 'estimated', s.estimated, 'repeats', s.repeats)
                            order by x.f, x.t, s.id), '[]'::jsonb)
  from t, special_hours s cross join lateral (
    select y.f, y.t from (
      select (s.from_date + make_interval(years => n))::date as f,
             least((s.to_date + make_interval(years => n))::date, coalesce(s.repeat_until, 'infinity'::date)) as t
      from generate_series(0, case when s.repeats
                                   then greatest(extract(year from t.d)::int - extract(year from s.from_date)::int, 0) + 1
                                   else 0 end) n) y
    where y.t >= y.f and y.t >= t.d and y.f <= t.d + p_days
    order by y.f limit 1) x
  where s.branch_id = p_branch and s.removed_at is null
$$;

-- For the app: the list (400 days ahead) with the people who have other hours, the breaks and the usual hours.
create function public.branch_hours_list(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'today', public.branch_today(p_branch),
    'special', (select coalesce(jsonb_agg(h || jsonb_build_object(
                  'staff', coalesce((select jsonb_agg(jsonb_build_object('employee_id', y.employee_id, 'name', e.full_name,
                                                                         'hours', y.hours) order by e.full_name)
                                     from special_hours_staff y join employees e on e.id = y.employee_id
                                     where y.special_id = (h ->> 'id')::uuid), '[]'),
                  'branches', (select jsonb_agg(z.branch_id) from special_hours z
                               where z.group_id = (h ->> 'group_id')::uuid and z.removed_at is null
                                 and public.can_use_branch(z.branch_id)
                                 and (z.repeats or z.to_date >= public.branch_today(z.branch_id)))) order by o), '[]')
                from jsonb_array_elements(public.hours_ahead(p_branch, 400)) with ordinality u(h, o)),
    'breaks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'employee_id', k.employee_id, 'key', k.key,
                                 'name', k.name, 'weekdays', k.weekdays, 'from_min', k.from_min, 'to_min', k.to_min)
                                 order by k.from_min, k.id)
                        from branch_breaks k where k.branch_id = p_branch and k.removed_at is null), '[]'),
    'week', coalesce((select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'hours', w.hours) order by w.weekday)
                      from branch_week_hours w where w.branch_id = p_branch), '[]'));
end;
$$;

-- For the calendar, the queue and the roster: each day from p_from to p_to (at most 62): its entry, its open times when
-- they are known, its breaks, when it starts, and on a day with Special Hours when each person works.
create function public.branch_hours(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  return (select jsonb_agg(jsonb_build_object(
      'date', x.d, 'starts_at', public.day_starts_at(p_branch, x.d),
      'start_min', public.day_end_on(p_branch, x.d - 1), 'end_min', 1440 + public.day_end_on(p_branch, x.d),
      'special', case when (x.s).id is not null then jsonb_build_object('id', (x.s).id, 'kind', (x.s).kind, 'name', (x.s).name,
                                                       'holiday', (x.s).holiday, 'names', (x.s).names,
                                                       'estimated', (x.s).estimated) end,
      'open', case when public.hours_known(p_branch, x.d) then public.hours_json(public.open_hours(p_branch, x.d)) end,
      'breaks', coalesce((select jsonb_agg(jsonb_build_object('employee_id', k.employee_id, 'key', k.key, 'name', k.name,
                                             'from_min', k.from_min, 'to_min', k.to_min) order by k.from_min)
                          from branch_breaks k where k.branch_id = p_branch and k.removed_at is null
                            and extract(dow from x.d)::int = any (k.weekdays)), '[]'),
      'staff', case when (x.s).id is not null then
                 (select jsonb_object_agg(e.id, public.hours_json(public.works_on(e.id, x.d)))
                  from employees e where e.branch_id = p_branch and e.active) end) order by x.d)
    from (select g::date as d, public.special_on(p_branch, g::date) as s
          from generate_series(p_from, p_to, interval '1 day') g) x);
end;
$$;

-- ── Bookings that no longer fit ───────────────────────────────────────────────────────────────────────────────────
-- Bookings still to come that fall on a closed day, outside the hours, in a break, or when that person is off. The app
-- lists them after a change with Move, Cancel and a WhatsApp message.
create function public.hours_bookings(p_branch uuid) returns table (id uuid, scheduled_at timestamptz, duration_min int,
  customer_name text, staff_name text, has_phone boolean, reason text, told_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  m members := public.require_can(p_branch, 'manageHours');
begin
  return query
    select a.id, a.scheduled_at, a.duration_min, coalesce(c.name, a.customer_name), e.full_name,
           nullif(btrim(coalesce(c.phone, '')), '') is not null, x.why,
           (select max(b.sent_at) from booking_messages b where b.appointment_id = a.id and b.kind = 'hours')
    from appointments a
    left join customers c on c.id = a.customer_id
    left join employees e on e.id = a.employee_id
    cross join lateral (select public.hours_problem(p_branch, a.employee_id, a.scheduled_at, a.duration_min) as why) x
    where a.branch_id = p_branch and a.status = 'booked' and a.scheduled_at > now() and x.why is not null
    order by a.scheduled_at, a.id;
end;
$$;

-- When the salon's own change of hours is the reason, the customer loses nothing: a deposit goes back however late the
-- booking is cancelled, and the customer may still change or cancel it on their own page.
create function public.salon_changed_hours(a public.appointments) returns boolean
language sql stable security definer set search_path = public as $$
  select a.status = 'booked' and a.scheduled_at > now()
     and public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at, a.duration_min) is not null
$$;
revoke execute on function public.salon_changed_hours(public.appointments) from public, anon, authenticated;
select pg_temp.patch('public.cancel_appointment(uuid, text, boolean, uuid)',
  $o$    v_outcome := case when now() < a.scheduled_at - make_interval(hours => v_cutoff) then$o$,
  $n$    v_outcome := case when now() < a.scheduled_at - make_interval(hours => v_cutoff) or public.salon_changed_hours(a) then$n$);
select pg_temp.patch('public.public_booking_cancel(text)',
  $o$  if now() > a.scheduled_at - make_interval(hours => v_cutoff) then$o$,
  $n$  if now() > a.scheduled_at - make_interval(hours => v_cutoff) and not public.salon_changed_hours(a) then$n$);
select pg_temp.patch('public.customer_may_change(appointments)',
  $o$     and now() <= a.scheduled_at
                  - make_interval(hours => coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12))$o$,
  $n$     and (now() <= a.scheduled_at
                  - make_interval(hours => coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12))
          or public.salon_changed_hours(a))$n$);

-- Two more messages: "our hours changed, please choose another time" and "your booking was cancelled".
alter table public.booking_messages drop constraint booking_messages_kind_check;
alter table public.booking_messages add constraint booking_messages_kind_check
  check (kind in ('confirmed', 'reminder', 'changed', 'hours', 'cancelled'));
select pg_temp.patch('public.log_booking_message(uuid, text, text)',
  $o$if a.status <> 'booked' then$o$,
  $n$if a.status <> 'booked' and not (a.status = 'cancelled' and p_kind = 'cancelled') then$n$,
  $o$p_kind not in ('confirmed', 'reminder', 'changed')$o$,
  $n$p_kind not in ('confirmed', 'reminder', 'changed', 'hours', 'cancelled')
     or (p_kind = 'cancelled' and a.status <> 'cancelled')$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$    'receipt_language', b.receipt_language,$o$,
  $n$    'receipt_language', b.receipt_language,
    'hours_problem', case when a.status = 'booked' then
      public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at, a.duration_min) end,$n$);

-- ── The booking page ──────────────────────────────────────────────────────────────────────────────────────────────
-- The days a customer can pick in the next 30, and the notice from 14 days before until the last day.
create function public.open_dates(p_branch uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.d order by x.d), '[]'::jsonb)
  from (select public.branch_today(p_branch) + n as d from generate_series(0, 30) n) x
  where not isempty(public.open_hours(p_branch, x.d))
$$;
select pg_temp.patch('public.public_booking_page(text)',
  $o$      'country_code', bu.country_code, 'today', public.branch_today(b.id),$o$,
  $n$      'country_code', bu.country_code, 'today', public.branch_today(b.id),
      'open_dates', public.open_dates(b.id), 'notices', public.hours_ahead(b.id, 14),$n$);
select pg_temp.patch('public.public_booking(text)',
  $o$and now() <= a.scheduled_at - make_interval(hours => v_cutoff),$o$,
  $n$and (now() <= a.scheduled_at - make_interval(hours => v_cutoff) or public.salon_changed_hours(a)),$n$,
  $o$      'today', public.branch_today(b.id)));$o$,
  $n$      'today', public.branch_today(b.id), 'open_dates', public.open_dates(b.id),
      'notices', public.hours_ahead(b.id, 14)));$n$);

-- ── Attendance and leave ──────────────────────────────────────────────────────────────────────────────────────────
-- On a closed day nobody is "not in yet", with or without a roster.
select pg_temp.patch('public.attendance_day(uuid, date)',
  $o$when exists (select 1 from rosters x where x.employee_id = e.id) and sh.shift_start is null then 'off'$o$,
  $n$when sh.shift_start is null and (exists (select 1 from rosters x where x.employee_id = e.id)
                                                or isempty(public.works_on(e.id, v_date))) then 'off'$n$);

-- Nobody is told of a long wait while the salon is on a break. If the client still waits when it ends, the front desk
-- is told then.
select pg_temp.patch('public.notify_long_waits(timestamp with time zone)',
  $o$    where ap.status = 'waiting' and ap.wait_notified_at is null and ap.checked_in_at is not null$o$,
  $n$    where ap.status = 'waiting' and ap.wait_notified_at is null and ap.checked_in_at is not null
      and not public.on_break_now(ap.branch_id, p_now)$n$);

-- A type on "Working Days Only" does not count a closed day or a day the person has off in Special Hours. "Every Day"
-- types, and pay, count every day as before.
create or replace function public.leave_days(l public.leaves, p_counts text, p_from date, p_to date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when l.half is null then 1.0 else 0.5 end), 0)
  from generate_series(greatest(l.start_date, p_from), least(l.end_date, p_to), interval '1 day') g(d)
  where p_counts = 'every_day'
     or ((not exists (select 1 from rosters r where r.employee_id = l.employee_id)
          or exists (select 1 from rosters r where r.employee_id = l.employee_id and r.weekday = extract(dow from g.d)::int))
         and ((public.special_on(l.branch_id, g.d::date)).id is null or not isempty(public.works_on(l.employee_id, g.d::date))))
$$;

-- ── Cash closing ──────────────────────────────────────────────────────────────────────────────────────────────────
-- A closed day needs no closing, unless there was a cash sale: any other cash moved that day is in the next day's
-- expected cash.
create function public.no_closing_needed(p_branch uuid, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.special_on(p_branch, p_date)).kind = 'closed', false)
     and not exists (select 1 from sales s join sale_payments y on y.sale_id = s.id
                     where s.branch_id = p_branch and s.business_date = p_date and y.method = 'cash')
$$;
select pg_temp.patch('public.owner_control(uuid)',
  $o$where e.branch_id = p_branch and e.business_date > v_today - 30 and e.business_date < v_today) d
      where not exists$o$,
  $n$where e.branch_id = p_branch and e.business_date > v_today - 30 and e.business_date < v_today) d
      where not public.no_closing_needed(p_branch, d.day) and not exists$n$);
select pg_temp.patch('public.dashboard_today(uuid)',
  $o$                                                                v_today - 8)) d), '[]'),$o$,
  $n$                                                                v_today - 8)) d
                               where not public.no_closing_needed(p_branch, d.day)), '[]'),$n$,
  $o$                                                                '-infinity'::date)) d)),$o$,
  $n$                                                                '-infinity'::date)) d
                               where not public.no_closing_needed(p_branch, d.day))),$n$);
select pg_temp.patch('public.help_setup_checks_for(uuid, text)',
  $o$and exists (select 1 from sales where branch_id = p_branch and business_date = yesterday)$o$,
  $n$and exists (select 1 from sales where branch_id = p_branch and business_date = yesterday)
     and not public.no_closing_needed(p_branch, yesterday)$n$);
select pg_temp.patch('public.closing_preview(uuid, date)',
  $o$    'is_today', v_date = v_today,$o$,
  $n$    'is_today', v_date = v_today,
    'closed_day', coalesce((public.special_on(p_branch, v_date)).kind = 'closed', false),$n$);

-- ── The salon's own backup ────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.export_files()',
  $o$    ('leave_adjustments', null, null, 'employee_id'),$o$,
  $n$    ('leave_adjustments', null, null, 'employee_id'),
    -- Special Hours, breaks, usual hours and when the day ends.
    ('special_hours', null, null, 'id'), ('special_hours_staff', null, null, 'special_id'),
    ('branch_breaks', null, null, 'id'), ('branch_week_hours', null, null, 'branch_id'),
    ('branch_day_rules', null, null, 'branch_id'),$n$);

revoke execute on function public.hours_ahead(uuid, int), public.open_dates(uuid), public.no_closing_needed(uuid, date)
  from public, anon, authenticated;
revoke execute on function public.branch_hours_list(uuid), public.branch_hours(uuid, date, date),
  public.hours_bookings(uuid) from public, anon;
grant execute on function public.branch_hours_list(uuid), public.branch_hours(uuid, date, date),
  public.hours_bookings(uuid) to authenticated;
