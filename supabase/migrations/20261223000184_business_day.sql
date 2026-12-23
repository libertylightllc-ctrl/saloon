-- Special Hours, part 1 of 3 (owner's brief and answers of 22 Dec 2026): when a business day ends, and each branch's time
-- zone.
--
-- Until now a business day was the calendar day, so a night's sales after midnight fell on the next day and nobody could
-- clock out after midnight. Now each branch may say when its day ends ("Day Ends At", midnight to 6 AM), and may have its
-- own time zone. business_day(branch, moment) is the one rule; branch_today(), and with it everything that reads it,
-- follows.
--
-- Nothing changes the day this goes live: a branch with no row in branch_day_rules ends its day at midnight in the
-- salon's time zone, as before. No row already written is changed. A new day end never moves a day that is over, and a
-- new time zone starts from the next day. Only bookings still to come are put on their right day.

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

-- ── The rules ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- From a date on: the branch's time zone (none = the salon's) and how long after midnight its day ends. The newest row
-- at or before a date counts, so days that are over keep the rule they had.
create table public.branch_day_rules (
  branch_id uuid not null references public.branches (id) on delete cascade,
  from_date date not null,
  business_id uuid not null references public.businesses (id) on delete cascade,
  timezone text,
  day_end_min int not null default 0 check (day_end_min between 0 and 360),
  set_by uuid references public.members (id) on delete set null,
  set_at timestamptz not null default now(),
  primary key (branch_id, from_date)
);
alter table public.branch_day_rules enable row level security;
create policy "salon reads day rules" on public.branch_day_rules for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
revoke all on public.branch_day_rules from anon;
revoke insert, update, delete, truncate, references, trigger on public.branch_day_rules from authenticated;
create trigger branch_day_rules_broadcast after insert or update or delete on public.branch_day_rules
  for each row execute function public.broadcast_change('business');

-- The time zone of a branch on a business day.
create function public.branch_tz_on(p_branch uuid, p_date date) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select r.timezone from branch_day_rules r where r.branch_id = p_branch and r.from_date <= p_date
                   order by r.from_date desc limit 1), bu.timezone)
  from branches b join businesses bu on bu.id = b.business_id where b.id = p_branch
$$;

-- How many minutes after midnight that day ends (part 2 adds the dates with Special Hours).
create function public.day_end_on(p_branch uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = p_branch and r.from_date <= p_date
                   order by r.from_date desc limit 1), 0)
$$;

