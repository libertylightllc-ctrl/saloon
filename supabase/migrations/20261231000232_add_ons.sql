-- Release 7 A-1, part 2 of 4: Add-Ons (the owner's plan, 27 Dec 2026).
--   Extras of a service, in groups: "Hair length" (choose one), "Extras" (any). Each has a price and minutes. The price and
--   name are kept on the booking as they were. At checkout an add-on is a line of its own under its service: the same tax and
--   person, never covered by a package or membership, and never counted as one more service done.
-- No row is changed. A booking or a sale without add-ons gives exactly what it gave before.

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

-- ── 1. The tables ───────────────────────────────────────────────────────────────────────────────────────────────────
create table public.service_option_groups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  pick text not null check (pick in ('one', 'any')),
  required boolean not null default false,          -- the booking page asks for it before a time can be picked
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index service_option_groups_service on public.service_option_groups (service_id);
create table public.service_options (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  group_id uuid not null references public.service_option_groups (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  price_minor bigint not null default 0 check (price_minor >= 0),
  minutes int not null default 0 check (minutes between 0 and 300),
  active boolean not null default true,             -- switched off, never deleted, once it was booked or sold
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index service_options_group on public.service_options (group_id);
create table public.appointment_options (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  service_id uuid not null references public.services (id),
  option_id uuid not null references public.service_options (id),
  name_snapshot text not null,                      -- as booked
  price_minor bigint not null check (price_minor >= 0),
  minutes int not null check (minutes >= 0),
  unique (appointment_id, service_id, option_id)
);
create index appointment_options_option on public.appointment_options (option_id);
alter table public.sale_lines
  add column option_id uuid references public.service_options (id),
  add column option_of uuid references public.sale_lines (id) on delete cascade,   -- the line of its service
  add constraint sale_lines_option check ((option_id is null) = (option_of is null) and (option_id is null or kind = 'custom'));
create index sale_lines_option_idx on public.sale_lines (option_id) where option_id is not null;
create index sale_lines_option_of_idx on public.sale_lines (option_of) where option_of is not null;

alter table public.service_option_groups enable row level security;
alter table public.service_options enable row level security;
alter table public.appointment_options enable row level security;
revoke all on public.service_option_groups, public.service_options, public.appointment_options from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.service_option_groups, public.service_options,
  public.appointment_options from authenticated;
grant select on public.service_option_groups, public.service_options, public.appointment_options to authenticated;
create policy "members read add-on groups" on public.service_option_groups for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
create policy "members read add-ons" on public.service_options for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
-- Whoever may see the booking sees its add-ons.
create policy "queue reads booked add-ons" on public.appointment_options for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id));
create trigger service_option_groups_broadcast after insert or update or delete on public.service_option_groups
  for each row execute function public.broadcast_change('business');
create trigger service_options_broadcast after insert or update or delete on public.service_options
  for each row execute function public.broadcast_change('business');

-- ── 2. Helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- A list of ids inside a request: none when it is missing.
create function public.json_ids(p jsonb) returns uuid[]
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) = 'array' then array(select distinct x::uuid from jsonb_array_elements_text(p) x) else '{}'::uuid[] end
$$;

-- What one service costs and takes: the usual price and time, or those at the customer's home. (Part 3 adds the person.)
create function public.service_quote(p_service uuid, p_employee uuid default null, p_home boolean default false)
returns table (price_minor bigint, minutes int)
language sql stable security definer set search_path = public as $$
  select coalesce(case when p_home then s.home_price_minor end, s.price_minor),
         coalesce(case when p_home then s.home_duration_min end, s.duration_min, 0)
  from services s where s.id = p_service
$$;

-- The minutes the chosen add-ons add; only those of the services asked for count.
create function public.options_minutes(p_business uuid, p_services uuid[], p_options uuid[]) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(o.minutes), 0)::int
  from service_options o join service_option_groups g on g.id = o.group_id
  where o.id = any (p_options) and g.service_id = any (p_services) and o.business_id = p_business and o.active
$$;

