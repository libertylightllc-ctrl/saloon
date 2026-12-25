-- Release 6B-1, file 3 of 7: booking, moving and working with a bather and a groomer.
-- A booking for two people always gets real people when it is saved; if no pair is free, one groomer does it all, as today.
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

-- ── Turning it on for a service, and prices at home by size ─────────────────────────────────────────────────────────
-- Bather And Groomer: the bath's part of the time and of the price. Both, or neither to turn it off.
select pg_temp.patch('public.save_service(jsonb)',
$o$  -- Earns Stamps: the same list the Loyalty page edits.$o$,
$n$  -- Bather And Groomer (Release 6B): the bath's part of the time and of the price, for pet services only.
  if p ? 'bath_time_bps' or p ? 'bath_price_bps' then
    if (nullif(p ->> 'bath_time_bps', '') is null) <> (nullif(p ->> 'bath_price_bps', '') is null)
       or coalesce(nullif(p ->> 'bath_time_bps', '')::int, 5000) not between 500 and 9500
       or coalesce(nullif(p ->> 'bath_price_bps', '')::int, 5000) not between 500 and 9500 then
      raise exception 'invalid_share' using errcode = '22023';
    end if;
    if nullif(p ->> 'bath_time_bps', '') is not null and not (select for_pets from services where id = v_id) then
      raise exception 'not_a_pet_service' using errcode = '22023';
    end if;
    update services set bath_time_bps = nullif(p ->> 'bath_time_bps', '')::int, bath_price_bps = nullif(p ->> 'bath_price_bps', '')::int
    where id = v_id;
  end if;
  -- Earns Stamps: the same list the Loyalty page edits.$n$,
-- A service that is no longer for pets has no bath part either.
$o$for_pets = coalesce((p ->> 'for_pets')::boolean, false),$o$,
$n$for_pets = coalesce((p ->> 'for_pets')::boolean, false),
      bath_time_bps = case when (p ->> 'for_pets')::boolean then bath_time_bps end,
      bath_price_bps = case when (p ->> 'for_pets')::boolean then bath_price_bps end,$n$);
select pg_temp.patch('public.pet_prices_json(uuid)',
$o$                'duration_min', z.duration_min) order by z.price_minor, z.size)$o$,
$n$                'duration_min', z.duration_min)
                || case when z.home_price_minor is null and z.home_duration_min is null then '{}'::jsonb
                        else jsonb_build_object('home_price_minor', z.home_price_minor, 'home_duration_min', z.home_duration_min) end
                order by z.price_minor, z.size)$n$);
select pg_temp.patch('public.save_size_prices(jsonb)',
$o$                or coalesce((x ->> 'duration_min')::int, 0) not between 5 and 600)$o$,
$n$                or coalesce((x ->> 'duration_min')::int, 0) not between 5 and 600
                or coalesce(nullif(x ->> 'home_price_minor', '')::bigint, 0) < 0
                or coalesce(nullif(x ->> 'home_duration_min', '')::int, 5) not between 5 and 600)$n$,
$o$  insert into service_size_prices (service_id, business_id, size, price_minor, duration_min)
  select sv.id, sv.business_id, x ->> 'size', (x ->> 'price_minor')::bigint, (x ->> 'duration_min')::int$o$,
$n$  insert into service_size_prices (service_id, business_id, size, price_minor, duration_min, home_price_minor, home_duration_min)
  select sv.id, sv.business_id, x ->> 'size', (x ->> 'price_minor')::bigint, (x ->> 'duration_min')::int,
         nullif(x ->> 'home_price_minor', '')::bigint, nullif(x ->> 'home_duration_min', '')::int$n$);

-- ── Free times ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- For the salon's own booking screen: the times all these pets fit, and who each one would get.
-- p: branch_id, date, how (together | after), pets [{pet_id, pet_size, pet_coat, service_ids, employee_id, bather_id,
-- one_person}], day_off (the people named work although it is their day off).
create function public.pet_booking_times(p jsonb) returns table (slot text, starts_at timestamptz, people jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'book');
  v_date date := nullif(p ->> 'date', '')::date;
  v_how text := coalesce(p ->> 'how', 'after');
  v_wants jsonb := public.pet_wants(m.business_id, p -> 'pets', v_how, null, true);
  v_named uuid[];
begin
  if v_date is null or v_how not in ('together', 'after') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if v_wants is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  v_named := array(select y::uuid from jsonb_array_elements(v_wants) x, unnest(array[x ->> 'groomer', x ->> 'bather']) y where y is not null);
  if m.role <> 'staff' and public.pets_split(v_branch, v_wants) then
    return query select t.slot, t.starts_at, t.people from public.pet_times(v_branch, v_date, v_wants, '{}',
      case when coalesce((p ->> 'day_off')::boolean, false) then v_named else '{}' end) t;
    return;
  end if;
  return query select g.slot, g.starts_at, null::jsonb
    from public.group_slots(v_branch, v_date, case when jsonb_array_length(v_wants) = 1 then 'after' else v_how end,
      array(select (x ->> 'len')::int from jsonb_array_elements(v_wants) with ordinality t (x, o) order by o),
      array(select (x ->> 'groomer')::uuid from jsonb_array_elements(v_wants) with ordinality t (x, o) order by o)) g;
end;
$$;
revoke all on function public.pet_booking_times(jsonb) from public, anon;
grant execute on function public.pet_booking_times(jsonb) to authenticated;

-- ── Saving a booking ────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_appointment(jsonb)',
$o$  v_let_in text := nullif(btrim(p ->> 'let_in_reason'), '');
  s record;$o$,
$n$  v_let_in text := nullif(btrim(p ->> 'let_in_reason'), '');
  -- Release 6B: the bather and their minutes at the start; employee_id is the groomer, for the rest.
  v_bather uuid := nullif(p ->> 'bather_id', '')::uuid;
  v_bath int;
  v_wants jsonb;
  v_fit jsonb;
  v_groomer_any boolean := coalesce((p ->> 'groomer_any')::boolean, false);
  v_bather_any boolean := coalesce((p ->> 'bather_any')::boolean, false);
  v_clash text;
  s record;$n$,
