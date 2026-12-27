begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select * from (select 'services', array['free_after_min','free_min','free_online'] union all select 'appointments', array['free_from_min','free_min','series_id'] union all select 'booking_groups', array['guests'] union all select 'booking_rules', array['groups_on']) x(t, c);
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000235' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- Release 7 A-2, part 1 of 3: Free Time Inside A Service (the owner's plan, 27 Dec 2026). Advanced and Team.
--   Work 30, free 40, work 20: while the colour develops, the same person can take someone else. Another booking may start only
--   if all of its work fits in the free time (two such visits may also interlock). The room stays taken from start to end.
--   Customers can book into it online; the owner can turn that off for each service. Not for pets, not at the customer's home.
-- No row is changed. A salon with no free time set gets exactly the free times it got before.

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

-- ── 1. On the service, and kept on the booking ──────────────────────────────────────────────────────────────────────
alter table public.services
  add column free_after_min int check (free_after_min between 5 and 595),   -- the work before it
  add column free_min int check (free_min between 5 and 480),
  add column free_online boolean not null default true,                     -- customers may book into it on the page
  add constraint services_free_inside check (
    (free_after_min is null and free_min is null)
    or coalesce(not for_pets and free_after_min + free_min < duration_min, false));
insert into public.advanced_features (feature, sort) values ('free_time', 17);

-- Changing a service never moves a booking already made.
alter table public.appointments
  add column free_from_min int check (free_from_min >= 5),
  add column free_min int check (free_min >= 5),
  add constraint appointments_free_inside check (
    (free_from_min is null and free_min is null) or coalesce(free_from_min + free_min < duration_min and bath_min is null, false));

-- A service made shorter than its free time, or one that becomes a pet service, loses it (an app opened before this update
-- does not know about it, so saving a service there must not fail).
create function public.free_time_fits() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.free_min is not null and (new.for_pets or new.free_after_min + new.free_min >= coalesce(new.duration_min, 0)) then
    new.free_after_min := null;
    new.free_min := null;
  end if;
  return new;
end;
$$;
create trigger services_free_time_fits before update of duration_min, for_pets on public.services
  for each row execute function public.free_time_fits();

-- Where the free time of a visit is. The service with free time comes first, its own add-ons lengthen the work before it,
-- and the other services come after it; with two such services the longer free time counts and the other is work. Nothing
-- in Starter, at home, or when the person's own time for the service is too short for it.
create function public.visit_free(p_business uuid, p_services uuid[], p_employee uuid, p_home boolean, p_options uuid[])
returns table (free_from int, free_min int, online boolean)
language sql stable security definer set search_path = public as $$
  select s.free_after_min + public.options_minutes(p_business, array[s.id], p_options), s.free_min, s.free_online
  from services s cross join lateral public.service_quote(s.id, p_employee, false) q
  where not coalesce(p_home, false) and s.id = any (p_services) and s.business_id = p_business and s.status = 'active'
    and s.free_min is not null and s.free_after_min + s.free_min < q.minutes
    and public.plan_has(p_business, 'free_time')
  order by s.free_min desc, s.name, s.id limit 1
$$;
-- May a customer book into this booking's free time? As the services say today.
create function public.free_online(p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from appointment_services x join services s on s.id = x.service_id
                     where x.appointment_id = p_appointment and s.free_min is not null and not s.free_online)
$$;

create function public.save_free_time(p_service uuid, p_after int, p_free int, p_online boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
begin
  select * into sv from services where id = p_service for update;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  perform public.require_plan(sv.business_id);
  if (p_after is null) <> (p_free is null) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_free is not null then
    if public.plan_locks_apply() and not public.plan_has(sv.business_id, 'free_time')
       and (p_after, p_free) is distinct from (sv.free_after_min, sv.free_min) then
      raise exception 'plan_feature: free_time' using errcode = 'PT402';
    end if;
    if sv.for_pets then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    if p_after not between 5 and 595 or p_free not between 5 and 480 or p_after + p_free >= coalesce(sv.duration_min, 0) then
      raise exception 'free_time_too_long' using errcode = '22023';
    end if;
  end if;
  if (p_after, p_free, coalesce(p_online, true)) is not distinct from (sv.free_after_min, sv.free_min, sv.free_online) then
    return;
  end if;
  update services set free_after_min = p_after, free_min = p_free, free_online = coalesce(p_online, true) where id = sv.id;
  perform public.write_audit(sv.business_id, null, m.id, 'update', 'service', sv.id, 'Changed the free time inside ' || sv.name,
    jsonb_build_object('free_after_min', sv.free_after_min, 'free_min', sv.free_min, 'free_online', sv.free_online),
    jsonb_build_object('free_after_min', p_after, 'free_min', p_free, 'free_online', coalesce(p_online, true)));
end;
$$;

-- ── 2. Who is busy when ─────────────────────────────────────────────────────────────────────────────────────────────
-- The view keeps one row for such a booking, from start to end, and now says where its free time is. Whatever does not look
-- at that goes on counting the whole visit as busy, as before.
create or replace view public.appointment_blocks with (security_invoker = true) as
  select a.id as appointment_id, a.business_id, a.branch_id, a.group_id, a.room_id, a.status, a.business_date, k.part,
         k.employee_id, k.starts_at, k.minutes, coalesce(h.travel_before_min, 0) as travel_before,
         coalesce(h.travel_after_min, 0) as travel_after,
         case when k.part <> 'all' then coalesce(k.employee_id, a.id)
              -- Several pets at one address are one visit by one person.
              when h.appointment_id is not null and a.group_id is not null then coalesce(k.employee_id, a.group_id)
              else a.id end as who,
         a.free_from_min as free_from, a.free_min   -- Release 7
  from public.appointments a
  left join public.home_visits h on h.appointment_id = a.id
  cross join lateral (
    select 'all' as part, a.employee_id, a.scheduled_at as starts_at, a.duration_min as minutes where a.bath_min is null
    union all
    select 'bath', a.bather_id, a.scheduled_at, a.bath_min where a.bath_min is not null
    union all
    select 'groom', a.employee_id, a.scheduled_at + make_interval(mins => a.bath_min), a.duration_min - a.bath_min
    where a.bath_min is not null) k;

create function public.work_times(p_at timestamptz, p_min int, p_from int, p_free int) returns tstzmultirange
language sql stable set search_path = public as $$
  select case when p_free is null then tstzmultirange(tstzrange(p_at, p_at + make_interval(mins => p_min)))
              else tstzmultirange(tstzrange(p_at, p_at + make_interval(mins => p_from)),
                                  tstzrange(p_at + make_interval(mins => p_from + p_free), p_at + make_interval(mins => p_min))) end
$$;
-- Do two visits of one person clash? Without free time this is visits_clash, unchanged. With it, only the work counts; never
-- around a home visit, so nobody drives away from a customer in the chair.
create function public.parts_clash(p_at timestamptz, p_min int, p_before int, p_after int, p_from int, p_free int,
                                   p_at2 timestamptz, p_min2 int, p_before2 int, p_after2 int, p_from2 int, p_free2 int) returns boolean
language sql stable set search_path = public as $$
  select case when (p_free is null and p_free2 is null) or p_before + p_after + p_before2 + p_after2 > 0
              then public.visits_clash(p_at, p_min, p_before, p_after, p_at2, p_min2, p_before2, p_after2)
              else public.work_times(p_at, p_min, p_from, p_free) && public.work_times(p_at2, p_min2, p_from2, p_free2) end
$$;

-- ── 3. The one function that says which times are free ──────────────────────────────────────────────────────────────
-- p_free_from, p_free_min: the free time of the visit asked for. p_online: a customer asks. p_shift: start times this many
-- minutes after the usual ones (for the second guest of a group, or a repeat booked at an odd minute).
select pg_temp.patch('public.book_slots(uuid,date,integer,uuid,uuid,boolean,integer,integer,integer,uuid)',
  $o$p_group uuid DEFAULT NULL::uuid)$o$,
  $n$p_group uuid DEFAULT NULL::uuid, p_free_from integer DEFAULT NULL::integer, p_free_min integer DEFAULT NULL::integer, p_online boolean DEFAULT false, p_shift integer DEFAULT 0)$n$,
  $o$  v_min := ((lower(v_open) + 29) / 30) * 30;$o$,
  $n$  v_min := ((lower(v_open) + 29) / 30) * 30;   /* one more column */
  if coalesce(p_shift, 0) % 30 <> 0 then
    v_min := v_min + p_shift % 30 - case when v_min + p_shift % 30 - 30 >= lower(v_open) then 30 else 0 end;
  end if;$n$,
  $o$          and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                  book_slots.starts_at, v_len, p_before, p_after);$o$,
  $n$          and public.parts_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, a.free_from,
                                 case when p_online and a.free_min is not null and not public.free_online(a.appointment_id) then null else a.free_min end,
                                 book_slots.starts_at, v_len, p_before, p_after, p_free_from, p_free_min);$n$);
select pg_temp.patch('public.available_slots(uuid,date,integer,uuid,boolean,integer)',
  $o$p_travel integer DEFAULT 0)$o$,
  $n$p_travel integer DEFAULT 0, p_free_from integer DEFAULT NULL::integer, p_free_min integer DEFAULT NULL::integer)$n$,
  $o$  return query select * from$o$,
  $n$  if (p_free_from is null) <> (p_free_min is null) or p_free_from < 5 or p_free_min < 5 or p_free_from + p_free_min >= p_duration then
    raise exception 'invalid_input' using errcode = '22023';   /* one more column */
  end if;
  return query select * from$n$,
  $o$    coalesce(p_travel, 0), coalesce(p_travel, 0));$o$,
  $n$    coalesce(p_travel, 0), coalesce(p_travel, 0), 1, null, p_free_from, p_free_min);$n$);
select pg_temp.patch('public.booking_times(uuid,date,uuid[],uuid,boolean,uuid[])',
  $o$  v_notice int;
$o$, $n$  v_notice int;
  v_from int;
  v_free int;
$n$,
  $o$  v_notice := public.book_notice(b.id);$o$,
  $n$  v_notice := public.book_notice(b.id);
  select f.free_from, f.free_min into v_from, v_free
  from public.visit_free(b.business_id, p_services, p_employee, p_home, p_options) f where f.online;$n$,
  $o$p_employee, null, false, v_travel, v_travel) s$o$,
  $n$p_employee, null, false, v_travel, v_travel, 1, null, v_from, v_free, true) s$n$);
