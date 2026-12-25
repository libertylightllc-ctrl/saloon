-- Release 6B-1, file 5 of 7: vans. A pet salon can turn Home Service on (Advanced and Team, as for the other types).
-- One person does the whole pet, so no bather and groomer in a van. Several pets at one address are one visit: one after
-- the other, one travel fee, travel before the first pet and after the last.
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

create or replace function public.home_on(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((b.settings ->> 'home_service')::boolean, false) and public.plan_has(b.business_id, 'home_service')
  from branches b where b.id = p_branch
$$;

-- ── One visit for several pets ──────────────────────────────────────────────────────────────────────────────────────
-- Keeps the fee and the travel where they belong when a visit has several pets: the fee and the way there on the first
-- pet still coming, the way back on the last. Called after booking, a new address, and a cancelled or missed pet.
create function public.settle_group_home(p_group uuid, p_fee bigint default null, p_by_hand boolean default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_fee bigint;
  v_hand boolean;
  v_travel int;
  v_first uuid;
  v_last uuid;
begin
  select max(h.fee_minor), bool_or(h.fee_by_hand), max(greatest(h.travel_before_min, h.travel_after_min)) into v_fee, v_hand, v_travel
  from home_visits h join appointments a on a.id = h.appointment_id where a.group_id = p_group;
  select (array_agg(a.id order by a.scheduled_at, a.id))[1], (array_agg(a.id order by a.scheduled_at desc, a.id desc))[1] into v_first, v_last
  from home_visits h join appointments a on a.id = h.appointment_id
  where a.group_id = p_group and a.status not in ('cancelled', 'no_show');
  if v_first is null then
    return;   -- the whole visit is off: it stays as it was
  end if;
  update home_visits h set
    fee_minor = case when h.appointment_id = v_first then coalesce(p_fee, v_fee) else 0 end,
    fee_by_hand = h.appointment_id = v_first and coalesce(p_by_hand, v_hand, false),
    travel_before_min = case when h.appointment_id = v_first then v_travel else 0 end,
    travel_after_min = case when h.appointment_id = v_last then v_travel else 0 end
  from appointments a where a.id = h.appointment_id and a.group_id = p_group;
end;
$$;
-- The address for every pet of a visit; the smallest order counts all of them together.
create function public.set_group_home(p_group uuid, p_home jsonb, p_member uuid, p_role public.member_role) returns void
language plpgsql security definer set search_path = public as $$
declare
  x uuid;
  h home_visits;
begin
  for x in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    perform public.set_home_visit(x, p_home, p_member, p_role);
    if h.appointment_id is null then
      select * into h from home_visits where appointment_id = x;
    end if;
  end loop;
  perform public.settle_group_home(p_group, h.fee_minor, h.fee_by_hand);
end;
$$;
revoke all on function public.settle_group_home(uuid, bigint, boolean), public.set_group_home(uuid, jsonb, uuid, public.member_role)
  from public, anon, authenticated;
select pg_temp.patch('public.set_home_visit(uuid,jsonb,uuid,public.member_role)',
$o$from appointment_services where appointment_id = a.id;$o$,
$n$from appointment_services
  where appointment_id = a.id or (a.group_id is not null and appointment_id in (
    select o.id from appointments o where o.group_id = a.group_id and o.status not in ('cancelled', 'no_show')));$n$);
select pg_temp.patch('public.set_visit_address(uuid,jsonb)',
$o$  perform public.set_home_visit(a.id, p_home - 'travel_min', m.id, m.role);$o$,
$n$  if a.group_id is not null then
    perform public.set_group_home(a.group_id, p_home - 'travel_min', m.id, m.role);
  else
    perform public.set_home_visit(a.id, p_home - 'travel_min', m.id, m.role);
  end if;$n$);
create function public.on_group_home_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_home_visit(new.id) then
    perform public.settle_group_home(new.group_id);
  end if;
  return new;
end;
$$;
revoke all on function public.on_group_home_changed() from public, anon, authenticated;
create trigger appointments_group_home after update of status on public.appointments for each row
  when (new.group_id is not null and new.status is distinct from old.status
        and (new.status in ('cancelled', 'no_show') or old.status in ('cancelled', 'no_show')))
  execute function public.on_group_home_changed();

-- ── Prices and times at home by size ────────────────────────────────────────────────────────────────────────────────
drop function public.pet_lengths(uuid, jsonb);
create function public.pet_lengths(p_business uuid, p_pets jsonb, p_home boolean default false) returns int[]
language plpgsql stable security definer set search_path = public as $$
declare
  x jsonb;
  v_one int;
  v_out int[] := '{}';
begin
  if jsonb_typeof(p_pets) is distinct from 'array' or jsonb_array_length(p_pets) not between 1 and 6 then
    return null;
  end if;
  for x in select * from jsonb_array_elements(p_pets) loop
    if coalesce(nullif(x ->> 'size', ''), 'small') not in ('small', 'medium', 'large', 'giant')
       or coalesce(nullif(x ->> 'coat', ''), 'short') not in ('short', 'long', 'curly', 'double')
       or jsonb_typeof(x -> 'service_ids') is distinct from 'array' then
      return null;
    end if;
    v_one := public.pet_length(p_business, array(select jsonb_array_elements_text(x -> 'service_ids')::uuid),
                               nullif(x ->> 'size', ''), nullif(x ->> 'coat', ''), p_home);
    if v_one is null then
      return null;
    end if;
    v_out := v_out || v_one;
  end loop;
  return v_out;
end;
$$;
revoke all on function public.pet_lengths(uuid, jsonb, boolean) from public, anon, authenticated;

drop function public.pet_quote(uuid, uuid[], text, text);
create function public.pet_quote(p_branch uuid, p_services uuid[], p_size text, p_coat text, p_home boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
begin
  return jsonb_build_object(
    'minutes', public.pet_length(m.business_id, p_services, p_size, p_coat, p_home),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'price_minor', x.price_minor, 'minutes', x.minutes)
                                           order by s.name)
                          from services s cross join lateral public.pet_price(s.id, p_size, p_coat, p_home) x
                          where s.id = any (p_services) and s.business_id = m.business_id), '[]'))
    -- The bath's part of the time, when the service has one and it is done at the salon.
    || coalesce((select jsonb_build_object('bath_min', q.bath_min) from public.pet_parts(m.business_id, p_services, p_size, p_coat, p_home) q
                 where q.bath_min is not null), '{}');
