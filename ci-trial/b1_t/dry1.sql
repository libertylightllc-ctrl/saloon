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
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create temp table _sim (w text, v jsonb);
create function pg_temp.clean(j jsonb) returns jsonb language sql as $$
  select jsonb_strip_nulls(regexp_replace((j - array['id','entry_id','booking_token','receipt_token','for_pets','bather_any','groomer_any','tip_bather_minor'])::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '#', 'g')::jsonb) $$;
create function pg_temp.sim() returns jsonb language plpgsql as $sim$
declare
  v_br uuid := '@BR@'; v_biz uuid := '@BIZ@';
  v_a uuid; v_c uuid; v_s1 uuid; v_s2 uuid; r jsonb; v_out jsonb; v_msg text; v_lines jsonb; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    perform set_config('request.jwt.claims', '{"sub":"@USER@","role":"authenticated"}', true);
    select id into v_c from customers where business_id = v_biz and merged_into is null and deleted_at is null order by created_at, id limit 1;
    v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'deposit_minor', 1000, 'deposit_method', 'cash',
      'scheduled_at', ((branch_today(v_br) + 1)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai', 'service_ids', jsonb_build_array('@SV1@', '@SV2@')));
    v_out := jsonb_build_object('booking', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'booking services', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by name_snapshot) from appointment_services x where appointment_id = v_a));
    v_lines := '[{"kind":"service","service_id":"@SV1@","qty":1},{"kind":"service","service_id":"@SV2@","qty":1}]';
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-1', 'lines', v_lines, 'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb));
    v_s1 := (r ->> 'sale_id')::uuid;
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-2', 'appointment_id', v_a, 'lines', v_lines, 'payments', '[{"method":"card","amount_minor":5000}]'::jsonb));
    v_s2 := (r ->> 'sale_id')::uuid;
    v_out := v_out || jsonb_build_object(
      'sales', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by number) from sales x where id in (v_s1, v_s2)),
      'lines', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) || jsonb_build_object('of', s.client_ref) order by s.number, x.name_snapshot) from sale_lines x join sales s on s.id = x.sale_id where s.id in (v_s1, v_s2)),
      'payments', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by amount_minor) from sale_payments x where sale_id in (v_s1, v_s2)),
      'books', (select jsonb_agg(jsonb_build_object('type', e.source_type, 'memo', e.memo, 'account', c.name, 'debit', l.debit_minor, 'credit', l.credit_minor) order by e.source_type, e.memo, c.name, l.debit_minor, l.credit_minor)
                from journal_entries e join journal_lines l on l.entry_id = e.id join accounts c on c.id = l.account_id where e.source_id in (v_a, v_s1, v_s2)),
      'booking after', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'activity', (select jsonb_agg(x.action || ' ' || x.summary order by x.summary) from audit_log x where x.entity_id in (v_a, v_s1, v_s2)),
      'receipts', (select jsonb_agg(pg_temp.rc(public.public_receipt(x.receipt_token)) order by number) from sales x where id in (v_s1, v_s2)));
    raise exception 'undo the test';
  exception when others then
    v_msg := sqlerrm;
  end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the test booking or sale failed: %', v_msg; end if;
  return v_out;