-- The moment a business day starts: when the day before it ends.
create function public.day_starts_at(p_branch uuid, p_date date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (p_date::timestamp + make_interval(mins => public.day_end_on(p_branch, p_date - 1)))
         at time zone public.branch_tz_on(p_branch, p_date)
$$;

-- Whether a branch has anything but calendar days (part 2 adds Special Hours).
create function public.own_day_rules(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from branch_day_rules r where r.branch_id = p_branch)
$$;

-- The business day a moment belongs to: the last day that had started by then.
create function public.business_day(p_branch uuid, p_at timestamptz) returns date
language plpgsql stable security definer set search_path = public as $$
declare
  v_local date;
begin
  select (p_at at time zone bu.timezone)::date into v_local
  from branches b join businesses bu on bu.id = b.business_id where b.id = p_branch;
  if v_local is null or not public.own_day_rules(p_branch) then
    return v_local;
  end if;
  for d in reverse 2 .. -3 loop
    if public.day_starts_at(p_branch, v_local + d) <= p_at then
      return v_local + d;
    end if;
  end loop;
  return v_local;
end;
$$;

create or replace function public.branch_today(p_branch uuid) returns date
language sql stable security definer set search_path = public as $$
  select public.business_day(p_branch, now())
$$;

create or replace function public.branch_tz(p_branch uuid) returns text
language sql stable security definer set search_path = public as $$
  select public.branch_tz_on(p_branch, public.branch_today(p_branch))
$$;

-- The end of the business day a moment is in.
create or replace function public.branch_day_end(p_branch uuid, p_at timestamptz default now()) returns timestamptz
language sql stable security definer set search_path = public as $$
  select public.day_starts_at(p_branch, public.business_day(p_branch, p_at) + 1)
$$;

-- A moment as minutes after the midnight its business day began with: 1 AM on a night that ends at 4 AM is 1500.
create function public.day_minute(p_branch uuid, p_at timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select floor(extract(epoch from (p_at at time zone public.branch_tz_on(p_branch, d.day)) - d.day::timestamp) / 60)::int
  from (select public.business_day(p_branch, p_at) as day) d
$$;

-- The month a salon is in: the earliest of its branches, so a month never closes while its last night still runs.
create function public.salon_month(p_business uuid, p_at timestamptz default now()) returns text
language sql stable security definer set search_path = public as $$
  select to_char(coalesce((select min(public.business_day(b.id, p_at)) from branches b where b.business_id = p_business),
                          (p_at at time zone bu.timezone)::date), 'YYYY-MM')
  from businesses bu where bu.id = p_business
$$;

revoke execute on function public.branch_tz_on(uuid, date), public.day_end_on(uuid, date),
  public.day_starts_at(uuid, date), public.own_day_rules(uuid), public.business_day(uuid, timestamptz),
  public.day_minute(uuid, timestamptz), public.salon_month(uuid, timestamptz), public.branch_day_end(uuid, timestamptz)
  from public, anon, authenticated;

-- ── Bookings to come ──────────────────────────────────────────────────────────────────────────────────────────────
-- After the day end, the time zone or Special Hours change: bookings that have not started yet go on their right day.
-- Their time stays exactly as it was.
create function public.redate_bookings(p_branch uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update appointments a set business_date = x.day
  from (select ap.id, public.business_day(p_branch, ap.scheduled_at) as day from appointments ap
        where ap.branch_id = p_branch and ap.status = 'booked' and ap.scheduled_at > now()) x
  where a.id = x.id and a.business_date <> x.day;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.redate_bookings(uuid) from public, anon, authenticated;

-- How long after midnight the branch's usual hours run (none are kept yet: part 2 fills this in).
create function public.week_hours_end(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$ select 0 $$;
revoke execute on function public.week_hours_end(uuid) from public, anon, authenticated;

-- ── Setting it (owner) ────────────────────────────────────────────────────────────────────────────────────────────
-- p_day_end_min: minutes after midnight, 0 to 360. p_timezone: the branch's own, or empty for the salon's.
create function public.set_branch_day(p_branch uuid, p_day_end_min int, p_timezone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageBranch');
  v_today date;
  v_from date;
  v_tz text := nullif(btrim(coalesce(p_timezone, '')), '');
  v_tz_now text;
  v_own text;
  v_end_now int;
  v_salon_tz text := (select timezone from businesses where id = m.business_id);
  v_undone boolean;
begin
  perform public.require_plan(m.business_id);
  if p_day_end_min is null or p_day_end_min not between 0 and 360 or p_day_end_min % 30 <> 0 then
    raise exception 'invalid_day_end' using errcode = '22023';
  end if;
  if v_tz is not null and not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  if v_tz = v_salon_tz then
    v_tz := null;
  end if;
  if p_day_end_min < public.week_hours_end(p_branch) then
    raise exception 'day_end_too_early' using errcode = '22023';
  end if;
  perform 1 from branches where id = p_branch for update;
  v_today := public.branch_today(p_branch);
  -- What was set to start later is replaced by this.
  delete from branch_day_rules where branch_id = p_branch and from_date > v_today;
  v_undone := found;
  v_tz_now := public.branch_tz_on(p_branch, v_today);
  v_own := nullif(v_tz_now, v_salon_tz);
  v_end_now := coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = p_branch and r.from_date <= v_today
                         order by r.from_date desc limit 1), 0);

  -- The new end counts for today when today is still running by both the old and the new one; otherwise from tomorrow.
  if p_day_end_min <> v_end_now then
    v_from := case when ((v_today + 1)::timestamp + make_interval(mins => least(p_day_end_min, v_end_now)))
                        at time zone v_tz_now > now() then v_today else v_today + 1 end;
    insert into branch_day_rules (branch_id, from_date, business_id, timezone, day_end_min, set_by)
    values (p_branch, v_from, m.business_id, v_own, p_day_end_min, m.id)
    on conflict (branch_id, from_date) do update
      set day_end_min = excluded.day_end_min, set_by = excluded.set_by, set_at = now();
  end if;
  -- The new time zone counts from the next day that has not started there yet.
  if v_tz is distinct from v_own then
    v_from := v_today + 1;
    while (v_from::timestamp + make_interval(mins => public.day_end_on(p_branch, v_from - 1)))
          at time zone coalesce(v_tz, v_salon_tz) <= now() loop
      v_from := v_from + 1;
    end loop;
    insert into branch_day_rules (branch_id, from_date, business_id, timezone, day_end_min, set_by)
    values (p_branch, v_from, m.business_id, v_tz, p_day_end_min, m.id)
    on conflict (branch_id, from_date) do update
      set timezone = excluded.timezone, day_end_min = excluded.day_end_min, set_by = excluded.set_by, set_at = now();
  end if;
  -- Back to what already applies today: only the change that had not started is taken back.
  if v_from is null and v_undone then
    v_from := v_today;
  end if;
  if v_from is null then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;
  if public.branch_today(p_branch) <> v_today then
    raise exception 'day_would_move' using errcode = '22023';
  end if;
  perform public.redate_bookings(p_branch);
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
    'Day ends at ' || to_char(time '00:00' + make_interval(mins => p_day_end_min), 'HH24:MI')
    || ', time zone ' || coalesce(v_tz, v_salon_tz) || ', from ' || to_char(v_from, 'FMDD Mon YYYY'));
  return jsonb_build_object('from', v_from);
end;
$$;

-- What the app needs to know which day it is: the time zone, and when each day starts, yesterday to 40 days ahead.
create function public.branch_days(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date;
  next branch_day_rules;
begin
  if not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_today := public.branch_today(p_branch);
  select * into next from branch_day_rules r where r.branch_id = p_branch and r.from_date > v_today
  order by r.from_date limit 1;
  return jsonb_build_object(
    'today', v_today, 'timezone', public.branch_tz_on(p_branch, v_today),
    'own', public.own_day_rules(p_branch),
    'day_end_min', coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = p_branch and r.from_date <= v_today
                             order by r.from_date desc limit 1), 0),
    'next', case when next.from_date is not null then jsonb_build_object('from', next.from_date,
              'timezone', public.branch_tz_on(p_branch, next.from_date), 'day_end_min', next.day_end_min) end,
    'days', case when public.own_day_rules(p_branch) then
              (select jsonb_agg(jsonb_build_object('date', v_today + d, 'starts_at', public.day_starts_at(p_branch, v_today + d))
                                order by d) from generate_series(-1, 41) d) end);
end;
$$;
revoke execute on function public.set_branch_day(uuid, int, text), public.branch_days(uuid) from public, anon;
grant execute on function public.set_branch_day(uuid, int, text), public.branch_days(uuid) to authenticated;

-- ── Functions that worked the day out by themselves ───────────────────────────────────────────────────────────────
-- Clocking in and out: a time on this business day, so a shift can end after midnight.
select pg_temp.patch('public.clock(jsonb)',
  $o$if (v_at at time zone v_tz)::date <> v_today or v_at$o$,
  $n$if public.business_day(e.branch_id, v_at) <> v_today or v_at$n$);
select pg_temp.patch('public.close_open_shifts(timestamp with time zone)',
  $o$and at.business_date < (p_now at time zone public.branch_tz(at.branch_id))::date$o$,
  $n$and at.business_date < public.business_day(at.branch_id, p_now)$n$);
select pg_temp.patch('public.attendance_day(uuid, date)',
  $o$v_now_min int := extract(hour from v_at)::int * 60 + extract(minute from v_at)::int;$o$,
  $n$v_now_min int := floor(extract(epoch from v_at - v_date::timestamp) / 60)::int;$n$);

-- Bookings: the day of the night they are in; half-day leave by that day's minutes.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$    v_local := v_at at time zone public.branch_tz(v_branch);
    if public.on_leave(v_employee, v_local::date, extract(hour from v_local)::int * 60 + extract(minute from v_local)::int,
                       extract(hour from v_local)::int * 60 + extract(minute from v_local)::int + v_duration) then$o$,
  $n$    if public.on_leave(v_employee, public.business_day(v_branch, v_at), public.day_minute(v_branch, v_at),
                       public.day_minute(v_branch, v_at) + v_duration) then$n$,
  $o$  v_local timestamp;
$o$, '',
  $o$v_at, (v_at at time zone public.branch_tz(v_branch))::date, v_duration,$o$,
  $n$v_at, public.business_day(v_branch, v_at), v_duration,$n$);
