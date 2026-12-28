begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select null::text t, null::text[] c where false;
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
do $who$ begin if current_user <> 'postgres' then raise exception 'not the user expected'; end if; end $who$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns();
create temp table _n as select (select count(*) from supabase_migrations.schema_migrations) n, (select count(*) from cron.job) cj, (select count(*) from pg_policies) po;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create temp table _t as select * from pg_temp.trgs(); create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000240' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- Release 7 B-1: Remind Me (27 Dec 2026). A customer taps Remind Me on their private booking link and gets a website
-- notification one day and 2 hours before the visit. No account, no phone number, no paid service.
--   - Never between 21:00 and 8:00, salon time: a reminder that falls there is sent at 21:00 the evening before.
--   - The notification holds no name, no salon and no service: only the day and time, and it opens the private link.
--   - The device's address is kept only for this booking (at most 3 devices) and deleted one day after the visit.
--   - The times are worked out from the visit when it is sent, so a moved visit is reminded of at its new time, and a
--     cancelled one never. The functions that move or cancel a visit are not changed.
-- Send Booking Link, the other half of B-1, needs no database change. No old row is changed; the table starts empty.

-- Changes the text of an existing function in place, and stops if the old text is not there exactly once.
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

-- ── 1. The devices to remind ────────────────────────────────────────────────────────────────────────────────────────
create table public.booking_push (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- One booking, or a whole group (guests or pets) on one link.
  appointment_id uuid references public.appointments (id) on delete cascade,
  group_id uuid references public.booking_groups (id) on delete cascade,
  endpoint text not null check (length(endpoint) between 20 and 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,24}={0,2}$'),
  language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  created_at timestamptz not null default now(),
  -- The visit's time each reminder was sent for: another time is another reminder.
  day_for timestamptz,
  hours_for timestamptz,
  tries smallint not null default 0,
  next_try_at timestamptz,
  check (num_nonnulls(appointment_id, group_id) = 1),
  unique nulls not distinct (appointment_id, group_id, endpoint)
);
create index booking_push_group on public.booking_push (group_id) where group_id is not null;
-- No rules at all: nobody signed in reads or changes it, not even the salon. Only the functions below do.
alter table public.booking_push enable row level security;
revoke all on public.booking_push from anon, authenticated;

-- ── 2. When ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- The two times for a visit, moved out of the night. One day before is the same time of day, also when the clocks change.
create function public.booking_reminder_times(p_start timestamptz, p_tz text) returns table (day_at timestamptz, hours_at timestamptz)
language sql stable set search_path = public as $$
  select x[1] at time zone p_tz, x[2] at time zone p_tz
  from (select array_agg(case when t::time > '21:00' then t::date + time '21:00'
                              when t::time < '08:00' then t::date - 1 + time '21:00' else t end order by n) as x
        from (values (1, (p_start at time zone p_tz) - interval '1 day'), (2, (p_start - interval '2 hours') at time zone p_tz)) v(n, t)) y
$$;

-- What a link is for: its next visit that is still booked and that the salon has confirmed.
create function public.reminder_visit(p_appointment uuid, p_group uuid) returns table (start_at timestamptz, tz text, token text)
language sql stable security definer set search_path = public as $$
  select a.scheduled_at, public.branch_tz(a.branch_id), coalesce(g.token, a.booking_token)
  from appointments a left join booking_groups g on g.id = p_group
  where (a.id = p_appointment or a.group_id = p_group) and a.status = 'booked' and a.approval is distinct from 'waiting'
  order by a.scheduled_at, a.id limit 1
$$;

-- The reminders still to come, for the page: it says when they will ring, and has no button when there are none.
create function public.reminders_to_come(p_appointment uuid, p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t), '[]'::jsonb)
  from public.reminder_visit(p_appointment, p_group) v
  cross join lateral public.booking_reminder_times(v.start_at, v.tz) r
  cross join lateral unnest(array[r.day_at, r.hours_at]) t
  where t > now()
$$;