end $sim$;
insert into _sim values ('before', pg_temp.sim());
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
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
create function pg_temp.err(q text) returns text language plpgsql as $p$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $p$;
create function pg_temp.want(what text, got text, want text) returns void language plpgsql as $p$ begin if got is distinct from want then raise exception '%: got %, wanted %', what, got, want; end if; end $p$;
create function pg_temp.sima1() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a2'; a9 uuid := 'd2700000-0000-4000-8000-0000000000a3'; b uuid; br uuid; e1 uuid; e2 uuid; sv uuid; d date; at timestamptz; o jsonb := '{}'; v text; v_msg text; l0 text; l1 text; tk text; tk2 text; ap uuid; s1 uuid; op jsonb; n int; t text; v_old text := current_setting('request.jwt.claims', true); ow text; anon text := '{"role":"anon"}'; hc jsonb;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,a9]) x;
    perform set_config('request.jwt.claims', json_build_object('sub', a9, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run Other","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run A1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4; at := (d::text||' 10:00')::timestamp at time zone branch_tz(br);
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a1', settings=settings||'{"online_booking":true}' where id=br;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into sv;
    hc := jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'employee_id',e1,'starts_at',at,'name','Dry Guest','phone','+971501580003','language','en');
    -- 1. a request nobody answers
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('no rules, nothing new on the page', (public_booking_page('dry-run-a1')->'salon' ? 'days_ahead')::text, 'false');
    select string_agg(slot,' ' order by starts_at) into l0 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('10:00 is free first', (l0 like '%10:00%')::text, 'true');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12,"waitlist_on":true}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc)->>'token';
    perform pg_temp.want('the customer sees that it waits', public_booking(tk)->>'approval','waiting');
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('its time is held', (l1 like '%10:00%')::text, 'false');
    begin perform public_book(hc||'{"phone":"+971501580004"}'); raise exception 'taken twice'; exception when others then perform pg_temp.want('nobody else gets it', sqlerrm, 'slot_taken'); end;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('nothing ends early', end_late_requests()::text,'0');
    update appointments set approval_until=now()-interval '1 minute' where id=ap;
    perform pg_temp.want('one request ends', end_late_requests()::text,'1');
    perform pg_temp.want('it ended', (select approval||'/'||status from appointments where id=ap),'timed_out/cancelled');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('the free times are as before', l1, l0);
    tk2 := public_book(hc||'{"phone":"+971501580004"}')->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk2; perform answer_booking(ap,true);
    perform pg_temp.want('booked again and confirmed', (select approval||'/'||status from appointments where id=ap),'approved/booked');
    o := o || '{"request":"held, freed, booked again"}';
    -- 2. add-ons, booked and sold
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":false,"waitlist_on":true}');
    perform save_service_options(sv,'[{"name":"Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},{"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10}]}]');
    select jsonb_agg(id) into op from service_options where business_id=b and name in ('Long','Wash');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc||jsonb_build_object('option_ids',op,'starts_at',at+interval '3 hours','phone','+971501580005'))->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('minutes with add-ons', (select duration_min::text from appointments where id=ap),'55');
    s1 := (create_sale(jsonb_build_object('branch_id',br,'client_ref','dry-a1','appointment_id',ap,'lines',jsonb_build_array(jsonb_build_object('kind','service','service_id',sv,'booked',true,'employee_id',e1,'option_ids',op)),'payments','[{"method":"cash","amount_minor":8000}]'::jsonb))->>'sale_id')::uuid;
    perform pg_temp.want('the sale', (select total_minor||'/'||(select count(*) from sale_lines where sale_id=s1)||'/'||(select sum(commission_minor) from sale_lines where sale_id=s1) from sales where id=s1),'8000/3/800');
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || '{"add-ons":"55 min, 80.00, books balance"}';
    -- 3. a price by person
    perform save_staff_prices(sv,jsonb_build_array(jsonb_build_object('employee_id',e2,'price_minor',6000,'duration_min',45)));
    perform pg_temp.want('price by person', (select string_agg(q.price_minor||'/'||q.minutes,' ' order by x.i) from (values (1,e1),(2,e2),(3,null::uuid)) x(i,e), lateral service_quote(sv,x.e) q),'5000/30 6000/45 5000/30');
    -- 4. the waitlist
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_waitlist_join(jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'option_ids',op,'day',d+1,'name','Dry Wait','phone','+971501580006'))->>'token';
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('the owner sees one waiting', jsonb_array_length(waitlist_open(br))::text,'1');
    -- 5. who may read and change
    foreach t in array array['booking_rules','service_option_groups','service_options','appointment_options','service_staff_prices','waitlist'] loop
      execute format('select count(*) from public.%I%s', t, '') into n; if t<>'waitlist' and n=0 then raise exception 'the owner cannot read %',t; end if;
    end loop;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the A-1 test failed: % %', v_msg, left(v,500); end if;
  return o || '{"price by person":"ok","waitlist":"ok"}';