select pg_temp.patch('public.public_booking_move_slots(text,date)',
  $o$public.travel_before(a.id), public.travel_after(a.id)) s$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min,
                                                            case when a.free_min is not null and public.free_online(a.id) then a.free_min end, true) s$n$);
select pg_temp.patch('public.move_slots(uuid,date,uuid,uuid)',
  $o$public.travel_before(a.id), public.travel_after(a.id));$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min, a.free_min);$n$);
select pg_temp.patch('public.move_appointment(uuid,timestamp with time zone,uuid,uuid,uuid)',
  $o$public.travel_before(a.id), public.travel_after(a.id)) s$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min, a.free_min) s$n$);

-- ── 4. Bookings keep it ─────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.public_book(jsonb)',
  $o$duration_min, employee_id, room_id, notes, booking_token, language)$o$,
  $n$duration_min, employee_id, room_id, notes, booking_token, language, free_from_min, free_min)$n$,
  $o$          v_len, v_employee, v_room_id, v_notes, v_token, v_language)
  returning id into v_id;$o$,
  $n$          v_len, v_employee, v_room_id, v_notes, v_token, v_language,
          (select f.free_from from public.visit_free(b.business_id, v_services, v_employee, v_home, v_options) f),
          (select f.free_min from public.visit_free(b.business_id, v_services, v_employee, v_home, v_options) f))
  returning id into v_id;$n$);
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$  v_option_ids uuid[] := public.json_ids(p -> 'option_ids');   -- Release 7: add-ons
$o$, $n$  v_option_ids uuid[] := public.json_ids(p -> 'option_ids');   -- Release 7: add-ons
  v_free_from int;   -- Release 7: the free time inside the visit
  v_free int;
$n$,
  $o$  if v_duration = 0 then
    v_duration := 30;
  end if;$o$,
  $n$  if v_duration = 0 then
    v_duration := 30;
  end if;
  if not v_pets and not v_home then
    select f.free_from, f.free_min into v_free_from, v_free from public.visit_free(b.business_id, v_service_ids, v_employee, false, v_option_ids) f;
  end if;$n$,
  $o$        and ((v_employee is not null and v_bath is null and a.employee_id = v_employee) or (v_room is not null and a.room_id = v_room))
        and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                v_at, v_duration, v_travel, v_travel)$o$,
  $n$        and ((v_employee is not null and v_bath is null and a.employee_id = v_employee
              and public.parts_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, a.free_from, a.free_min,
                                     v_at, v_duration, v_travel, v_travel, v_free_from, v_free))
             -- The room stays taken through the free time.
             or (v_room is not null and a.room_id = v_room
                 and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, v_at, v_duration, v_travel, v_travel)))$n$,
  $o$                            bather_id, bath_min, bather_any, groomer_any)$o$,
  $n$                            bather_id, bath_min, bather_any, groomer_any, free_from_min, free_min)$n$,
  $o$v_bath is not null and v_bather_any, v_bath is not null and v_groomer_any)$o$,
  $n$v_bath is not null and v_bather_any, v_bath is not null and v_groomer_any, v_free_from, v_free)$n$);

-- A stylist's "rest of the team" and the calendar: the free time is told, still without a name.
select pg_temp.patch('public.busy_times(uuid,date)',
  $o$travel_before_min integer, travel_after_min integer)$o$,
  $n$travel_before_min integer, travel_after_min integer, free_from_min integer, free_min integer)$n$,
  $o$a.travel_before, a.travel_after
    from$o$, $n$a.travel_before, a.travel_after, a.free_from, a.free_min   /* one more column */
    from$n$);

select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'waitlist' end
$o$, $n$then 'waitlist' end,
    case when exists (select 1 from services where business_id = p_business and free_min is not null) then 'free_time' end
$n$);

revoke execute on function public.free_time_fits(), public.visit_free(uuid, uuid[], uuid, boolean, uuid[]), public.free_online(uuid),
  public.work_times(timestamptz, int, int, int),
  public.parts_clash(timestamptz, int, int, int, int, int, timestamptz, int, int, int, int, int),
  public.book_slots(uuid, date, int, uuid, uuid, boolean, int, int, int, uuid, int, int, boolean, int) from public, anon, authenticated;
revoke execute on function public.save_free_time(uuid, int, int, boolean),
  public.available_slots(uuid, date, int, uuid, boolean, int, int, int), public.busy_times(uuid, date) from public, anon;
grant execute on function public.save_free_time(uuid, int, int, boolean),
  public.available_slots(uuid, date, int, uuid, boolean, int, int, int), public.busy_times(uuid, date) to authenticated;

-- Release 7 A-2, part 2 of 3: Group Bookings (the owner's plan, 27 Dec 2026). Advanced and Team. Pet groups stay as they are.
--   Up to 6 guests booked by the team, up to 4 on the booking page: each with a first name, services and a person, at the same
--   time or one after the other. Each guest has a booking of their own in one group. The first guest's booking carries the
--   customer (the person who books); the others only their first name, so nobody else becomes a customer.
--   Moving and cancelling: one guest or all. At checkout: one bill, or a bill for each guest.
-- No row is changed. On the booking page groups are off until the owner turns them on in Booking Rules.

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

alter table public.booking_groups add column guests int check (guests between 2 and 6);   -- empty: several pets of one customer
grant select (guests) on public.booking_groups to authenticated;
insert into public.advanced_features (feature, sort) values ('group_bookings', 18);
create trigger booking_groups_feature before insert on public.booking_groups for each row
  when (new.guests is not null) execute function public.gate_feature('group_bookings');
alter table public.booking_rules add column groups_on boolean not null default false;   -- Group Bookings on the booking page
select pg_temp.patch('public.book_rules_json(uuid)',
  $o$'approve_first', r.approve_first,$o$,
  $n$'approve_first', r.approve_first, 'groups', r.groups_on and public.plan_has(r.business_id, 'group_bookings'),$n$);
select pg_temp.patch('public.save_booking_rules(uuid,jsonb)',
  $o$  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on)$o$,
  $n$  if coalesce((p ->> 'groups_on')::boolean, false) and o.groups_on is not true
     and public.plan_locks_apply() and not public.plan_has(m.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on)$n$,
  $o$          coalesce((p ->> 'waitlist_on')::boolean, false))$o$,
  -- An app opened before this update does not send it: it stays as it is.
  $n$          coalesce((p ->> 'waitlist_on')::boolean, false), coalesce((p ->> 'groups_on')::boolean, o.groups_on, false))$n$,
  $o$waitlist_on = excluded.waitlist_on, updated_at$o$, $n$waitlist_on = excluded.waitlist_on, groups_on = excluded.groups_on, updated_at$n$);

-- ── 1. Which times fit everyone ─────────────────────────────────────────────────────────────────────────────────────
-- What each guest needs: when they start after the first one, how long, with whom, the free time inside, a room.
create function public.guest_wants(p_branch uuid, p_how text, p_guests jsonb, p_online boolean, p_most int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  x jsonb;
  l record;
  f record;
  v_services uuid[];
  v_options uuid[];
  v_employee uuid;
  v_off int := 0;
  v_out jsonb := '[]';
begin
  select * into b from branches where id = p_branch;
  if b.id is null or b.mode::text = 'pets' or p_how is null or p_how not in ('together', 'after')
     or jsonb_typeof(p_guests) is distinct from 'array' or jsonb_array_length(p_guests) not between 2 and p_most then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p_guests) loop
    v_services := public.json_ids(x -> 'service_ids');
    v_options := public.json_ids(x -> 'option_ids');
    v_employee := nullif(x ->> 'employee_id', '')::uuid;
    if cardinality(v_services) = 0 then
      raise exception 'services_required' using errcode = '22023';
    end if;
    if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active
                                                and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    select * into l from public.visit_length(b.business_id, v_services, false, v_employee, v_options);
    if l.minutes is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    perform public.check_options(b.business_id, v_services, v_options, p_online);
    select * into f from public.visit_free(b.business_id, v_services, v_employee, false, v_options);
    -- "min": the free time kept on the booking. "use": counted when looking for a time (not when customers may not use it).
    v_out := v_out || jsonb_build_object('off', v_off, 'len', l.minutes, 'employee', v_employee, 'from', f.free_from, 'min', f.free_min,
      'use', case when not p_online or f.online then f.free_min end, 'room', l.needs_room and public.mode_uses_rooms(b.mode));
    if p_how = 'after' then
      v_off := v_off + l.minutes;
    end if;
  end loop;
  if p_how = 'together' and (select count(*) <> count(distinct y ->> 'employee') from jsonb_array_elements(v_out) y where y ->> 'employee' is not null) then
    raise exception 'guest_same_person' using errcode = '22023';
  end if;
  return v_out;
end;
$$;

-- A room for each guest who needs one, from start to end: the one they had if it is free, else the first free one. Null when
-- there are not enough; the list has an empty place for a guest without a room.
create function public.guest_rooms(p_branch uuid, p_at timestamptz, p_wants jsonb, p_group uuid default null) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_span tstzrange;
  v_room uuid;
  v_out uuid[] := '{}';
  v_rooms uuid[] := '{}';
  v_spans tstzrange[] := '{}';
begin
  for x in select * from jsonb_array_elements(p_wants) loop
    v_room := null;
    if (x ->> 'room')::boolean then
      v_span := tstzrange(p_at + make_interval(mins => (x ->> 'off')::int), p_at + make_interval(mins => (x ->> 'off')::int + (x ->> 'len')::int));
      select r.id into v_room from rooms r
      where r.branch_id = p_branch and r.active
        and not exists (select 1 from unnest(v_rooms, v_spans) u (id, span) where u.id = r.id and u.span && v_span)
        and not exists (select 1 from appointments a where a.room_id = r.id and a.status in ('booked', 'waiting', 'in_progress')
                          and (p_group is null or a.group_id is distinct from p_group)
                          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min)) && v_span)
      order by r.id is not distinct from nullif(x ->> 'room_id', '')::uuid desc, r.name, r.id limit 1;
      if v_room is null then
        return null;
      end if;
      v_rooms := v_rooms || v_room;
      v_spans := v_spans || v_span;
    end if;
    v_out := array_append(v_out, v_room);
  end loop;
  return v_out;
end;
$$;

