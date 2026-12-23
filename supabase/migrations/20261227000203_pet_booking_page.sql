-- Release 6A, file 4 of 5: the booking page of a pet salon. The customer types their pets, or picks them when they come
-- through their own private link; a phone number alone never shows anybody's pets. The other salons' page doesn't change.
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

-- ── What the page shows ─────────────────────────────────────────────────────────────────────────────────────────────
-- Pet services belong to pet branches, the others to the others.
select pg_temp.patch('public.booking_length(uuid,uuid[],boolean)',
$o$and s.business_id = p_business and s.status = 'active'$o$,
$n$and s.business_id = p_business and s.status = 'active' and not s.for_pets$n$);
create function public.pet_page_json(p_business uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('small_max_g', s.small_max_g, 'medium_max_g', s.medium_max_g, 'large_max_g', s.large_max_g,
    'weight_unit', s.weight_unit,
    -- "Please bring a valid vaccination record": online booking always works, check-in is what stops.
    'bring_record', s.vaccination_block and cardinality(s.required_dog || s.required_cat) > 0,
    'required_dog', s.required_dog, 'required_cat', s.required_cat)
  from public.pet_settings_of(p_business) s
$$;
select pg_temp.patch('public.public_booking_page(text)',
$o$and (v_home or s.place <> 'home'))), '[]')$o$,
$n$and s.for_pets = (b.mode::text = 'pets')
                                            and (v_home or s.place <> 'home'))), '[]')$n$,
$o$and (v_home or s.place <> 'home')), '[]')$o$,
$n$and s.for_pets = (b.mode::text = 'pets')
                            and (v_home or s.place <> 'home')), '[]')$n$,
$o$'duration_min', s.duration_min)
$o$, $n$'duration_min', s.duration_min)
                                             || case when s.for_pets then public.pet_prices_json(s.id) else '{}'::jsonb end
