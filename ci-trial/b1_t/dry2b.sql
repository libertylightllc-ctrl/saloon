begin;
set local transaction_timeout = '70s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create function pg_temp.look() returns table(k text, v text) language plpgsql as $look$
declare b record; e uuid; d int; s int; svs uuid[]; o jsonb := '{}'; x text; r record; old text := current_setting('request.jwt.claims', true); msg text; pp jsonb; mo text;
begin
  for b in select br.*, bu.name bn from branches br join businesses bu on bu.id=br.business_id where br.booking_slug is not null and (br.settings->>'online_booking')::boolean and false order by br.id loop
    o := o || jsonb_build_object('page '||b.id, public.public_booking_page(b.booking_slug)::text);
    if b.mode::text <> 'pets' then
      for s in 1..3 loop
        select case s when 1 then array_agg(id) filter (where n=1) when 2 then array_agg(id) filter (where m=1) else array_agg(id) filter (where n in (1,2)) end into svs from (select id, row_number() over (order by duration_min, id) n, row_number() over (order by duration_min desc, id) m from services where business_id=b.business_id and status='active' and not for_pets and place in ('both','salon')) q;
        foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
          continue when s = 3 and e is not null;
          for d in 0..32 loop
            continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
            select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_booking_slots(b.booking_slug, public.branch_today(b.id)+d, svs, e, false) t;
            o := o || jsonb_build_object(format('times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
          end loop;
        end loop;
      end loop;
    else
      select jsonb_agg(jsonb_build_object('service_ids', jsonb_build_array(id), 'size', 'small') order by n) into pp from (select id, row_number() over (order by duration_min desc, id) n from services where business_id=b.business_id and status='active' and for_pets limit 2) q;
      foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
        for s in 1..2 loop for d in 0..32 loop
          continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
          select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_pet_slots(jsonb_build_object('slug', b.booking_slug, 'date', public.branch_today(b.id)+d, 'employee_id', e, 'how', case s when 1 then 'after' else 'together' end, 'pets', case s when 1 then jsonb_build_array(pp->0) else pp end)) t;
          o := o || jsonb_build_object(format('pet times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
        end loop; end loop;
      end loop;
    end if;
  end loop;
  o := o || coalesce((select jsonb_object_agg('days '||br.id, public.open_dates(br.id)::text) from branches br),'{}') || coalesce((select jsonb_object_agg('features '||bu.id, public.plan_features_used(bu.id)::text) from businesses bu),'{}')
    || coalesce((select jsonb_object_agg('customer page '||a.id, (public.public_booking(a.booking_token) - 'remind')::text) from appointments a where a.booking_token is not null),'{}')
    || coalesce((select jsonb_object_agg('receipt '||sa.id, pg_temp.rc(public.public_receipt(sa.receipt_token))) from sales sa where sa.receipt_token is not null),'{}');
  for r in select id, booking_token from appointments where status='booked' and scheduled_at > now() and booking_token is not null loop
    for d in 0..14 loop
      select string_agg(t.slot, ' ' order by t.starts_at) into x from public.public_booking_move_slots(r.booking_token, (now()+make_interval(days=>d))::date) t; o := o || jsonb_build_object(format('move %s %s', r.id, d), coalesce(x,'none'));
    end loop;
  end loop;
  begin
    for r in select br.id, (select m.user_id from members m where m.business_id=br.business_id and m.role='owner' limit 1) u from branches br loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.u, 'role','authenticated')::text, true);
      begin o := o || jsonb_build_object('home '||r.id, public.dashboard_today(r.id)::text); exception when others then o := o || jsonb_build_object('home '||r.id, sqlerrm); end;
      foreach mo in array array['2026-10','2026-11','2026-12'] loop
        begin select string_agg(t::text, ';' order by t::text) into x from public.report_staff(r.id, mo) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('team %s %s', r.id, mo), coalesce(x,'none'));
        begin x := public.report_monthly(r.id, mo)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('month %s %s', r.id, mo), x);
      end loop;
      begin select string_agg(t::text, ';' order by t.id) into x from public.tomorrow_bookings(r.id) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('tomorrow '||r.id, coalesce(x,'none'));
      begin x := public.home_visits_on(r.id)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('visits '||r.id, coalesce(x,'none'));
      for b in select id from appointments where branch_id=r.id loop
        begin x := (public.booking_message(b.id) - array['approval','booking_link'])::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('message '||b.id, coalesce(x,'none'));
      end loop;
    end loop;
    raise exception 'undo the look';
  exception when others then msg := sqlerrm; end;
  perform set_config('request.jwt.claims', coalesce(old,''), true);
  if msg <> 'undo the look' then raise exception 'look: %', msg; end if;
  return query select e.key, e.value from jsonb_each_text(o) e;
end $look$;
create temp table _w as select clock_timestamp() w0; create temp table _l as select * from pg_temp.look(); create temp table _w1 as select clock_timestamp() w1;
create temp table _x as select * from public.export_files();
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

create temp table _clock2 as select clock_timestamp() as t1;
set local statement_timeout = '12s';
do $dry$
declare d text; n int;
begin
  create temp table _w2 as select clock_timestamp() w2; create temp table _l2 as select * from pg_temp.look(); create temp table _w3 as select clock_timestamp() w3;
  select count(*), left(string_agg(coalesce(a.k,b.k)||': '||left(coalesce(a.v,'-'),200)||' => '||left(coalesce(b.v,'-'),200), ' ## ' order by coalesce(a.k,b.k)), 700) into n, d from _l a full join _l2 b on a.k=b.k where a.v is distinct from b.v;
  if n > 0 then raise exception '% ANSWERS DIFFER: %', n, d; end if;
  if exists (select * from _x except select * from public.export_files()) or (select count(*) from public.export_files()) <> (select count(*)+0 from _x) then raise exception 'the files of the backup differ'; end if;
  raise exception 'DRY RUN 2, PART 2 OK, ROLLING BACK [HELD % s; answers took % s before, % s after; the same answers: %]', round(extract(epoch from clock_timestamp()-(select t0 from _clock))::numeric,1), (select round(extract(epoch from w1-w0)::numeric,2) from _w, _w1), (select round(extract(epoch from w3-w2)::numeric,2) from _w2, _w3), (select string_agg(kind||' '||c, ', ' order by kind) from (select regexp_replace(k,' [0-9a-f-]{36}.*','') kind, count(*) c from _l group by 1) z);
end $dry$;
rollback;