-- Start times at which every guest's own time is free. Each guest is asked of book_slots(), the one function that knows free
-- times. For a guest without a person, the others of the group who are there at the same time count as people already taken.
create function public.guest_times(p_branch uuid, p_date date, p_wants jsonb, p_group uuid default null, p_online boolean default false)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_ok timestamptz[];
  v_mine timestamptz[];
  v_people int;
begin
  for x in select * from jsonb_array_elements(p_wants) y order by (y ->> 'off')::int loop
    select count(*) into v_people from jsonb_array_elements(p_wants) y
    where int4range((y ->> 'off')::int, (y ->> 'off')::int + (y ->> 'len')::int)
          && int4range((x ->> 'off')::int, (x ->> 'off')::int + (x ->> 'len')::int);
    v_mine := array(
      select s.starts_at - make_interval(mins => (x ->> 'off')::int)
      from public.book_slots(p_branch, p_date, (x ->> 'len')::int, (x ->> 'employee')::uuid, null, false, 0, 0,
                             case when x ->> 'employee' is null then v_people else 1 end, p_group,
                             (x ->> 'from')::int, (x ->> 'use')::int, p_online, (x ->> 'off')::int % 30) s
      where s.available);
    v_ok := case when v_ok is null then v_mine else array(select t from unnest(v_ok) t where t = any (v_mine)) end;
    if cardinality(v_ok) = 0 then
      return;
    end if;
  end loop;
  return query
    select to_char(t at time zone public.branch_tz_on(p_branch, p_date), 'HH24:MI'), t from unnest(v_ok) t
    where not exists (select 1 from jsonb_array_elements(p_wants) y where (y ->> 'room')::boolean)
       or public.guest_rooms(p_branch, t, p_wants, p_group) is not null
    order by t;
end;
$$;

-- The same for a group already booked: every guest keeps their own person, length and place in the row.
create function public.booked_guests(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', a.id, 'off', (extract(epoch from a.scheduled_at - f.first_at) / 60)::int, 'len', a.duration_min,
           'employee', a.employee_id, 'from', a.free_from_min, 'min', a.free_min,
           'use', case when a.free_min is not null and (auth.uid() is not null or public.free_online(a.id)) then a.free_min end, 'room_id', a.room_id,
           'room', public.mode_uses_rooms(b.mode) and (a.room_id is not null or exists (
             select 1 from appointment_services x join services s on s.id = x.service_id where x.appointment_id = a.id and s.requires_room)))
           order by a.scheduled_at, a.id)
  from appointments a join branches b on b.id = a.branch_id,
       (select min(scheduled_at) as first_at from appointments where group_id = p_group and status = 'booked') f
  where a.group_id = p_group and a.status = 'booked'
$$;
select pg_temp.patch('public.group_times(uuid,date)',
  $o$  select min(a.scheduled_at), array_agg(a.duration_min order by$o$,
  $n$  if g.guests is not null then
    if public.booked_guests(g.id) is not null then
      return query select * from public.guest_times(g.branch_id, p_date, public.booked_guests(g.id), g.id, auth.uid() is null);
    end if;
    return;
  end if;
  select min(a.scheduled_at), array_agg(a.duration_min order by$n$);
select pg_temp.patch('public.shift_group(uuid,timestamp with time zone)',
  $o$  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$o$,
  $n$  if g.guests is not null then
    v_wants := public.booked_guests(g.id);
    v_fits := to_jsonb(public.guest_rooms(g.branch_id, p_at, v_wants, g.id));
    update appointments a set scheduled_at = a.scheduled_at + (p_at - v_first), room_id = r.room,
      business_date = public.business_day(a.branch_id, a.scheduled_at + (p_at - v_first)), updated_at = now()
    from (select (x ->> 'id')::uuid as id, (v_fits ->> (o - 1)::int)::uuid as room
          from jsonb_array_elements(v_wants) with ordinality t (x, o)) r
    where a.id = r.id;
    return v_first;
  end if;
  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$n$);
select pg_temp.patch('public.move_group(uuid,timestamp with time zone)',
  $o$    'Moved all pets of '$o$,
  $n$    case when (select guests from booking_groups where id = p_group) is null then 'Moved all pets of ' else 'Moved all guests of ' end$n$);

-- ── 2. The team books a group ───────────────────────────────────────────────────────────────────────────────────────
create function public.guest_booking_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can((p ->> 'branch_id')::uuid, 'book');
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select * from public.guest_times((p ->> 'branch_id')::uuid, (p ->> 'date')::date,
    public.guest_wants((p ->> 'branch_id')::uuid, p ->> 'how', p -> 'guests', false, 6));
end;
$$;

-- A guest's booking has a first name and no customer; the group knows who booked.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$    v_name := v_customer.name;$o$,
  $n$    v_name := coalesce(case when v_group is not null then nullif(btrim(p ->> 'guest_name'), '') end, v_customer.name);$n$,
  $o$                                           and g.customer_id = v_customer.id) then$o$,
  $n$                                           and (g.customer_id = v_customer.id
                                                or (g.guests is not null and v_customer.id is null
                                                    and (select count(*) from appointments x where x.group_id = g.id) < g.guests))) then$n$);

create function public.save_guest_group(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  b branches;
  v_customer uuid;
  v_how text := p ->> 'how';
  v_at timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_wants jsonb;
  v_rooms uuid[];
  v_group uuid;
  v_ids uuid[] := '{}';
  x jsonb;
  i int := 0;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from branches where id = v_branch;
  if public.plan_locks_apply() and not public.plan_has(b.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  v_customer := public.customer_now(b.business_id, nullif(p ->> 'customer_id', '')::uuid);
  if v_customer is null then
    raise exception 'customer_required' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(v_branch, v_how, p -> 'guests', false, 6);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = v_branch for update;
  if v_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.guest_times(v_branch, public.business_day(v_branch, v_at), v_wants) s where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  v_rooms := public.guest_rooms(v_branch, v_at, v_wants);
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, v_branch, v_customer, v_how, jsonb_array_length(v_wants)) returning id into v_group;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    i := i + 1;
    v_ids := v_ids || public.create_appointment(jsonb_strip_nulls(jsonb_build_object(
      'branch_id', v_branch, 'kind', 'booking', 'source', p ->> 'source', 'group_id', v_group,
      'customer_id', case when i = 1 then v_customer end, 'guest_name', btrim(x ->> 'name'),
      'service_ids', x -> 'service_ids', 'option_ids', x -> 'option_ids', 'employee_id', x ->> 'employee_id', 'room_id', v_rooms[i],
      'scheduled_at', v_at + make_interval(mins => (v_wants #>> array[(i - 1)::text, 'off'])::int),
      -- One note and one deposit for the group, on its first booking.
      'notes', case when i = 1 then p ->> 'notes' end, 'deposit_minor', case when i = 1 then p -> 'deposit_minor' end,
      'deposit_method', case when i = 1 then p ->> 'deposit_method' end)));
  end loop;
  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));
end;
$$;

-- The guests of a booking, for the page of the person who booked and for the team.
create function public.guests_json(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.customer_name, 'status', x.status, 'scheduled_at', x.scheduled_at,
           'duration_min', x.duration_min, 'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = x.employee_id),
           'services', coalesce((select jsonb_agg(jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor) || public.booked_options_json(l)
                                                  order by l.name_snapshot) from appointment_services l where l.appointment_id = x.id), '[]'))
         order by x.scheduled_at, x.customer_id is null, x.customer_name, x.id), '[]')
  from appointments x where x.group_id = p_group
$$;
create function public.guest_group(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  m members;
begin
  select * into g from booking_groups where id = p_group and guests is not null;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(g.branch_id, 'viewQueue');
  if public.role_level(m.role, 'viewQueue') <> 'yes'
     and not exists (select 1 from appointments a join employees e on e.id = a.employee_id where a.group_id = g.id and e.member_id = m.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object('customer_id', g.customer_id, 'customer_name', (select name from customers where id = g.customer_id),
    'how', g.how, 'guests', public.guests_json(g.id));
end;
$$;

-- ── 3. On the booking page ──────────────────────────────────────────────────────────────────────────────────────────
create function public.public_guest_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_date date := nullif(p ->> 'date', '')::date;
  v_rostered boolean;
begin
  if b.id is null or v_date is null or v_date < public.branch_today(b.id) or v_date > public.branch_today(b.id) + public.book_days(b.id)
     or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    return;
  end if;
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.guest_times(b.id, v_date, public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4), null, true) s
    where s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))
      and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;
create function public.public_book_guests(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_at timestamptz := nullif(p ->> 'starts_at', '')::timestamptz;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text;
  v_right text;
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_wants jsonb;
  w jsonb;
  v_rooms uuid[];
  c customers;
  g booking_groups;
  x jsonb;
  v_start timestamptz;
  v_id uuid;
  i int := 0;
begin
  if b.id is null or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  v_phone := public.phone_or_null(btrim(coalesce(p ->> 'phone', '')), (select country_code from businesses where id = b.business_id));
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_right := right(regexp_replace(v_phone, '\D', '', 'g'), 9);
  if char_length(coalesce(v_notes, '')) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if v_at is null or not exists (select 1 from public.public_guest_times(p || jsonb_build_object('date', public.business_day(b.id, v_at))) s
                                 where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  -- Against floods, as today: 3 upcoming online bookings per phone number (a group is one), 30 guests an hour per branch.
  if (select count(distinct coalesce(a.group_id, a.id)) from appointments a left join booking_groups y on y.id = a.group_id
      join customers cu on cu.id = coalesce(a.customer_id, y.customer_id)
      where a.business_id = b.business_id and a.source = 'app' and a.status = 'booked' and a.scheduled_at > now()
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = v_right) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from appointments a where a.branch_id = b.id and a.source = 'app'
      and a.created_at > now() - interval '1 hour') + jsonb_array_length(v_wants) > 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  v_rooms := public.guest_rooms(b.id, v_at, v_wants);

  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = v_right
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language) returning * into c;
  elsif v_language is not null and c.language is distinct from v_language then
    update customers set language = v_language where id = c.id;
  end if;
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, b.id, c.id, p ->> 'how', jsonb_array_length(v_wants)) returning * into g;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    w := v_wants -> i;
    i := i + 1;
    v_start := v_at + make_interval(mins => (w ->> 'off')::int);
    insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min,
                              employee_id, room_id, notes, language, group_id, free_from_min, free_min)
    values (b.business_id, b.id, case when i = 1 then c.id end, btrim(x ->> 'name'), 'app', 'booked', v_start, public.business_day(b.id, v_start),
            (w ->> 'len')::int, (w ->> 'employee')::uuid, v_rooms[i], case when i = 1 then v_notes end, v_language, g.id,
            case when w ->> 'min' is not null then (w ->> 'from')::int end, (w ->> 'min')::int)
    returning id into v_id;
    insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
    select v_id, s.id, s.name, (w ->> 'employee')::uuid, q.minutes, q.price_minor
    from services s cross join lateral public.service_quote(s.id, (w ->> 'employee')::uuid, false) q where s.id = any (public.json_ids(x -> 'service_ids'));
    perform public.add_booking_options(v_id, public.json_ids(x -> 'option_ids'));
    perform public.write_audit(b.business_id, b.id, null, 'create', 'appointment', v_id, 'Booked online: ' || btrim(x ->> 'name') || ' (group of ' || c.name || ')');
  end loop;
  return jsonb_build_object('token', g.token, 'scheduled_at', v_at, 'group', true);
