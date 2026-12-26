-- Release 7 A-1, part 1 of 4: Booking Rules and Approve Bookings First (the owner's plan, 27 Dec 2026).
--   1. Booking Rules, for each branch: the notice an online booking needs, and how many days ahead the page books. A branch
--      with nothing saved keeps today's rules: 30 minutes and 30 days.
--   2. Approve Bookings First, off until switched on: an online booking waits for the salon. Its time is held for some hours,
--      never past one hour before the visit; then the time is free again.
-- No row is changed. Without a saved rule every function gives what it gave before.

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


-- ── 1. The rules ────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.booking_rules (
  branch_id uuid primary key references public.branches (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  min_notice_min int not null default 30 check (min_notice_min between 0 and 10080),   -- up to 7 days
  days_ahead int not null default 30 check (days_ahead between 1 and 180),
  approve_first boolean not null default false,
  answer_hours int not null default 12 check (answer_hours between 1 and 48),
  waitlist_on boolean not null default false,   -- Join The Waitlist on the booking page (part 4)
  updated_at timestamptz not null default now()
);
alter table public.booking_rules enable row level security;
revoke all on public.booking_rules from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.booking_rules from authenticated;
grant select on public.booking_rules to authenticated;
create policy "members read booking rules" on public.booking_rules for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
create trigger booking_rules_broadcast after insert or update on public.booking_rules
  for each row execute function public.broadcast_change('branch');

create function public.book_days(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select r.days_ahead from booking_rules r where r.branch_id = p_branch), 30)
$$;
create function public.book_notice(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select r.min_notice_min from booking_rules r where r.branch_id = p_branch), 30)
$$;
-- For the booking page: nothing while nothing is saved, so an unchanged salon's page stays the same.
create function public.book_rules_json(p_branch uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('days_ahead', r.days_ahead, 'min_notice_min', r.min_notice_min,
                     'approve_first', r.approve_first, 'answer_hours', r.answer_hours,
                     'waitlist', r.waitlist_on and public.plan_has(r.business_id, 'waitlist'))
                   from booking_rules r where r.branch_id = p_branch), '{}'::jsonb)
$$;

-- The owner, as with online booking itself.
create function public.save_booking_rules(p_branch uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  o booking_rules;
  n booking_rules;
begin
  perform public.require_plan(m.business_id);
  perform 1 from branches where id = p_branch for update;
  select * into o from booking_rules where branch_id = p_branch;
  if coalesce((p ->> 'min_notice_min')::int, -1) not between 0 and 10080 or coalesce((p ->> 'days_ahead')::int, 0) not between 1 and 180
     or coalesce((p ->> 'answer_hours')::int, 12) not between 1 and 48 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if coalesce((p ->> 'waitlist_on')::boolean, false) and o.waitlist_on is not true
     and public.plan_locks_apply() and not public.plan_has(m.business_id, 'waitlist') then
    raise exception 'plan_feature: waitlist' using errcode = 'PT402';
  end if;
  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on)
  values (p_branch, m.business_id, (p ->> 'min_notice_min')::int, (p ->> 'days_ahead')::int,
          coalesce((p ->> 'approve_first')::boolean, false), coalesce((p ->> 'answer_hours')::int, 12),
          coalesce((p ->> 'waitlist_on')::boolean, false))
  on conflict (branch_id) do update set min_notice_min = excluded.min_notice_min, days_ahead = excluded.days_ahead,
    approve_first = excluded.approve_first, answer_hours = excluded.answer_hours, waitlist_on = excluded.waitlist_on, updated_at = now()
  returning * into n;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Changed the booking rules',
    case when o.branch_id is not null then to_jsonb(o) - array['branch_id', 'business_id', 'updated_at'] end,
    to_jsonb(n) - array['branch_id', 'business_id', 'updated_at']);
end;
$$;

-- The two limits, where the page works out its free times (a new booking, Change Time, pets, several pets).
select pg_temp.patch('public.public_booking_slots(text,date,uuid[],uuid,boolean)',
  $o$p_date > public.branch_today(b.id) + 30 then$o$, $n$p_date > public.branch_today(b.id) + public.book_days(b.id) then$n$,
  $o$make_interval(mins => 30 + v_travel)$o$, $n$make_interval(mins => public.book_notice(b.id) + v_travel)$n$);