-- Are these add-ons on offer for these services? One of a "choose one" group; p_ask: a group the page must ask is answered.
create function public.check_options(p_business uuid, p_services uuid[], p_options uuid[], p_ask boolean) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if (select count(*) from service_options o join service_option_groups g on g.id = o.group_id
      where o.id = any (p_options) and g.service_id = any (p_services) and o.business_id = p_business and o.active)
     <> (select count(distinct x) from unnest(p_options) x) then
    raise exception 'option_unavailable' using errcode = '22023';
  end if;
  if exists (select 1 from service_options o join service_option_groups g on g.id = o.group_id
             where o.id = any (p_options) and g.pick = 'one' group by g.id having count(*) > 1) then
    raise exception 'option_one_only' using errcode = '22023';
  end if;
  if p_ask and exists (select 1 from service_option_groups g
                       where g.service_id = any (p_services) and g.business_id = p_business and g.required
                         and exists (select 1 from service_options o where o.group_id = g.id and o.active)
                         and not exists (select 1 from service_options o where o.group_id = g.id and o.id = any (p_options))) then
    raise exception 'option_required' using errcode = '22023';
  end if;
end;
$$;

-- Written on a booking, with today's names and prices.
create function public.add_booking_options(p_appointment uuid, p_options uuid[]) returns void
language sql security definer set search_path = public as $$
  insert into appointment_options (business_id, appointment_id, service_id, option_id, name_snapshot, price_minor, minutes)
  select o.business_id, p_appointment, g.service_id, o.id, o.name, o.price_minor, o.minutes
  from service_options o join service_option_groups g on g.id = o.group_id
  join appointment_services x on x.appointment_id = p_appointment and x.service_id = g.service_id
  where o.id = any (p_options) and o.active
  on conflict do nothing
$$;
create function public.booked_options_min(p_appointment uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(minutes), 0)::int from appointment_options where appointment_id = p_appointment
$$;
create function public.booked_options_minor(p_appointment uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(price_minor), 0)::bigint from appointment_options where appointment_id = p_appointment
$$;

-- "Haircut (Long Hair, Wash)" for messages and lists; just the name without add-ons.
create function public.service_label(x appointment_services) returns text
language sql stable security definer set search_path = public as $$
  select x.name_snapshot || coalesce(' (' || (select string_agg(o.name_snapshot, ', ' order by o.name_snapshot) from appointment_options o
                                              where o.appointment_id = x.appointment_id and o.service_id = x.service_id) || ')', '')
$$;
-- The add-ons of a booked service, for the pages that list prices; nothing without add-ons.
create function public.booked_options_json(x appointment_services) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('options', jsonb_agg(jsonb_build_object('name', o.name_snapshot, 'price_minor', o.price_minor)
                                                                  order by o.name_snapshot))
                   from appointment_options o where o.appointment_id = x.appointment_id and o.service_id = x.service_id
                   having count(*) > 0), '{}'::jsonb)
$$;
-- What the page offers for a service; nothing without add-ons.
create function public.service_options_json(p_service uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('options', jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'pick', g.pick,
                            'required', g.required, 'items', i.items) order by g.sort, g.name, g.id))
                   from service_option_groups g
                   cross join lateral (select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'price_minor', o.price_minor,
                                                          'minutes', o.minutes) order by o.sort, o.name, o.id) as items
                                       from service_options o where o.group_id = g.id and o.active) i
                   where g.service_id = p_service and i.items is not null having count(*) > 0), '{}'::jsonb)
$$;