$o$  if v_kind = 'booking' then
    v_at := (p ->> 'scheduled_at')::timestamptz;$o$,
$n$  if v_bather = v_employee or not v_pets or v_home then
    v_bather := null;   -- one person does it all
  end if;
  if v_bather is not null then
    if m.role = 'staff' then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if not exists (select 1 from employees e where e.id = v_bather and e.branch_id = v_branch and e.active
                     and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  if v_pets and not v_home and m.role <> 'staff' and not coalesce((p ->> 'one_person')::boolean, false)
     -- The same person named for both is one person doing it all.
     and not coalesce(nullif(p ->> 'bather_id', '') = nullif(p ->> 'employee_id', ''), false) then
    v_wants := public.pet_wants(b.business_id, jsonb_build_array(jsonb_build_object('service_ids', to_jsonb(v_service_ids),
      'pet_size', v_size, 'pet_coat', v_coat, 'employee_id', v_employee, 'bather_id', v_bather)), 'after');
    if v_kind = 'walk_in' then
      -- A walk-in is shared only when the bather is named now, or later at Start Bath.
      v_bath := case when v_bather is not null then (v_wants #>> '{0,bath}')::int end;
      if v_bather is not null and public.on_leave(v_bather, public.business_day(v_branch, now()), public.day_minute(v_branch, now()),
                                                  public.day_minute(v_branch, now()) + v_bath) then
        raise exception 'on_leave' using errcode = '22023';
      end if;
    elsif v_wants is not null and nullif(p ->> 'scheduled_at', '') is not null and public.pets_split(v_branch, v_wants) then
      -- One booking at a time per branch, so two people cannot take the last free time together.
      perform 1 from branches where id = v_branch for update;
      v_at := (p ->> 'scheduled_at')::timestamptz;
      if v_bather is not null and v_employee is not null then
        v_bath := (v_wants #>> '{0,bath}')::int;
        v_clash := coalesce(public.import_clash(v_branch, v_bather, v_at, v_bath),
                            public.import_clash(v_branch, v_employee, v_at + make_interval(mins => v_bath), v_duration - v_bath));
        if v_clash is not null then
          raise exception '%', v_clash using errcode = case when v_clash = 'slot_taken' then '23P01' else '22023' end;
        end if;
      else
        v_fit := public.pet_place(v_branch, v_at, v_wants, '{}', array_remove(array[v_employee, v_bather], null)) -> 0;
        if v_fit ->> 'bather_id' is not null then
          v_employee := (v_fit ->> 'employee_id')::uuid;
          v_bather := (v_fit ->> 'bather_id')::uuid;
          v_bath := (v_fit ->> 'bath_min')::int;
          v_groomer_any := (v_fit ->> 'groomer_any')::boolean;
          v_bather_any := (v_fit ->> 'bather_any')::boolean;
        elsif v_bather is not null then
          raise exception 'slot_taken' using errcode = '23P01';
        end if;
      end if;
    end if;
  end if;
  if v_bath is null then
    v_bather := null;
  end if;
  if v_kind = 'booking' then
    v_at := (p ->> 'scheduled_at')::timestamptz;$n$,
$o$      select 1 from appointments a
      where a.branch_id = v_branch and a.status in ('booked', 'waiting', 'in_progress')
        and ((v_employee is not null and a.employee_id = v_employee) or (v_room is not null and a.room_id = v_room))
        and public.visits_clash(a.scheduled_at, a.duration_min, public.travel_before(a.id), public.travel_after(a.id),
                                v_at, v_duration, v_travel, v_travel)$o$,
$n$      select 1 from appointment_blocks a
      where a.branch_id = v_branch and a.status in ('booked', 'waiting', 'in_progress')
        -- With a bather, each person was checked for their own part above.
        and ((v_employee is not null and v_bath is null and a.employee_id = v_employee) or (v_room is not null and a.room_id = v_room))
        and public.visits_clash(a.starts_at, a.minutes, a.travel_before, a.travel_after,
                                v_at, v_duration, v_travel, v_travel)$n$,
$o$    if public.on_leave(v_employee, public.business_day(v_branch, v_at), public.day_minute(v_branch, v_at) - v_travel,$o$,
$n$    if (v_bath is null or v_kind = 'walk_in')
       and public.on_leave(v_employee, public.business_day(v_branch, v_at), public.day_minute(v_branch, v_at) - v_travel,$n$,
$o$  if v_kind = 'booking' and public.hours_problem(v_branch, v_employee, v_at, v_duration) is not null then
    raise exception '%', case public.hours_problem(v_branch, v_employee, v_at, v_duration)$o$,
$n$  if v_kind = 'booking' and v_bath is null and public.hours_problem(v_branch, v_employee, v_at, v_duration) is not null then
    raise exception '%', case public.hours_problem(v_branch, v_employee, v_at, v_duration)$n$,
$o$                            group_id, pet_id, pet_size, pet_coat, let_in_by, let_in_reason)
  values (b.business_id, v_branch, v_customer.id, v_name,$o$,
$n$                            group_id, pet_id, pet_size, pet_coat, let_in_by, let_in_reason,
                            bather_id, bath_min, bather_any, groomer_any)
  values (b.business_id, v_branch, v_customer.id, v_name,$n$,
$o$          v_group, v_pet.id, v_size, v_coat, case when v_let_in is not null then m.id end, v_let_in)$o$,
$n$          v_group, v_pet.id, v_size, v_coat, case when v_let_in is not null then m.id end, v_let_in,
          v_bather, v_bath, v_bath is not null and v_bather_any, v_bath is not null and v_groomer_any)$n$);

-- Several pets: the people for all of them are found together, then each booking is saved with its own.
select pg_temp.patch('public.save_group_booking(jsonb)',
$o$  i int := 0;
begin$o$, $n$  i int := 0;
  v_wants jsonb;
  v_fits jsonb;
  v_first timestamptz;
begin$n$,
$o$  for x in select * from jsonb_array_elements(v_pets) loop
    i := i + 1;$o$,
$n$  if v_kind = 'booking' and m.role <> 'staff' and jsonb_array_length(v_pets) > 1 then
    v_first := coalesce((select min((y ->> 'scheduled_at')::timestamptz) from jsonb_array_elements(v_pets) y
                         where nullif(y ->> 'scheduled_at', '') is not null), v_at);
    if v_next is not null then
      v_first := least(v_first, v_at);
    end if;
    v_wants := public.pet_wants(b.business_id, v_pets, v_how, v_first, true);
    if v_wants is not null and v_first is not null and public.pets_split(v_branch, v_wants) then
      v_fits := public.pet_place(v_branch, v_first, v_wants, '{}',
        array(select z::uuid from jsonb_array_elements(v_wants) y, unnest(array[y ->> 'groomer', y ->> 'bather']) z where z is not null));
      -- No way for all of them at once: one person each, as today. A bather named on purpose is kept, and checked one by one.
      select jsonb_agg(y || case when v_fits is not null then v_fits -> (o - 1)::int
                                 when nullif(y ->> 'bather_id', '') is null then '{"one_person": true}'::jsonb else '{}'::jsonb end order by o)
        into v_pets from jsonb_array_elements(v_pets) with ordinality t (y, o);
    end if;
  end if;
  for x in select * from jsonb_array_elements(v_pets) loop
    i := i + 1;$n$,
$o$      'let_in_reason', p ->> 'let_in_reason',$o$,
$n$      'let_in_reason', p ->> 'let_in_reason', 'bather_id', x ->> 'bather_id', 'one_person', x -> 'one_person',
      'groomer_any', x -> 'groomer_any', 'bather_any', x -> 'bather_any',$n$);

-- Online: one time and one price. Only times when both people are free, else one groomer does it all.
select pg_temp.patch('public.public_pet_slots(jsonb)',
$o$  v_rostered boolean;
begin$o$, $n$  v_rostered boolean;
  v_wants jsonb;
begin$n$,
$o$  return query
    select s.slot, s.starts_at$o$,
$n$  v_wants := public.public_wants(b.business_id, p);
  if public.pets_split(b.id, v_wants) then
    return query
      select s.slot, s.starts_at from public.pet_times(b.id, v_date, v_wants) s
      where s.starts_at >= now() + interval '30 minutes'
        and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
      order by s.starts_at;
    return;
  end if;
  return query
    select s.slot, s.starts_at$n$);
-- The visitor's request, with the groomer they picked for every pet. They never pick a bather.
create function public.public_wants(p_business uuid, p jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.pet_wants(p_business, (select jsonb_agg((x - 'bather_id' - 'one_person' - 'scheduled_at' - 'pet_size' - 'pet_coat')
                                                        || jsonb_build_object('employee_id', nullif(p ->> 'employee_id', '')) order by o)
                                       from jsonb_array_elements(p -> 'pets') with ordinality t (x, o)), coalesce(p ->> 'how', 'after'))
$$;
revoke all on function public.public_wants(uuid, jsonb) from public, anon, authenticated;
select pg_temp.patch('public.public_book_pets(jsonb)',
$o$  i int := 0;
begin$o$, $n$  i int := 0;
  v_wants jsonb;
  v_fits jsonb;
begin$n$,
$o$  v_start := v_at;
  for x in$o$,
$n$  -- The same search as the free times above, so the time shown is the time booked, with real people for bath and groom.
  v_wants := public.public_wants(b.business_id, p);
  if public.pets_split(b.id, v_wants) then
    v_fits := public.pet_place(b.id, v_at, v_wants);
    if v_fits is null then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
  end if;
  v_start := v_at;
  for x in$n$,
$o$                              duration_min, employee_id, notes, language, group_id, pet_id, pet_size, pet_coat)$o$,
$n$                              duration_min, employee_id, notes, language, group_id, pet_id, pet_size, pet_coat,
                              bather_id, bath_min, bather_any, groomer_any)$n$,
$o$            v_employee, case when i = 1 then v_notes end, v_language, g.id, t.id, v_size, v_coat)$o$,
$n$            coalesce((v_fits -> (i - 1) ->> 'employee_id')::uuid, v_employee), case when i = 1 then v_notes end, v_language, g.id, t.id,
            v_size, v_coat, (v_fits -> (i - 1) ->> 'bather_id')::uuid, (v_fits -> (i - 1) ->> 'bath_min')::int,
            coalesce((v_fits -> (i - 1) ->> 'bather_any')::boolean, false), coalesce((v_fits -> (i - 1) ->> 'groomer_any')::boolean, false))$n$,
