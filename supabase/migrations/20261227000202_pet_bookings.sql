-- Release 6A, file 3 of 5: bookings for pets. One booking per pet, linked as a group; arrival with vaccinations and size;
-- Ready For Pick-up and Picked Up. A booking without a pet and without a group runs exactly the lines it runs today.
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

-- ── Free times ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Today's free-times function learns two things, both off unless asked: several people free at once, and a group being
-- moved doesn't stand in its own way. The new version replaces the old one; everything that calls it stays the same.
select pg_temp.patch('public.book_slots(uuid,date,integer,uuid,uuid,boolean,integer,integer)',
$o$p_after integer DEFAULT 0)$o$, $n$p_after integer DEFAULT 0, p_people integer DEFAULT 1, p_group uuid DEFAULT NULL::uuid)$n$,
$o$and (p_except is null or a.id <> p_except)$o$,
$n$and (p_except is null or a.id <> p_except)
          and (p_group is null or a.group_id is distinct from p_group)$n$,
$o$available := v_busy < greatest(v_staff, 1);$o$,
$n$available := v_busy + greatest(coalesce(p_people, 1), 1) <= greatest(v_staff, 1);$n$);
drop function public.book_slots(uuid, date, integer, uuid, uuid, boolean, integer, integer);

-- Starts at which every pet fits. One after the other: one person (the first of p_staff, or anyone) for the whole
-- length. Side by side: as many people free as pets, for the longest of them, and each person picked by name free too.
create function public.group_slots(p_branch uuid, p_date date, p_how text, p_lengths int[], p_staff uuid[], p_group uuid default null)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_ok timestamptz[];
begin
  if coalesce(cardinality(p_lengths), 0) = 0 then
    return;
  end if;
  if p_how = 'after' then
    return query select s.slot, s.starts_at
      from public.book_slots(p_branch, p_date, (select sum(x)::int from unnest(p_lengths) x), p_staff[1], null, false, 0, 0, 1, p_group) s
      where s.available;
    return;
  end if;
  v_ok := array(select s.starts_at from public.book_slots(p_branch, p_date, (select max(x) from unnest(p_lengths) x), null, null,
                                                          false, 0, 0, cardinality(p_lengths), p_group) s where s.available);
  for i in 1 .. cardinality(p_lengths) loop
    if p_staff[i] is not null then
      v_ok := array(select s.starts_at from public.book_slots(p_branch, p_date, p_lengths[i], p_staff[i], null, false, 0, 0, 1, p_group) s
                    where s.available and s.starts_at = any (v_ok));
    end if;
  end loop;
  return query select to_char(x at time zone public.branch_tz_on(p_branch, p_date), 'HH24:MI'), x from unnest(v_ok) x order by x;
end;
$$;
-- For the calendar's form.
create function public.group_free_times(p_branch uuid, p_date date, p_how text, p_lengths int[], p_staff uuid[])
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'book');
begin
  if cardinality(p_lengths) not between 1 and 6 or p_how not in ('together', 'after')
     or cardinality(p_staff) <> cardinality(p_lengths) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  return query select * from public.group_slots(p_branch, p_date, p_how, p_lengths, p_staff);
end;
$$;

-- ── A booking or walk-in for a pet ──────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_appointment(jsonb)',
$o$  s record;
  v_service_ids uuid[]$o$,
$n$  -- Release 6: at a pet salon, the pet, the size and coat it is priced by, and the group it belongs to.
  v_pets boolean := false;
  v_pet pets;
  v_size text;
  v_coat text;
  v_group uuid := nullif(p ->> 'group_id', '')::uuid;
  v_let_in text := nullif(btrim(p ->> 'let_in_reason'), '');
  s record;
  v_service_ids uuid[]$n$,
$o$    v_name := nullif(btrim(p ->> 'guest_name'), '');
  end if;