$n$,
$o$    || case when v_home then jsonb_build_object('home', jsonb_build_object($o$,
$n$    || case when b.mode::text = 'pets' then jsonb_build_object('pets', public.pet_page_json(b.business_id)) else '{}'::jsonb end
    || case when v_home then jsonb_build_object('home', jsonb_build_object($n$);

-- Each pet's length in minutes, in the order sent; nothing when the list or a service isn't right.
create function public.pet_lengths(p_business uuid, p_pets jsonb) returns int[]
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
                               nullif(x ->> 'size', ''), nullif(x ->> 'coat', ''));
    if v_one is null then
      return null;
    end if;
    v_out := v_out || v_one;
  end loop;
  return v_out;
end;
$$;
-- p: {slug, date, how: together|after, employee_id, pets: [{size, coat, service_ids}]}. A groomer picked by name does the
-- pets one after the other; side by side is always "any groomer". The page asks for both and offers what fits.
create function public.public_pet_slots(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_date date := nullif(p ->> 'date', '')::date;
  v_how text := coalesce(p ->> 'how', 'after');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_lengths int[];
  v_rostered boolean;
begin
  if b.id is null or b.mode::text <> 'pets' or v_date is null or v_date < public.branch_today(b.id)
     or v_date > public.branch_today(b.id) + 30 or v_how not in ('together', 'after') then
    return;
  end if;
  v_lengths := public.pet_lengths(b.business_id, p -> 'pets');
  if v_lengths is null or (v_how = 'together' and v_employee is not null and cardinality(v_lengths) > 1) then
    return;
  end if;
  if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    return;
  end if;
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at
    from public.group_slots(b.id, v_date, case when cardinality(v_lengths) = 1 then 'after' else v_how end, v_lengths,
                            array_fill(v_employee, array[cardinality(v_lengths)])) s
    where s.starts_at >= now() + interval '30 minutes'
      and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;

-- ── The customer's own pets, only through their private link ────────────────────────────────────────────────────────
-- The customer a link belongs to: the link of one booking, or of a group.
create function public.link_customer(p_token text) returns uuid
language sql stable security definer set search_path = public as $$
  select public.customer_now(x.business_id, x.customer_id)
  from (select business_id, customer_id from appointments where booking_token = p_token
        union all select business_id, customer_id from booking_groups where token = p_token) x
  where p_token ~ '^[A-Za-z0-9_-]{24}$' limit 1
$$;
-- Name, kind, breed, size and coat. Never warnings, notes, allergies or anything about the owner.
create function public.public_pets(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'breed', t.breed, 'size', t.size,
                                               'coat', t.coat) order by t.created_at, t.id), '[]')
  from pets t where t.customer_id = public.link_customer(p_token) and t.gone_at is null
$$;

-- p: {slug, starts_at, how, employee_id, name, phone, notes, language, link, pets: [{pet_id | name, kind, breed, size, coat,
-- service_ids}]}. All pets are booked, or none. The checks are those of today's online booking.
create function public.public_book_pets(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_pets jsonb := coalesce(p -> 'pets', '[]');
  v_how text := coalesce(p ->> 'how', 'after');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_at timestamptz := nullif(p ->> 'starts_at', '')::timestamptz;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text;
  v_digits text;
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_lengths int[];
  c customers;
  t pets;
  x jsonb;
  g booking_groups;
  v_used uuid[] := '{}';
  v_start timestamptz;
  v_id uuid;
  v_token text;
  v_size text;
  v_coat text;
  i int := 0;
begin
  if b.id is null or b.mode::text <> 'pets' then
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
  v_digits := regexp_replace(v_phone, '\D', '', 'g');
  if char_length(coalesce(v_notes, '')) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  v_lengths := public.pet_lengths(b.business_id, v_pets);
  if v_lengths is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  if v_at is null or not exists (select 1 from public.public_pet_slots(p || jsonb_build_object('date', public.business_day(b.id, v_at))) s
                                 where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  -- Against floods, as today: 3 upcoming online bookings per phone number (a group is one), 30 pets an hour per branch.
  if (select count(distinct coalesce(a.group_id, a.id)) from appointments a join customers cu on cu.id = a.customer_id
      where a.business_id = b.business_id and a.source = 'app' and a.status = 'booked' and a.scheduled_at > now()
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = right(v_digits, 9)) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from appointments a where a.branch_id = b.id and a.source = 'app'
      and a.created_at > now() - interval '1 hour') + cardinality(v_lengths) > 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = right(v_digits, 9)
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language) returning * into c;
  elsif v_language is not null and c.language is distinct from v_language then
    update customers set language = v_language where id = c.id;
  end if;
  if cardinality(v_lengths) > 1 then
    insert into booking_groups (business_id, branch_id, customer_id, how) values (b.business_id, b.id, c.id, v_how) returning * into g;
  end if;

  v_start := v_at;
  for x in select * from jsonb_array_elements(v_pets) loop
    i := i + 1;
    t := null;
    v_size := nullif(x ->> 'size', '');
    v_coat := nullif(x ->> 'coat', '');
    if nullif(x ->> 'pet_id', '') is not null then
      -- Picked from the list: only with the link of this very customer.
      if public.link_customer(p ->> 'link') is distinct from c.id then
        raise exception 'pet_not_found' using errcode = 'P0002';
      end if;
      select * into t from pets where id = (x ->> 'pet_id')::uuid and customer_id = c.id and gone_at is null;
      if t.id is null then
        raise exception 'pet_not_found' using errcode = 'P0002';
      end if;
    else
      if length(btrim(coalesce(x ->> 'name', ''))) not between 1 and 40 or coalesce(x ->> 'kind', '') not in ('dog', 'cat', 'other')
         or length(btrim(coalesce(x ->> 'breed', ''))) > 60 then
        raise exception 'pet_required' using errcode = '22023';
      end if;
      -- The same name and kind is the pet the salon already knows. What the salon wrote about it is neither changed nor
      -- shown: the groomer confirms the size at check-in.
      select * into t from pets where customer_id = c.id and gone_at is null and kind = x ->> 'kind'
        and lower(btrim(name)) = lower(btrim(x ->> 'name')) and id <> all (v_used) order by created_at limit 1;
      if t.id is null then
        if (select count(*) from pets where customer_id = c.id and gone_at is null) >= 30 then
          raise exception 'too_many_pets' using errcode = '22023';
        end if;
        insert into pets (business_id, customer_id, name, kind, breed, size, coat)
        values (b.business_id, c.id, btrim(x ->> 'name'), x ->> 'kind', nullif(btrim(x ->> 'breed'), ''), v_size, v_coat)
        returning * into t;
      end if;
    end if;
    if t.id = any (v_used) then
      raise exception 'pet_twice' using errcode = '22023';
    end if;
    v_used := v_used || t.id;
    if t.kind = 'dog' and v_size is null then
      raise exception 'size_required' using errcode = '22023';
    end if;
    insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date,
                              duration_min, employee_id, notes, language, group_id, pet_id, pet_size, pet_coat)
    values (b.business_id, b.id, c.id, c.name, 'app', 'booked', v_start, public.business_day(b.id, v_start), v_lengths[i],
            v_employee, case when i = 1 then v_notes end, v_language, g.id, t.id, v_size, v_coat)
    returning id, booking_token into v_id, v_token;
    insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
    select v_id, s.id, s.name, v_employee, q.minutes, q.price_minor
    from services s cross join lateral public.pet_price(s.id, v_size, v_coat) q
    where s.id in (select jsonb_array_elements_text(x -> 'service_ids')::uuid);
    perform public.write_audit(b.business_id, b.id, null, 'create', 'appointment', v_id, 'Booked online: ' || c.name);
    if v_how = 'after' then
      v_start := v_start + make_interval(mins => v_lengths[i]);
    end if;
  end loop;
  return jsonb_build_object('token', coalesce(g.token, v_token), 'scheduled_at', v_at, 'group', g.id is not null);
