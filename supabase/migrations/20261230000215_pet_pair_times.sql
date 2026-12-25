-- Release 6B-1, file 2 of 7: how long the bath and the groom take, and which times are free for one person or for two.
-- One function (pet_fit) finds the people for one or several pets. The same one lists the free times and saves the
-- booking, so what is offered is what is booked. Without a bath part on the service, the old functions answer as before.
-- Changes a few lines of functions that are already live. patch: (function, old text, new text, ...), each old text there
-- exactly once. swap: the same text in several places, counted. Anything else stops the migration.
create or replace function pg_temp.swap(p_fn text, p_old text, p_new text, p_count int) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_times <> p_count then
    raise exception 'swap: % has the text % times: %', p_fn, v_times, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end;
$patch$;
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

-- ── Prices and minutes, at the salon and at the pet's home ──────────────────────────────────────────────────────────
-- A size can have its own price and time at home (Home Service, file 5). Empty = the same size's price at the salon.
alter table public.service_size_prices
  add column home_price_minor bigint check (home_price_minor >= 0),
  add column home_duration_min int check (home_duration_min between 5 and 600);

drop function public.pet_price(uuid, text, text);
create function public.pet_price(p_service uuid, p_size text, p_coat text, p_home boolean default false)
returns table (price_minor bigint, minutes int)
language sql stable security definer set search_path = public as $$
  select coalesce(case when p_home then z.home_price_minor end, z.price_minor, case when p_home then s.home_price_minor end,
                  s.price_minor) + coalesce(c.extra_minor, 0),
         coalesce(case when p_home then z.home_duration_min end, z.duration_min, case when p_home then s.home_duration_min end,
                  s.duration_min, 0) + coalesce(c.extra_min, 0)
  from services s
  left join service_size_prices z on z.service_id = s.id and z.size = p_size
  left join service_coat_extras c on c.service_id = s.id and c.coat = p_coat
  where s.id = p_service
$$;
revoke all on function public.pet_price(uuid, text, text, boolean) from public, anon, authenticated;

-- One pet's whole time, cleaning included, and the bath's part of it: the share of the pet's own time, to the nearest 5
-- minutes, at least 5 for the bath and 5 for the groom (90 minutes at 40% = 35 + 55). Cleaning comes after the groomer.
-- No bath part when no service has one, or in a van, where one person does the whole pet.
create function public.pet_parts(p_business uuid, p_services uuid[], p_size text, p_coat text, p_home boolean default false)
returns table (minutes int, bath_min int)
language sql stable security definer set search_path = public as $$
  select w.total, case when not p_home and w.bath > 0 and w.work >= 10
                       then greatest(5, least((round(w.bath / 5) * 5)::int, w.work - 5)) end
  from (select greatest(sum(x.minutes + s.buffer_min)::int, 5) as total, sum(x.minutes)::int as work,
               coalesce(sum(x.minutes * s.bath_time_bps), 0) / 10000.0 as bath
        from services s cross join lateral public.pet_price(s.id, p_size, p_coat, p_home) x
        where s.id = any (p_services) and s.business_id = p_business and s.status = 'active' and s.for_pets
          and s.place in ('both', case when p_home then 'home' else 'salon' end)
        having count(*) = cardinality(p_services) and cardinality(p_services) between 1 and 20) w
$$;
revoke all on function public.pet_parts(uuid, uuid[], text, text, boolean) from public, anon, authenticated;

drop function public.pet_length(uuid, uuid[], text, text);
create function public.pet_length(p_business uuid, p_services uuid[], p_size text, p_coat text, p_home boolean default false)
returns int language sql stable security definer set search_path = public as $$
  select minutes from public.pet_parts(p_business, p_services, p_size, p_coat, p_home)
$$;
revoke all on function public.pet_length(uuid, uuid[], text, text, boolean) from public, anon, authenticated;

-- The bath's part of a booking that is already made, from its services and size.
create function public.booked_bath_min(a public.appointments) returns int
language sql stable security definer set search_path = public as $$
  select least(q.bath_min, a.duration_min - 5)
  from public.pet_parts(a.business_id, array(select x.service_id from appointment_services x
                                             where x.appointment_id = a.id and x.service_id is not null),
                        a.pet_size, a.pet_coat, public.is_home_visit(a.id)) q
  where a.duration_min >= 10