$o$, $n$    v_name := nullif(btrim(p ->> 'guest_name'), '');
  end if;
  v_pets := b.mode::text = 'pets';
  if nullif(p ->> 'pet_id', '') is not null then
    select * into v_pet from pets
    where id = (p ->> 'pet_id')::uuid and business_id = b.business_id and customer_id = v_customer.id and gone_at is null;
    if v_pet.id is null or not v_pets then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  if v_pets then
    v_size := coalesce(nullif(p ->> 'pet_size', ''), v_pet.size);
    v_coat := coalesce(nullif(p ->> 'pet_coat', ''), v_pet.coat);
    if coalesce(v_size, 'small') not in ('small', 'medium', 'large', 'giant')
       or coalesce(v_coat, 'short') not in ('short', 'long', 'curly', 'double') then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
  end if;
  if v_group is not null and not exists (select 1 from booking_groups g where g.id = v_group and g.branch_id = v_branch
                                           and g.customer_id = v_customer.id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_let_in is not null and m.role not in ('owner', 'manager') then
    raise exception 'manager_needed' using errcode = '42501';
  end if;
$n$,
$o$    v_duration := v_duration + coalesce(case when v_home$o$,
$n$    v_duration := v_duration + coalesce(case when v_pets then (select x.minutes from public.pet_price(s.id, v_size, v_coat) x)
                                             when v_home$n$,
$o$(select count(*) from services where id = any (v_service_ids) and business_id = b.business_id and status = 'active')$o$,
$n$(select count(*) from services where id = any (v_service_ids) and business_id = b.business_id and status = 'active'
        and for_pets = v_pets)$n$,
$o$deposit_minor, deposit_status, deposit_method, created_by)$o$,
$n$deposit_minor, deposit_status, deposit_method, created_by,
                            group_id, pet_id, pet_size, pet_coat, let_in_by, let_in_reason)$n$,
$o$          case when v_deposit > 0 then v_method end, m.id)$o$,
$n$          case when v_deposit > 0 then v_method end, m.id,
          v_group, v_pet.id, v_size, v_coat, case when v_let_in is not null then m.id end, v_let_in)$n$,