-- ── 3. The owner's list ─────────────────────────────────────────────────────────────────────────────────────────────
create function public.save_service_options(p_service uuid, p_groups jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
  g jsonb;
  o jsonb;
  v_group uuid;
  v_option uuid;
  v_groups uuid[] := '{}';
  v_options uuid[] := '{}';
  v_before jsonb;
  i int := 0;
  k int;
begin
  select * into sv from services where id = p_service for update;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  perform public.require_plan(sv.business_id);
  if jsonb_typeof(p_groups) is distinct from 'array' or jsonb_array_length(p_groups) > 10 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  v_before := public.service_options_json(sv.id);
  for g in select * from jsonb_array_elements(p_groups) loop
    i := i + 1;
    if length(btrim(coalesce(g ->> 'name', ''))) not between 1 and 40 or coalesce(g ->> 'pick', '') not in ('one', 'any')
       or jsonb_typeof(g -> 'items') is distinct from 'array' or jsonb_array_length(g -> 'items') not between 1 and 20 then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_group := nullif(g ->> 'id', '')::uuid;
    if v_group is null then
      insert into service_option_groups (business_id, service_id, name, pick, required, sort)
      values (sv.business_id, sv.id, btrim(g ->> 'name'), g ->> 'pick', coalesce((g ->> 'required')::boolean, false), i)
      returning id into v_group;
    else
      update service_option_groups set name = btrim(g ->> 'name'), pick = g ->> 'pick',
        required = coalesce((g ->> 'required')::boolean, false), sort = i
      where id = v_group and service_id = sv.id;
      if not found then
        raise exception 'not_found' using errcode = 'P0002';
      end if;
    end if;
    v_groups := v_groups || v_group;
    k := 0;
    for o in select * from jsonb_array_elements(g -> 'items') loop
      k := k + 1;
      if length(btrim(coalesce(o ->> 'name', ''))) not between 1 and 40 or coalesce((o ->> 'price_minor')::bigint, 0) < 0
         or coalesce((o ->> 'minutes')::int, 0) not between 0 and 300 then
        raise exception 'invalid_input' using errcode = '22023';
      end if;
      v_option := nullif(o ->> 'id', '')::uuid;
      if v_option is null then
        insert into service_options (business_id, group_id, name, price_minor, minutes, sort)
        values (sv.business_id, v_group, btrim(o ->> 'name'), coalesce((o ->> 'price_minor')::bigint, 0), coalesce((o ->> 'minutes')::int, 0), k)
        returning id into v_option;
      else
        update service_options set name = btrim(o ->> 'name'), price_minor = coalesce((o ->> 'price_minor')::bigint, 0),
          minutes = coalesce((o ->> 'minutes')::int, 0), active = true, sort = k
        where id = v_option and group_id = v_group;
        if not found then
          raise exception 'not_found' using errcode = 'P0002';
        end if;
      end if;
      v_options := v_options || v_option;
    end loop;
  end loop;
  -- Taken off the list: gone if it was never used, else switched off, so old bookings and receipts keep it.
  delete from service_options x using service_option_groups y
  where y.id = x.group_id and y.service_id = sv.id and not x.id = any (v_options)
    and not exists (select 1 from appointment_options u where u.option_id = x.id)
    and not exists (select 1 from sale_lines u where u.option_id = x.id);
  update service_options x set active = false from service_option_groups y
  where y.id = x.group_id and y.service_id = sv.id and not x.id = any (v_options) and x.active;
  delete from service_option_groups y where y.service_id = sv.id and not y.id = any (v_groups)
    and not exists (select 1 from service_options x where x.group_id = y.id);
  perform public.write_audit(sv.business_id, null, m.id, 'update', 'service', sv.id, 'Changed the add-ons of ' || sv.name,
    v_before, public.service_options_json(sv.id));
end;
$$;

-- ── 4. Free times and bookings ──────────────────────────────────────────────────────────────────────────────────────
-- How long a visit is: the services as before, and the add-ons.
create function public.visit_length(p_business uuid, p_services uuid[], p_home boolean, p_employee uuid, p_options uuid[])
returns table (minutes int, needs_room boolean)
language sql stable security definer set search_path = public as $$
  select case when sum(x.len) + public.options_minutes(p_business, p_services, p_options) > 0
              then sum(x.len)::int + public.options_minutes(p_business, p_services, p_options) else 30 end, bool_or(x.room)
  from (select q.minutes + s.buffer_min as len, s.requires_room and not p_home as room
        from services s cross join lateral public.service_quote(s.id, p_employee, p_home) q
        where s.id = any (p_services) and s.business_id = p_business and s.status = 'active' and not s.for_pets
          and s.place in ('both', case when p_home then 'home' else 'salon' end)) x
  having count(*) = cardinality(p_services) and cardinality(p_services) > 0
$$;

-- The page's free times, moved here line by line from public_booking_slots, with the add-ons in the length.
create function public.booking_times(p_branch uuid, p_date date, p_services uuid[], p_employee uuid, p_home boolean, p_options uuid[])
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  v_len int;
  v_room boolean;
  v_rostered boolean;
  v_travel int := 0;
  v_notice int;
begin
  select * into b from branches where id = p_branch;
  if b.id is null or p_date is null or p_date < public.branch_today(b.id) or p_date > public.branch_today(b.id) + public.book_days(b.id) then
    return;
  end if;
  if p_home then
    if not public.home_on(b.id) then
      return;
    end if;
    v_travel := public.home_travel_min(b.id);
  end if;
  select l.minutes, l.needs_room into v_len, v_room
  from public.visit_length(b.business_id, p_services, coalesce(p_home, false), p_employee, p_options) l;
  if v_len is null then
    return;
  end if;
  if p_employee is not null and not exists (select 1 from employees e where e.id = p_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    return;
  end if;
  v_notice := public.book_notice(b.id);
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.book_slots(b.id, p_date, v_len, p_employee, null, false, v_travel, v_travel) s
    where s.available and s.starts_at >= now() + make_interval(mins => v_notice + v_travel)
      and (v_rostered or public.hours_known(b.id, p_date) or s.slot between '09:00' and '23:30')
      and (not (v_room and public.mode_uses_rooms(b.mode)) or public.free_room(b.id, s.starts_at, v_len) is not null)
    order by s.starts_at;
end;
$$;
create function public.public_booking_times(p_slug text, p_date date, p_services uuid[], p_employee uuid default null,
                                            p_home boolean default false, p_options uuid[] default '{}')
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p_slug);
begin
  if b.id is not null then
    return query select * from public.booking_times(b.id, p_date, p_services, p_employee, p_home, coalesce(p_options, '{}'));
  end if;
end;
$$;
-- An app or page opened before this update still asks here.
create or replace function public.public_booking_slots(p_slug text, p_date date, p_services uuid[], p_employee uuid default null, p_home boolean default false)
returns table (slot text, starts_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from public.public_booking_times(p_slug, p_date, p_services, p_employee, p_home, '{}')
$$;

select pg_temp.patch('public.public_book(jsonb)',
  $o$  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
$o$, $n$  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_options uuid[] := public.json_ids(p -> 'option_ids');
$n$,
  $o$from public.booking_length(b.business_id, v_services, v_home) l;$o$,
  $n$from public.visit_length(b.business_id, v_services, v_home, v_employee, v_options) l;$n$,
  $o$  if v_at is null or not exists (
    select 1 from public.public_booking_slots(p ->> 'slug', public.business_day(b.id, v_at), v_services, v_employee, v_home) s$o$,
  $n$  perform public.check_options(b.business_id, v_services, v_options, true);
  if v_at is null or not exists (
    select 1 from public.booking_times(b.id, public.business_day(b.id, v_at), v_services, v_employee, v_home, v_options) s$n$,
  $o$  select v_id, s.id, s.name, v_employee, coalesce(case when v_home then s.home_duration_min end, s.duration_min, 0),
         coalesce(case when v_home then s.home_price_minor end, s.price_minor)
  from services s where s.id = any (v_services);$o$,
  $n$  select v_id, s.id, s.name, v_employee, q.minutes, q.price_minor
  from services s cross join lateral public.service_quote(s.id, v_employee, v_home) q where s.id = any (v_services);
  perform public.add_booking_options(v_id, v_options);$n$);

-- The team's booking or walk-in. Nothing is asked for: an app opened before this update sends no add-ons.
select pg_temp.patch('public.create_appointment(jsonb)',
  $o$jsonb_array_elements_text(coalesce(p -> 'service_ids', '[]'))::uuid), '{}');
begin$o$, $n$jsonb_array_elements_text(coalesce(p -> 'service_ids', '[]'))::uuid), '{}');
  v_option_ids uuid[] := public.json_ids(p -> 'option_ids');   -- Release 7: add-ons
begin$n$,
  $o$    v_duration := v_duration + coalesce(case when v_pets then (select x.minutes from public.pet_price(s.id, v_size, v_coat, v_home) x)
                                             when v_home then s.home_duration_min end, s.duration_min, 0) + s.buffer_min;$o$,
  $n$    v_duration := v_duration + case when v_pets then coalesce((select x.minutes from public.pet_price(s.id, v_size, v_coat, v_home) x), s.duration_min, 0)
                                    else (select q.minutes from public.service_quote(s.id, v_employee, v_home) q) end + s.buffer_min;$n$,
  $o$  if v_duration = 0 then$o$,
  $n$  perform public.check_options(b.business_id, v_service_ids, v_option_ids, false);
  v_duration := v_duration + public.options_minutes(b.business_id, v_service_ids, v_option_ids);
  if v_duration = 0 then$n$,
  $o$jsonb_build_object('service_ids', to_jsonb(v_service_ids),$o$,
  $n$jsonb_build_object('service_ids', to_jsonb(v_service_ids), 'option_ids', to_jsonb(v_option_ids),$n$,
  $o$  select v_id, s2.id, s2.name, v_employee, coalesce(case when v_pets then (select x.minutes from public.pet_price(s2.id, v_size, v_coat, v_home) x)
                                                      when v_home then s2.home_duration_min end, s2.duration_min, 0),
         coalesce(case when v_pets then (select x.price_minor from public.pet_price(s2.id, v_size, v_coat, v_home) x)
                       when v_home then s2.home_price_minor end, s2.price_minor)
  from services s2 where s2.id = any (v_service_ids);$o$,
  $n$  select v_id, s2.id, s2.name, v_employee, case when v_pets then coalesce((select x.minutes from public.pet_price(s2.id, v_size, v_coat, v_home) x), s2.duration_min, 0) else q.minutes end,
         case when v_pets then coalesce((select x.price_minor from public.pet_price(s2.id, v_size, v_coat, v_home) x), s2.price_minor) else q.price_minor end
  from services s2 cross join lateral public.service_quote(s2.id, v_employee, v_home) q where s2.id = any (v_service_ids);
  perform public.add_booking_options(v_id, v_option_ids);$n$);

-- Pets: the add-ons' minutes are the groomer's, after the bath. Each pet has its own.
select pg_temp.patch('public.pet_lengths(uuid,jsonb,boolean)',
  $o$    v_out := v_out || v_one;$o$,
  $n$    v_out := v_out || (v_one + public.options_minutes(p_business, public.json_ids(x -> 'service_ids'), public.json_ids(x -> 'option_ids')));$n$);
select pg_temp.patch('public.pet_wants(uuid,jsonb,text,timestamptz,boolean,boolean)',
  $o$    -- The same person for both parts is one person doing it all.$o$,
  $n$    q.minutes := q.minutes + public.options_minutes(p_business, public.json_ids(x -> 'service_ids'), public.json_ids(x -> 'option_ids'));
    -- The same person for both parts is one person doing it all.$n$);
select pg_temp.patch('public.public_book_pets(jsonb)',
  $o$  if v_at is null or not exists (select 1 from public.public_pet_slots($o$,
  $n$  for x in select * from jsonb_array_elements(v_pets) loop
    perform public.check_options(b.business_id, public.json_ids(x -> 'service_ids'), public.json_ids(x -> 'option_ids'), true);
  end loop;
  if v_at is null or not exists (select 1 from public.public_pet_slots($n$,
  $o$    where s.id in (select jsonb_array_elements_text(x -> 'service_ids')::uuid);$o$,
  $n$    where s.id in (select jsonb_array_elements_text(x -> 'service_ids')::uuid);
    perform public.add_booking_options(v_id, public.json_ids(x -> 'option_ids'));$n$);
select pg_temp.patch('public.save_group_booking(jsonb)',
  $o$      'service_ids', x -> 'service_ids', 'employee_id'$o$, $n$      'service_ids', x -> 'service_ids', 'option_ids', x -> 'option_ids', 'employee_id'$n$);
-- A pet measured at check-in: the time follows the real size, and its add-ons stay.
select pg_temp.patch('public.check_in_pets(jsonb)',
  $o$greatest(sum(l.duration_min + s.buffer_min)::int, 5)$o$, $n$greatest(sum(l.duration_min + s.buffer_min)::int + public.booked_options_min(a.id), 5)$n$);
select pg_temp.patch('public.pet_size_preview(uuid,text,text)',
  $o$  if a.bath_min is not null then
    a.pet_size := p_size;$o$, $n$  v_minutes := v_minutes + public.booked_options_min(a.id);
  v_price := v_price + public.booked_options_minor(a.id);
  if a.bath_min is not null then
    a.pet_size := p_size;$n$,
  $o$'price_before', (select coalesce(sum(price_minor), 0) from appointment_services where appointment_id = a.id),$o$,
  $n$'price_before', (select coalesce(sum(price_minor), 0) from appointment_services where appointment_id = a.id) + public.booked_options_minor(a.id),$n$);
-- Home visits: the smallest order of an area counts the add-ons too.
select pg_temp.patch('public.set_home_visit(uuid,jsonb,uuid,member_role)',
  $o$    if v_order < ar.min_order_minor then$o$,
  $n$    v_order := v_order + (select coalesce(sum(public.booked_options_minor(o.id)), 0) from appointments o
                          where o.id = a.id or (a.group_id is not null and o.group_id = a.group_id and o.status not in ('cancelled', 'no_show')));
    if v_order < ar.min_order_minor then$n$);

-- Where a booking's services are named or priced.
select pg_temp.patch('public.public_booking_page(text)',
  $o$then public.pet_prices_json(s.id) else '{}'::jsonb end
$o$, $n$then public.pet_prices_json(s.id) else '{}'::jsonb end || public.service_options_json(s.id)
$n$);
select pg_temp.patch('public.public_booking(text)',
  $o$jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor)$o$,
  $n$jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor) || public.booked_options_json(x)$n$);
select pg_temp.patch('public.booking_pets(appointments)',
  $o$jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor)$o$,
  $n$jsonb_build_object('name', l.name_snapshot, 'price_minor', l.price_minor) || public.booked_options_json(l)$n$);
select pg_temp.patch('public.home_visits_on(uuid,date,uuid)',
  $o$jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor)$o$,
  $n$jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor) || public.booked_options_json(x)$n$);
select pg_temp.patch('public.booking_message(uuid)',
  $o$jsonb_agg(x.name_snapshot order by x.name_snapshot)$o$, $n$jsonb_agg(public.service_label(x) order by x.name_snapshot)$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
  $o$string_agg(x.name_snapshot, ', ' order by x.name_snapshot)$o$, $n$string_agg(public.service_label(x), ', ' order by x.name_snapshot)$n$);

-- ── 5. Checkout ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- A line of the app may name its add-ons (option_ids). The server makes their lines, after the lines sent, so the numbers of
-- the lines stay as the app sent them. A booked add-on costs what the booking showed.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$    pet_id uuid, pet_size text,  -- Release 6
$o$, $n$    pet_id uuid, pet_size text,  -- Release 6
    options uuid[], appt uuid, booked boolean, option_id uuid, option_of int,  -- Release 7: add-ons, and the line of their service
$n$,
  $o$from_line, own_discount, benefit, pet_id, pet_size, bather, bath_bps)
    values (v_idx, v_kind::sale_line_kind,$o$,
  $n$from_line, own_discount, benefit, pet_id, pet_size, bather, bath_bps, options, appt, booked)
    values (v_idx, v_kind::sale_line_kind,$n$,
  $o$'membership_off' end, v_pet, v_size, v_line_bather, v_line_share);
  end loop;$o$,
  $n$'membership_off' end, v_pet, v_size, v_line_bather, v_line_share,
            case when v_kind in ('service', 'package_use', 'membership_use') then public.json_ids(l -> 'option_ids') end,
            v_line_appt, coalesce((l ->> 'booked')::boolean, false));
  end loop;
  -- Release 7: the add-ons, each on a line of its own: its service's tax and person, no benefit of a package, membership or
  -- stamp card. Kind "custom" with option_id: it earns commission and points as a service, and is never one more service done.
  for pl in select sl.idx, sl.qty, sl.employee_id, sl.pet_id, sl.pet_size, sv.tax_category, sv.sac_code, o.id as option_id,
                   coalesce(ao.name_snapshot, o.name) as name, coalesce(ao.price_minor, o.price_minor) as price
            from _sale_lines sl join services sv on sv.id = sl.service_id
            join service_option_groups g on g.service_id = sl.service_id
            join service_options o on o.group_id = g.id and o.id = any (sl.options)
            left join appointment_options ao on sl.booked and ao.appointment_id = sl.appt and ao.service_id = sl.service_id and ao.option_id = o.id
            where o.active or ao.id is not null
            order by sl.idx, g.sort, o.sort, o.id loop
    v_idx := v_idx + 1;
    insert into _sale_lines (idx, kind, name, qty, unit_price, gross, catalog, employee_id, cat, item_code, pet_id, pet_size, option_id, option_of)
    values (v_idx, 'custom', pl.name, pl.qty, pl.price, round(pl.price * pl.qty)::bigint, pl.price, pl.employee_id, pl.tax_category, pl.sac_code,
            pl.pet_id, pl.pet_size, pl.option_id, pl.idx);
  end loop;
  if (select count(*) from _sale_lines where option_id is not null) <> (select coalesce(sum(cardinality(options)), 0) from _sale_lines) then
    raise exception 'option_unavailable' using errcode = '22023';
  end if;
  if exists (select 1 from _sale_lines sl join service_options o on o.id = sl.option_id join service_option_groups g on g.id = o.group_id
             where g.pick = 'one' group by sl.option_of, g.id having count(*) > 1) then
    raise exception 'option_one_only' using errcode = '22023';
  end if;$n$,
  $o$                          membership_period_id, value_minor, benefit, pet_id)