select pg_temp.patch('public.public_booking_move_slots(text,date)',
  $o$p_date > public.branch_today(b.id) + 30 then$o$, $n$p_date > public.branch_today(b.id) + public.book_days(b.id) then$n$,
  $o$s.starts_at >= now() + interval '30 minutes'$o$, $n$s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))$n$,
  $o$make_interval(mins => 30 + public.travel_before(a.id))$o$, $n$make_interval(mins => public.book_notice(b.id) + public.travel_before(a.id))$n$);
select pg_temp.patch('public.public_group_times(text,date)',
  $o$p_date > public.branch_today(g.branch_id) + 30$o$, $n$p_date > public.branch_today(g.branch_id) + public.book_days(g.branch_id)$n$,
  $o$s.starts_at >= now() + interval '30 minutes'$o$, $n$s.starts_at >= now() + make_interval(mins => public.book_notice(g.branch_id))$n$);
select pg_temp.patch('public.public_pet_slots(jsonb)',
  $o$v_date > public.branch_today(b.id) + 30 or$o$, $n$v_date > public.branch_today(b.id) + public.book_days(b.id) or$n$,
  $o$make_interval(mins => 30 + public.home_travel_min(b.id))$o$, $n$make_interval(mins => public.book_notice(b.id) + public.home_travel_min(b.id))$n$,
  $o$public.pet_times(b.id, v_date, v_wants) s
      where s.starts_at >= now() + interval '30 minutes'$o$,
  $n$public.pet_times(b.id, v_date, v_wants) s
      where s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))$n$,
  $o$array_fill(v_employee, array[cardinality(v_lengths)])) s
    where s.starts_at >= now() + interval '30 minutes'$o$,
  $n$array_fill(v_employee, array[cardinality(v_lengths)])) s
    where s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))$n$);
select pg_temp.patch('public.open_dates(uuid)',
  $o$generate_series(0, 30) n$o$, $n$generate_series(0, greatest(30, public.book_days(p_branch))) n$n$);
select pg_temp.patch('public.public_booking_page(text)',
  $o$'tax_name', b.tax_name),
    'categories'$o$, $n$'tax_name', b.tax_name) || public.book_rules_json(b.id),
    'categories'$n$);

-- ── 2. Approve Bookings First ───────────────────────────────────────────────────────────────────────────────────────
-- A request is a booking like any other (status booked), so its time is held; these two say it still waits for the salon.
alter table public.appointments
  add column approval text check (approval in ('waiting', 'approved', 'declined', 'timed_out')),
  add column approval_until timestamptz;
create index appointments_approval on public.appointments (approval_until) where approval = 'waiting';

-- Until when a request is held: the salon's hours, never past one hour before the visit, but at least 15 minutes to answer.
create function public.approval_deadline(p_at timestamptz, p_hours int) returns timestamptz
language sql stable set search_path = public as $$
  select greatest(least(now() + make_interval(hours => p_hours), p_at - interval '1 hour'), least(now() + interval '15 minutes', p_at))
$$;

create function public.set_approval() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_hours int;
begin
  if tg_op = 'INSERT' then
    -- Booked by the customer on the booking page; what the team adds is never asked about.
    if new.source = 'app' and new.status = 'booked' and new.created_by is null and new.import_id is null then
      select r.answer_hours into v_hours from booking_rules r where r.branch_id = new.branch_id and r.approve_first;
      if v_hours is not null then
        new.approval := 'waiting';
        new.approval_until := public.approval_deadline(new.scheduled_at, v_hours);
      end if;
    end if;
    return new;
  end if;
  if old.approval = 'waiting' and new.approval = 'waiting' then
    if new.status not in ('booked', 'cancelled') then
      new.approval := 'approved';   -- the customer is here: that is a yes
      new.approval_until := null;
    elsif new.status = 'booked' and new.scheduled_at is distinct from old.scheduled_at then
      new.approval_until := least(old.approval_until, public.approval_deadline(new.scheduled_at, 48));
    end if;
  end if;
  return new;