end;
$$;

-- The group's own page: every guest, for the person who booked.
select pg_temp.patch('public.public_group(text)',
  $o$    || jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'),
         'can_change', g.how <> 'custom' and$o$,
  $n$    || case when g.guests is null then jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'))
            else jsonb_build_object('guests', public.guests_json(g.id), 'customer_name', (select name from customers where id = g.customer_id),
                                    'balances', public.public_balances(g.customer_id, g.branch_id)) end
    || jsonb_build_object(
         'can_change', (g.how <> 'custom' or g.guests is not null) and$n$);
select pg_temp.patch('public.public_group_move(text,timestamp with time zone)',
  $o$    'All pets moved online by ' || coalesce(a.customer_name, 'the customer')$o$,
  $n$    case when g.guests is null then 'All pets moved online by ' || coalesce(a.customer_name, 'the customer')
         else 'All guests moved online by ' || coalesce((select name from customers where id = g.customer_id), 'the customer') end$n$);
-- One guest of the group, changed by the person who booked: the same rules as Change Time of a booking.
create function public.guest_token(p_token text, p_booking uuid) returns text
language sql stable security definer set search_path = public as $$
  select a.booking_token from booking_groups g join appointments a on a.group_id = g.id
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and g.token = p_token and g.guests is not null and a.id = p_booking and a.status = 'booked'
$$;
create function public.public_guest_move_times(p_token text, p_booking uuid, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query select * from public.public_booking_move_slots(public.guest_token(p_token, p_booking), p_date);
end;
$$;
create function public.public_guest_move(p_token text, p_booking uuid, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return public.public_booking_move(public.guest_token(p_token, p_booking), p_at);
end;
$$;

-- ── 4. Alerts and messages: one for the group, to and about the person who booked ───────────────────────────────────
create function public.group_booker(p_group uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select customer_id from booking_groups where id = p_group and guests is not null
$$;
-- "Sara +3": who booked and how many come along. Null when it is not such a group.
create function public.group_label(p_group uuid) returns text
language sql stable security definer set search_path = public as $$
  select c.name || ' +' || (g.guests - 1) from booking_groups g join customers c on c.id = g.customer_id where g.id = p_group and g.guests is not null
$$;
select pg_temp.patch('public.on_booking_created()',
  $o$  if new.status = 'booked' then
    if new.approval = 'waiting' then$o$,
  $n$  if new.group_id is not null and new.source = 'app' and public.group_booker(new.group_id) is not null then
    -- One alert for the group, whoever the guests are.
    v_who := public.group_label(new.group_id);
    v_data := v_data || jsonb_build_object('customer', v_who);
  end if;
  if new.status = 'booked' then
    if new.approval = 'waiting' then$n$);
-- A request nobody answered in time ends for the whole group: the alert says so too, not one guest's name.
select pg_temp.patch('public.on_appointment_changed()',
  $o$      if new.approval = 'timed_out' then
$o$, $n$      if new.approval = 'timed_out' then
        v_who := coalesce(public.group_label(new.group_id), v_who);
        v_data := v_data || jsonb_build_object('customer', v_who);
$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$  select * into c from customers where id = a.customer_id;$o$,
  $n$  select * into c from customers where id = coalesce(public.group_booker(a.group_id), a.customer_id);$n$,
  $o$    'pets', public.booking_pets(a),$o$,
  $n$    'pets', public.booking_pets(a),
    'guests', case when public.group_booker(a.group_id) is not null then public.guests_json(a.group_id) end,$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);
select pg_temp.patch('public.hours_bookings(uuid)',
  $o$coalesce(c.name, a.customer_name), e.full_name,$o$,
  $n$case when public.group_booker(a.group_id) is not null then coalesce(a.customer_name, c.name) else coalesce(c.name, a.customer_name) end, e.full_name,$n$,
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);

-- Whose no-show it is. The booker who did not come counts, once, also when guests did not come either. A guest who did not
-- come is nobody's no-show while the booker still comes; when the booker cancelled only their own place, it is the booker's.
create function public.no_show_customer(a public.appointments) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(a.customer_id, (select g.customer_id from booking_groups g where g.id = a.group_id and g.guests is not null
    and not exists (select 1 from appointments x where x.group_id = g.id and x.customer_id is not null and x.status <> 'cancelled')))
$$;
select pg_temp.patch('public.group_has_no_show(appointments)',
  $o$x.status = 'no_show')$o$, $n$x.status = 'no_show' and public.no_show_customer(x) is not null)$n$);
select pg_temp.patch('public.mark_no_show(uuid,boolean,uuid,text)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);
select pg_temp.patch('public.undo_no_show(uuid)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);

-- ── 5. Checkout ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- One bill for the group is the bill of the person who booked, whichever guest's booking leads it. A guest's own bill has the
-- guest's name and no customer.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$      raise exception 'invalid_group' using errcode = '22023';
    end if;$o$,
  $n$      raise exception 'invalid_group' using errcode = '22023';
    end if;
    a.customer_id := coalesce(public.group_booker(a.group_id), a.customer_id);   -- Release 7$n$);

-- ── 6. Records ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- A deleted customer's guests lose their names too.
create function public.forget_guests(p_customer uuid, p_name text, p_sales boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_sales then
    update sales s set customer_name = p_name from appointments a join booking_groups g on g.id = a.group_id
    where s.appointment_id = a.id and s.customer_id is null and g.customer_id = p_customer and g.guests is not null;
  end if;
  update appointments a set customer_name = p_name, notes = case when p_sales then null else a.notes end
  from booking_groups g where g.id = a.group_id and g.customer_id = p_customer and g.guests is not null and a.customer_id is null;
end;
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  perform public.forget_guests(c.id, 'Deleted customer', false);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_guests(c.id, v_new, true);$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
  $o$      -- Release 7: the waitlist, and the add-ons of their bookings.$o$,
  $n$      -- Release 7: the guests they booked for.
      'booked_guests', (select coalesce(jsonb_agg(jsonb_build_object('group_id', a.group_id, 'name', a.customer_name, 'scheduled_at', a.scheduled_at,
                                                                     'status', a.status) order by a.scheduled_at, a.customer_id is null, a.customer_name, a.id), '[]'::jsonb)
                        from appointments a join booking_groups g on g.id = a.group_id where g.customer_id = p_id and g.guests is not null),
      -- Release 7: the waitlist, and the add-ons of their bookings.$n$);
select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'free_time' end
$o$, $n$then 'free_time' end,
    case when exists (select 1 from booking_groups where business_id = p_business and guests is not null) then 'group_bookings' end
$n$);

revoke execute on function public.guest_wants(uuid, text, jsonb, boolean, int), public.guest_rooms(uuid, timestamptz, jsonb, uuid),
  public.guest_times(uuid, date, jsonb, uuid, boolean), public.booked_guests(uuid), public.guests_json(uuid), public.guest_token(text, uuid),
  public.group_booker(uuid), public.group_label(uuid), public.no_show_customer(public.appointments), public.forget_guests(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid),
  public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) from public, anon;
grant execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid) to authenticated;
grant execute on function public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) to anon, authenticated;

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

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000236', 'free_time', array[$hist$-- Release 7 A-2, part 1 of 3: Free Time Inside A Service (the owner's plan, 27 Dec 2026). Advanced and Team.
--   Work 30, free 40, work 20: while the colour develops, the same person can take someone else. Another booking may start only
--   if all of its work fits in the free time (two such visits may also interlock). The room stays taken from start to end.
--   Customers can book into it online; the owner can turn that off for each service. Not for pets, not at the customer's home.
-- No row is changed. A salon with no free time set gets exactly the free times it got before.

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

-- ── 1. On the service, and kept on the booking ──────────────────────────────────────────────────────────────────────
alter table public.services
  add column free_after_min int check (free_after_min between 5 and 595),   -- the work before it
  add column free_min int check (free_min between 5 and 480),
  add column free_online boolean not null default true,                     -- customers may book into it on the page
  add constraint services_free_inside check (
    (free_after_min is null and free_min is null)
    or coalesce(not for_pets and free_after_min + free_min < duration_min, false));
insert into public.advanced_features (feature, sort) values ('free_time', 17);

-- Changing a service never moves a booking already made.
alter table public.appointments
  add column free_from_min int check (free_from_min >= 5),
  add column free_min int check (free_min >= 5),
  add constraint appointments_free_inside check (
    (free_from_min is null and free_min is null) or coalesce(free_from_min + free_min < duration_min and bath_min is null, false));

-- A service made shorter than its free time, or one that becomes a pet service, loses it (an app opened before this update
-- does not know about it, so saving a service there must not fail).
create function public.free_time_fits() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.free_min is not null and (new.for_pets or new.free_after_min + new.free_min >= coalesce(new.duration_min, 0)) then
    new.free_after_min := null;
    new.free_min := null;
  end if;
  return new;
end;
$$;
create trigger services_free_time_fits before update of duration_min, for_pets on public.services
  for each row execute function public.free_time_fits();