end;
$$;
revoke all on function public.pet_quote(uuid, uuid[], text, text, boolean) from public, anon;
grant execute on function public.pet_quote(uuid, uuid[], text, text, boolean) to authenticated;

-- The travel fee on the booking page: for pets, the order is each pet's services at their size's price at home.
drop function public.public_home_quote(text, numeric, numeric, uuid[]);
create function public.public_home_quote(p_slug text, p_lat numeric, p_lng numeric, p_services uuid[] default '{}', p_pets jsonb default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p_slug);
  ar record;
  v_order bigint;
begin
  if b.id is null or not public.home_on(b.id) then
    return null;
  end if;
  if p_lat is null or not public.pin_ok(p_lat, p_lng) then
    raise exception 'invalid_pin' using errcode = '22023';
  end if;
  select * into ar from public.area_for(b.id, p_lat, p_lng);
  if ar.area_id is null then
    return jsonb_build_object('inside', false);
  end if;
  if b.mode::text = 'pets' and public.pet_lengths(b.business_id, p_pets, true) is not null then
    select coalesce(sum(q.price_minor), 0) into v_order
    from jsonb_array_elements(p_pets) x cross join lateral jsonb_array_elements_text(x -> 'service_ids') s
    cross join lateral public.pet_price(s::uuid, nullif(x ->> 'size', ''), nullif(x ->> 'coat', ''), true) q;
  else
    select coalesce(sum(coalesce(s.home_price_minor, s.price_minor)), 0) into v_order from services s
    where s.id = any (p_services) and s.business_id = b.business_id and s.status = 'active' and s.place in ('home', 'both');
  end if;
  return jsonb_build_object('inside', true, 'distance_m', ar.distance_m, 'fee_minor', ar.fee_minor,
    'min_order_minor', ar.min_order_minor, 'order_minor', v_order, 'enough', v_order >= ar.min_order_minor);