end;
$$;
create trigger appointments_approval_set before insert or update on public.appointments
  for each row execute function public.set_approval();

-- Confirm or decline: the owner, a manager or the front desk; pets booked together are answered together.
create function public.answer_booking(p_id uuid, p_yes boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'book');
  v_ids uuid[];
  x appointments;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_yes is null or length(coalesce(p_reason, '')) > 300 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if a.status <> 'booked' or a.approval is distinct from 'waiting' then
    raise exception 'already_answered' using errcode = '22023';
  end if;
  v_ids := array(select o.id from appointments o where (o.id = a.id or o.group_id = a.group_id) and o.status = 'booked' and o.approval = 'waiting'
                 order by o.id for update);
  for x in select * from appointments where id = any (v_ids) order by scheduled_at, id loop
    if p_yes then
      update appointments set approval = 'approved', approval_until = null, updated_at = now() where id = x.id;
      perform public.end_alerts('appointment', x.id, array['booking_request']);
      -- Now the booked stylist knows it is theirs.
      perform public.notify_member((select e.member_id from employees e where e.id = x.employee_id), x.branch_id, 'new_booking', 'New booking',
        coalesce(x.customer_name, 'A guest') || ' · ' || to_char(x.scheduled_at at time zone public.branch_tz(x.branch_id), 'Dy DD Mon HH24:MI'),
        'appointment', x.id, jsonb_build_object('customer', x.customer_name, 'at', x.scheduled_at, 'source', x.source),
        'approved:' || x.id, x.scheduled_at);
    else
      update appointments set approval = 'declined', approval_until = null, status = 'cancelled',
        cancel_reason = coalesce(nullif(btrim(p_reason), ''), 'Declined by the salon'), updated_at = now()
      where id = x.id;
    end if;
    perform public.write_audit(x.business_id, x.branch_id, m.id, 'update', 'appointment', x.id,
      case when p_yes then 'Confirmed the booking request of ' else 'Declined the booking request of ' end || coalesce(x.customer_name, 'a guest')
      || case when p_yes then '' else coalesce(': ' || nullif(btrim(p_reason), ''), '') end);
  end loop;
end;
$$;

-- Requests nobody answered in time: the time is free again, for all pets of one request together.
create function public.end_late_requests() returns int
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  n int := 0;
begin
  for a in select x.* from appointments x
           where x.approval = 'waiting' and x.status = 'booked'
             and (x.approval_until <= now()
                  or (x.group_id is not null and exists (select 1 from appointments y where y.group_id = x.group_id and y.approval = 'waiting'
                                                           and y.status = 'booked' and y.approval_until <= now())))
           order by x.id for update skip locked loop
    update appointments set approval = 'timed_out', status = 'cancelled', cancel_reason = 'Not answered in time', updated_at = now()
    where id = a.id;
    perform public.write_audit(a.business_id, a.branch_id, null, 'update', 'appointment', a.id,
      'Booking request not answered in time: ' || coalesce(a.customer_name, 'a guest'));
    n := n + 1;
  end loop;
  return n;
end;
$$;
select cron.schedule('late-requests', '*/5 * * * *', $$select public.end_late_requests()$$);