-- Where the free time of a visit is. The service with free time comes first, its own add-ons lengthen the work before it,
-- and the other services come after it; with two such services the longer free time counts and the other is work. Nothing
-- in Starter, at home, or when the person's own time for the service is too short for it.
create function public.visit_free(p_business uuid, p_services uuid[], p_employee uuid, p_home boolean, p_options uuid[])
returns table (free_from int, free_min int, online boolean)
language sql stable security definer set search_path = public as $$
  select s.free_after_min + public.options_minutes(p_business, array[s.id], p_options), s.free_min, s.free_online
  from services s cross join lateral public.service_quote(s.id, p_employee, false) q
  where not coalesce(p_home, false) and s.id = any (p_services) and s.business_id = p_business and s.status = 'active'
    and s.free_min is not null and s.free_after_min + s.free_min < q.minutes
    and public.plan_has(p_business, 'free_time')
  order by s.free_min desc, s.name, s.id limit 1
$$;
-- May a customer book into this booking's free time? As the services say today.
create function public.free_online(p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from appointment_services x join services s on s.id = x.service_id
                     where x.appointment_id = p_appointment and s.free_min is not null and not s.free_online)
$$;

create function public.save_free_time(p_service uuid, p_after int, p_free int, p_online boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
begin
  select * into sv from services where id = p_service for update;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  perform public.require_plan(sv.business_id);
  if (p_after is null) <> (p_free is null) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_free is not null then
    if public.plan_locks_apply() and not public.plan_has(sv.business_id, 'free_time')
       and (p_after, p_free) is distinct from (sv.free_after_min, sv.free_min) then
      raise exception 'plan_feature: free_time' using errcode = 'PT402';
    end if;
    if sv.for_pets then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    if p_after not between 5 and 595 or p_free not between 5 and 480 or p_after + p_free >= coalesce(sv.duration_min, 0) then
      raise exception 'free_time_too_long' using errcode = '22023';
    end if;
  end if;
  if (p_after, p_free, coalesce(p_online, true)) is not distinct from (sv.free_after_min, sv.free_min, sv.free_online) then
    return;
  end if;
  update services set free_after_min = p_after, free_min = p_free, free_online = coalesce(p_online, true) where id = sv.id;
  perform public.write_audit(sv.business_id, null, m.id, 'update', 'service', sv.id, 'Changed the free time inside ' || sv.name,
    jsonb_build_object('free_after_min', sv.free_after_min, 'free_min', sv.free_min, 'free_online', sv.free_online),
    jsonb_build_object('free_after_min', p_after, 'free_min', p_free, 'free_online', coalesce(p_online, true)));
end;
$$;

-- ── 2. Who is busy when ─────────────────────────────────────────────────────────────────────────────────────────────
-- The view keeps one row for such a booking, from start to end, and now says where its free time is. Whatever does not look
-- at that goes on counting the whole visit as busy, as before.
create or replace view public.appointment_blocks with (security_invoker = true) as
  select a.id as appointment_id, a.business_id, a.branch_id, a.group_id, a.room_id, a.status, a.business_date, k.part,
         k.employee_id, k.starts_at, k.minutes, coalesce(h.travel_before_min, 0) as travel_before,
         coalesce(h.travel_after_min, 0) as travel_after,
         case when k.part <> 'all' then coalesce(k.employee_id, a.id)
              -- Several pets at one address are one visit by one person.
              when h.appointment_id is not null and a.group_id is not null then coalesce(k.employee_id, a.group_id)
              else a.id end as who,
         a.free_from_min as free_from, a.free_min   -- Release 7
  from public.appointments a
  left join public.home_visits h on h.appointment_id = a.id
  cross join lateral (
    select 'all' as part, a.employee_id, a.scheduled_at as starts_at, a.duration_min as minutes where a.bath_min is null
    union all
    select 'bath', a.bather_id, a.scheduled_at, a.bath_min where a.bath_min is not null
    union all
    select 'groom', a.employee_id, a.scheduled_at + make_interval(mins => a.bath_min), a.duration_min - a.bath_min
    where a.bath_min is not null) k;

create function public.work_times(p_at timestamptz, p_min int, p_from int, p_free int) returns tstzmultirange
language sql stable set search_path = public as $$
  select case when p_free is null then tstzmultirange(tstzrange(p_at, p_at + make_interval(mins => p_min)))
              else tstzmultirange(tstzrange(p_at, p_at + make_interval(mins => p_from)),
                                  tstzrange(p_at + make_interval(mins => p_from + p_free), p_at + make_interval(mins => p_min))) end
$$;
-- Do two visits of one person clash? Without free time this is visits_clash, unchanged. With it, only the work counts; never
-- around a home visit, so nobody drives away from a customer in the chair.
create function public.parts_clash(p_at timestamptz, p_min int, p_before int, p_after int, p_from int, p_free int,
                                   p_at2 timestamptz, p_min2 int, p_before2 int, p_after2 int, p_from2 int, p_free2 int) returns boolean
language sql stable set search_path = public as $$
  select case when (p_free is null and p_free2 is null) or p_before + p_after + p_before2 + p_after2 > 0
              then public.visits_clash(p_at, p_min, p_before, p_after, p_at2, p_min2, p_before2, p_after2)
              else public.work_times(p_at, p_min, p_from, p_free) && public.work_times(p_at2, p_min2, p_from2, p_free2) end
$$;

-- ── 3. The one function that says which times are free ──────────────────────────────────────────────────────────────
-- p_free_from, p_free_min: the free time of the visit asked for. p_online: a customer asks. p_shift: start times this many
-- minutes after the usual ones (for the second guest of a group, or a repeat booked at an odd minute).
select pg_temp.patch('public.book_slots(uuid,date,integer,uuid,uuid,boolean,integer,integer,integer,uuid)',
  $o$p_group uuid DEFAULT NULL::uuid)$o$,
  $n$p_group uuid DEFAULT NULL::uuid, p_free_from integer DEFAULT NULL::integer, p_free_min integer DEFAULT NULL::integer, p_online boolean DEFAULT false, p_shift integer DEFAULT 0)$n$,
  $o$  v_min := ((lower(v_open) + 29) / 30) * 30;$o$,
  $n$  v_min := ((lower(v_open) + 29) / 30) * 30;   /* one more column */
  if coalesce(p_shift, 0) % 30 <> 0 then
    v_min := v_min + p_shift % 30 - case when v_min + p_shift % 30 - 30 >= lower(v_open) then 30 else 0 end;
  end if;$n$,
  $o$          and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                  book_slots.starts_at, v_len, p_before, p_after);$o$,
  $n$          and public.parts_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, a.free_from,
                                 case when p_online and a.free_min is not null and not public.free_online(a.appointment_id) then null else a.free_min end,
                                 book_slots.starts_at, v_len, p_before, p_after, p_free_from, p_free_min);$n$);
select pg_temp.patch('public.available_slots(uuid,date,integer,uuid,boolean,integer)',
  $o$p_travel integer DEFAULT 0)$o$,
  $n$p_travel integer DEFAULT 0, p_free_from integer DEFAULT NULL::integer, p_free_min integer DEFAULT NULL::integer)$n$,
  $o$  return query select * from$o$,
  $n$  if (p_free_from is null) <> (p_free_min is null) or p_free_from < 5 or p_free_min < 5 or p_free_from + p_free_min >= p_duration then
    raise exception 'invalid_input' using errcode = '22023';   /* one more column */
  end if;
  return query select * from$n$,
  $o$    coalesce(p_travel, 0), coalesce(p_travel, 0));$o$,
  $n$    coalesce(p_travel, 0), coalesce(p_travel, 0), 1, null, p_free_from, p_free_min);$n$);
select pg_temp.patch('public.booking_times(uuid,date,uuid[],uuid,boolean,uuid[])',
  $o$  v_notice int;
$o$, $n$  v_notice int;
  v_from int;
  v_free int;
$n$,
  $o$  v_notice := public.book_notice(b.id);$o$,
  $n$  v_notice := public.book_notice(b.id);
  select f.free_from, f.free_min into v_from, v_free
  from public.visit_free(b.business_id, p_services, p_employee, p_home, p_options) f where f.online;$n$,
  $o$p_employee, null, false, v_travel, v_travel) s$o$,
  $n$p_employee, null, false, v_travel, v_travel, 1, null, v_from, v_free, true) s$n$);
select pg_temp.patch('public.public_booking_move_slots(text,date)',
  $o$public.travel_before(a.id), public.travel_after(a.id)) s$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min,
                                                            case when a.free_min is not null and public.free_online(a.id) then a.free_min end, true) s$n$);
select pg_temp.patch('public.move_slots(uuid,date,uuid,uuid)',
  $o$public.travel_before(a.id), public.travel_after(a.id));$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min, a.free_min);$n$);
select pg_temp.patch('public.move_appointment(uuid,timestamp with time zone,uuid,uuid,uuid)',
  $o$public.travel_before(a.id), public.travel_after(a.id)) s$o$,
  $n$public.travel_before(a.id), public.travel_after(a.id), 1, null, a.free_from_min, a.free_min) s$n$);

-- ── 4. Bookings keep it ─────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.public_book(jsonb)',
  $o$duration_min, employee_id, room_id, notes, booking_token, language)$o$,
  $n$duration_min, employee_id, room_id, notes, booking_token, language, free_from_min, free_min)$n$,
  $o$          v_len, v_employee, v_room_id, v_notes, v_token, v_language)
  returning id into v_id;$o$,
  $n$          v_len, v_employee, v_room_id, v_notes, v_token, v_language,
          (select f.free_from from public.visit_free(b.business_id, v_services, v_employee, v_home, v_options) f),
          (select f.free_min from public.visit_free(b.business_id, v_services, v_employee, v_home, v_options) f))
  returning id into v_id;$n$);
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$  v_option_ids uuid[] := public.json_ids(p -> 'option_ids');   -- Release 7: add-ons
$o$, $n$  v_option_ids uuid[] := public.json_ids(p -> 'option_ids');   -- Release 7: add-ons
  v_free_from int;   -- Release 7: the free time inside the visit
  v_free int;