end;
$$;
revoke all on function public.public_home_quote(text, numeric, numeric, uuid[], jsonb) from public;
grant execute on function public.public_home_quote(text, numeric, numeric, uuid[], jsonb) to anon, authenticated;

-- ── Free times and booking at home ──────────────────────────────────────────────────────────────────────────────────
-- One block for all pets, with the travel, by one person.
create function public.pet_home_slots(p_branch uuid, p_date date, p_minutes int, p_employee uuid, p_travel int, p_group uuid default null)
returns table (slot text, starts_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.slot, s.starts_at
  from public.book_slots(p_branch, p_date, p_minutes, p_employee, null, false, p_travel, p_travel, 1, p_group) s where s.available
$$;
revoke all on function public.pet_home_slots(uuid, date, int, uuid, int, uuid) from public, anon, authenticated;

-- With home: true (and travel_min, when the salon changes it), the times for one visit to an address.
select pg_temp.patch('public.pet_booking_times(jsonb)',
$o$  v_wants jsonb := public.pet_wants(m.business_id, p -> 'pets', v_how, null, true);$o$,
$n$  v_home boolean := public.home_asked(p);
  v_wants jsonb := public.pet_wants(m.business_id, p -> 'pets', v_how, null, true, public.home_asked(p));$n$,
$o$  if m.role <> 'staff' and public.pets_split(v_branch, v_wants) then$o$,
$n$  if v_home then
    if not public.home_on(v_branch) then
      raise exception 'home_off' using errcode = '22023';
    end if;
    if (select count(distinct x ->> 'groomer') from jsonb_array_elements(v_wants) x) > 1 then
      raise exception 'one_person_van' using errcode = '22023';
    end if;
    return query select h.slot, h.starts_at, null::jsonb from public.pet_home_slots(v_branch, v_date,
      (select sum((x ->> 'len')::int)::int from jsonb_array_elements(v_wants) x),
      (select max(x ->> 'groomer')::uuid from jsonb_array_elements(v_wants) x),
      least(greatest(coalesce(nullif(p ->> 'travel_min', '')::int, public.home_travel_min(v_branch)), 0), 240)) h;
    return;
  end if;
  if m.role <> 'staff' and public.pets_split(v_branch, v_wants) then$n$);
create function public.home_asked(p jsonb) returns boolean language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p -> 'home') = 'object' or p -> 'home' = 'true'::jsonb, false)
$$;
revoke all on function public.home_asked(jsonb) from public, anon, authenticated;

select pg_temp.swap('public.create_appointment(jsonb)', 'public.pet_price(s.id, v_size, v_coat)', 'public.pet_price(s.id, v_size, v_coat, v_home)', 1);
select pg_temp.swap('public.create_appointment(jsonb)', 'public.pet_price(s2.id, v_size, v_coat)', 'public.pet_price(s2.id, v_size, v_coat, v_home)', 2);
select pg_temp.patch('public.create_appointment(jsonb)',
$o$        -- With a bather, each person was checked for their own part above.$o$,
$n$        -- The other pets of the same visit at home are the same trip.
        and (not v_home or v_group is null or a.group_id is distinct from v_group)
        -- With a bather, each person was checked for their own part above.$n$,
-- Several pets: the address and the fee are saved once, for all of them, by save_group_booking.
$o$  if v_home then
    perform public.set_home_visit(v_id, p -> 'home', m.id, m.role);$o$,
$n$  if v_home and v_group is null then
    perform public.set_home_visit(v_id, p -> 'home', m.id, m.role);$n$);