-- ── 3. The customer's button ────────────────────────────────────────────────────────────────────────────────────────
-- Whoever holds the private link may add this device. Pressing again keeps it current.
create function public.public_remind_me(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_language text default 'en') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  g booking_groups;
  v_times jsonb;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{24}$' or not public.web_push_endpoint_ok(p_endpoint) or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{86,88}={0,2}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{20,24}={0,2}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null then
    select * into g from booking_groups where token = p_token;
  end if;
  if a.id is null and g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_times := public.reminders_to_come(a.id, g.id);
  if jsonb_array_length(v_times) = 0 then
    raise exception 'remind_too_late' using errcode = '22023';
  end if;
  insert into booking_push (business_id, appointment_id, group_id, endpoint, p256dh, auth, language)
  values (coalesce(a.business_id, g.business_id), a.id, g.id, p_endpoint, p_p256dh, p_auth,
          case when p_language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p_language else 'en' end)
  on conflict (appointment_id, group_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, language = excluded.language;
  -- At most 3 devices for one booking: the newest stay.
  delete from booking_push p
  where p.appointment_id is not distinct from a.id and p.group_id is not distinct from g.id
    and p.id not in (select x.id from booking_push x where x.appointment_id is not distinct from a.id and x.group_id is not distinct from g.id
                     order by x.endpoint = p_endpoint desc, x.created_at desc, x.id limit 3);
  return jsonb_build_object('times', v_times);
end;
$$;

-- No reminders on this device any more.
create function public.public_remind_off(p_token text, p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from booking_push p where p.endpoint = p_endpoint
    and (p.appointment_id = (select a.id from appointments a where a.booking_token = p_token)
         or p.group_id = (select g.id from booking_groups g where g.token = p_token))
$$;

-- The private link says which reminders are still to come (nothing at all when there are none).
select pg_temp.patch('public.public_booking(text)',
  $o$    || case when a.approval is not null then$o$,
  $n$    || case when public.reminders_to_come(a.id, null) <> '[]' then jsonb_build_object('remind', public.reminders_to_come(a.id, null)) else '{}'::jsonb end
    || case when a.approval is not null then$n$);
-- One link for several people or pets: the times of the next of them.
select pg_temp.patch('public.public_group(text)',
  $o$  return public.public_booking(a.booking_token) - 'services'$o$,
  $n$  return public.public_booking(a.booking_token) - 'remind'
    || case when public.reminders_to_come(null, g.id) <> '[]' then jsonb_build_object('remind', public.reminders_to_come(null, g.id)) else '{}'::jsonb end - 'services'$n$);

-- ── 4. Sending ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Due now: its time has come, at most an hour ago, and not at night (a few minutes after 21:00 for those sent then).
-- Not for a time that had already passed when the customer pressed the button.
create function public.booking_reminders_due() returns table (id uuid, kind text, start_at timestamptz, tz text, token text)
language sql stable security definer set search_path = public as $$
  select p.id, k.kind, v.start_at, v.tz, v.token
  from booking_push p
  cross join lateral public.reminder_visit(p.appointment_id, p.group_id) v
  cross join lateral public.booking_reminder_times(v.start_at, v.tz) r
  cross join lateral (select x.kind from (values ('hours', r.hours_at, p.hours_for), ('day', r.day_at, p.day_for)) x(kind, due_at, sent_for)
                      where x.due_at <= now() and x.due_at > now() - interval '1 hour' and x.due_at >= p.created_at
                        and x.sent_for is distinct from v.start_at
                      order by x.kind desc limit 1) k
  where v.start_at > now() and (now() at time zone v.tz)::time between '08:00' and '21:10'
    and (p.next_try_at is null or p.next_try_at <= now())
    and (p.tries < 4 or p.next_try_at < now() - interval '2 hours')
$$;

-- Each is kept for this run for 2 minutes, so an overlapping run cannot send the same one. `ttl`: how many seconds the
-- push service may keep it for a phone that is off: until 21:00 or the visit, whichever is first.
create function public.take_booking_reminders(p_limit int default 100)
returns table (id uuid, kind text, start_at timestamptz, timezone text, token text, language text, web jsonb, ttl int)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select p.id from booking_push p where p.id in (select d.id from public.booking_reminders_due() d)
    order by p.next_try_at nulls first, p.created_at limit greatest(p_limit, 1) for update skip locked
  ), due as materialized (
    select d.* from public.booking_reminders_due() d join picked on picked.id = d.id
  ), taken as (
    update booking_push p
    set tries = case when p.tries >= 4 then 1 else p.tries + 1 end, next_try_at = now() + interval '2 minutes'
    from due d where p.id = d.id
    returning p.id, d.kind, d.start_at, d.tz, d.token, p.language, p.endpoint, p.p256dh, p.auth
  )
  select t.id, t.kind, t.start_at, t.tz, t.token, t.language, jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth),
         greatest(300, extract(epoch from least(t.start_at, ((now() at time zone t.tz)::date + time '21:00') at time zone t.tz) - now()))::int
  from taken t