$o$, $n$                          membership_period_id, value_minor, benefit, pet_id, option_id, option_of)
$n$,
  $o$customer_membership_id, membership_period_id, value, benefit, pet_id
  from _sale_lines order by idx;$o$,
  $n$customer_membership_id, membership_period_id, value, benefit, pet_id,
         option_id, (select y.id from _sale_lines y where y.idx = _sale_lines.option_of)
  from _sale_lines order by idx;$n$);

-- An add-on is never one more service done: Home, the reports and a stylist's own numbers.
create or replace view public.sale_line_people with (security_invoker = true) as
  select l.id as sale_line_id, l.sale_id, l.kind, l.service_id, l.pet_id, l.name_snapshot, l.qty, l.employee_id,
         l.net_minor - coalesce(x.net_minor, 0) as net_minor, l.vat_minor - coalesce(x.vat_minor, 0) as vat_minor,
         l.value_minor - coalesce(x.value_minor, 0) as value_minor, l.commission_bps,
         l.commission_minor - coalesce(x.commission_minor, 0) as commission_minor, l.returned_on, false as bather, l.option_id
  from public.sale_lines l left join public.sale_line_shares x on x.sale_line_id = l.id
  union all
  select l.id, l.sale_id, l.kind, l.service_id, l.pet_id, l.name_snapshot, l.qty, x.employee_id,
         x.net_minor, x.vat_minor, x.value_minor, x.commission_bps, x.commission_minor, l.returned_on, true, l.option_id
  from public.sale_line_shares x join public.sale_lines l on l.id = x.sale_line_id;