$n$,
  $o$  if v_duration = 0 then
    v_duration := 30;
  end if;$o$,
  $n$  if v_duration = 0 then
    v_duration := 30;
  end if;
  if not v_pets and not v_home then
    select f.free_from, f.free_min into v_free_from, v_free from public.visit_free(b.business_id, v_service_ids, v_employee, false, v_option_ids) f;
  end if;$n$,
  $o$        and ((v_employee is not null and v_bath is null and a.employee_id = v_employee) or (v_room is not null and a.room_id = v_room))
        and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                v_at, v_duration, v_travel, v_travel)$o$,
  $n$        and ((v_employee is not null and v_bath is null and a.employee_id = v_employee
              and public.parts_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, a.free_from, a.free_min,
                                     v_at, v_duration, v_travel, v_travel, v_free_from, v_free))
             -- The room stays taken through the free time.
             or (v_room is not null and a.room_id = v_room
                 and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after, v_at, v_duration, v_travel, v_travel)))$n$,
  $o$                            bather_id, bath_min, bather_any, groomer_any)$o$,
  $n$                            bather_id, bath_min, bather_any, groomer_any, free_from_min, free_min)$n$,
  $o$v_bath is not null and v_bather_any, v_bath is not null and v_groomer_any)$o$,
  $n$v_bath is not null and v_bather_any, v_bath is not null and v_groomer_any, v_free_from, v_free)$n$);

-- A stylist's "rest of the team" and the calendar: the free time is told, still without a name.
select pg_temp.patch('public.busy_times(uuid,date)',
  $o$travel_before_min integer, travel_after_min integer)$o$,
  $n$travel_before_min integer, travel_after_min integer, free_from_min integer, free_min integer)$n$,
  $o$a.travel_before, a.travel_after
    from$o$, $n$a.travel_before, a.travel_after, a.free_from, a.free_min   /* one more column */
    from$n$);

select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'waitlist' end
$o$, $n$then 'waitlist' end,
    case when exists (select 1 from services where business_id = p_business and free_min is not null) then 'free_time' end
$n$);

revoke execute on function public.free_time_fits(), public.visit_free(uuid, uuid[], uuid, boolean, uuid[]), public.free_online(uuid),
  public.work_times(timestamptz, int, int, int),
  public.parts_clash(timestamptz, int, int, int, int, int, timestamptz, int, int, int, int, int),
  public.book_slots(uuid, date, int, uuid, uuid, boolean, int, int, int, uuid, int, int, boolean, int) from public, anon, authenticated;
revoke execute on function public.save_free_time(uuid, int, int, boolean),
  public.available_slots(uuid, date, int, uuid, boolean, int, int, int), public.busy_times(uuid, date) from public, anon;
grant execute on function public.save_free_time(uuid, int, int, boolean),
  public.available_slots(uuid, date, int, uuid, boolean, int, int, int), public.busy_times(uuid, date) to authenticated;
$hist$]);
insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000237', 'group_bookings', array[$hist$-- Release 7 A-2, part 2 of 3: Group Bookings (the owner's plan, 27 Dec 2026). Advanced and Team. Pet groups stay as they are.
--   Up to 6 guests booked by the team, up to 4 on the booking page: each with a first name, services and a person, at the same
--   time or one after the other. Each guest has a booking of their own in one group. The first guest's booking carries the
--   customer (the person who books); the others only their first name, so nobody else becomes a customer.
--   Moving and cancelling: one guest or all. At checkout: one bill, or a bill for each guest.
-- No row is changed. On the booking page groups are off until the owner turns them on in Booking Rules.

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

alter table public.booking_groups add column guests int check (guests between 2 and 6);   -- empty: several pets of one customer
grant select (guests) on public.booking_groups to authenticated;
insert into public.advanced_features (feature, sort) values ('group_bookings', 18);
create trigger booking_groups_feature before insert on public.booking_groups for each row
  when (new.guests is not null) execute function public.gate_feature('group_bookings');
alter table public.booking_rules add column groups_on boolean not null default false;   -- Group Bookings on the booking page
select pg_temp.patch('public.book_rules_json(uuid)',
  $o$'approve_first', r.approve_first,$o$,
  $n$'approve_first', r.approve_first, 'groups', r.groups_on and public.plan_has(r.business_id, 'group_bookings'),$n$);
select pg_temp.patch('public.save_booking_rules(uuid,jsonb)',
  $o$  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on)$o$,
  $n$  if coalesce((p ->> 'groups_on')::boolean, false) and o.groups_on is not true
     and public.plan_locks_apply() and not public.plan_has(m.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on)$n$,
  $o$          coalesce((p ->> 'waitlist_on')::boolean, false))$o$,
  -- An app opened before this update does not send it: it stays as it is.
  $n$          coalesce((p ->> 'waitlist_on')::boolean, false), coalesce((p ->> 'groups_on')::boolean, o.groups_on, false))$n$,
  $o$waitlist_on = excluded.waitlist_on, updated_at$o$, $n$waitlist_on = excluded.waitlist_on, groups_on = excluded.groups_on, updated_at$n$);

-- ── 1. Which times fit everyone ─────────────────────────────────────────────────────────────────────────────────────
-- What each guest needs: when they start after the first one, how long, with whom, the free time inside, a room.
create function public.guest_wants(p_branch uuid, p_how text, p_guests jsonb, p_online boolean, p_most int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  x jsonb;
  l record;
  f record;
  v_services uuid[];
  v_options uuid[];
  v_employee uuid;
  v_off int := 0;
  v_out jsonb := '[]';
begin
  select * into b from branches where id = p_branch;
  if b.id is null or b.mode::text = 'pets' or p_how is null or p_how not in ('together', 'after')
     or jsonb_typeof(p_guests) is distinct from 'array' or jsonb_array_length(p_guests) not between 2 and p_most then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p_guests) loop
    v_services := public.json_ids(x -> 'service_ids');
    v_options := public.json_ids(x -> 'option_ids');
    v_employee := nullif(x ->> 'employee_id', '')::uuid;
    if cardinality(v_services) = 0 then
      raise exception 'services_required' using errcode = '22023';
    end if;
    if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active
                                                and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    select * into l from public.visit_length(b.business_id, v_services, false, v_employee, v_options);
    if l.minutes is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    perform public.check_options(b.business_id, v_services, v_options, p_online);
    select * into f from public.visit_free(b.business_id, v_services, v_employee, false, v_options);
    -- "min": the free time kept on the booking. "use": counted when looking for a time (not when customers may not use it).
    v_out := v_out || jsonb_build_object('off', v_off, 'len', l.minutes, 'employee', v_employee, 'from', f.free_from, 'min', f.free_min,
      'use', case when not p_online or f.online then f.free_min end, 'room', l.needs_room and public.mode_uses_rooms(b.mode));
    if p_how = 'after' then
      v_off := v_off + l.minutes;
    end if;
  end loop;
  if p_how = 'together' and (select count(*) <> count(distinct y ->> 'employee') from jsonb_array_elements(v_out) y where y ->> 'employee' is not null) then
    raise exception 'guest_same_person' using errcode = '22023';
  end if;
  return v_out;
end;
$$;

-- A room for each guest who needs one, from start to end: the one they had if it is free, else the first free one. Null when
-- there are not enough; the list has an empty place for a guest without a room.
create function public.guest_rooms(p_branch uuid, p_at timestamptz, p_wants jsonb, p_group uuid default null) returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_span tstzrange;
  v_room uuid;
  v_out uuid[] := '{}';
  v_rooms uuid[] := '{}';
  v_spans tstzrange[] := '{}';
begin
  for x in select * from jsonb_array_elements(p_wants) loop
    v_room := null;
    if (x ->> 'room')::boolean then
      v_span := tstzrange(p_at + make_interval(mins => (x ->> 'off')::int), p_at + make_interval(mins => (x ->> 'off')::int + (x ->> 'len')::int));
      select r.id into v_room from rooms r
      where r.branch_id = p_branch and r.active
        and not exists (select 1 from unnest(v_rooms, v_spans) u (id, span) where u.id = r.id and u.span && v_span)
        and not exists (select 1 from appointments a where a.room_id = r.id and a.status in ('booked', 'waiting', 'in_progress')
                          and (p_group is null or a.group_id is distinct from p_group)
                          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min)) && v_span)
      order by r.id is not distinct from nullif(x ->> 'room_id', '')::uuid desc, r.name, r.id limit 1;
      if v_room is null then
        return null;
      end if;
      v_rooms := v_rooms || v_room;
      v_spans := v_spans || v_span;
    end if;
    v_out := array_append(v_out, v_room);
  end loop;
  return v_out;
end;
$$;

-- Start times at which every guest's own time is free. Each guest is asked of book_slots(), the one function that knows free
-- times. For a guest without a person, the others of the group who are there at the same time count as people already taken.
create function public.guest_times(p_branch uuid, p_date date, p_wants jsonb, p_group uuid default null, p_online boolean default false)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_ok timestamptz[];
  v_mine timestamptz[];
  v_people int;
begin
  for x in select * from jsonb_array_elements(p_wants) y order by (y ->> 'off')::int loop
    select count(*) into v_people from jsonb_array_elements(p_wants) y
    where int4range((y ->> 'off')::int, (y ->> 'off')::int + (y ->> 'len')::int)
          && int4range((x ->> 'off')::int, (x ->> 'off')::int + (x ->> 'len')::int);
    v_mine := array(
      select s.starts_at - make_interval(mins => (x ->> 'off')::int)
      from public.book_slots(p_branch, p_date, (x ->> 'len')::int, (x ->> 'employee')::uuid, null, false, 0, 0,
                             case when x ->> 'employee' is null then v_people else 1 end, p_group,
                             (x ->> 'from')::int, (x ->> 'use')::int, p_online, (x ->> 'off')::int % 30) s
      where s.available);
    v_ok := case when v_ok is null then v_mine else array(select t from unnest(v_ok) t where t = any (v_mine)) end;
    if cardinality(v_ok) = 0 then
      return;
    end if;
  end loop;
  return query
    select to_char(t at time zone public.branch_tz_on(p_branch, p_date), 'HH24:MI'), t from unnest(v_ok) t
    where not exists (select 1 from jsonb_array_elements(p_wants) y where (y ->> 'room')::boolean)
       or public.guest_rooms(p_branch, t, p_wants, p_group) is not null
    order by t;
end;
$$;

-- The same for a group already booked: every guest keeps their own person, length and place in the row.
create function public.booked_guests(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', a.id, 'off', (extract(epoch from a.scheduled_at - f.first_at) / 60)::int, 'len', a.duration_min,
           'employee', a.employee_id, 'from', a.free_from_min, 'min', a.free_min,
           'use', case when a.free_min is not null and (auth.uid() is not null or public.free_online(a.id)) then a.free_min end, 'room_id', a.room_id,
           'room', public.mode_uses_rooms(b.mode) and (a.room_id is not null or exists (
             select 1 from appointment_services x join services s on s.id = x.service_id where x.appointment_id = a.id and s.requires_room)))
           order by a.scheduled_at, a.id)
  from appointments a join branches b on b.id = a.branch_id,
       (select min(scheduled_at) as first_at from appointments where group_id = p_group and status = 'booked') f
  where a.group_id = p_group and a.status = 'booked'