$$;

-- What happened: [{id, kind, start_at, ok, gone, detail}]. A device that is gone is forgotten. One that did not answer is
-- tried again after about 1, 2 and 3 minutes; then it is given up and System Health is told, without any address.
create function public.record_booking_reminders(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_why text;
  v_lost int;
begin
  delete from booking_push where id in (select (r ->> 'id')::uuid from jsonb_array_elements(p_results) r where (r ->> 'gone')::boolean);
  with r as (
    select x.id, x.kind, x.start_at, coalesce(x.ok, false) as ok, x.detail
    from jsonb_to_recordset(p_results) as x(id uuid, kind text, start_at timestamptz, ok boolean, detail text)
  ), done as (
    update booking_push p
    set day_for = case when (r.ok or p.tries >= 4) and r.kind = 'day' then r.start_at else p.day_for end,
        hours_for = case when (r.ok or p.tries >= 4) and r.kind = 'hours' then r.start_at else p.hours_for end,
        next_try_at = case when r.ok or p.tries >= 4 then null else now() + p.tries * interval '1 minute' - interval '15 seconds' end,
        tries = case when r.ok or p.tries >= 4 then 0 else p.tries end
    from r where p.id = r.id
    returning r.ok, p.tries, r.detail
  )
  select count(*), max(regexp_replace(detail, 'https?://[^\s)]+', 'address', 'g')) into v_lost, v_why from done where not ok and tries = 0;
  if v_lost > 0 then
    perform public.log_health('push', false, left(v_lost || ' not sent (booking reminder): ' || coalesce(v_why, 'no answer'), 500));
  end if;
end;
$$;

-- The job that runs every minute also calls the sender when a reminder is due.
select pg_temp.patch('public.dispatch_push()',
  $o$     or not exists (select 1 from notifications where$o$, $n$     or not exists (select 1 from public.booking_reminders_due()) and not exists (select 1 from notifications where$n$);

-- ── 5. Forgetting ───────────────────────────────────────────────────────────────────────────────────────────────────
-- One day after the visit, or after the time it had when it was cancelled.
create function public.end_booking_push() returns int
language sql security definer set search_path = public as $$
  with gone as (
    delete from booking_push p
    where not exists (select 1 from appointments a where (a.id = p.appointment_id or a.group_id = p.group_id)
                        and a.scheduled_at > now() - interval '1 day')
    returning 1)
  select count(*)::int from gone
$$;
select cron.schedule('booking-push-end', '31 * * * *', $$select public.end_booking_push()$$);

-- A customer who is deleted: their devices are forgotten at once.
create function public.forget_booking_push(p_customer uuid) returns void
language sql security definer set search_path = public as $$
  delete from booking_push p using appointments a
  where a.customer_id = p_customer and (a.id = p.appointment_id or a.group_id = p.group_id)
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  perform public.forget_booking_push(c.id);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_booking_push(c.id);$n$);

revoke execute on function public.booking_reminder_times(timestamptz, text), public.reminder_visit(uuid, uuid), public.reminders_to_come(uuid, uuid),
  public.booking_reminders_due(), public.take_booking_reminders(int), public.record_booking_reminders(jsonb), public.end_booking_push(),
  public.forget_booking_push(uuid) from public, anon, authenticated;
grant execute on function public.take_booking_reminders(int), public.record_booking_reminders(jsonb) to service_role;
revoke execute on function public.public_remind_me(text, text, text, text, text), public.public_remind_off(text, text) from public;
grant execute on function public.public_remind_me(text, text, text, text, text), public.public_remind_off(text, text) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000241', 'remind_me', array[$hist$-- Release 7 B-1: Remind Me (27 Dec 2026). A customer taps Remind Me on their private booking link and gets a website
-- notification one day and 2 hours before the visit. No account, no phone number, no paid service.
--   - Never between 21:00 and 8:00, salon time: a reminder that falls there is sent at 21:00 the evening before.
--   - The notification holds no name, no salon and no service: only the day and time, and it opens the private link.
--   - The device's address is kept only for this booking (at most 3 devices) and deleted one day after the visit.
--   - The times are worked out from the visit when it is sent, so a moved visit is reminded of at its new time, and a
--     cancelled one never. The functions that move or cancel a visit are not changed.
-- Send Booking Link, the other half of B-1, needs no database change. No old row is changed; the table starts empty.

-- Changes the text of an existing function in place, and stops if the old text is not there exactly once.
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

-- ── 1. The devices to remind ────────────────────────────────────────────────────────────────────────────────────────
create table public.booking_push (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- One booking, or a whole group (guests or pets) on one link.
  appointment_id uuid references public.appointments (id) on delete cascade,
  group_id uuid references public.booking_groups (id) on delete cascade,
  endpoint text not null check (length(endpoint) between 20 and 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,24}={0,2}$'),
  language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  created_at timestamptz not null default now(),
  -- The visit's time each reminder was sent for: another time is another reminder.
  day_for timestamptz,
  hours_for timestamptz,
  tries smallint not null default 0,
  next_try_at timestamptz,
  check (num_nonnulls(appointment_id, group_id) = 1),
  unique nulls not distinct (appointment_id, group_id, endpoint)
);
create index booking_push_group on public.booking_push (group_id) where group_id is not null;
-- No rules at all: nobody signed in reads or changes it, not even the salon. Only the functions below do.
alter table public.booking_push enable row level security;
revoke all on public.booking_push from anon, authenticated;

-- ── 2. When ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- The two times for a visit, moved out of the night. One day before is the same time of day, also when the clocks change.
create function public.booking_reminder_times(p_start timestamptz, p_tz text) returns table (day_at timestamptz, hours_at timestamptz)
language sql stable set search_path = public as $$
  select x[1] at time zone p_tz, x[2] at time zone p_tz
  from (select array_agg(case when t::time > '21:00' then t::date + time '21:00'
                              when t::time < '08:00' then t::date - 1 + time '21:00' else t end order by n) as x
        from (values (1, (p_start at time zone p_tz) - interval '1 day'), (2, (p_start - interval '2 hours') at time zone p_tz)) v(n, t)) y
$$;

-- What a link is for: its next visit that is still booked and that the salon has confirmed.
create function public.reminder_visit(p_appointment uuid, p_group uuid) returns table (start_at timestamptz, tz text, token text)
language sql stable security definer set search_path = public as $$
  select a.scheduled_at, public.branch_tz(a.branch_id), coalesce(g.token, a.booking_token)
  from appointments a left join booking_groups g on g.id = p_group
  where (a.id = p_appointment or a.group_id = p_group) and a.status = 'booked' and a.approval is distinct from 'waiting'
  order by a.scheduled_at, a.id limit 1
$$;

-- The reminders still to come, for the page: it says when they will ring, and has no button when there are none.
create function public.reminders_to_come(p_appointment uuid, p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t order by t), '[]'::jsonb)
  from public.reminder_visit(p_appointment, p_group) v
  cross join lateral public.booking_reminder_times(v.start_at, v.tz) r
  cross join lateral unnest(array[r.day_at, r.hours_at]) t
  where t > now()
$$;

-- ── 3. The customer's button ────────────────────────────────────────────────────────────────────────────────────────
-- Whoever holds the private link may add this device. Pressing again keeps it current.
create function public.public_remind_me(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_language text default 'en') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  g booking_groups;
  v_times jsonb;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{24}$' or not public.web_push_endpoint_ok(p_endpoint) or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{86,88}={0,2}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{20,24}={0,2}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null then
    select * into g from booking_groups where token = p_token;
  end if;
  if a.id is null and g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_times := public.reminders_to_come(a.id, g.id);
  if jsonb_array_length(v_times) = 0 then
    raise exception 'remind_too_late' using errcode = '22023';
  end if;
  insert into booking_push (business_id, appointment_id, group_id, endpoint, p256dh, auth, language)
  values (coalesce(a.business_id, g.business_id), a.id, g.id, p_endpoint, p_p256dh, p_auth,
          case when p_language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p_language else 'en' end)
  on conflict (appointment_id, group_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, language = excluded.language;
  -- At most 3 devices for one booking: the newest stay.
  delete from booking_push p
  where p.appointment_id is not distinct from a.id and p.group_id is not distinct from g.id
    and p.id not in (select x.id from booking_push x where x.appointment_id is not distinct from a.id and x.group_id is not distinct from g.id
                     order by x.endpoint = p_endpoint desc, x.created_at desc, x.id limit 3);
  return jsonb_build_object('times', v_times);
end;
$$;

-- No reminders on this device any more.
create function public.public_remind_off(p_token text, p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from booking_push p where p.endpoint = p_endpoint
    and (p.appointment_id = (select a.id from appointments a where a.booking_token = p_token)
         or p.group_id = (select g.id from booking_groups g where g.token = p_token))
$$;

-- The private link says which reminders are still to come (nothing at all when there are none).
select pg_temp.patch('public.public_booking(text)',
  $o$    || case when a.approval is not null then$o$,
  $n$    || case when public.reminders_to_come(a.id, null) <> '[]' then jsonb_build_object('remind', public.reminders_to_come(a.id, null)) else '{}'::jsonb end
    || case when a.approval is not null then$n$);
-- One link for several people or pets: the times of the next of them.
select pg_temp.patch('public.public_group(text)',
  $o$  return public.public_booking(a.booking_token) - 'services'$o$,
  $n$  return public.public_booking(a.booking_token) - 'remind'
    || case when public.reminders_to_come(null, g.id) <> '[]' then jsonb_build_object('remind', public.reminders_to_come(null, g.id)) else '{}'::jsonb end - 'services'$n$);

-- ── 4. Sending ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Due now: its time has come, at most an hour ago, and not at night (a few minutes after 21:00 for those sent then).
-- Not for a time that had already passed when the customer pressed the button.
create function public.booking_reminders_due() returns table (id uuid, kind text, start_at timestamptz, tz text, token text)
language sql stable security definer set search_path = public as $$
  select p.id, k.kind, v.start_at, v.tz, v.token
  from booking_push p
  cross join lateral public.reminder_visit(p.appointment_id, p.group_id) v
  cross join lateral public.booking_reminder_times(v.start_at, v.tz) r
  cross join lateral (select x.kind from (values ('hours', r.hours_at, p.hours_for), ('day', r.day_at, p.day_for)) x(kind, due_at, sent_for)
                      where x.due_at <= now() and x.due_at > now() - interval '1 hour' and x.due_at >= p.created_at
                        and x.sent_for is distinct from v.start_at
                      order by x.kind desc limit 1) k
  where v.start_at > now() and (now() at time zone v.tz)::time between '08:00' and '21:10'
    and (p.next_try_at is null or p.next_try_at <= now())
    and (p.tries < 4 or p.next_try_at < now() - interval '2 hours')
$$;

-- Each is kept for this run for 2 minutes, so an overlapping run cannot send the same one. `ttl`: how many seconds the
-- push service may keep it for a phone that is off: until 21:00 or the visit, whichever is first.
create function public.take_booking_reminders(p_limit int default 100)
returns table (id uuid, kind text, start_at timestamptz, timezone text, token text, language text, web jsonb, ttl int)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select p.id from booking_push p where p.id in (select d.id from public.booking_reminders_due() d)
    order by p.next_try_at nulls first, p.created_at limit greatest(p_limit, 1) for update skip locked
  ), due as materialized (
    select d.* from public.booking_reminders_due() d join picked on picked.id = d.id
  ), taken as (
    update booking_push p
    set tries = case when p.tries >= 4 then 1 else p.tries + 1 end, next_try_at = now() + interval '2 minutes'
    from due d where p.id = d.id
    returning p.id, d.kind, d.start_at, d.tz, d.token, p.language, p.endpoint, p.p256dh, p.auth
  )
  select t.id, t.kind, t.start_at, t.tz, t.token, t.language, jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth),
         greatest(300, extract(epoch from least(t.start_at, ((now() at time zone t.tz)::date + time '21:00') at time zone t.tz) - now()))::int
  from taken t
$$;

-- What happened: [{id, kind, start_at, ok, gone, detail}]. A device that is gone is forgotten. One that did not answer is
-- tried again after about 1, 2 and 3 minutes; then it is given up and System Health is told, without any address.
create function public.record_booking_reminders(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_why text;
  v_lost int;
begin
  delete from booking_push where id in (select (r ->> 'id')::uuid from jsonb_array_elements(p_results) r where (r ->> 'gone')::boolean);
  with r as (
    select x.id, x.kind, x.start_at, coalesce(x.ok, false) as ok, x.detail
    from jsonb_to_recordset(p_results) as x(id uuid, kind text, start_at timestamptz, ok boolean, detail text)
  ), done as (
    update booking_push p
    set day_for = case when (r.ok or p.tries >= 4) and r.kind = 'day' then r.start_at else p.day_for end,
        hours_for = case when (r.ok or p.tries >= 4) and r.kind = 'hours' then r.start_at else p.hours_for end,
        next_try_at = case when r.ok or p.tries >= 4 then null else now() + p.tries * interval '1 minute' - interval '15 seconds' end,
        tries = case when r.ok or p.tries >= 4 then 0 else p.tries end
    from r where p.id = r.id
    returning r.ok, p.tries, r.detail
  )
  select count(*), max(regexp_replace(detail, 'https?://[^\s)]+', 'address', 'g')) into v_lost, v_why from done where not ok and tries = 0;
  if v_lost > 0 then
    perform public.log_health('push', false, left(v_lost || ' not sent (booking reminder): ' || coalesce(v_why, 'no answer'), 500));
  end if;
end;
$$;

-- The job that runs every minute also calls the sender when a reminder is due.
select pg_temp.patch('public.dispatch_push()',
  $o$     or not exists (select 1 from notifications where$o$, $n$     or not exists (select 1 from public.booking_reminders_due()) and not exists (select 1 from notifications where$n$);

-- ── 5. Forgetting ───────────────────────────────────────────────────────────────────────────────────────────────────
-- One day after the visit, or after the time it had when it was cancelled.
create function public.end_booking_push() returns int
language sql security definer set search_path = public as $$
  with gone as (
    delete from booking_push p
    where not exists (select 1 from appointments a where (a.id = p.appointment_id or a.group_id = p.group_id)
                        and a.scheduled_at > now() - interval '1 day')
    returning 1)
  select count(*)::int from gone
$$;
select cron.schedule('booking-push-end', '31 * * * *', $$select public.end_booking_push()$$);

-- A customer who is deleted: their devices are forgotten at once.
create function public.forget_booking_push(p_customer uuid) returns void
language sql security definer set search_path = public as $$
  delete from booking_push p using appointments a
  where a.customer_id = p_customer and (a.id = p.appointment_id or a.group_id = p.group_id)
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  perform public.forget_booking_push(c.id);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_booking_push(c.id);$n$);

revoke execute on function public.booking_reminder_times(timestamptz, text), public.reminder_visit(uuid, uuid), public.reminders_to_come(uuid, uuid),
  public.booking_reminders_due(), public.take_booking_reminders(int), public.record_booking_reminders(jsonb), public.end_booking_push(),
  public.forget_booking_push(uuid) from public, anon, authenticated;
grant execute on function public.take_booking_reminders(int), public.record_booking_reminders(jsonb) to service_role;
revoke execute on function public.public_remind_me(text, text, text, text, text), public.public_remind_off(text, text) from public;
grant execute on function public.public_remind_me(text, text, text, text, text), public.public_remind_off(text, text) to anon, authenticated;
$hist$]);
do $chk$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('booking_push') and b.h='0:' and a.h is null);
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  if (select count(*) from advanced_features) <> (select split_part(h,':',1)::int + 0 from _a where tbl='advanced_features') then raise exception 'NOTHING SAVED, plan features'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('booking_push','');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  
  if (select count(*) from pg_temp.pic()) <> (select count(*)+1 from _a) or (select count(*) from pg_temp.fns()) <> (select count(*)+10 from _f) or (select count(*) from cron.job) <> (select cj + 1 from _n)
     or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po + 0 from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('admin_person_erase','booking_reminder_times','booking_reminders_due','delete_customer','dispatch_push','end_booking_push','forget_booking_push','public_booking','public_group','public_remind_me','public_remind_off','record_booking_reminders','reminder_visit','reminders_to_come','take_booking_reminders');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
select (select s from _held) as held_seconds, (select count(*) from supabase_migrations.schema_migrations) as files;
rollback;