select pg_temp.patch('public.move_appointment(uuid, timestamp with time zone, uuid, uuid)',
  $o$v_date date := (p_at at time zone tz)::date;$o$, $n$v_date date := public.business_day(a.branch_id, p_at);$n$);
select pg_temp.patch('public.public_book(jsonb)',
  $o$public.public_booking_slots(p ->> 'slug', (v_at at time zone public.branch_tz(b.id))::date, v_services, v_employee)$o$,
  $n$public.public_booking_slots(p ->> 'slug', public.business_day(b.id, v_at), v_services, v_employee)$n$,
  $o$'booked', v_at, (v_at at time zone public.branch_tz(b.id))::date,$o$,
  $n$'booked', v_at, public.business_day(b.id, v_at),$n$);
select pg_temp.patch('public.public_booking_move(text, timestamp with time zone)',
  $o$public.public_booking_move_slots(p_token, (p_at at time zone tz)::date)$o$,
  $n$public.public_booking_move_slots(p_token, public.business_day(b.id, p_at))$n$,
  $o$business_date = (p_at at time zone tz)::date, room_id$o$,
  $n$business_date = public.business_day(b.id, p_at), room_id$n$);
select pg_temp.patch('public.leave_bookings(uuid)',
  $o$x.at_local::date between l.start_date and l.end_date$o$, $n$a.business_date between l.start_date and l.end_date$n$,
  $o$cross join lateral (select (a.scheduled_at at time zone tz) as at_local) x$o$,
  $n$cross join lateral (select extract(epoch from (a.scheduled_at at time zone tz) - a.business_date::timestamp) / 60 as at_min) x$n$,
  $o$(l.half = 'morning' and extract(hour from x.at_local) * 60 + extract(minute from x.at_local)$o$,
  $n$(l.half = 'morning' and x.at_min$n$,
  $o$(l.half = 'afternoon' and extract(hour from x.at_local) * 60 + extract(minute from x.at_local) + a.duration_min$o$,
  $n$(l.half = 'afternoon' and x.at_min + a.duration_min$n$);

-- Stock by month: the same days as the sales that used it.
select pg_temp.patch('public.report_stock(uuid, text)',
  $o$  tz text := public.branch_tz(p_branch);$o$,
  $n$  v_from timestamptz := public.day_starts_at(p_branch, b.d_from);
  v_to timestamptz := public.day_starts_at(p_branch, b.d_to + 1);$n$,
  $o$filter (where (sm.created_at at time zone tz)::date < b.d_from)$o$,
  $n$filter (where sm.created_at < v_from)$n$,
  $o$sm.qty_delta > 0 and (sm.created_at at time zone tz)::date between b.d_from and b.d_to)$o$,
  $n$sm.qty_delta > 0 and sm.created_at >= v_from and sm.created_at < v_to)$n$,
  $o$sm.qty_delta < 0 and (sm.created_at at time zone tz)::date between b.d_from and b.d_to)$o$,
  $n$sm.qty_delta < 0 and sm.created_at >= v_from and sm.created_at < v_to)$n$);