$o$v_employee, coalesce(case when v_home then s2.home_duration_min end$o$,
$n$v_employee, coalesce(case when v_pets then (select x.minutes from public.pet_price(s2.id, v_size, v_coat) x)
                                                      when v_home then s2.home_duration_min end$n$,
$o$         coalesce(case when v_home then s2.home_price_minor end$o$,
$n$         coalesce(case when v_pets then (select x.price_minor from public.pet_price(s2.id, v_size, v_coat) x)
                       when v_home then s2.home_price_minor end$n$);

-- Several pets in one go: all saved, or none. One pet is a plain booking, without a group.
create function public.save_group_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  v_kind text := coalesce(p ->> 'kind', 'booking');
  m members := public.require_can(v_branch, case when v_kind = 'booking' then 'book' else 'addToQueue' end);
  b branches;
  v_customer uuid;
  v_how text := coalesce(p ->> 'how', 'after');
  v_pets jsonb := coalesce(p -> 'pets', '[]');
  v_at timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_next timestamptz;
  v_group uuid;
  v_id uuid;
  v_ids uuid[] := '{}';
  x jsonb;
  i int := 0;
begin
  select * into b from branches where id = v_branch;
  if b.mode::text <> 'pets' then
    raise exception 'not_a_pet_salon' using errcode = '22023';
  end if;
  if jsonb_typeof(v_pets) <> 'array' or jsonb_array_length(v_pets) not between 1 and 6 or v_how not in ('together', 'after', 'custom') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if (select count(distinct y ->> 'pet_id') from jsonb_array_elements(v_pets) y) <> jsonb_array_length(v_pets) then
    raise exception 'pet_twice' using errcode = '22023';
  end if;
  v_customer := public.customer_now(b.business_id, (p ->> 'customer_id')::uuid);
  if v_customer is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_kind = 'booking' and v_how <> 'custom' and v_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = v_branch for update;
  -- One after the other by different groomers is each at their own time: moved one by one later, not as one block.
  if v_how = 'after' and (select count(distinct coalesce(y ->> 'employee_id', '')) from jsonb_array_elements(v_pets) y) > 1 then
    v_how := 'custom';
    v_next := v_at;
  elsif v_how <> 'custom' then
    v_next := v_at;
  end if;
  if jsonb_array_length(v_pets) > 1 then
    insert into booking_groups (business_id, branch_id, customer_id, how) values (b.business_id, v_branch, v_customer, v_how)
    returning id into v_group;
  end if;
  for x in select * from jsonb_array_elements(v_pets) loop
    i := i + 1;
    v_id := public.create_appointment(jsonb_strip_nulls(jsonb_build_object(
      'branch_id', v_branch, 'kind', v_kind, 'customer_id', v_customer, 'source', p ->> 'source',
      'pet_id', x ->> 'pet_id', 'pet_size', x ->> 'pet_size', 'pet_coat', x ->> 'pet_coat', 'group_id', v_group,
      'service_ids', x -> 'service_ids', 'employee_id', x ->> 'employee_id', 'notes', x ->> 'notes',
      'let_in_reason', p ->> 'let_in_reason',
      'scheduled_at', coalesce(nullif(x ->> 'scheduled_at', '')::timestamptz, v_next),
      -- One deposit for the whole group, held on its first booking.
      'deposit_minor', case when i = 1 then p -> 'deposit_minor' end,
      'deposit_method', case when i = 1 then p ->> 'deposit_method' end)));
    v_ids := v_ids || v_id;
    if v_next is not null and v_how <> 'together' then
      v_next := v_next + make_interval(mins => (select duration_min from appointments where id = v_id));
    end if;
  end loop;
  return jsonb_build_object('group_id', v_group, 'ids', to_jsonb(v_ids));
end;
$$;

-- ── Arrival ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- With blocking on, a pet without a valid required vaccination can't arrive or start, whichever button is used, unless a
-- manager or the owner wrote a reason. Payment is never stopped.
create function public.pet_arrival_rule() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pet_id is not null and new.status in ('waiting', 'in_progress') and new.let_in_reason is null
     and (public.pet_vaccination_state(new.pet_id, public.branch_today(new.branch_id)) ->> 'stop')::boolean then
    if tg_op = 'INSERT' or old.status = 'booked' then
      raise exception 'vaccination_needed' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger appointments_pet_arrival before insert or update of status on public.appointments
  for each row execute function public.pet_arrival_rule();

-- What another size or coat would change, shown before anything is saved. "late" = the longer time runs into the
-- groomer's next booking.
create function public.pet_size_preview(p_id uuid, p_size text, p_coat text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  m members;
  v_minutes int;
  v_price bigint;
begin
  select * into a from appointments where id = p_id;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.booking_messenger(a);
  select sum(q.minutes + s.buffer_min)::int, sum(q.price_minor) into v_minutes, v_price
  from appointment_services x join services s on s.id = x.service_id
  cross join lateral public.pet_price(s.id, p_size, p_coat) q where x.appointment_id = a.id;
  return jsonb_build_object(
    'price_before', (select coalesce(sum(price_minor), 0) from appointment_services where appointment_id = a.id),
    'price_after', coalesce(v_price, 0), 'minutes_before', a.duration_min,
    'minutes_after', greatest(coalesce(v_minutes, a.duration_min), 5),
    'late', a.employee_id is not null and exists (
      select 1 from appointments n where n.employee_id = a.employee_id and n.id <> a.id and n.status in ('booked', 'waiting', 'in_progress')
        and n.scheduled_at >= a.scheduled_at + make_interval(mins => a.duration_min)
        and n.scheduled_at < a.scheduled_at + make_interval(mins => coalesce(v_minutes, a.duration_min))));
end;
$$;
-- All pets of one arrival on one screen: size and coat confirmed, vaccinations seen, then checked in. All or none.
-- p: {items: [{id, size, coat, weight_g, keep_price}], let_in_reason}
create function public.check_in_pets(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  x jsonb;
  a appointments;
  m members;
  v_reason text := nullif(btrim(p ->> 'let_in_reason'), '');
  v_size text;
  v_coat text;
  v_keep boolean;
begin
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') not between 1 and 6 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p -> 'items') loop
    a := public.appointment_for_update((x ->> 'id')::uuid);
    m := public.require_can(a.branch_id, 'addToQueue');
    if a.pet_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if v_reason is not null then
      if m.role not in ('owner', 'manager') then
        raise exception 'manager_needed' using errcode = '42501';
      end if;
      if length(v_reason) not between 3 and 300 then
        raise exception 'reason_required' using errcode = '22023';
      end if;
      if (public.pet_vaccination_state(a.pet_id, public.branch_today(a.branch_id)) ->> 'stop')::boolean then
        update appointments set let_in_by = m.id, let_in_reason = v_reason where id = a.id;
        perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
          'Let a pet in without a valid vaccination: ' || v_reason);
      end if;
    end if;
    perform public.check_in(a.id);   -- who may, the status and the vaccination rule
    v_size := coalesce(nullif(x ->> 'size', ''), a.pet_size);
    v_coat := coalesce(nullif(x ->> 'coat', ''), a.pet_coat);
    v_keep := coalesce((x ->> 'keep_price')::boolean, false);
    if coalesce(v_size, 'small') not in ('small', 'medium', 'large', 'giant')
       or coalesce(v_coat, 'short') not in ('short', 'long', 'curly', 'double')
       or coalesce(nullif(x ->> 'weight_g', '')::int, 1) not between 1 and 200000 then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    update pets set size = coalesce(v_size, size), coat = coalesce(v_coat, coat),
      weight_g = coalesce(nullif(x ->> 'weight_g', '')::int, weight_g), updated_at = now()
    where id = a.pet_id and (size is distinct from coalesce(v_size, size) or coat is distinct from coalesce(v_coat, coat)
                             or weight_g is distinct from coalesce(nullif(x ->> 'weight_g', '')::int, weight_g));
    if v_size is distinct from a.pet_size or v_coat is distinct from a.pet_coat then
      -- The time always follows the real size; the price too, unless staff keep the one the customer was told.
      update appointment_services l set duration_min = q.minutes,
        price_minor = case when v_keep then l.price_minor else q.price_minor end
      from (select x2.id, pp.* from appointment_services x2 cross join lateral public.pet_price(x2.service_id, v_size, v_coat) pp
            where x2.appointment_id = a.id) q
      where l.id = q.id;
      update appointments set pet_size = v_size, pet_coat = v_coat, updated_at = now(),
        duration_min = coalesce((select greatest(sum(l.duration_min + s.buffer_min)::int, 5) from appointment_services l
                                 join services s on s.id = l.service_id where l.appointment_id = a.id), duration_min)
      where id = a.id;
      perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
        'Changed a pet''s size at check-in' || case when v_keep then ', price kept' else '' end,
        jsonb_build_object('size', a.pet_size, 'coat', a.pet_coat), jsonb_build_object('size', v_size, 'coat', v_coat));
    end if;
  end loop;
end;
$$;

-- ── Ready and picked up ─────────────────────────────────────────────────────────────────────────────────────────────
-- Both can be taken back. Paying can come before or after either.
create function public.pet_ready(p_id uuid, p_undo boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'addToQueue');
begin
  if m.role = 'staff' and a.employee_id is not null and a.employee_id not in (select id from employees where member_id = m.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.pet_id is null or a.status not in ('waiting', 'in_progress', 'completed') or a.picked_up_at is not null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update appointments set ready_at = case when p_undo then null else coalesce(ready_at, now()) end, updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    case when p_undo then 'Not ready for pick-up yet: ' else 'Ready for pick-up: ' end || coalesce(a.customer_name, 'guest'));
end;
$$;
create function public.pet_picked_up(p_id uuid, p_undo boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'addToQueue');
begin
  if m.role = 'staff' and a.employee_id is not null and a.employee_id not in (select id from employees where member_id = m.id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.pet_id is null or a.status not in ('waiting', 'in_progress', 'completed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update appointments set picked_up_at = case when p_undo then null else coalesce(picked_up_at, now()) end,
    ready_at = coalesce(ready_at, now()), updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    case when p_undo then 'Pick-up taken back: ' else 'Picked up: ' end || coalesce(a.customer_name, 'guest'));
end;
$$;

-- ── Cancelling, no-shows and moving, for one pet or all ─────────────────────────────────────────────────────────────
-- The group's one deposit stays while a pet is still booked: it moves to the next booking, and is refunded or kept only
-- with the last one. The books don't move until then.
create function public.keep_group_deposit(a public.appointments) returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  v_to uuid;
  r appointments := a;
begin
  if a.group_id is null or a.deposit_status <> 'held' or a.deposit_minor <= 0 then
    return a;
  end if;
  select id into v_to from appointments
  where group_id = a.group_id and id <> a.id and status in ('booked', 'waiting', 'in_progress') and deposit_status = 'none'
  order by scheduled_at, id limit 1 for update;
  if v_to is null then
    return a;
  end if;
  update appointments set deposit_minor = a.deposit_minor, deposit_status = 'held', deposit_method = a.deposit_method where id = v_to;
  update appointments set deposit_minor = 0, deposit_status = 'none', deposit_method = null where id = a.id returning * into r;
  return r;
end;
$$;
create function public.group_has_no_show(a public.appointments) returns boolean
language sql stable security definer set search_path = public as $$
  select a.group_id is not null and exists (select 1 from appointments x where x.group_id = a.group_id and x.id <> a.id
                                              and x.status = 'no_show')
$$;
select pg_temp.patch('public.cancel_appointment(uuid,text,boolean,uuid)',
$o$  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = p_id;$o$,
$n$  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = p_id;$n$);
select pg_temp.patch('public.mark_no_show(uuid,boolean,uuid,text)',
$o$  update appointments set status = 'no_show', updated_at = now() where id = p_id;
  if a.customer_id is not null then$o$,
$n$  a := public.keep_group_deposit(a);
  update appointments set status = 'no_show', updated_at = now() where id = p_id;
  -- Several pets that didn't come are one no-show of the customer.
  if a.customer_id is not null and not public.group_has_no_show(a) then$n$);
select pg_temp.patch('public.undo_no_show(uuid)',
$o$  if a.customer_id is not null then$o$,
$n$  if a.customer_id is not null and not public.group_has_no_show(a) then$n$);
select pg_temp.patch('public.public_booking_cancel(text)',
$o$  update appointments set status = 'cancelled', cancel_reason = 'Cancelled online by the customer', updated_at = now()
  where id = a.id;$o$,
$n$  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = 'Cancelled online by the customer', updated_at = now()
  where id = a.id;$n$);
-- One pet moved by itself: from then on the group is moved pet by pet.
select pg_temp.patch('public.move_appointment(uuid,timestamp with time zone,uuid,uuid)',
$o$  update appointment_services set employee_id = p_employee where appointment_id = a.id;
$o$, $n$  update appointment_services set employee_id = p_employee where appointment_id = a.id;
  if a.group_id is not null then
    update booking_groups set how = 'custom' where id = a.group_id;
  end if;
$n$);
select pg_temp.patch('public.public_booking_move(text,timestamp with time zone)',
$o$room_id = v_room, updated_at = now()
  where id = a.id;$o$,
$n$room_id = v_room, updated_at = now()
  where id = a.id;
  if a.group_id is not null then
    update booking_groups set how = 'custom' where id = a.group_id;
  end if;$n$);

-- Today's cancel and no-show, once for each pet that is still open.
create function public.cancel_group(p_group uuid, p_reason text, p_refund_deposit boolean default false, p_approval uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_refund_deposit, p_approval);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_out;
end;
$$;
create function public.group_no_show(p_group uuid, p_refund_deposit boolean default false, p_approval uuid default null, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    perform public.mark_no_show(v_id, p_refund_deposit, p_approval, p_reason);
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
-- The times a whole group could move to. Nothing when it can only be moved pet by pet, or a pet has already arrived.
create function public.group_times(p_group uuid, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  v_first timestamptz;
  v_lengths int[];
  v_staff uuid[];
begin
  select * into g from booking_groups where id = p_group;
  if g.id is null or p_date is null
     or exists (select 1 from appointments where group_id = g.id and status in ('waiting', 'in_progress', 'completed')) then
    return;
  end if;
  select min(a.scheduled_at), array_agg(a.duration_min order by a.scheduled_at, a.id), array_agg(a.employee_id order by a.scheduled_at, a.id)
    into v_first, v_lengths, v_staff from appointments a where a.group_id = g.id and a.status = 'booked';
  if v_first is null or (g.how = 'custom' and cardinality(v_lengths) > 1) then
    return;
  end if;
  if g.how = 'after' then
    -- One block, from the first pet to the end of the last (a pet cancelled in the middle leaves its gap).
    select array[(extract(epoch from max(a.scheduled_at + make_interval(mins => a.duration_min)) - v_first) / 60)::int]
      into v_lengths from appointments a where a.group_id = g.id and a.status = 'booked';
  end if;
  return query select * from public.group_slots(g.branch_id, p_date, case when g.how = 'after' then 'after' else 'together' end,
                                                v_lengths, v_staff, g.id);
end;
$$;
create function public.group_move_times(p_group uuid, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  v_found boolean := false;
begin
  for a in select * from appointments where group_id = p_group loop
    perform public.booking_mover(a, a.employee_id);
    v_found := true;
  end loop;
  if not v_found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query select * from public.group_times(p_group, p_date);
end;
$$;
-- Shifts every pet by the same time. Used by the staff's move and by the customer's link, after each checked who may.
create function public.shift_group(p_group uuid, p_at timestamptz) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  g booking_groups;
  v_first timestamptz;
begin
  select * into g from booking_groups where id = p_group;
  perform 1 from branches where id = g.branch_id for update;
  perform 1 from appointments where group_id = g.id for update;
  select min(scheduled_at) into v_first from appointments where group_id = g.id and status = 'booked';
  if p_at is null or p_at <= now() or p_at is not distinct from v_first
     or not exists (select 1 from public.group_times(g.id, public.business_day(g.branch_id, p_at)) s where s.starts_at = p_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  update appointments set scheduled_at = scheduled_at + (p_at - v_first),
    business_date = public.business_day(branch_id, scheduled_at + (p_at - v_first)), updated_at = now()
  where group_id = g.id and status = 'booked';
  return v_first;
end;
$$;
create function public.move_group(p_group uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  l appointments;
  m members;
  v_was timestamptz;
  tz text;
begin
  for a in select * from appointments where group_id = p_group order by scheduled_at, id loop
    m := public.booking_mover(a, a.employee_id);
    l := case when l.id is null then a else l end;
  end loop;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_was := public.shift_group(p_group, p_at);
  tz := public.branch_tz(l.branch_id);
  perform public.write_audit(l.business_id, l.branch_id, m.id, 'update', 'appointment', l.id,
    'Moved all pets of ' || coalesce(l.customer_name, 'guest') || ' from ' || to_char(v_was at time zone tz, 'Dy FMDD Mon YYYY HH24:MI')
    || ' to ' || to_char(p_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI') || ' by ' || m.display_name);
end;
$$;

-- ── One message, one alert ──────────────────────────────────────────────────────────────────────────────────────────
-- The pets a message or a page is about: the whole group's that aren't cancelled, or the booking's own. No warnings.
create function public.booking_pets(a public.appointments) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('id', x.id, 'name', t.name, 'kind', t.kind, 'status', x.status, 'scheduled_at', x.scheduled_at,
           'duration_min', x.duration_min, 'ready_at', x.ready_at, 'picked_up_at', x.picked_up_at,
           'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = x.employee_id),
           'services', coalesce((select jsonb_agg(jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor)
                                                  order by l.name_snapshot) from appointment_services l where l.appointment_id = x.id), '[]'))
         order by x.scheduled_at, x.id)
  from appointments x join pets t on t.id = x.pet_id
  where (x.id = a.id or x.group_id = a.group_id) and (x.id = a.id or x.status <> 'cancelled')
$$;
select pg_temp.patch('public.booking_message(uuid)',
$o$    'token', case when a.status = 'booked' then a.booking_token end,$o$,
$n$    'token', case when a.status = 'booked' then
      coalesce((select g.token from booking_groups g where g.id = a.group_id), a.booking_token) end,
    'pets', public.booking_pets(a),$n$);
alter table public.booking_messages drop constraint booking_messages_kind_check;
alter table public.booking_messages add constraint booking_messages_kind_check
  check (kind in ('confirmed', 'reminder', 'changed', 'hours', 'cancelled', 'ready'));
select pg_temp.patch('public.log_booking_message(uuid,text,text)',
$o$not (a.status = 'cancelled' and p_kind = 'cancelled') then$o$,
$n$not (a.status = 'cancelled' and p_kind = 'cancelled')
     and not (p_kind = 'ready' and a.ready_at is not null) then$n$,
$o$('confirmed', 'reminder', 'changed', 'hours', 'cancelled')$o$,
$n$('confirmed', 'reminder', 'changed', 'hours', 'cancelled', 'ready') or (p_kind = 'ready' and a.ready_at is null)$n$);
-- Tomorrow's reminders: one line for a group, on its first booking, naming every pet's services.
select pg_temp.patch('public.tomorrow_bookings(uuid)',
$o$            from appointment_services x where x.appointment_id = a.id),$o$,
$n$            from appointment_services x join appointments y on y.id = x.appointment_id
            where y.id = a.id or (v_all and y.group_id = a.group_id and y.status = 'booked')),$n$,
$o$    where a.branch_id = p_branch and a.business_date = v_day and a.status = 'booked'
$o$,
$n$    where a.branch_id = p_branch and a.business_date = v_day and a.status = 'booked'
      and not (v_all and a.group_id is not null and exists (
        select 1 from appointments y where y.group_id = a.group_id and y.status = 'booked' and y.business_date = v_day
          and (y.scheduled_at, y.id) < (a.scheduled_at, a.id)))
$n$);
-- Alerts for the managers and front desk are kept to one a group: the same key, so nobody gets the second. Each groomer
-- still hears about their own pet. Without a group the key is the one used today.
create function public.alert_key(a public.appointments) returns text
language sql stable set search_path = public as $$
  select case when a.group_id is null then a.id::text else a.group_id || ':' || now() end
$$;
select pg_temp.patch('public.on_booking_created()',
$o$
        new.id, v_data, 'booking:' || new.id, new.scheduled_at);$o$,
$n$
        new.id, v_data, 'booking:' || public.alert_key(new), new.scheduled_at);$n$);
select pg_temp.patch('public.on_appointment_changed()',
$o$'moved-online:' || new.id || ':' || now(),
        new.scheduled_at);$o$,
$n$'moved-online:' || case when new.group_id is null then new.id || ':' || now() else public.alert_key(new) end,
        new.scheduled_at);$n$,
$o$
          new.id, v_data, 'cancelled:' || new.id,$o$,
$n$
          new.id, v_data, 'cancelled:' || public.alert_key(new),$n$,
$o$'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'), true);$o$,
$n$'cancelled:' || public.alert_key(new), greatest(old.scheduled_at, now() + interval '2 hours'), true);$n$,
$o$'arrived:' || new.id, public.branch_day_end(new.branch_id), true);$o$,
$n$'arrived:' || public.alert_key(new), public.branch_day_end(new.branch_id), true);$n$,
$o$'noshow:' || new.id,$o$,
$n$'noshow:' || public.alert_key(new),$n$);

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.book_slots(uuid, date, integer, uuid, uuid, boolean, integer, integer, integer, uuid),
  public.group_slots(uuid, date, text, int[], uuid[], uuid), public.pet_arrival_rule(), public.keep_group_deposit(public.appointments),
  public.group_has_no_show(public.appointments), public.group_times(uuid, date), public.shift_group(uuid, timestamptz),
  public.booking_pets(public.appointments), public.alert_key(public.appointments) from public, anon, authenticated;
revoke all on function public.group_free_times(uuid, date, text, int[], uuid[]), public.save_group_booking(jsonb),
  public.pet_size_preview(uuid, text, text), public.check_in_pets(jsonb), public.pet_ready(uuid, boolean),
  public.pet_picked_up(uuid, boolean), public.cancel_group(uuid, text, boolean, uuid),
  public.group_no_show(uuid, boolean, uuid, text), public.group_move_times(uuid, date), public.move_group(uuid, timestamptz)
  from public, anon;
grant execute on function public.group_free_times(uuid, date, text, int[], uuid[]), public.save_group_booking(jsonb),
  public.pet_size_preview(uuid, text, text), public.check_in_pets(jsonb), public.pet_ready(uuid, boolean),
  public.pet_picked_up(uuid, boolean), public.cancel_group(uuid, text, boolean, uuid),
  public.group_no_show(uuid, boolean, uuid, text), public.group_move_times(uuid, date), public.move_group(uuid, timestamptz)
  to authenticated;