$$;
select pg_temp.patch('public.group_times(uuid,date)',
  $o$  select min(a.scheduled_at), array_agg(a.duration_min order by$o$,
  $n$  if g.guests is not null then
    if public.booked_guests(g.id) is not null then
      return query select * from public.guest_times(g.branch_id, p_date, public.booked_guests(g.id), g.id, auth.uid() is null);
    end if;
    return;
  end if;
  select min(a.scheduled_at), array_agg(a.duration_min order by$n$);
select pg_temp.patch('public.shift_group(uuid,timestamp with time zone)',
  $o$  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$o$,
  $n$  if g.guests is not null then
    v_wants := public.booked_guests(g.id);
    v_fits := to_jsonb(public.guest_rooms(g.branch_id, p_at, v_wants, g.id));
    update appointments a set scheduled_at = a.scheduled_at + (p_at - v_first), room_id = r.room,
      business_date = public.business_day(a.branch_id, a.scheduled_at + (p_at - v_first)), updated_at = now()
    from (select (x ->> 'id')::uuid as id, (v_fits ->> (o - 1)::int)::uuid as room
          from jsonb_array_elements(v_wants) with ordinality t (x, o)) r
    where a.id = r.id;
    return v_first;
  end if;
  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$n$);
select pg_temp.patch('public.move_group(uuid,timestamp with time zone)',
  $o$    'Moved all pets of '$o$,
  $n$    case when (select guests from booking_groups where id = p_group) is null then 'Moved all pets of ' else 'Moved all guests of ' end$n$);

-- ── 2. The team books a group ───────────────────────────────────────────────────────────────────────────────────────
create function public.guest_booking_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can((p ->> 'branch_id')::uuid, 'book');
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query select * from public.guest_times((p ->> 'branch_id')::uuid, (p ->> 'date')::date,
    public.guest_wants((p ->> 'branch_id')::uuid, p ->> 'how', p -> 'guests', false, 6));
end;
$$;

-- A guest's booking has a first name and no customer; the group knows who booked.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$    v_name := v_customer.name;$o$,
  $n$    v_name := coalesce(case when v_group is not null then nullif(btrim(p ->> 'guest_name'), '') end, v_customer.name);$n$,
  $o$                                           and g.customer_id = v_customer.id) then$o$,
  $n$                                           and (g.customer_id = v_customer.id
                                                or (g.guests is not null and v_customer.id is null
                                                    and (select count(*) from appointments x where x.group_id = g.id) < g.guests))) then$n$);

create function public.save_guest_group(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  b branches;
  v_customer uuid;
  v_how text := p ->> 'how';
  v_at timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_wants jsonb;
  v_rooms uuid[];
  v_group uuid;
  v_ids uuid[] := '{}';
  x jsonb;
  i int := 0;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from branches where id = v_branch;
  if public.plan_locks_apply() and not public.plan_has(b.business_id, 'group_bookings') then
    raise exception 'plan_feature: group_bookings' using errcode = 'PT402';
  end if;
  v_customer := public.customer_now(b.business_id, nullif(p ->> 'customer_id', '')::uuid);
  if v_customer is null then
    raise exception 'customer_required' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(v_branch, v_how, p -> 'guests', false, 6);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = v_branch for update;
  if v_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.guest_times(v_branch, public.business_day(v_branch, v_at), v_wants) s where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  v_rooms := public.guest_rooms(v_branch, v_at, v_wants);
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, v_branch, v_customer, v_how, jsonb_array_length(v_wants)) returning id into v_group;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    i := i + 1;
    v_ids := v_ids || public.create_appointment(jsonb_strip_nulls(jsonb_build_object(
      'branch_id', v_branch, 'kind', 'booking', 'source', p ->> 'source', 'group_id', v_group,
      'customer_id', case when i = 1 then v_customer end, 'guest_name', btrim(x ->> 'name'),
      'service_ids', x -> 'service_ids', 'option_ids', x -> 'option_ids', 'employee_id', x ->> 'employee_id', 'room_id', v_rooms[i],
      'scheduled_at', v_at + make_interval(mins => (v_wants #>> array[(i - 1)::text, 'off'])::int),
      -- One note and one deposit for the group, on its first booking.
      'notes', case when i = 1 then p ->> 'notes' end, 'deposit_minor', case when i = 1 then p -> 'deposit_minor' end,
      'deposit_method', case when i = 1 then p ->> 'deposit_method' end)));
  end loop;
  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));
end;
$$;

-- The guests of a booking, for the page of the person who booked and for the team.
create function public.guests_json(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.customer_name, 'status', x.status, 'scheduled_at', x.scheduled_at,
           'duration_min', x.duration_min, 'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = x.employee_id),
           'services', coalesce((select jsonb_agg(jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor) || public.booked_options_json(l)
                                                  order by l.name_snapshot) from appointment_services l where l.appointment_id = x.id), '[]'))
         order by x.scheduled_at, x.customer_id is null, x.customer_name, x.id), '[]')
  from appointments x where x.group_id = p_group