end $sim$;
create function pg_temp.on_day(p uuid, dd date, t text) returns timestamptz language sql security definer as $p$ select (dd::text||' '||t)::timestamp at time zone public.branch_tz(p) $p$;
create function pg_temp.simb() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a7'; b uuid; br uuid; e1 uuid; e2 uuid; cu uuid; cut uuid; col uuid; d date; o jsonb := '{}'; v text; v_msg text; tk text; ap uuid; g uuid; x1 uuid; x2 uuid; j jsonb; n int; l0 text; l1 text; dts timestamptz[]; s0 text; ow text; anon text := '{"role":"anon"}'; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a7@test.invalid', now(), now(), now(), '{}', '{}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run a7","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4;
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a7', settings=settings||'{"online_booking":true}' where id=br;
    update employees set active=false where business_id=b;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into cut;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Colour',20000,90,'hair_service',false) returning id into col;
    insert into customers (business_id, name, phone) values (b, 'Dry Person', '+971501580011') returning id into cu;
    -- Remind Me, as a customer uses it on the private booking link. Nothing of it stays, and nothing is sent.
    perform save_booking_rules(br, '{"min_notice_min":30,"days_ahead":60}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(jsonb_build_object('page',240,'slug','dry-run-a7','service_ids',jsonb_build_array(cut),'starts_at',(d::text||' 10:00')::timestamp at time zone 'Asia/Dubai','name','Dry Person','phone','+971501580011','language','en')) ->> 'token';
    perform pg_temp.want('two reminders to come', jsonb_array_length(public_booking(tk) -> 'remind')::text, '2');
    v := format('select public_remind_me(%L, %L, %L, %L, %L)', tk, 'https://fcm.googleapis.com/fcm/send/dry-run-device-one', 'B'||repeat('A',86), repeat('x',22), 'ar');
    perform pg_temp.want('one tap', pg_temp.err(v), 'ok'); perform pg_temp.want('a second tap', pg_temp.err(v), 'ok');
    perform pg_temp.want('a wrong link', pg_temp.err(replace(v, tk, repeat('z',24))), 'not_found');
    perform pg_temp.want('another address', pg_temp.err(replace(v, 'fcm.googleapis.com', 'evil.example.com')), 'invalid_token');
    if pg_temp.err('select count(*) from booking_push') not like 'permission denied%' then raise exception 'a visitor may read the devices'; end if;
    if pg_temp.err('select * from take_booking_reminders(1)') not like 'permission denied%' then raise exception 'a visitor may take reminders'; end if;
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    if pg_temp.err('select count(*) from booking_push') not like 'permission denied%' then raise exception 'the salon may read the devices'; end if;
    perform set_config('role','postgres',true);
    perform pg_temp.want('one device', (select count(*)||' '||min(language) from booking_push), '1 ar');
    select id into x1 from appointments where booking_token=tk;
    if (now() at time zone 'Asia/Dubai')::time between '08:05' and '20:50' then
      update booking_push set created_at = now() - interval '2 hours'; update appointments set scheduled_at = now() + interval '1 day' where id=x1;
      perform pg_temp.want('due one day before, no name in it', (select string_agg(concat_ws(' ', t.kind, t.language, t.token=tk, to_jsonb(t)::text like '%Dry%'), ',') from take_booking_reminders(10) t), 'day ar t f');
      perform pg_temp.want('not twice', (select count(*)::text from take_booking_reminders(10)), '0');
      o := o || '{"due":"one day before, once, no name"}';
    end if;
    perform public_remind_off(tk, 'https://fcm.googleapis.com/fcm/send/dry-run-device-one');
    perform pg_temp.want('off', (select count(*)::text from booking_push), '0');
    update appointments set scheduled_at = now() + interval '4 days' where id=x1; perform pg_temp.want('on again', pg_temp.err(v), 'ok');
    perform cancel_appointment(x1, 'Dry run');
    perform pg_temp.want('cancelled: nothing to come', (public_booking(tk) ? 'remind')::text, 'false');
    perform pg_temp.want('nothing due', (select count(*)::text from booking_reminders_due()), '0');
    perform pg_temp.want('kept until a day after the visit''s time', end_booking_push()::text, '0');
    perform delete_customer(br, (select customer_id from appointments where id=x1), 'Dry run');
    perform pg_temp.want('a deleted customer''s device goes', (select count(*)::text from booking_push), '0');
    perform pg_temp.want('no money and no stock', (select count(*) from journal_entries where business_id=b)||'/'||(select count(*) from sales where business_id=b), '0/0');
    o := o || '{"remind me":"one tap, one device","off":"gone at once","cancelled":"never","deleted customer":"gone at once","salon and visitors":"cannot read it"}';
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the simb test failed: % %', v_msg, left(v,500); end if;
  return o;
end $sim$;
create function pg_temp.simpet() returns jsonb language plpgsql as $sim$
declare
  a uuid := 'd2700000-0000-4000-8000-0000000000a0'; b uuid; br uuid; g1 uuid; g2 uuid; cu uuid; sv uuid; p1 uuid; w uuid; s1 uuid; r record; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true); mon date;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a0@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Dry Run Pets', 'owner_name', 'Dry Run', 'mode', 'pets', 'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb,
      'week_hours', (select jsonb_agg(jsonb_build_object('weekday', x, 'hours', '[[540,1260]]'::jsonb)) from generate_series(1, 6) x), 'day_end_min', 0)) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Groomer', 'staff', 2000) returning id into g1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Bather', 'bather', 1000) returning id into g2;
    insert into customers (business_id, name, phone) values (b, 'Dry Run Person', '+971500000078') returning id into cu;
    update services set bath_time_bps = 4000, bath_price_bps = 4000 where business_id = b and name = 'Full Groom' returning id into sv;
    p1 := save_pet(jsonb_build_object('customer_id', cu, 'name', 'Dog One', 'kind', 'dog', 'size', 'small'));
    mon := branch_today(br) + 7 - ((extract(isodow from branch_today(br))::int + 6) % 7);
    w := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', cu, 'scheduled_at', (mon::text || ' 10:00')::timestamp at time zone 'Asia/Dubai',
      'pet_id', p1, 'service_ids', jsonb_build_array(sv), 'employee_id', g1, 'bather_id', g2));
    select string_agg(k.part || ' ' || e.full_name || ' ' || to_char(k.starts_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || k.minutes || ' min', ', ' order by k.starts_at) into v from appointment_blocks k join employees e on e.id = k.employee_id where k.appointment_id = w;
    if v not like 'bath Bather 10:00%groom Groomer%' then raise exception 'the shared booking: %', v; end if;
    o := o || jsonb_build_object('booking', v);
    s1 := (create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'dry-p1', 'appointment_id', w, 'customer_id', cu, 'tip_minor', 1001, 'tip_bather_minor', 500,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', sv, 'booked', true, 'pet_id', p1, 'employee_id', g1, 'bather_id', g2)), 'payments', '[{"method":"cash","amount_minor":16001}]'::jsonb)) ->> 'sale_id')::uuid;
    select string_agg(e.full_name || ' ' || x.net_minor || ' commission ' || x.commission_minor, ', ' order by e.full_name) into v from sale_line_people x join employees e on e.id = x.employee_id where x.sale_id = s1;
    if v is distinct from 'Bather 6000 commission 600, Groomer 9000 commission 1800' then raise exception 'the shares: %', v; end if;
    o := o || jsonb_build_object('shares', v);
    select string_agg(full_name || ' ' || owed_minor, ', ' order by full_name) into v from tips_owed(br) where owed_minor <> 0;
    if v is distinct from 'Bather 500, Groomer 501' then raise exception 'the tip: %', v; end if;
    o := o || jsonb_build_object('tip', v);
    perform refund_sale(jsonb_build_object('sale_id', s1, 'amount_minor', 16001, 'method', 'cash', 'reason', 'Dry run', 'refund_tip', true));
    select string_agg(amount_minor || ' tip ' || tip_minor || ' of it the bather ' || tip_bather_minor, ', ') into v from refunds where sale_id = s1;
    if (select sum(tip_minor)||'/'||sum(tip_bather_minor) from refunds where sale_id = s1) is distinct from '1001/500' then raise exception 'the refund: %', v; end if;
    if exists (select 1 from tips_owed(br) where owed_minor <> 0) then raise exception 'a tip is still owed after the refund'; end if;
    o := o || jsonb_build_object('refund', v, 'sale after', (select status::text from sales where id = s1));
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = b group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || jsonb_build_object('books balance, entries', (select count(*) from journal_entries where business_id = b));
    raise exception 'undo the test';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the pet sale test failed: % %', v_msg, left(v, 500); end if;
  return o;
end $sim$;
set local statement_timeout = '11s';
do $dry$
#variable_conflict use_column
declare d text; pet jsonb; r record; n int; cv text := ''; f1 int; f2 int; f3 int; f4 int;
begin
  insert into _sim values ('after', pg_temp.sim());
  select string_agg(k || ': ' || left(((select v from _sim where w='before') -> k)::text, 250) || ' => ' || left(((select v from _sim where w='after') -> k)::text, 250), ' ## ') into d from (select jsonb_object_keys(v) as k from _sim union select jsonb_object_keys(v) from _sim) x where (select v from _sim where w='before') -> k is distinct from (select v from _sim where w='after') -> k;
  if d is not null then raise exception 'the normal booking or sales differ: %', d; end if;
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.simb();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('booking_push') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  for r in select * from _c loop
    execute format('select count(distinct x), min(x::text) from (select (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(%L::text[])) x from public.%I t) y', r.c, r.t) into n, d;
    if n > 1 or (n = 1 and d::jsonb is distinct from ('{}'::jsonb -> r.t)) then raise exception 'new columns of % are not empty: %', r.t, d; end if; cv := cv || r.t || ' ' || coalesce(d, 'no rows') || '; ';
  end loop;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('admin_person_erase','booking_reminder_times','booking_reminders_due','delete_customer','dispatch_push','end_booking_push','forget_booking_push','public_booking','public_group','public_remind_me','public_remind_off','record_booking_reminders','reminder_visit','reminders_to_come','take_booking_reminders');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['admin_person_erase','delete_customer','dispatch_push','public_booking','public_group']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['booking_reminder_times','booking_reminders_due','end_booking_push','forget_booking_push','public_remind_me','public_remind_off','record_booking_reminders','reminder_visit','reminders_to_come','take_booking_reminders']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('admin_person_erase','delete_customer','dispatch_push','public_booking','public_group')) <> (select count(*) from pg_temp.fns() g where g.n in ('admin_person_erase','delete_customer','dispatch_push','public_booking','public_group')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> 'public_remind_me, public_remind_off' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> 'public_remind_me, public_remind_off' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active) and coalesce(b.jobname,'') not in ('booking-push-end'); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is not null then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('booking_push',''); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  for r in select x t from unnest(array['booking_push']) x loop
    if not (select relrowsecurity from pg_class where oid=('public.'||r.t)::regclass) or has_any_column_privilege('anon','public.'||r.t,'select,insert,update') or has_table_privilege('anon','public.'||r.t,'delete,truncate') or has_any_column_privilege('authenticated','public.'||r.t,'insert,update') or has_table_privilege('authenticated','public.'||r.t,'delete,truncate') or has_table_privilege('authenticated','public.'||r.t,'select') then raise exception 'rights of the new table %', r.t; end if;
  end loop;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in (''); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('admin_person_erase','delete_customer','dispatch_push','public_booking','public_group')), array_length(array['booking_reminder_times','booking_reminders_due','end_booking_push','forget_booking_push','public_remind_me','public_remind_off','record_booking_reminders','reminder_visit','reminders_to_come','take_booking_reminders'],1), (select count(*) from _f where n not in ('admin_person_erase','delete_customer','dispatch_push','public_booking','public_group')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