select pg_temp.patch('public.dashboard_today(uuid)',
  $o$s2.business_date = v_today and public.is_service_done($o$, $n$s2.business_date = v_today and sl.option_id is null and public.is_service_done($n$,
  $o$filter (where public.is_service_done($o$, $n$filter (where sl.option_id is null and public.is_service_done($n$,
  $o$s.business_date = v_today
           and public.is_service_done($o$, $n$s.business_date = v_today
           and sl.option_id is null and public.is_service_done($n$);
select pg_temp.patch('public.report_staff(uuid,text)',
  $o$                  and public.is_service_done($o$, $n$                  and sl.option_id is null and public.is_service_done($n$);
select pg_temp.patch('public.report_monthly(uuid,text)',
  $o$ and public.is_service_done($o$, $n$ and sl.option_id is null and public.is_service_done($n$);
select pg_temp.patch('public.public_receipt(text)',
  $o$          'kind', l.kind, 'qty', l.qty,$o$, $n$          'id', l.id, 'option_of', l.option_of, 'kind', l.kind, 'qty', l.qty,$n$);

revoke execute on function public.json_ids(jsonb), public.service_quote(uuid, uuid, boolean), public.options_minutes(uuid, uuid[], uuid[]),
  public.check_options(uuid, uuid[], uuid[], boolean), public.add_booking_options(uuid, uuid[]), public.booked_options_min(uuid),
  public.booked_options_minor(uuid), public.service_label(appointment_services), public.booked_options_json(appointment_services),
  public.service_options_json(uuid), public.visit_length(uuid, uuid[], boolean, uuid, uuid[]),
  public.booking_times(uuid, date, uuid[], uuid, boolean, uuid[]) from public, anon, authenticated;
revoke execute on function public.save_service_options(uuid, jsonb), public.public_booking_times(text, date, uuid[], uuid, boolean, uuid[]) from public, anon;
grant execute on function public.save_service_options(uuid, jsonb) to authenticated;
grant execute on function public.public_booking_times(text, date, uuid[], uuid, boolean, uuid[]) to anon, authenticated;