end;
$$;

-- ── The customer's link ─────────────────────────────────────────────────────────────────────────────────────────────
-- One pet: today's page, with the pet's name on it.
select pg_temp.patch('public.public_booking(text)',
$o$                 from home_visits h where h.appointment_id = a.id), '{}'::jsonb);$o$,
$n$                 from home_visits h where h.appointment_id = a.id), '{}'::jsonb)
    || case when a.pet_id is not null then jsonb_build_object('pets', public.booking_pets(a)) else '{}'::jsonb end;$n$);
-- Several: today's page of the first booking still open (the salon, its rules, what the customer has left), and all pets.
create function public.public_group(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  a appointments;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into g from booking_groups where token = p_token;
  select * into a from appointments where group_id = g.id and booking_token is not null
  order by (status = 'cancelled'), (status = 'no_show'), scheduled_at, id limit 1;
  if a.id is null then
    return null;
  end if;
  return public.public_booking(a.booking_token) - 'services' - 'staff_name' - 'duration_min'
    || jsonb_build_object('pets', coalesce(public.booking_pets(a), '[]'),
         'can_change', g.how <> 'custom' and not exists (select 1 from appointments x where x.group_id = g.id
                         and x.status in ('waiting', 'in_progress', 'completed'))
                       and not exists (select 1 from appointments x where x.group_id = g.id and x.status = 'booked'
                                         and not public.customer_may_change(x)) and a.status = 'booked');
end;
$$;
-- One pet, or all of them when no booking is named. The salon's cancelling rule is checked for each, as today.
create function public.public_group_cancel(p_token text, p_booking uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_token text;
  n int := 0;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  for v_token in select a.booking_token from appointments a join booking_groups g on g.id = a.group_id
                 where g.token = p_token and a.status = 'booked' and (p_booking is null or a.id = p_booking)
                 order by a.scheduled_at, a.id loop
    perform public.public_booking_cancel(v_token);
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
create function public.public_group_times(p_token text, p_date date) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  g booking_groups;
  v_first timestamptz;
  v_rostered boolean;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into g from booking_groups where token = p_token;
  if g.id is null or p_date is null or p_date < public.branch_today(g.branch_id) or p_date > public.branch_today(g.branch_id) + 30
     or not coalesce((public.public_group(p_token) ->> 'can_change')::boolean, false) then
    return;
  end if;
  select min(a.scheduled_at) into v_first from appointments a where a.group_id = g.id and a.status = 'booked';
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = g.branch_id and e.active);
  return query select s.slot, s.starts_at from public.group_times(g.id, p_date) s
    where s.starts_at >= now() + interval '30 minutes' and s.starts_at <> v_first
      and (v_rostered or public.hours_known(g.branch_id, p_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;
create function public.public_group_move(p_token text, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g booking_groups;
  a appointments;
  v_was timestamptz;
  tz text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into g from booking_groups where token = p_token;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not coalesce((public.public_group(p_token) ->> 'can_change')::boolean, false) then
    raise exception 'too_late_to_change' using errcode = '22023';
  end if;
  perform 1 from branches where id = g.branch_id for update;
  if p_at is null or not exists (select 1 from public.public_group_times(p_token, public.business_day(g.branch_id, p_at)) s
                                 where s.starts_at = p_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  v_was := public.shift_group(g.id, p_at);
  select * into a from appointments where group_id = g.id and status = 'booked' order by scheduled_at, id limit 1;
  tz := public.branch_tz(g.branch_id);
  perform public.write_audit(g.business_id, g.branch_id, null, 'update', 'appointment', a.id,
    'All pets moved online by ' || coalesce(a.customer_name, 'the customer') || ' from '
    || to_char(v_was at time zone tz, 'Dy FMDD Mon YYYY HH24:MI') || ' to ' || to_char(p_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI'));
  return jsonb_build_object('scheduled_at', p_at);
end;
$$;

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.pet_page_json(uuid), public.pet_lengths(uuid, jsonb), public.link_customer(text) from public, anon, authenticated;
revoke all on function public.public_pet_slots(jsonb), public.public_pets(text), public.public_book_pets(jsonb), public.public_group(text),
  public.public_group_cancel(text, uuid), public.public_group_times(text, date), public.public_group_move(text, timestamptz) from public;
grant execute on function public.public_pet_slots(jsonb), public.public_pets(text), public.public_book_pets(jsonb), public.public_group(text),
  public.public_group_cancel(text, uuid), public.public_group_times(text, date), public.public_group_move(text, timestamptz)
  to anon, authenticated;