$$;
revoke all on function public.booked_bath_min(public.appointments) from public, anon, authenticated;

-- ── Every function that decides who is free now reads the blocks ────────────────────────────────────────────────────
select pg_temp.patch('public.book_slots(uuid,date,integer,uuid,uuid,boolean,integer,integer,integer,uuid)',
$o$        select count(*) into v_busy from appointments a left join home_visits h on h.appointment_id = a.id$o$,
$n$        select count(distinct a.who) into v_busy from appointment_blocks a$n$,
$o$          and (p_except is null or a.id <> p_except)$o$,
$n$          and (p_except is null or a.appointment_id <> p_except)$n$,
$o$          and public.visits_clash(a.scheduled_at, a.duration_min, coalesce(h.travel_before_min, 0),
                                  coalesce(h.travel_after_min, 0), starts_at, v_len, p_before, p_after);$o$,
$n$          and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                  book_slots.starts_at, v_len, p_before, p_after);$n$);
select pg_temp.patch('public.busy_times(uuid,date)',
$o$    select a.id, a.employee_id, a.scheduled_at, a.duration_min, a.status, coalesce(h.travel_before_min, 0),
           coalesce(h.travel_after_min, 0)
    from appointments a left join home_visits h on h.appointment_id = a.id$o$,
$n$    select a.appointment_id, a.employee_id, a.starts_at, a.minutes, a.status, a.travel_before, a.travel_after
    from appointment_blocks a$n$,
$o$    order by a.scheduled_at;$o$, $n$    order by a.starts_at;$n$);
select pg_temp.patch('public.import_clash(uuid,uuid,timestamptz,integer)',
$o$    if exists (select 1 from appointments a$o$, $n$    if exists (select 1 from appointment_blocks a$n$,
$o$public.visits_clash(a.scheduled_at, a.duration_min, public.travel_before(a.id), public.travel_after(a.id),$o$,
$n$public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,$n$);
select pg_temp.patch('public.leave_bookings(uuid)',
$o$    select a.id, a.scheduled_at, a.duration_min, a.customer_name, a.status::text
    from appointments a
    cross join lateral (select extract(epoch from (a.scheduled_at at time zone tz)$o$,
$n$    select k.id, a.starts_at, a.minutes, k.customer_name, a.status::text
    from appointment_blocks a join appointments k on k.id = a.appointment_id
    cross join lateral (select extract(epoch from (a.starts_at at time zone tz)$n$,
$o$           or (l.half = 'afternoon' and x.at_min + a.duration_min$o$,
$n$           or (l.half = 'afternoon' and x.at_min + a.minutes$n$,
$o$    order by a.scheduled_at;$o$, $n$    order by a.starts_at;$n$);
-- The salon's hours, its breaks and each person's own changed hours: the bather for the bath, the groomer for the rest.
create function public.booking_hours_problem(a public.appointments) returns text
language sql stable security definer set search_path = public as $$
  select case when a.bath_min is null then public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at, a.duration_min)
    else coalesce(public.hours_problem(a.branch_id, a.bather_id, a.scheduled_at, a.bath_min),
                  public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at + make_interval(mins => a.bath_min),
                                       a.duration_min - a.bath_min)) end
$$;
revoke all on function public.booking_hours_problem(public.appointments) from public, anon, authenticated;
select pg_temp.patch('public.hours_bookings(uuid)',
$o$select public.hours_problem(p_branch, a.employee_id, a.scheduled_at, a.duration_min) as why$o$,
$n$select public.booking_hours_problem(a) as why$n$);
select pg_temp.patch('public.salon_changed_hours(public.appointments)',
$o$public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at, a.duration_min)$o$, $n$public.booking_hours_problem(a)$n$);
select pg_temp.patch('public.booking_message(uuid)',
$o$public.hours_problem(a.branch_id, a.employee_id, a.scheduled_at, a.duration_min)$o$, $n$public.booking_hours_problem(a)$n$);
select pg_temp.patch('public.pet_size_preview(uuid,text,text)',
$o$  v_price bigint;$o$, $n$  v_price bigint;
  v_bath int;$n$,
$o$  cross join lateral public.pet_price(s.id, p_size, p_coat) q where x.appointment_id = a.id;$o$,
$n$  cross join lateral public.pet_price(s.id, p_size, p_coat, public.is_home_visit(a.id)) q where x.appointment_id = a.id;
  if a.bath_min is not null then
    a.pet_size := p_size;
    a.pet_coat := p_coat;
    a.duration_min := coalesce(v_minutes, a.duration_min);
    v_bath := public.booked_bath_min(a);
    select * into a from appointments where id = p_id;
  end if;$n$,
$o$    'late', a.employee_id is not null and exists (
      select 1 from appointments n where n.employee_id = a.employee_id and n.id <> a.id and n.status in ('booked', 'waiting', 'in_progress')
        and n.scheduled_at >= a.scheduled_at + make_interval(mins => a.duration_min)
        and n.scheduled_at < a.scheduled_at + make_interval(mins => coalesce(v_minutes, a.duration_min))));$o$,
$n$    'late', exists (
      select 1 from (values (a.employee_id, a.duration_min, coalesce(v_minutes, a.duration_min)),
                            (a.bather_id, a.bath_min, coalesce(v_bath, a.bath_min))) w (who, was, will)
      join appointment_blocks n on n.employee_id = w.who
      where n.appointment_id <> a.id and n.status in ('booked', 'waiting', 'in_progress')
        and n.starts_at >= a.scheduled_at + make_interval(mins => w.was)
        and n.starts_at < a.scheduled_at + make_interval(mins => w.will)));$n$);

-- ── Finding a bather and a groomer ──────────────────────────────────────────────────────────────────────────────────
-- One day of a branch: each person who takes clients, with the minutes they are free (their shift, or the opening hours
-- without one, less breaks, leave and what they are booked for), and the bookings nobody has yet.
-- p_skip: bookings that don't count (the ones being moved). p_day_off: people named on purpose, although off that day.
create function public.pet_day(p_branch uuid, p_date date, p_skip uuid[] default '{}', p_day_off uuid[] default '{}',
  out ids uuid[], out bathers boolean[], out free int4multirange[], out load int[], out day_hours int4multirange, out waiting int4range[])
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := public.branch_tz_on(p_branch, p_date);
  v_hours int4multirange := public.open_hours(p_branch, p_date);
begin
  day_hours := v_hours - public.breaks_on(p_branch, p_date);
  with k as (
    select x.employee_id, x.minutes, x.business_date,
           int4range(floor(extract(epoch from (x.starts_at at time zone tz) - p_date::timestamp) / 60)::int - x.travel_before,
                     ceil(extract(epoch from (x.starts_at at time zone tz) - p_date::timestamp) / 60)::int + x.minutes + x.travel_after) as r
    from appointment_blocks x
    where x.branch_id = p_branch and x.status in ('booked', 'waiting', 'in_progress')
      and x.starts_at > (p_date - 2)::timestamp at time zone tz and x.starts_at < (p_date + 3)::timestamp at time zone tz
      and x.appointment_id <> all (coalesce(p_skip, '{}'))
  ), people as (
    select e.id, e.full_name, e.role_title = 'bather' as bather,
           (case when e.id = any (coalesce(p_day_off, '{}')) then v_hours else public.works_on(e.id, p_date) * v_hours end)
             - public.breaks_on(p_branch, p_date, e.id)
             - case public.leave_on(e.id, p_date) when 'day' then '{(,)}'::int4multirange
                 when 'morning' then int4multirange(int4range(null, public.leave_split(e.id, p_date)))
                 when 'afternoon' then int4multirange(int4range(public.leave_split(e.id, p_date), null))
                 else '{}'::int4multirange end
             - coalesce((select range_agg(k.r) from k where k.employee_id = e.id), '{}'::int4multirange) as free,
           coalesce((select sum(k.minutes) from k where k.employee_id = e.id and k.business_date = p_date), 0)::int as load
    from employees e where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
  )
  select array_agg(p.id order by p.full_name, p.id), array_agg(p.bather order by p.full_name, p.id),
         array_agg(p.free order by p.full_name, p.id), array_agg(p.load order by p.full_name, p.id),
         (select array_agg(k.r) from k where k.employee_id is null)
    into ids, bathers, free, load, waiting
  from people p;
end;
$$;
revoke all on function public.pet_day(uuid, date, uuid[], uuid[]) from public, anon, authenticated;

-- The people for these pets when the first one starts at p_min (minutes of the day), or null when it can't be done.
-- p_pets: [{off, len, bath, groomer, bather, groomer_any, bather_any}], off = minutes after the first. A named person
-- stays (…_any: only if free, else another). First a bather and a groomer for each; if no pair is free, one groomer does
-- it all as today, left to "anyone" unless named. Whoever has the least booked that day comes first; a Bather baths first
-- and is never picked to groom. Bookings nobody has yet keep someone free for them.
create function public.pet_fit(p_ids uuid[], p_bathers boolean[], p_free int4multirange[], p_load int[], p_open int4multirange,
  p_waiting int4range[], p_min int, p_pets jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  n int := jsonb_array_length(p_pets);
  v_off int[]; v_len int[]; v_bath int[]; v_groomer int[]; v_bather int[]; v_gany boolean[]; v_bany boolean[];
  v_free int4multirange[]; v_out jsonb[]; v_order int[]; v_mine int4multirange;
  v_grooms int[]; v_baths int[];
  v_all int4range; v_first int4range; v_rest int4range;
  v_relax boolean; v_soft boolean; v_done boolean; v_auto boolean;
  v_g int; v_b int; g int; b int; i int; w int4range;
  v_before int; v_after int; v_need int;
begin
  if p_ids is null or n = 0 then
    return null;
  end if;
  select array_agg((x ->> 'off')::int order by o), array_agg((x ->> 'len')::int order by o), array_agg((x ->> 'bath')::int order by o),
         array_agg(array_position(p_ids, nullif(x ->> 'groomer', '')::uuid) order by o),
         array_agg(array_position(p_ids, nullif(x ->> 'bather', '')::uuid) order by o),
         array_agg(coalesce((x ->> 'groomer_any')::boolean, false) order by o),
         array_agg(coalesce((x ->> 'bather_any')::boolean, false) order by o)
    into v_off, v_len, v_bath, v_groomer, v_bather, v_gany, v_bany
  from jsonb_array_elements(p_pets) with ordinality t (x, o);
  for i in 1 .. n loop
    if not int4range(p_min + v_off[i], p_min + v_off[i] + v_len[i]) <@ p_open
       -- Someone named who doesn't work here (any more): only another may take over, if that is allowed.
       or (v_groomer[i] is null and nullif(p_pets -> (i - 1) ->> 'groomer', '') is not null and not v_gany[i])
       or (v_bather[i] is null and nullif(p_pets -> (i - 1) ->> 'bather', '') is not null and not v_bany[i]) then
      return null;
    end if;
  end loop;
  v_grooms := array(select s from generate_subscripts(p_ids, 1) s order by p_bathers[s], p_load[s], s);
  v_baths := array(select s from generate_subscripts(p_ids, 1) s order by not p_bathers[s], p_load[s], s);
  v_soft := true = any (v_gany) or true = any (v_bany);
  -- 1, 2: a pair for every pet, with the people named or already on it (longest pet first, then as given). 3, 4: the same
  -- with others where that is allowed. 5, 6: a pair where there is one, else one person. 7: one person each.
  for v_pass in 1 .. 7 loop
    v_relax := v_pass in (3, 4, 6, 7);
    continue when (v_pass in (3, 4, 6) and not v_soft) or (v_pass in (2, 4) and n = 1);
    v_order := array(select s from generate_series(1, n) s
                     order by v_groomer[s] is null and v_bather[s] is null, case when v_pass in (2, 4) then 0 else - v_len[s] end, s);
    v_free := p_free;
    v_out := array_fill(null::jsonb, array[n]);
    v_auto := false;
    v_mine := '{}';
    v_done := true;
    foreach i in array v_order loop
      v_g := case when not (v_relax and v_gany[i]) then v_groomer[i] end;
      v_b := case when not (v_relax and v_bany[i]) then v_bather[i] end;
      v_all := int4range(p_min + v_off[i], p_min + v_off[i] + v_len[i]);
      v_mine := v_mine + int4multirange(v_all);
      if v_bath[i] is not null and v_pass < 7 then
        v_first := int4range(p_min + v_off[i], p_min + v_off[i] + v_bath[i]);
        v_rest := int4range(p_min + v_off[i] + v_bath[i], p_min + v_off[i] + v_len[i]);
        <<pair>>
        foreach g in array v_grooms loop
          continue when (v_g is not null and g <> v_g) or not v_rest <@ v_free[g]
                     or (v_g is null and p_bathers[g] and false = any (p_bathers));
          foreach b in array v_baths loop
            continue when b = g or (v_b is not null and b <> v_b) or not v_first <@ v_free[b];
            v_free[g] := v_free[g] - int4multirange(v_rest);
            v_free[b] := v_free[b] - int4multirange(v_first);
            v_auto := v_auto or v_g is null or v_b is null;
            v_out[i] := jsonb_build_object('employee_id', p_ids[g], 'bather_id', p_ids[b], 'bath_min', v_bath[i], 'one_person', false,
              'groomer_any', v_g is null or v_gany[i], 'bather_any', v_b is null or v_bany[i]);
            exit pair;
          end loop;
        end loop;
      end if;
      -- One person for the whole pet: not when every pet should have two, nor when the bather was named on purpose.
      if v_out[i] is null and (v_bath[i] is null or (v_pass >= 5 and (v_bather[i] is null or v_bany[i]))) then
        foreach g in array v_grooms loop
          continue when (v_g is not null and g <> v_g) or not v_all <@ v_free[g];
          v_free[g] := v_free[g] - int4multirange(v_all);
          v_auto := v_auto or v_g is null;
          v_out[i] := jsonb_build_object('employee_id', case when v_g is not null then p_ids[g] end, 'bather_id', null,
            'bath_min', null, 'one_person', true, 'groomer_any', v_g is not null and v_gany[i], 'bather_any', false);
          exit;
        end loop;
      end if;
      if v_out[i] is null then
        v_done := false;
        exit;
      end if;
    end loop;
    -- A booking nobody has yet still needs someone at its time.
    if v_done and v_auto then
      foreach w in array coalesce(p_waiting, '{}') loop
        continue when not v_mine && w;
        select count(*) filter (where w <@ p.was), count(*) filter (where w <@ p.now) into v_before, v_after
        from unnest(p_free, v_free) p (was, now);
        select count(*) into v_need from unnest(p_waiting) o where o && w;
        if v_after < v_need and v_after < v_before then
          v_done := false;
          exit;
        end if;
      end loop;
    end if;
    if v_done then
      return to_jsonb(v_out);
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.pet_fit(uuid[], boolean[], int4multirange[], int[], int4multirange, int4range[], int, jsonb)
  from public, anon, authenticated;

-- The free times of a day, every half hour as everywhere, with the people each one would get.
create function public.pet_times(p_branch uuid, p_date date, p_pets jsonb, p_skip uuid[] default '{}', p_day_off uuid[] default '{}')
returns table (slot text, starts_at timestamptz, people jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := public.branch_tz_on(p_branch, p_date);
  d record;
  v_min int;
begin
  select * into d from public.pet_day(p_branch, p_date, p_skip, p_day_off);
  if d.ids is null or isempty(d.day_hours) then
    return;
  end if;
  v_min := ((lower(d.day_hours) + 29) / 30) * 30;
  while v_min < upper(d.day_hours) loop
    starts_at := (p_date::timestamp + make_interval(mins => v_min)) at time zone tz;
    if starts_at > now() and (starts_at at time zone tz) = p_date::timestamp + make_interval(mins => v_min) then
      people := public.pet_fit(d.ids, d.bathers, d.free, d.load, d.day_hours, d.waiting, v_min, p_pets);
      if people is not null then
        slot := to_char(p_date::timestamp + make_interval(mins => v_min), 'HH24:MI');
        return next;
      end if;
    end if;
    v_min := v_min + 30;
  end loop;
end;
$$;
-- The same at one time, for saving: who gets each pet, or null.
create function public.pet_place(p_branch uuid, p_at timestamptz, p_pets jsonb, p_skip uuid[] default '{}', p_day_off uuid[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  d record;
begin
  select * into d from public.pet_day(p_branch, public.business_day(p_branch, p_at), p_skip, p_day_off);
  return public.pet_fit(d.ids, d.bathers, d.free, d.load, d.day_hours, d.waiting, public.day_minute(p_branch, p_at), p_pets);
end;
$$;
revoke all on function public.pet_times(uuid, date, jsonb, uuid[], uuid[]), public.pet_place(uuid, timestamptz, jsonb, uuid[], uuid[])
  from public, anon, authenticated;

-- What a request for pets needs, in the shape pet_fit reads. Null when a service can't be booked. p_known: the size and
-- coat saved on the pet count when none is given (the salon's own screens only, never the public page).
create function public.pet_wants(p_business uuid, p_pets jsonb, p_how text, p_at timestamptz default null, p_known boolean default false,
  p_home boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  t pets;
  q record;
  v_off int := 0;
  v_out jsonb := '[]';
  v_one boolean;
begin
  if jsonb_typeof(p_pets) is distinct from 'array' or jsonb_array_length(p_pets) not between 1 and 6 then
    return null;
  end if;
  for x in select * from jsonb_array_elements(p_pets) loop
    t := null;
    if p_known and nullif(x ->> 'pet_id', '') is not null then
      select * into t from pets where id = (x ->> 'pet_id')::uuid and business_id = p_business;
    end if;
    select * into q from public.pet_parts(p_business,
      array(select jsonb_array_elements_text(case when jsonb_typeof(x -> 'service_ids') = 'array' then x -> 'service_ids' else '[]' end)::uuid),
      coalesce(nullif(x ->> 'pet_size', ''), nullif(x ->> 'size', ''), t.size),
      coalesce(nullif(x ->> 'pet_coat', ''), nullif(x ->> 'coat', ''), t.coat), p_home);
    if q.minutes is null then
      return null;
    end if;
    -- The same person for both parts is one person doing it all.
    v_one := coalesce((x ->> 'one_person')::boolean, false) or nullif(x ->> 'bather_id', '') = nullif(x ->> 'employee_id', '');
    if nullif(x ->> 'bather_id', '') is not null and not coalesce(v_one, false) and q.bath_min is null then
      raise exception 'no_bath_part' using errcode = '22023';
    end if;
    if p_at is not null and nullif(x ->> 'scheduled_at', '') is not null then
      v_off := (extract(epoch from (x ->> 'scheduled_at')::timestamptz - p_at) / 60)::int;
    end if;
    v_out := v_out || jsonb_build_object('off', v_off, 'len', q.minutes, 'bath', case when v_one is not true then q.bath_min end,
      'groomer', nullif(x ->> 'employee_id', ''), 'bather', case when v_one is not true then nullif(x ->> 'bather_id', '') end);
    if p_how <> 'together' then
      v_off := v_off + q.minutes;
    end if;
  end loop;
  return v_out;
end;
$$;
-- The same for bookings already made (being moved), in their order. Nobody yet stays nobody; people Saloqo picked may change.
create function public.booked_wants(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', a.id, 'off', (extract(epoch from a.scheduled_at - f.first_at) / 60)::int, 'len', a.duration_min,
           'bath', a.bath_min, 'groomer', a.employee_id, 'bather', a.bather_id, 'groomer_any', a.groomer_any, 'bather_any', a.bather_any)
           order by a.scheduled_at, a.id)
  from appointments a, (select min(scheduled_at) as first_at from appointments where id = any (p_ids)) f
  where a.id = any (p_ids)
$$;
-- Is there anything to share between two people? Otherwise the old functions answer, exactly as before.
create function public.pets_split(p_branch uuid, p_wants jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jsonb_array_elements(p_wants) x where x ->> 'bather' is not null)
      or (exists (select 1 from jsonb_array_elements(p_wants) x where x ->> 'bath' is not null)
          and (select count(*) from employees e where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)) >= 2)
$$;
revoke all on function public.pet_wants(uuid, jsonb, text, timestamptz, boolean, boolean), public.booked_wants(uuid[]),
  public.pets_split(uuid, jsonb) from public, anon, authenticated;
