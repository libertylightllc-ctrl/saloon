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