select pg_temp.patch('public.save_group_booking(jsonb)',
$o$  v_wants jsonb;
  v_fits jsonb;$o$,
$n$  v_home jsonb := case when jsonb_typeof(p -> 'home') = 'object' then p -> 'home' end;
  v_wants jsonb;
  v_fits jsonb;$n$,
$o$  v_customer := public.customer_now(b.business_id, (p ->> 'customer_id')::uuid);$o$,
$n$  if v_home is not null then
    -- One person drives there and does the pets one after the other.
    if (select count(distinct y ->> 'employee_id') from jsonb_array_elements(v_pets) y where nullif(y ->> 'employee_id', '') is not null) > 1 then
      raise exception 'one_person_van' using errcode = '22023';
    end if;
    v_how := 'after';
    select jsonb_agg((y - 'scheduled_at' - 'bather_id') || jsonb_build_object('employee_id',
             (select max(nullif(z ->> 'employee_id', '')) from jsonb_array_elements(v_pets) z)) order by o)
      into v_pets from jsonb_array_elements(v_pets) with ordinality t (y, o);
  end if;
  v_customer := public.customer_now(b.business_id, (p ->> 'customer_id')::uuid);$n$,
$o$  if v_kind = 'booking' and m.role <> 'staff' and jsonb_array_length(v_pets) > 1 then$o$,
$n$  if v_kind = 'booking' and v_home is null and m.role <> 'staff' and jsonb_array_length(v_pets) > 1 then$n$,
$o$      'let_in_reason', p ->> 'let_in_reason', 'bather_id', x ->> 'bather_id',$o$,
$n$      'let_in_reason', p ->> 'let_in_reason', 'home', v_home, 'bather_id', x ->> 'bather_id',$n$,
$o$  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));$o$,
$n$  if v_home is not null and v_group is not null then
    perform public.set_group_home(v_group, v_home, m.id, m.role);
  end if;
  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));$n$);