$o$    select v_id, s.id, s.name, v_employee, q.minutes, q.price_minor$o$,
$n$    select v_id, s.id, s.name, coalesce((v_fits -> (i - 1) ->> 'employee_id')::uuid, v_employee), q.minutes, q.price_minor$n$);

-- ── Moving ──────────────────────────────────────────────────────────────────────────────────────────────────────────
-- A booking for two people is moved by the front desk or the owner: it is another person's time too.
select pg_temp.patch('public.booking_mover(public.appointments,uuid)',
$o$       or a.employee_id is distinct from v_me or p_employee is distinct from v_me then$o$,
$n$       or a.bather_id is not null or a.employee_id is distinct from v_me or p_employee is distinct from v_me then$n$);
-- What one booking needs when it moves. The groomer is the one asked for; the bather stays unless another is asked for.
-- Someone Saloqo had picked may be replaced by another who is free.
create function public.move_wants(a public.appointments, p_employee uuid, p_bather uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_bath int := coalesce(a.bath_min, case when p_bather is not null then public.booked_bath_min(a) end);
begin
  if p_bather is not null and v_bath is null then
    raise exception 'no_bath_part' using errcode = '22023';
  end if;
  if coalesce(p_bather, a.bather_id) = p_employee then
    return jsonb_build_array(jsonb_build_object('off', 0, 'len', a.duration_min, 'groomer', p_employee));   -- one person for it all
  end if;
  return jsonb_build_array(jsonb_build_object('off', 0, 'len', a.duration_min, 'bath', v_bath, 'groomer', p_employee,
    'bather', coalesce(p_bather, a.bather_id), 'groomer_any', p_employee is null or (p_employee = a.employee_id and a.groomer_any),
    'bather_any', a.bather_any and (p_bather is null or p_bather = a.bather_id)));
end;
$$;
revoke all on function public.move_wants(public.appointments, uuid, uuid) from public, anon, authenticated;

drop function public.move_slots(uuid, date, uuid);
create function public.move_slots(p_id uuid, p_date date, p_employee uuid default null, p_bather uuid default null)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
begin
  select * into a from appointments where id = p_id;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.booking_mover(a, p_employee);
  if a.bath_min is not null or p_bather is not null then
    return query select t.slot, t.starts_at, true from public.pet_times(a.branch_id, p_date, public.move_wants(a, p_employee, p_bather),
                                                                        array[a.id]) t;
    return;
  end if;
  return query select * from public.book_slots(a.branch_id, p_date, a.duration_min, p_employee, a.id, false,
                                              public.travel_before(a.id), public.travel_after(a.id));
end;
$$;
revoke all on function public.move_slots(uuid, date, uuid, uuid) from public, anon;
grant execute on function public.move_slots(uuid, date, uuid, uuid) to authenticated;

-- Saves the people found for a booking, and the services under the groomer.
create function public.set_pet_people(p_id uuid, p_fit jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  update appointments set employee_id = (p_fit ->> 'employee_id')::uuid, bather_id = (p_fit ->> 'bather_id')::uuid,
    bath_min = (p_fit ->> 'bath_min')::int, bather_any = coalesce((p_fit ->> 'bather_any')::boolean, false),
    groomer_any = coalesce((p_fit ->> 'groomer_any')::boolean, false), updated_at = now()
  where id = p_id;
  update appointment_services set employee_id = (p_fit ->> 'employee_id')::uuid where appointment_id = p_id;
end;
$$;
revoke all on function public.set_pet_people(uuid, jsonb) from public, anon, authenticated;

create function public.move_split(p_id uuid, p_at timestamptz, p_employee uuid, p_bather uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.booking_mover(a, p_employee);
  tz text := public.branch_tz(a.branch_id);
  v_fit jsonb;
  n appointments;
begin
  if a.status <> 'booked' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if p_at = a.scheduled_at and p_employee is not distinct from a.employee_id and coalesce(p_bather, a.bather_id) is not distinct from a.bather_id then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;
  perform 1 from branches where id = a.branch_id for update;
  if exists (select 1 from unnest(array[p_employee, p_bather]) x where x is not null
             and not exists (select 1 from employees e where e.id = x and e.branch_id = a.branch_id and e.active
                               and public.takes_clients(e.role_title))) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_fit := case when p_at > now() then public.pet_place(a.branch_id, p_at, public.move_wants(a, p_employee, p_bather), array[a.id]) -> 0 end;
  if v_fit is null then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  update appointments set scheduled_at = p_at, business_date = public.business_day(a.branch_id, p_at), updated_at = now(),
    employee_id = (v_fit ->> 'employee_id')::uuid, bather_id = (v_fit ->> 'bather_id')::uuid, bath_min = (v_fit ->> 'bath_min')::int,
    bather_any = (v_fit ->> 'bather_any')::boolean, groomer_any = (v_fit ->> 'groomer_any')::boolean
  where id = a.id returning * into n;
  update appointment_services set employee_id = n.employee_id where appointment_id = a.id;
  if a.group_id is not null then
    update booking_groups set how = 'custom' where id = a.group_id;
  end if;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Moved ' || coalesce(a.customer_name, 'guest')
    || ' from ' || to_char(a.scheduled_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI') || ' (' || public.booking_people(a) || ')'
    || ' to ' || to_char(p_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI') || ' (' || public.booking_people(n) || ')'
    || ' by ' || m.display_name);
end;
$$;
create function public.booking_people(a public.appointments) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select full_name from employees where id = a.bather_id) || ' + ', '')
      || coalesce((select full_name from employees where id = a.employee_id), 'Anyone')
$$;
revoke all on function public.move_split(uuid, timestamptz, uuid, uuid), public.booking_people(public.appointments)
  from public, anon, authenticated;

-- move_appointment as it is live, with one more thing it can be given (the bather). Only a shared booking takes the new way.
do $do$
declare
  v_def text := pg_get_functiondef('public.move_appointment(uuid,timestamptz,uuid,uuid)'::regprocedure);
  v_old text := 'p_room uuid DEFAULT NULL::uuid)';
  v_begin text := E'begin\n  if a.status <> ''booked'' then';
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old)
     or (length(v_def) - length(replace(v_def, v_begin, ''))) <> length(v_begin) then
    raise exception 'move_appointment is not the version expected';
  end if;
  drop function public.move_appointment(uuid, timestamptz, uuid, uuid);
  execute replace(replace(v_def, v_old, 'p_room uuid DEFAULT NULL::uuid, p_bather uuid DEFAULT NULL::uuid)'), v_begin,
    E'begin\n  if a.bath_min is not null or p_bather is not null then\n    perform public.move_split(p_id, p_at, p_employee, p_bather);\n    return;\n  end if;\n  if a.status <> ''booked'' then');
end $do$;
revoke all on function public.move_appointment(uuid, timestamptz, uuid, uuid, uuid) from public, anon;
grant execute on function public.move_appointment(uuid, timestamptz, uuid, uuid, uuid) to authenticated;

-- The pet parent moves it with their link: the same people if they are free, else others Saloqo may pick.
select pg_temp.patch('public.public_booking_move_slots(text,date)',
$o$  return query
    select s.slot, s.starts_at from public.book_slots($o$,
$n$  if a.bath_min is not null then
    return query
      select s.slot, s.starts_at from public.pet_times(b.id, p_date, public.move_wants(a, a.employee_id, null), array[a.id]) s
      where s.starts_at >= now() + interval '30 minutes' and s.starts_at <> a.scheduled_at
        and (v_rostered or public.hours_known(b.id, p_date) or s.slot between '09:00' and '23:30')
      order by s.starts_at;
    return;
  end if;
  return query
    select s.slot, s.starts_at from public.book_slots($n$);
select pg_temp.patch('public.public_booking_move(text,timestamptz)',
$o$  update appointments
  set scheduled_at = p_at, business_date = public.business_day(b.id, p_at), room_id = v_room, updated_at = now()
  where id = a.id;$o$,
$n$  if a.bath_min is not null then
    v_fit := public.pet_place(b.id, p_at, public.move_wants(a, a.employee_id, null), array[a.id]) -> 0;
    if v_fit is null then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
    -- In one step with the time, so each person is told once.
    update appointments
    set scheduled_at = p_at, business_date = public.business_day(b.id, p_at), updated_at = now(),
      employee_id = (v_fit ->> 'employee_id')::uuid, bather_id = (v_fit ->> 'bather_id')::uuid, bath_min = (v_fit ->> 'bath_min')::int,
      bather_any = (v_fit ->> 'bather_any')::boolean, groomer_any = (v_fit ->> 'groomer_any')::boolean
    where id = a.id;
    update appointment_services set employee_id = (v_fit ->> 'employee_id')::uuid where appointment_id = a.id;
  else
    update appointments
    set scheduled_at = p_at, business_date = public.business_day(b.id, p_at), room_id = v_room, updated_at = now()
    where id = a.id;
  end if;$n$,
$o$  v_room uuid;
begin$o$, $n$  v_room uuid;
  v_fit jsonb;
begin$n$);
-- All pets of a visit together.
select pg_temp.patch('public.group_times(uuid,date)',
$o$  if g.how = 'after' then$o$,
$n$  if exists (select 1 from appointments a where a.group_id = g.id and a.status = 'booked' and a.bath_min is not null) then
    return query select t.slot, t.starts_at from public.pet_times(g.branch_id, p_date,
      public.booked_wants(array(select a.id from appointments a where a.group_id = g.id and a.status = 'booked')),
      array(select a.id from appointments a where a.group_id = g.id)) t;
    return;
  end if;
  if g.how = 'after' then$n$);
select pg_temp.patch('public.shift_group(uuid,timestamptz)',
$o$  v_first timestamptz;
begin$o$, $n$  v_first timestamptz;
  v_wants jsonb;
  v_fits jsonb;
begin$n$,
$o$  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$o$,
$n$  if exists (select 1 from appointments where group_id = g.id and status = 'booked' and bath_min is not null) then
    v_wants := public.booked_wants(array(select id from appointments where group_id = g.id and status = 'booked'));
    v_fits := public.pet_place(g.branch_id, p_at, v_wants, array(select id from appointments where group_id = g.id));
    if v_fits is null then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
    update appointments a set scheduled_at = a.scheduled_at + (p_at - v_first),
      business_date = public.business_day(a.branch_id, a.scheduled_at + (p_at - v_first)), updated_at = now(),
      employee_id = (f.fit ->> 'employee_id')::uuid, bather_id = (f.fit ->> 'bather_id')::uuid, bath_min = (f.fit ->> 'bath_min')::int,
      bather_any = (f.fit ->> 'bather_any')::boolean, groomer_any = (f.fit ->> 'groomer_any')::boolean
    from (select (x ->> 'id')::uuid as id, v_fits -> (o - 1)::int as fit from jsonb_array_elements(v_wants) with ordinality t (x, o)) f
    where a.id = f.id;
    update appointment_services l set employee_id = a.employee_id from appointments a
    where a.id = l.appointment_id and a.group_id = g.id and a.status = 'booked';
    return v_first;
  end if;
  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';$n$);

-- ── The day's work ──────────────────────────────────────────────────────────────────────────────────────────────────
-- Both people work with the booking as the groomer did alone.
select pg_temp.patch('public.check_in(uuid)',
$o$     and a.employee_id is distinct from (select id from employees where member_id = m.id and active) then$o$,
$n$     and not exists (select 1 from employees e where e.member_id = m.id and e.active and e.id in (a.employee_id, a.bather_id)) then$n$);
select pg_temp.patch('public.pet_ready(uuid,boolean)',
$o$a.employee_id is not null and a.employee_id not in (select id from employees where member_id = m.id) then$o$,
$n$a.employee_id is not null
     and not exists (select 1 from employees e where e.member_id = m.id and e.id in (a.employee_id, a.bather_id)) then$n$);
select pg_temp.patch('public.pet_picked_up(uuid,boolean)',
$o$a.employee_id is not null and a.employee_id not in (select id from employees where member_id = m.id) then$o$,
$n$a.employee_id is not null
     and not exists (select 1 from employees e where e.member_id = m.id and e.id in (a.employee_id, a.bather_id)) then$n$);
select pg_temp.patch('public.pet_group_step(uuid,text)',
$o$                or o.employee_id in (select e.id from employees e where e.member_id = m.id)))$o$,
$n$                or exists (select 1 from employees e where e.member_id = m.id and e.id in (o.employee_id, o.bather_id))))$n$);
-- The real size at check-in changes the bath's minutes with the rest.
select pg_temp.patch('public.check_in_pets(jsonb)',
$o$ cross join lateral public.pet_price(x2.service_id, v_size, v_coat) pp$o$,
$n$ cross join lateral public.pet_price(x2.service_id, v_size, v_coat, public.is_home_visit(a.id)) pp$n$,
$o$                                 join services s on s.id = l.service_id where l.appointment_id = a.id), duration_min)
      where id = a.id;$o$,