-- A month is over when its last night is over.
select pg_temp.patch('public.close_period(uuid, text)',
  $o$to_char(now() at time zone (select timezone from businesses where id = p_business), 'YYYY-MM')$o$,
  $n$public.salon_month(p_business)$n$);
select pg_temp.patch('public.notify_month_ready(timestamp with time zone)',
  $o$to_char((p_now at time zone b.timezone)::date - interval '1 month', 'YYYY-MM') as month$o$,
  $n$to_char((public.salon_month(b.id, p_now) || '-01')::date - interval '1 month', 'YYYY-MM') as month$n$);

-- The branch's own time zone wherever a time is shown or sent.
select pg_temp.patch('public.booking_message(uuid)', $o$'timezone', bu.timezone$o$, $n$'timezone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.public_booking(text)', $o$'timezone', bu.timezone$o$, $n$'timezone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.public_booking_page(text)', $o$'timezone', bu.timezone$o$, $n$'timezone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.public_receipt(text)', $o$'timezone', bu.timezone$o$, $n$'timezone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.tax_snapshot_of(uuid, jsonb, text, date)',
  $o$'time_zone', bu.timezone$o$, $n$'time_zone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.refund_sale(jsonb)', $o$'time_zone', bu.timezone$o$, $n$'time_zone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.prepaid_refund(uuid, uuid, uuid, bigint, jsonb, payment_method, text, text, uuid, uuid, text, uuid)',
  $o$'time_zone', bu.timezone$o$, $n$'time_zone', public.branch_tz(b.id)$n$);
select pg_temp.patch('public.claim_pending_push(integer)',
  $o$n.created_at, n.data$o$, $n$n.created_at, n.data, n.branch_id$n$,
  $o$b.currency, b.timezone,$o$, $n$b.currency, coalesce(public.branch_tz(t.branch_id), b.timezone),$n$);
select pg_temp.patch('public.send_daily_digests(timestamp with time zone)',
  $o$v_local := p_now at time zone b.timezone;$o$, $n$v_local := p_now at time zone public.branch_tz(b.id);$n$);