$$;
create function public.guest_group(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  m members;
begin
  select * into g from booking_groups where id = p_group and guests is not null;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(g.branch_id, 'viewQueue');
  if public.role_level(m.role, 'viewQueue') <> 'yes'
     and not exists (select 1 from appointments a join employees e on e.id = a.employee_id where a.group_id = g.id and e.member_id = m.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object('customer_id', g.customer_id, 'customer_name', (select name from customers where id = g.customer_id),
    'how', g.how, 'guests', public.guests_json(g.id));
end;
$$;

-- ── 3. On the booking page ──────────────────────────────────────────────────────────────────────────────────────────
create function public.public_guest_times(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_date date := nullif(p ->> 'date', '')::date;
  v_rostered boolean;
begin
  if b.id is null or v_date is null or v_date < public.branch_today(b.id) or v_date > public.branch_today(b.id) + public.book_days(b.id)
     or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    return;
  end if;
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.guest_times(b.id, v_date, public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4), null, true) s
    where s.starts_at >= now() + make_interval(mins => public.book_notice(b.id))
      and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;
create function public.public_book_guests(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_at timestamptz := nullif(p ->> 'starts_at', '')::timestamptz;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text;
  v_right text;
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_wants jsonb;
  w jsonb;
  v_rooms uuid[];
  c customers;
  g booking_groups;
  x jsonb;
  v_start timestamptz;
  v_id uuid;
  i int := 0;
begin
  if b.id is null or not coalesce((public.book_rules_json(b.id) ->> 'groups')::boolean, false) then
    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  v_phone := public.phone_or_null(btrim(coalesce(p ->> 'phone', '')), (select country_code from businesses where id = b.business_id));
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_right := right(regexp_replace(v_phone, '\D', '', 'g'), 9);
  if char_length(coalesce(v_notes, '')) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  v_wants := public.guest_wants(b.id, p ->> 'how', p -> 'guests', true, 4);
  if exists (select 1 from jsonb_array_elements(p -> 'guests') y where length(btrim(coalesce(y ->> 'name', ''))) not between 1 and 40) then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if v_at is null or not exists (select 1 from public.public_guest_times(p || jsonb_build_object('date', public.business_day(b.id, v_at))) s
                                 where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  -- Against floods, as today: 3 upcoming online bookings per phone number (a group is one), 30 guests an hour per branch.
  if (select count(distinct coalesce(a.group_id, a.id)) from appointments a left join booking_groups y on y.id = a.group_id
      join customers cu on cu.id = coalesce(a.customer_id, y.customer_id)
      where a.business_id = b.business_id and a.source = 'app' and a.status = 'booked' and a.scheduled_at > now()
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = v_right) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from appointments a where a.branch_id = b.id and a.source = 'app'
      and a.created_at > now() - interval '1 hour') + jsonb_array_length(v_wants) > 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  v_rooms := public.guest_rooms(b.id, v_at, v_wants);

  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = v_right
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language) returning * into c;
  elsif v_language is not null and c.language is distinct from v_language then
    update customers set language = v_language where id = c.id;
  end if;
  insert into booking_groups (business_id, branch_id, customer_id, how, guests)
  values (b.business_id, b.id, c.id, p ->> 'how', jsonb_array_length(v_wants)) returning * into g;
  for x in select * from jsonb_array_elements(p -> 'guests') loop
    w := v_wants -> i;
    i := i + 1;
    v_start := v_at + make_interval(mins => (w ->> 'off')::int);
    insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min,
                              employee_id, room_id, notes, language, group_id, free_from_min, free_min)
    values (b.business_id, b.id, case when i = 1 then c.id end, btrim(x ->> 'name'), 'app', 'booked', v_start, public.business_day(b.id, v_start),
            (w ->> 'len')::int, (w ->> 'employee')::uuid, v_rooms[i], case when i = 1 then v_notes end, v_language, g.id,
            case when w ->> 'min' is not null then (w ->> 'from')::int end, (w ->> 'min')::int)
    returning id into v_id;
    insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
    select v_id, s.id, s.name, (w ->> 'employee')::uuid, q.minutes, q.price_minor
    from services s cross join lateral public.service_quote(s.id, (w ->> 'employee')::uuid, false) q where s.id = any (public.json_ids(x -> 'service_ids'));
    perform public.add_booking_options(v_id, public.json_ids(x -> 'option_ids'));
    perform public.write_audit(b.business_id, b.id, null, 'create', 'appointment', v_id, 'Booked online: ' || btrim(x ->> 'name') || ' (group of ' || c.name || ')');
  end loop;
  return jsonb_build_object('token', g.token, 'scheduled_at', v_at, 'group', true);
end;
$$;

-- The group's own page: every guest, for the person who booked.
select pg_temp.patch('public.public_group(text)',
  $o$    || jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'),
         'can_change', g.how <> 'custom' and$o$,
  $n$    || case when g.guests is null then jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'))
            else jsonb_build_object('guests', public.guests_json(g.id), 'customer_name', (select name from customers where id = g.customer_id),
                                    'balances', public.public_balances(g.customer_id, g.branch_id)) end
    || jsonb_build_object(
         'can_change', (g.how <> 'custom' or g.guests is not null) and$n$);
select pg_temp.patch('public.public_group_move(text,timestamp with time zone)',
  $o$    'All pets moved online by ' || coalesce(a.customer_name, 'the customer')$o$,
  $n$    case when g.guests is null then 'All pets moved online by ' || coalesce(a.customer_name, 'the customer')
         else 'All guests moved online by ' || coalesce((select name from customers where id = g.customer_id), 'the customer') end$n$);
-- One guest of the group, changed by the person who booked: the same rules as Change Time of a booking.
create function public.guest_token(p_token text, p_booking uuid) returns text
language sql stable security definer set search_path = public as $$
  select a.booking_token from booking_groups g join appointments a on a.group_id = g.id
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and g.token = p_token and g.guests is not null and a.id = p_booking and a.status = 'booked'
$$;
create function public.public_guest_move_times(p_token text, p_booking uuid, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query select * from public.public_booking_move_slots(public.guest_token(p_token, p_booking), p_date);
end;
$$;
create function public.public_guest_move(p_token text, p_booking uuid, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.guest_token(p_token, p_booking) is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return public.public_booking_move(public.guest_token(p_token, p_booking), p_at);
end;
$$;

-- ── 4. Alerts and messages: one for the group, to and about the person who booked ───────────────────────────────────
create function public.group_booker(p_group uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select customer_id from booking_groups where id = p_group and guests is not null
$$;
-- "Sara +3": who booked and how many come along. Null when it is not such a group.
create function public.group_label(p_group uuid) returns text
language sql stable security definer set search_path = public as $$
  select c.name || ' +' || (g.guests - 1) from booking_groups g join customers c on c.id = g.customer_id where g.id = p_group and g.guests is not null
$$;
select pg_temp.patch('public.on_booking_created()',
  $o$  if new.status = 'booked' then
    if new.approval = 'waiting' then$o$,
  $n$  if new.group_id is not null and new.source = 'app' and public.group_booker(new.group_id) is not null then
    -- One alert for the group, whoever the guests are.
    v_who := public.group_label(new.group_id);
    v_data := v_data || jsonb_build_object('customer', v_who);
  end if;
  if new.status = 'booked' then
    if new.approval = 'waiting' then$n$);
-- A request nobody answered in time ends for the whole group: the alert says so too, not one guest's name.
select pg_temp.patch('public.on_appointment_changed()',
  $o$      if new.approval = 'timed_out' then
$o$, $n$      if new.approval = 'timed_out' then
        v_who := coalesce(public.group_label(new.group_id), v_who);
        v_data := v_data || jsonb_build_object('customer', v_who);
$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$  select * into c from customers where id = a.customer_id;$o$,
  $n$  select * into c from customers where id = coalesce(public.group_booker(a.group_id), a.customer_id);$n$,
  $o$    'pets', public.booking_pets(a),$o$,
  $n$    'pets', public.booking_pets(a),
    'guests', case when public.group_booker(a.group_id) is not null then public.guests_json(a.group_id) end,$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);
select pg_temp.patch('public.hours_bookings(uuid)',
  $o$coalesce(c.name, a.customer_name), e.full_name,$o$,
  $n$case when public.group_booker(a.group_id) is not null then coalesce(a.customer_name, c.name) else coalesce(c.name, a.customer_name) end, e.full_name,$n$,
  $o$    left join customers c on c.id = a.customer_id$o$,
  $n$    left join customers c on c.id = coalesce(public.group_booker(a.group_id), a.customer_id)$n$);

-- Whose no-show it is. The booker who did not come counts, once, also when guests did not come either. A guest who did not
-- come is nobody's no-show while the booker still comes; when the booker cancelled only their own place, it is the booker's.
create function public.no_show_customer(a public.appointments) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(a.customer_id, (select g.customer_id from booking_groups g where g.id = a.group_id and g.guests is not null
    and not exists (select 1 from appointments x where x.group_id = g.id and x.customer_id is not null and x.status <> 'cancelled')))
$$;
select pg_temp.patch('public.group_has_no_show(appointments)',
  $o$x.status = 'no_show')$o$, $n$x.status = 'no_show' and public.no_show_customer(x) is not null)$n$);
select pg_temp.patch('public.mark_no_show(uuid,boolean,uuid,text)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);
select pg_temp.patch('public.undo_no_show(uuid)',
  $o$  if a.customer_id is not null and not public.group_has_no_show(a) then$o$,
  $n$  if public.no_show_customer(a) is not null and not public.group_has_no_show(a) then$n$,
  $o$    where id = a.customer_id;$o$, $n$    where id = public.no_show_customer(a);$n$);

-- ── 5. Checkout ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- One bill for the group is the bill of the person who booked, whichever guest's booking leads it. A guest's own bill has the
-- guest's name and no customer.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$      raise exception 'invalid_group' using errcode = '22023';
    end if;$o$,
  $n$      raise exception 'invalid_group' using errcode = '22023';
    end if;
    a.customer_id := coalesce(public.group_booker(a.group_id), a.customer_id);   -- Release 7$n$);

-- ── 6. Records ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- A deleted customer's guests lose their names too.
create function public.forget_guests(p_customer uuid, p_name text, p_sales boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_sales then
    update sales s set customer_name = p_name from appointments a join booking_groups g on g.id = a.group_id
    where s.appointment_id = a.id and s.customer_id is null and g.customer_id = p_customer and g.guests is not null;
  end if;
  update appointments a set customer_name = p_name, notes = case when p_sales then null else a.notes end
  from booking_groups g where g.id = a.group_id and g.customer_id = p_customer and g.guests is not null and a.customer_id is null;
end;
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  perform public.forget_guests(c.id, 'Deleted customer', false);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_guests(c.id, v_new, true);$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
  $o$      -- Release 7: the waitlist, and the add-ons of their bookings.$o$,
  $n$      -- Release 7: the guests they booked for.
      'booked_guests', (select coalesce(jsonb_agg(jsonb_build_object('group_id', a.group_id, 'name', a.customer_name, 'scheduled_at', a.scheduled_at,
                                                                     'status', a.status) order by a.scheduled_at, a.customer_id is null, a.customer_name, a.id), '[]'::jsonb)
                        from appointments a join booking_groups g on g.id = a.group_id where g.customer_id = p_id and g.guests is not null),
      -- Release 7: the waitlist, and the add-ons of their bookings.$n$);
select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'free_time' end
$o$, $n$then 'free_time' end,
    case when exists (select 1 from booking_groups where business_id = p_business and guests is not null) then 'group_bookings' end
$n$);

revoke execute on function public.guest_wants(uuid, text, jsonb, boolean, int), public.guest_rooms(uuid, timestamptz, jsonb, uuid),
  public.guest_times(uuid, date, jsonb, uuid, boolean), public.booked_guests(uuid), public.guests_json(uuid), public.guest_token(text, uuid),
  public.group_booker(uuid), public.group_label(uuid), public.no_show_customer(public.appointments), public.forget_guests(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid),
  public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) from public, anon;
grant execute on function public.guest_booking_times(jsonb), public.save_guest_group(jsonb), public.guest_group(uuid) to authenticated;
grant execute on function public.public_guest_times(jsonb), public.public_book_guests(jsonb), public.public_guest_move_times(text, uuid, date),
  public.public_guest_move(text, uuid, timestamptz) to anon, authenticated;
$hist$]);
insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000238', 'repeat_bookings', array[$hist$-- Release 7 A-2, part 3 of 3: Repeat Bookings (the owner's plan, 27 Dec 2026). Every plan. The team only.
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
$hist$]);
do $chk$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('booking_series') and b.h='0:' and a.h is null) and a.tbl is distinct from 'advanced_features';
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  if (select count(*) from advanced_features) <> (select split_part(h,':',1)::int + 2 from _a where tbl='advanced_features') then raise exception 'NOTHING SAVED, plan features'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('booking_series','booking_groups');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('booking_groups_feature','services_free_time_fits');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if exists (select 1 from public.services t where (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(array['free_after_min','free_min','free_online'])) is distinct from '{"free_min": null, "free_online": true, "free_after_min": null}'::jsonb) then raise exception 'NOTHING SAVED, a new column of services is not as planned'; end if; if exists (select 1 from public.appointments t where (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(array['free_from_min','free_min','series_id'])) is distinct from '{"free_min": null, "series_id": null, "free_from_min": null}'::jsonb) then raise exception 'NOTHING SAVED, a new column of appointments is not as planned'; end if; if exists (select 1 from public.booking_groups t where (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(array['guests'])) is distinct from '{"guests": null}'::jsonb) then raise exception 'NOTHING SAVED, a new column of booking_groups is not as planned'; end if; if exists (select 1 from public.booking_rules t where (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(array['groups_on'])) is distinct from '{"groups_on": false}'::jsonb) then raise exception 'NOTHING SAVED, a new column of booking_rules is not as planned'; end if;
  if (select count(*) from pg_temp.pic()) <> (select count(*)+1 from _a) or (select count(*) from pg_temp.fns()) <> (select count(*)+29 from _f) or (select count(*) from cron.job) <> (select cj from _n)
     or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 3 from _n) or (select count(*) from pg_policies) <> (select po + 1 from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('admin_person_erase','admin_person_export','available_slots','book_rules_json','book_slots','booked_guests','booking_message','booking_times','busy_times','cancel_series','create_appointment','create_sale','delete_customer','export_files','forget_guests','free_online','free_time_fits','group_booker','group_has_no_show','group_label','group_times','guest_booking_times','guest_group','guest_rooms','guest_times','guest_token','guest_wants','guests_json','hours_bookings','mark_no_show','move_appointment','move_group','move_slots','no_show_customer','on_appointment_changed','on_booking_created','parts_clash','plan_features_used','public_book','public_book_guests','public_booking_move_slots','public_group','public_group_move','public_guest_move','public_guest_move_times','public_guest_times','purge_salon','repeat_dates','repeat_need','repeat_times','save_booking_rules','save_free_time','save_guest_group','save_repeat','shift_group','tomorrow_bookings','undo_no_show','visit_free','weeks_later','work_times');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
select (select s from _held) as held_seconds, (select count(*) from supabase_migrations.schema_migrations) as files;
rollback;