$n$                                 join services s on s.id = l.service_id where l.appointment_id = a.id), duration_min),
        bath_min = null, bather_id = null
      where id = a.id;
      if a.bath_min is not null then
        update appointments y set bather_id = a.bather_id,
          bath_min = coalesce(public.booked_bath_min(y), least(a.bath_min, y.duration_min - 5))
        where y.id = a.id and y.duration_min >= 10;
      end if;$n$);

-- Letting a pet in without a valid vaccination, as Start does.
create function public.let_pet_in(a public.appointments, m public.members, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_reason is null then
    return;
  end if;
  if m.role not in ('owner', 'manager') then
    raise exception 'manager_needed' using errcode = '42501';
  end if;
  if length(p_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if a.let_in_reason is null and (public.pet_vaccination_state(a.pet_id, public.branch_today(a.branch_id)) ->> 'stop')::boolean then
    update appointments set let_in_by = m.id, let_in_reason = p_reason where id = a.id;
    perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
      'Let a pet in without a valid vaccination: ' || p_reason);
  end if;
end;
$$;
revoke all on function public.let_pet_in(public.appointments, public.members, text) from public, anon, authenticated;

-- The visit has started: a manager or the owner can still give the groom to someone else, until it starts (owner's
-- change of 25 Dec). Whoever did the bath keeps it. As at Start Groom, being busy does not stop it: late_bath warns.
create function public.change_groomer(a public.appointments, m public.members, p_groomer uuid, p_bather uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bathed uuid := coalesce(a.bather_id, a.employee_id);
  v_bath int := coalesce(a.bath_min, public.booked_bath_min(a));
  n appointments;
begin
  if m.role not in ('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.pet_id is null or a.bath_started_at is null or a.groom_started_at is not null or a.ready_at is not null or public.is_home_visit(a.id)
     or p_bather is distinct from a.bather_id then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_groomer is null then
    raise exception 'staff_required' using errcode = '22023';
  end if;
  if not exists (select 1 from employees e where e.id = p_groomer and e.branch_id = a.branch_id and e.active and public.takes_clients(e.role_title)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_groomer = a.employee_id then
    return;
  end if;
  if p_groomer <> v_bathed and v_bath is null then
    raise exception 'no_bath_part' using errcode = '22023';
  end if;
  -- Back to whoever did the bath: one person did it all.
  perform public.set_pet_people(a.id, jsonb_build_object('employee_id', p_groomer,
    'bather_id', case when p_groomer <> v_bathed then v_bathed end, 'bath_min', case when p_groomer <> v_bathed then v_bath end));
  select * into n from appointments where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Changed who does ' || coalesce((select name from pets where id = a.pet_id), 'the pet') || ': ' || public.booking_people(a) || ' → '
    || public.booking_people(n));
  perform public.notify_member((select member_id from employees where id = p_groomer), a.branch_id, 'client_arrived', 'Client arrived',
    coalesce(a.customer_name, 'A guest') || ' is here', 'appointment', a.id,
    jsonb_build_object('customer', coalesce(a.customer_name, 'A guest'), 'at', a.scheduled_at, 'source', a.source),
    'groom:' || a.id || ':' || now(), public.branch_day_end(a.branch_id));
end;
$$;
revoke all on function public.change_groomer(public.appointments, public.members, uuid, uuid) from public, anon, authenticated;

-- Start Bath: who and when. p: id, employee_id (the bather; for a groomer's or bather's own phone: themselves),
-- let_in_reason. Also for a booking or walk-in that one person had: the bath goes to this bather, the rest stays.
create function public.start_pet_bath(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update((p ->> 'id')::uuid);
  m members := public.require_can(a.branch_id, 'addToQueue');
  v_mine uuid := (select id from employees where member_id = m.id and active);
  v_who uuid := coalesce(nullif(p ->> 'employee_id', '')::uuid, a.bather_id, case when m.role = 'staff' then v_mine end);
  v_bath int;
begin
  if a.pet_id is null or public.is_home_visit(a.id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if a.status not in ('booked', 'waiting') or a.bath_started_at is not null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_who is null then
    raise exception 'staff_required' using errcode = '22023';
  end if;
  if not exists (select 1 from employees e where e.id = v_who and e.branch_id = a.branch_id and e.active and public.takes_clients(e.role_title)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- A groomer or bather starts their own work: the bath planned for them, or one nobody has yet.
  if m.role = 'staff' and (v_who is distinct from v_mine or (a.bather_id is not null and a.bather_id <> v_mine)
                           or (a.bather_id is null and a.employee_id is not null and a.employee_id <> v_mine)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_bath := coalesce(a.bath_min, public.booked_bath_min(a));
  if v_bath is null then
    raise exception 'no_bath_part' using errcode = '22023';
  end if;
  perform public.let_pet_in(a, m, nullif(btrim(p ->> 'let_in_reason'), ''));
  -- The groomer does the bath as well: one person for it all. The two times are still kept.
  update appointments set bath_started_at = now(),
    bather_id = case when v_who is distinct from a.employee_id then v_who end,
    bath_min = case when v_who is distinct from a.employee_id then v_bath end,
    bather_any = false, updated_at = now()
  where id = a.id;
  perform public.start_service(a.id);
  return public.late_bath(a.id);
end;
$$;
-- Start Groom: who takes over and when; the bath ends. p: id, employee_id (when nobody was planned, or someone else does it).
create function public.start_pet_groom(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update((p ->> 'id')::uuid);
  m members := public.require_can(a.branch_id, 'addToQueue');
  v_mine uuid := (select id from employees where member_id = m.id and active);
  v_who uuid := coalesce(nullif(p ->> 'employee_id', '')::uuid, a.employee_id, case when m.role = 'staff' then v_mine end);
begin
  if a.status <> 'in_progress' or a.bath_started_at is null or a.groom_started_at is not null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_who is null then
    raise exception 'staff_required' using errcode = '22023';
  end if;
  if not exists (select 1 from employees e where e.id = v_who and e.branch_id = a.branch_id and e.active and public.takes_clients(e.role_title)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if m.role = 'staff' and (v_who is distinct from v_mine or (a.employee_id is not null and a.employee_id <> v_mine)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The bather goes on to groom: one person did it all.
  update appointments set groom_started_at = now(), bath_ended_at = coalesce(bath_ended_at, now()), employee_id = v_who, groomer_any = false,
    bather_id = case when v_who is distinct from a.bather_id then a.bather_id end,
    bath_min = case when v_who is distinct from a.bather_id then a.bath_min end, updated_at = now()
  where id = a.id;
  update appointment_services set employee_id = v_who where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Started the groom of ' || coalesce((select name from pets where id = a.pet_id), 'a pet') || ': '
    || (select full_name from employees where id = v_who));
  return public.late_bath(a.id);
end;
$$;
-- The bather is finished; the pet waits for the groomer.
create function public.end_pet_bath(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'addToQueue');
begin
  if a.status <> 'in_progress' or a.bath_started_at is null or a.bath_ended_at is not null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if m.role = 'staff' and not exists (select 1 from employees e where e.member_id = m.id and e.id in (a.employee_id, a.bather_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update appointments set bath_ended_at = now(), updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Bath finished: ' || coalesce((select name from pets where id = a.pet_id), 'a pet'));
end;
$$;
-- Changing who does the bath and the groom before it starts, at the same time. p: id, employee_id, bather_id (empty = one
-- person does it all). For the front desk and the owner. Once the bath has started: change_groomer.
create function public.set_booking_people(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update((p ->> 'id')::uuid);
  m members := public.require_can(a.branch_id, 'book');
  v_groomer uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_bather uuid := nullif(p ->> 'bather_id', '')::uuid;
  v_bath int := coalesce(a.bath_min, public.booked_bath_min(a));
  v_clash text;
  n appointments;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.status = 'in_progress' then
    perform public.change_groomer(a, m, v_groomer, case when p ? 'bather_id' then v_bather else a.bather_id end);
    return;
  end if;
  if a.pet_id is null or a.status not in ('booked', 'waiting') or public.is_home_visit(a.id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform 1 from branches where id = a.branch_id for update;
  if exists (select 1 from unnest(array[v_groomer, v_bather]) x where x is not null
             and not exists (select 1 from employees e where e.id = x and e.branch_id = a.branch_id and e.active
                               and public.takes_clients(e.role_title))) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_bather = v_groomer then
    v_bather := null;
  end if;
  if v_bather is not null and v_bath is null then
    raise exception 'no_bath_part' using errcode = '22023';
  end if;
  if v_bather is not null and v_groomer is null and a.status = 'booked' then
    raise exception 'staff_required' using errcode = '22023';
  end if;
  if a.status = 'booked' then
    -- Each for their own part; the booking itself does not count.
    v_clash := case when v_bather is null then public.person_clash(a, v_groomer, 0, a.duration_min)
                    else coalesce(public.person_clash(a, v_bather, 0, v_bath), public.person_clash(a, v_groomer, v_bath, a.duration_min - v_bath)) end;
    if v_clash is not null then
      raise exception '%', v_clash using errcode = case when v_clash = 'slot_taken' then '23P01' else '22023' end;
    end if;
  end if;
  perform public.set_pet_people(a.id, jsonb_build_object('employee_id', v_groomer, 'bather_id', v_bather,
    'bath_min', case when v_bather is not null then v_bath end));
  select * into n from appointments where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Changed who does ' || coalesce((select name from pets where id = a.pet_id), 'the pet') || ': ' || public.booking_people(a) || ' → '
    || public.booking_people(n));
end;
$$;
-- Is this person free for their part of a booking that exists? The booking itself doesn't count.
create function public.person_clash(a public.appointments, p_employee uuid, p_off int, p_minutes int) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_employee is null then null
    when exists (select 1 from appointment_blocks k where k.employee_id = p_employee and k.appointment_id <> a.id
                   and k.branch_id = a.branch_id and k.status in ('booked', 'waiting', 'in_progress')
                   and public.visits_clash(k.starts_at, k.minutes, k.travel_before, k.travel_after,
                                           a.scheduled_at + make_interval(mins => p_off), p_minutes, 0, 0)) then 'slot_taken'
    when public.on_leave(p_employee, a.business_date, public.day_minute(a.branch_id, a.scheduled_at) + p_off,
                         public.day_minute(a.branch_id, a.scheduled_at) + p_off + p_minutes) then 'on_leave'
    else case public.hours_problem(a.branch_id, p_employee, a.scheduled_at + make_interval(mins => p_off), p_minutes)
           when 'closed' then 'salon_closed' when 'break' then 'salon_break' when 'hours' then 'outside_hours' when 'staff' then 'outside_hours' end
  end
$$;

-- A late bath: when will the groomer be done, and which of their next bookings would start late? Nothing is moved.
create function public.late_bath(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when a.status = 'in_progress' and a.bath_min is not null and a.employee_id is not null then
    (select jsonb_build_object('id', a.id, 'pet', (select t.name from pets t where t.id = a.pet_id), 'employee_id', a.employee_id,
              'staff_name', (select e.full_name from employees e where e.id = a.employee_id), 'groom_ends_at', x.ends_at,
              'next_id', n.appointment_id, 'next_at', n.starts_at, 'next_customer', (select o.customer_name from appointments o where o.id = n.appointment_id),
              'late_min', ceil(extract(epoch from x.ends_at - n.starts_at) / 60)::int)
     from (select coalesce(a.groom_started_at,
                           greatest(now(), coalesce(a.bath_ended_at, a.bath_started_at + make_interval(mins => a.bath_min))))
                  + make_interval(mins => a.duration_min - a.bath_min) as ends_at) x
     cross join lateral (select k.* from appointment_blocks k
                         where k.employee_id = a.employee_id and k.appointment_id <> a.id and k.status in ('booked', 'waiting')
                           and k.starts_at >= a.scheduled_at and k.starts_at < x.ends_at
                         order by k.starts_at limit 1) n) end
  from appointments a where a.id = p_id
$$;
create function public.late_baths(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
begin
  return coalesce((select jsonb_agg(public.late_bath(a.id) order by a.scheduled_at) from appointments a
                   where a.branch_id = p_branch and a.status = 'in_progress' and a.bath_min is not null and a.picked_up_at is null
                     and a.ready_at is null and public.late_bath(a.id) is not null
                     and (public.role_level(m.role, 'viewQueue') = 'yes'
                          or exists (select 1 from employees e where e.member_id = m.id and e.id in (a.employee_id, a.bather_id)))), '[]');
end;
$$;
revoke all on function public.late_bath(uuid), public.person_clash(public.appointments, uuid, int, int) from public, anon, authenticated;
revoke all on function public.start_pet_bath(jsonb), public.start_pet_groom(jsonb), public.end_pet_bath(uuid),
  public.set_booking_people(jsonb), public.late_baths(uuid) from public, anon;
grant execute on function public.start_pet_bath(jsonb), public.start_pet_groom(jsonb), public.end_pet_bath(uuid),
  public.set_booking_people(jsonb), public.late_baths(uuid) to authenticated;
-- Start by the bather of a shared booking is Start Bath, so the times stay right.
select pg_temp.patch('public.start_service(uuid)',
$o$  if m.role = 'staff' and a.employee_id is not null and a.employee_id is distinct from v_mine then$o$,
$n$  if m.role = 'staff' and a.employee_id is not null and a.employee_id is distinct from v_mine
     and (v_mine is null or a.bather_id is distinct from v_mine) then$n$,
$o$    employee_id = coalesce(employee_id, case when m.role = 'staff' then v_mine end), updated_at = now()$o$,
$n$    employee_id = coalesce(employee_id, case when m.role = 'staff' and a.bather_id is distinct from v_mine then v_mine end),
    bath_started_at = coalesce(bath_started_at, case when bath_min is not null then now() end), updated_at = now()$n$);

-- ── Notifications: the bather is told about their part, as the groomer is ───────────────────────────────────────────
create function public.on_bather_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.branch_tz(new.branch_id);
  v_new uuid := (select member_id from employees where id = new.bather_id);
  v_old uuid := case when tg_op = 'UPDATE' then (select member_id from employees where id = old.bather_id) end;
  v_who text := coalesce(new.customer_name, (select name from customers where id = new.customer_id), 'A guest');
  v_data jsonb := jsonb_build_object('customer', v_who, 'at', new.scheduled_at, 'source', new.source);
  v_day text := to_char(new.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI');
begin
  if new.import_id is not null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'booked' then
      perform public.notify_member(v_new, new.branch_id, 'new_booking', 'New booking', v_who || ' · ' || v_day, 'appointment', new.id, v_data,
        'booking:' || case when new.source = 'app' then public.alert_key(new) else new.id::text end, new.scheduled_at);
    elsif new.status = 'waiting' then
      perform public.notify_member(v_new, new.branch_id, 'client_arrived', 'Client arrived', v_who || ' is here', 'appointment', new.id, v_data,
        'arrived:' || new.id, public.branch_day_end(new.branch_id));
    end if;
    return new;
  end if;
  if new.status = 'booked' and old.status = 'booked' then
    if v_old is distinct from v_new then
      perform public.notify_member(v_old, new.branch_id, 'booking_moved', 'Booking moved', v_who || ' · '
        || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI') || ' · now with someone else', 'appointment', new.id,
        v_data || '{"reassigned": true}', 'bath-moved:' || new.id || ':' || now(), old.scheduled_at);
      perform public.notify_member(v_new, new.branch_id, 'new_booking', 'New booking', v_who || ' · ' || v_day, 'appointment', new.id, v_data,
        'bath:' || new.id || ':' || now(), new.scheduled_at);
    elsif new.scheduled_at is distinct from old.scheduled_at then
      perform public.notify_member(v_new, new.branch_id, 'booking_moved', 'Booking moved', v_who || ' · now ' || v_day, 'appointment', new.id,
        v_data || jsonb_build_object('was', old.scheduled_at), 'bath-moved:' || new.id || ':' || now(), new.scheduled_at);
    end if;
  elsif new.status is distinct from old.status and new.status = 'cancelled' then
    perform public.notify_member(v_new, new.branch_id, 'booking_cancelled', 'Booking cancelled', v_who || ' · '
      || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'), 'appointment', new.id, v_data, 'cancelled:' || new.id,
      greatest(old.scheduled_at, now() + interval '2 hours'));
  elsif new.status = 'waiting' and old.status = 'booked' then
    perform public.notify_member(v_new, new.branch_id, 'client_arrived', 'Client arrived', v_who || ' is here', 'appointment', new.id, v_data,
      'arrived:' || new.id, public.branch_day_end(new.branch_id));
  end if;
  return new;
end;
$$;
revoke all on function public.on_bather_changed() from public, anon, authenticated;
-- Named to run after the triggers that tell the groomer and close old alerts.
create trigger zz_bather_told_new after insert on public.appointments for each row when (new.bather_id is not null)
  execute function public.on_bather_changed();
create trigger zz_bather_told after update on public.appointments for each row when (new.bather_id is not null or old.bather_id is not null)
  execute function public.on_bather_changed();