-- The team's alerts: "Booking request" with Confirm and Decline, and one when its time ran out.
select pg_temp.patch('public.on_booking_created()',
  $o$    if new.source = 'app' then
$o$, $n$    if new.approval = 'waiting' then
      perform public.notify_online(new.business_id, new.branch_id, v_stylist, 'booking_request', 'Booking request',
        v_who || ' · ' || to_char(new.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI') || ' · confirm or decline',
        new.id, v_data || jsonb_build_object('until', new.approval_until), 'booking:' || public.alert_key(new), new.scheduled_at);
    elsif new.source = 'app' then
$n$);
select pg_temp.patch('public.on_appointment_changed()',
  $o$    if old.status = 'booked' then
      perform public.end_alerts('appointment', new.id, array['new_booking', 'online_booking', 'booking_moved', 'online_moved']);$o$,
  $n$    if old.status = 'booked' then
      perform public.end_alerts('appointment', new.id, array['new_booking', 'online_booking', 'booking_moved', 'online_moved', 'booking_request']);$n$,
  $o$    if new.status = 'cancelled' then
      if v_online then$o$,
  $n$    if new.status = 'cancelled' and old.approval = 'waiting' and new.approval in ('declined', 'timed_out') then
      -- Declined: whoever declined knows. Not answered in time: the team is told, so someone can call.
      if new.approval = 'timed_out' then
        perform public.notify_online(new.business_id, new.branch_id, v_stylist, 'request_ended', 'Booking request not answered in time',
          v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
          new.id, v_data, 'request-ended:' || public.alert_key(new), greatest(old.scheduled_at, now() + interval '2 hours'));
      end if;
    elsif new.status = 'cancelled' then
      if v_online then$n$);

-- The customer's page: waiting, confirmed, or please call. A request can be taken back at any time.
select pg_temp.patch('public.public_booking(text)',
  $o$or public.salon_changed_hours(a)),$o$, $n$or public.salon_changed_hours(a) or a.approval is not distinct from 'waiting'),$n$,
  -- Change Time offers as many days as the page does.
  $o$      'notices', public.hours_ahead(b.id, 14)))$o$,
  $n$      'notices', public.hours_ahead(b.id, 14)) || jsonb_strip_nulls(jsonb_build_object('days_ahead', public.book_rules_json(b.id) -> 'days_ahead')))$n$,
  $o$    || case when a.pet_id is not null then jsonb_build_object('pets', public.booking_pets(a)) else '{}'::jsonb end;$o$,
  $n$    || case when a.pet_id is not null then jsonb_build_object('pets', public.booking_pets(a)) else '{}'::jsonb end
    || case when a.approval is not null then jsonb_build_object('approval', a.approval, 'approval_until', a.approval_until) else '{}'::jsonb end;$n$);
select pg_temp.patch('public.public_booking_cancel(text)',
  $o$and not public.salon_changed_hours(a) then$o$, $n$and not public.salon_changed_hours(a) and a.approval is distinct from 'waiting' then$n$);

-- Messages: a request is not reminded before it is confirmed, and a declined one has its own message.
alter table public.booking_messages drop constraint booking_messages_kind_check;
alter table public.booking_messages add constraint booking_messages_kind_check
  check (kind in ('confirmed', 'reminder', 'changed', 'hours', 'cancelled', 'ready', 'declined'));
select pg_temp.patch('public.log_booking_message(uuid,text,text)',
  $o$not (a.status = 'cancelled' and p_kind = 'cancelled')$o$, $n$not (a.status = 'cancelled' and p_kind in ('cancelled', 'declined'))$n$,
  $o$'cancelled', 'ready') or (p_kind = 'ready'$o$, $n$'cancelled', 'ready', 'declined') or (p_kind = 'ready'$n$,
  $o$(p_kind = 'cancelled' and a.status <> 'cancelled')$o$,
  $n$(p_kind = 'cancelled' and a.status <> 'cancelled') or (p_kind = 'declined' and a.approval is distinct from 'declined')$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$    'id', a.id, 'status', a.status,$o$, $n$    'id', a.id, 'status', a.status, 'approval', a.approval,
    'booking_link', case when coalesce((b.settings ->> 'online_booking')::boolean, false) then b.booking_slug end,$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
  $o$    where a.branch_id = p_branch and a.business_date = v_day and a.status = 'booked'$o$,
  $n$    where a.branch_id = p_branch and a.business_date = v_day and a.status = 'booked' and a.approval is distinct from 'waiting'$n$);

revoke execute on function public.book_days(uuid), public.book_notice(uuid), public.book_rules_json(uuid), public.set_approval(),
  public.approval_deadline(timestamptz, int), public.end_late_requests() from public, anon, authenticated;
revoke execute on function public.save_booking_rules(uuid, jsonb), public.answer_booking(uuid, boolean, text) from public, anon;
grant execute on function public.save_booking_rules(uuid, jsonb), public.answer_booking(uuid, boolean, text) to authenticated;