-- Online. A visitor picks At Home as for the other salon types; the address and the fee follow the same rules.
create or replace function public.public_wants(p_business uuid, p jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.pet_wants(p_business, (select jsonb_agg((x - 'bather_id' - 'one_person' - 'scheduled_at' - 'pet_size' - 'pet_coat')
                                                        || jsonb_build_object('employee_id', nullif(p ->> 'employee_id', '')) order by o)
                                       from jsonb_array_elements(p -> 'pets') with ordinality t (x, o)), coalesce(p ->> 'how', 'after'),
                          null, false, public.home_asked(p))
$$;
select pg_temp.patch('public.public_pet_slots(jsonb)',
$o$  v_lengths := public.pet_lengths(b.business_id, p -> 'pets');
  if v_lengths is null or (v_how$o$,
$n$  if public.home_asked(p) and not public.home_on(b.id) then
    return;
  end if;
  v_lengths := public.pet_lengths(b.business_id, p -> 'pets', public.home_asked(p));
  if v_lengths is null or (not public.home_asked(p) and v_how$n$,
$o$  v_wants := public.public_wants(b.business_id, p);$o$,
$n$  if public.home_asked(p) then
    return query
      select s.slot, s.starts_at from public.pet_home_slots(b.id, v_date, (select sum(l)::int from unnest(v_lengths) l), v_employee,
                                                            public.home_travel_min(b.id)) s
      where s.starts_at >= now() + make_interval(mins => 30 + public.home_travel_min(b.id))
        and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
      order by s.starts_at;
    return;
  end if;
  v_wants := public.public_wants(b.business_id, p);$n$);
select pg_temp.patch('public.public_book_pets(jsonb)',
$o$  v_wants jsonb;
  v_fits jsonb;$o$,
$n$  v_home boolean := public.home_asked(p);
  v_wants jsonb;
  v_fits jsonb;$n$,
$o$  v_lengths := public.pet_lengths(b.business_id, v_pets);$o$,
$n$  if v_home then
    if not public.home_on(b.id) then
      raise exception 'home_unavailable' using errcode = '22023';
    end if;
    if jsonb_typeof(p -> 'home') <> 'object' then
      raise exception 'invalid_address' using errcode = '22023';
    end if;
    v_how := 'after';
  end if;
  v_lengths := public.pet_lengths(b.business_id, v_pets, v_home);$n$,
$o$ cross join lateral public.pet_price(s.id, v_size, v_coat) q$o$,
$n$ cross join lateral public.pet_price(s.id, v_size, v_coat, v_home) q$n$,
$o$  return jsonb_build_object('token', coalesce(g.token, v_token),$o$,
$n$  if v_home and g.id is not null then
    perform public.set_group_home(g.id, p -> 'home', null, null);
  elsif v_home then
    perform public.set_home_visit(v_id, p -> 'home', null, null);
  end if;
  return jsonb_build_object('token', coalesce(g.token, v_token),$n$);

-- ── Moving a visit: all its pets together ───────────────────────────────────────────────────────────────────────────
create function public.shares_visit(a public.appointments) returns boolean
language sql stable security definer set search_path = public as $$
  select a.group_id is not null and public.is_home_visit(a.id)
     and exists (select 1 from appointments x where x.group_id = a.group_id and x.id <> a.id and x.status not in ('cancelled', 'no_show'))
$$;
revoke all on function public.shares_visit(public.appointments) from public, anon, authenticated;
select pg_temp.patch('public.move_slots(uuid,date,uuid,uuid)',
$o$  if a.bath_min is not null or p_bather is not null then$o$,
$n$  if public.shares_visit(a) then
    return;
  end if;
  if a.bath_min is not null or p_bather is not null then$n$);
select pg_temp.patch('public.move_appointment(uuid,timestamptz,uuid,uuid,uuid)',
$o$  if a.bath_min is not null or p_bather is not null then$o$,
$n$  if public.shares_visit(a) then
    raise exception 'visit_moves_together' using errcode = '22023';
  end if;
  if (a.bath_min is not null or p_bather is not null) and not public.is_home_visit(a.id) then$n$);
select pg_temp.patch('public.public_booking_move_slots(text,date)',
$o$  if a.id is null or not public.customer_may_change(a) or p_date is null then$o$,
$n$  if a.id is null or not public.customer_may_change(a) or p_date is null or public.shares_visit(a) then$n$);
select pg_temp.patch('public.group_times(uuid,date)',
$o$  if exists (select 1 from appointments a where a.group_id = g.id and a.status = 'booked' and a.bath_min is not null) then$o$,
$n$  if exists (select 1 from appointments a join home_visits h on h.appointment_id = a.id where a.group_id = g.id and a.status = 'booked') then
    return query select s.slot, s.starts_at from public.pet_home_slots(g.branch_id, p_date,
      (select (extract(epoch from max(a.scheduled_at + make_interval(mins => a.duration_min)) - v_first) / 60)::int
       from appointments a where a.group_id = g.id and a.status = 'booked'), v_staff[1],
      (select max(greatest(h.travel_before_min, h.travel_after_min)) from home_visits h join appointments a on a.id = h.appointment_id
       where a.group_id = g.id), g.id) s;
    return;
  end if;
  if exists (select 1 from appointments a where a.group_id = g.id and a.status = 'booked' and a.bath_min is not null) then$n$);
-- Another person drives: for all pets of the visit, at the same time.
create function public.set_visit_person(p_id uuid, p_employee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'book');
  v_from timestamptz;
  v_to timestamptz;
  v_min int;
  v_travel int;
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.status not in ('booked', 'waiting') or not public.is_home_visit(a.id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform 1 from branches where id = a.branch_id for update;
  if p_employee is not null then
    if not exists (select 1 from employees e where e.id = p_employee and e.branch_id = a.branch_id and e.active and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    select min(x.scheduled_at), max(x.scheduled_at + make_interval(mins => x.duration_min)), max(greatest(h.travel_before_min, h.travel_after_min))
      into v_from, v_to, v_travel
    from appointments x join home_visits h on h.appointment_id = x.id
    where (x.id = a.id or x.group_id = a.group_id) and x.status in ('booked', 'waiting', 'in_progress');
    v_min := (extract(epoch from v_to - v_from) / 60)::int;
    if exists (select 1 from appointment_blocks k where k.branch_id = a.branch_id and k.employee_id = p_employee
                 and k.status in ('booked', 'waiting', 'in_progress') and k.appointment_id <> a.id
                 and (a.group_id is null or k.group_id is distinct from a.group_id)
                 and public.visits_clash(k.starts_at, k.minutes, k.travel_before, k.travel_after, v_from, v_min, v_travel, v_travel)) then
      raise exception 'slot_taken' using errcode = '23P01';
    end if;
    if public.on_leave(p_employee, a.business_date, public.day_minute(a.branch_id, v_from) - v_travel,
                       public.day_minute(a.branch_id, v_from) + v_min + v_travel) then
      raise exception 'on_leave' using errcode = '22023';
    end if;
    if not public.travel_fits(p_employee, a.branch_id, v_from, v_min, v_travel, v_travel) then
      raise exception 'travel_outside_hours' using errcode = '22023';
    end if;
  end if;
  update appointments x set employee_id = p_employee, updated_at = now()
  where (x.id = a.id or x.group_id = a.group_id) and x.status in ('booked', 'waiting');
  update appointment_services l set employee_id = p_employee from appointments x
  where x.id = l.appointment_id and (x.id = a.id or x.group_id = a.group_id) and x.status in ('booked', 'waiting');
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Changed who does the home visit for ' || coalesce(a.customer_name, 'guest') || ' to '
    || coalesce((select full_name from employees where id = p_employee), 'Anyone'));
end;
$$;
revoke all on function public.set_visit_person(uuid, uuid) from public, anon;
grant execute on function public.set_visit_person(uuid, uuid) to authenticated;

-- ── The day: on the way and arrived count for every pet of the visit; one payment, one fee ──────────────────────────
select pg_temp.patch('public.visit_step(uuid,text)',
$o$  select * into c from customers where id = a.customer_id;$o$,
$n$  if a.group_id is not null and p_step in ('on_my_way', 'arrived') then
    update home_visits o set on_my_way_at = coalesce(o.on_my_way_at, h.on_my_way_at), arrived_at = coalesce(o.arrived_at, h.arrived_at)
    from appointments x where x.id = o.appointment_id and x.group_id = a.group_id and x.id <> a.id and x.status in ('booked', 'waiting', 'in_progress');
    if p_step = 'arrived' then
      update appointments x set status = 'in_progress', started_at = coalesce(x.started_at, now()),
        checked_in_at = coalesce(x.checked_in_at, now()), updated_at = now()
      where x.group_id = a.group_id and x.id <> a.id and x.status in ('booked', 'waiting') and public.is_home_visit(x.id);
    end if;
  end if;
  select * into c from customers where id = a.customer_id;$n$);
select pg_temp.patch('public.home_visits_on(uuid,date,uuid)',
$o$      'id', a.id, 'status', a.status,$o$,
$n$      'id', a.id, 'group_id', a.group_id, 'pet', (select jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind)
                                                 from pets t where t.id = a.pet_id), 'status', a.status,$n$);
-- One visit however many pets; the fee once per bill.
select pg_temp.patch('public.report_home_visits(uuid,date,date)',
$o$    select a.employee_id, count(*) as n,$o$, $n$    select a.employee_id, count(distinct coalesce(a.group_id, a.id)) as n,$n$,
$o$                         where l.sale_id = s.id and l.kind = 'travel_fee'), 0)) as fees$o$,
$n$                         where l.sale_id = s.id and l.kind = 'travel_fee'
                           and not exists (select 1 from appointments o where o.sale_id = s.id and o.id < a.id)), 0)) as fees$n$);
select pg_temp.patch('public.create_sale(jsonb)',
$o$     and not public.takes_home_payment(m.id, nullif(p ->> 'appointment_id', '')::uuid) then$o$,
$n$     and not public.takes_home_payment(m.id, coalesce(nullif(p ->> 'appointment_id', ''), p #>> '{appointment_ids,0}')::uuid) then$n$,
$o$    select * into hv from home_visits where appointment_id = a.id;$o$,
$n$    select * into hv from home_visits where appointment_id = a.id;
    -- Several pets of one visit: the fee is on one of them.
    if hv.appointment_id is not null and cardinality(v_group) > 0 then
      hv.fee_minor := (select coalesce(sum(h.fee_minor), 0) from home_visits h where h.appointment_id = any (v_group));
    end if;$n$,
$o$        select x.price_minor into v_catalog from public.pet_price(v_service.id, v_size, v_coat) x;$o$,
$n$        select x.price_minor into v_catalog from public.pet_price(v_service.id, v_size, v_coat, hv.appointment_id is not null) x;$n$,
$o$    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id;$o$,
$n$    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id or appointment_id = any (v_group);$n$);
