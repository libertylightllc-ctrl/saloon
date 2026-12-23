-- Release 4, Home Service, part 2 of 4 (plan approved by the owner on 23 Dec 2026): what a salon sets up.
-- * Services at the salon, at home or both, with a price and a time of their own at home.
-- * The branch's pin on the map and its service areas: a circle around the pin or a drawn shape, with a fixed fee or a fee
--   per km or mile, and a minimum order.
-- * A customer's addresses, and the address, fee and travel time each home visit was booked with.
-- * Cash a stylist holds from home visits until it is handed in.
-- Part of Advanced and Team. Off for every branch until its owner turns it on; nothing changes while it is off.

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
  execute v_def;
end;
$patch$;

-- ── The plan ────────────────────────────────────────────────────────────────────────────────────────────────────────
insert into public.advanced_features (feature, sort) values ('home_service', 13);

-- ── Services, packages and memberships ──────────────────────────────────────────────────────────────────────────────
alter table public.services
  add column place text not null default 'salon' check (place in ('salon', 'home', 'both')),
  add column home_price_minor bigint check (home_price_minor >= 0),               -- null: the usual price
  add column home_duration_min int check (home_duration_min between 1 and 1440);  -- null: the usual time
-- Whether it can be used on a home visit. The one a customer bought keeps the rule it was sold with.
alter table public.packages add column at_home boolean not null default true;
alter table public.memberships add column at_home boolean not null default true;
alter table public.customer_packages add column at_home boolean not null default true;
alter table public.customer_memberships add column at_home boolean not null default true;

select pg_temp.patch('public.save_service(jsonb)',
  $o$  -- Earns Stamps: the same list the Loyalty page edits.
$o$, $n$  -- At Salon, At Home or both (Release 4). Offering a service at home is part of Advanced and Team.
  if p ? 'place' then
    if coalesce(p ->> 'place', '') not in ('salon', 'home', 'both') then
      raise exception 'invalid_place' using errcode = '22023';
    end if;
    if coalesce(nullif(p ->> 'home_price_minor', '')::bigint, 0) < 0 then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    if coalesce(nullif(p ->> 'home_duration_min', '')::int, 30) not between 1 and 1440 then
      raise exception 'invalid_duration' using errcode = '22023';
    end if;
    if p ->> 'place' <> 'salon' and public.plan_locks_apply() and not public.plan_has(v_business, 'home_service')
       and p ->> 'place' <> (select place from services where id = v_id) then
      raise exception 'plan_feature: home_service' using errcode = 'PT402';
    end if;
    update services set place = p ->> 'place', home_price_minor = nullif(p ->> 'home_price_minor', '')::bigint,
      home_duration_min = nullif(p ->> 'home_duration_min', '')::int
    where id = v_id;
  end if;

  -- Earns Stamps: the same list the Loyalty page edits.
$n$);
select pg_temp.patch('public.save_package(jsonb)',
  $o$  insert into package_items (package_id, service_id, sessions)
$o$, $n$  if p ? 'at_home' then
    update packages set at_home = coalesce((p ->> 'at_home')::boolean, true) where id = v_id;
  end if;
  insert into package_items (package_id, service_id, sessions)
$n$);
select pg_temp.patch('public.save_membership(jsonb)',
  $o$  if not v_every then
    insert into membership_services$o$, $n$  if p ? 'at_home' then
    update memberships set at_home = coalesce((p ->> 'at_home')::boolean, true) where id = v_id;
  end if;
  if not v_every then
    insert into membership_services$n$);
select pg_temp.patch('public.package_json(uuid)',
  $o$'terms', p.terms,$o$, $n$'terms', p.terms, 'at_home', p.at_home,$n$);
select pg_temp.patch('public.membership_json(uuid)',
  $o$'terms', m.terms,$o$, $n$'terms', m.terms, 'at_home', m.at_home,$n$);

-- ── The branch's pin, and its areas ─────────────────────────────────────────────────────────────────────────────────
alter table public.branches
  add column lat numeric(9, 6) check (lat between -90 and 90),
  add column lng numeric(9, 6) check (lng between -180 and 180),
  add constraint branches_pin check ((lat is null) = (lng is null));

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  shape text not null check (shape in ('radius', 'drawn')),
  radius_m int check (radius_m between 100 and 200000),   -- around the branch's pin
  points jsonb,                                           -- the drawn shape: [[lat, lng], ...]
  fee_kind text not null check (fee_kind in ('fixed', 'per_km', 'per_mile')),
  fee_minor bigint not null check (fee_minor >= 0),
  min_order_minor bigint not null default 0 check (min_order_minor >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((shape = 'radius') = (radius_m is not null)),
  check ((shape = 'drawn') = (points is not null))
);
create index service_areas_branch on public.service_areas (branch_id);

-- ── Addresses ───────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  label text not null default 'home' check (length(btrim(label)) between 1 and 30),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  lines jsonb not null,       -- the country's own fields, by name: street, building, postcode ...
  note text check (length(note) <= 300),
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);
create index customer_addresses_customer on public.customer_addresses (customer_id);

-- One row for each booking at a customer's home.
create table public.home_visits (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  address_id uuid references public.customer_addresses (id) on delete set null,
  address jsonb not null default '{}',   -- as booked; a later change to the customer's address does not change it
  lat numeric(9, 6),
  lng numeric(9, 6),
  area_id uuid references public.service_areas (id) on delete set null,
  distance_m int,                        -- straight line from the branch's pin; null without a pin
  fee_minor bigint not null default 0 check (fee_minor >= 0),
  fee_by_hand boolean not null default false,
  travel_before_min int not null default 0 check (travel_before_min between 0 and 240),
  travel_after_min int not null default 0 check (travel_after_min between 0 and 240),
  on_my_way_at timestamptz,
  arrived_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index home_visits_branch on public.home_visits (branch_id);

-- ── Cash with stylists ──────────────────────────────────────────────────────────────────────────────────────────────
create table public.stylist_cash (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  employee_id uuid not null references public.employees (id),
  sale_id uuid not null unique references public.sales (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  business_date date not null,
  handed_in_on date,
  handed_in_to uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index stylist_cash_held on public.stylist_cash (branch_id) where handed_in_on is null;
create index stylist_cash_employee on public.stylist_cash (employee_id);

-- A salon's two accounts, made when it first turns Home Service on: the first free code from 1050 and from 4300.
create function public.add_home_accounts(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform 1 from businesses where id = p_business for update;
  insert into accounts (business_id, code, name, type, system_key)
  select p_business, c::text, 'Cash with stylists', 'asset', 'stylist_cash' from generate_series(1050, 1099) c
  where not exists (select 1 from accounts a where a.business_id = p_business and a.system_key = 'stylist_cash')
    and not exists (select 1 from accounts a where a.business_id = p_business and a.code = c::text)
  order by c limit 1;
  insert into accounts (business_id, code, name, type, system_key)
  select p_business, c::text, 'Travel fees', 'income', 'travel_fees' from generate_series(4300, 4399) c
  where not exists (select 1 from accounts a where a.business_id = p_business and a.system_key = 'travel_fees')
    and not exists (select 1 from accounts a where a.business_id = p_business and a.code = c::text)
  order by c limit 1;
end;
$$;

-- ── Who sees what ───────────────────────────────────────────────────────────────────────────────────────────────────
-- A stylist sees the address of their own visits only: not a cancelled or missed one, and not after 30 days.
create function public.stylist_home_visit(p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from appointments a join employees e on e.id = a.employee_id join members m on m.id = e.member_id
                 where a.id = p_appointment and m.user_id = auth.uid() and m.active
                   and a.status not in ('cancelled', 'no_show')
                   and a.business_date >= public.branch_today(a.branch_id) - 30)
$$;

alter table public.service_areas enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.home_visits enable row level security;
alter table public.stylist_cash enable row level security;
-- Changed only through functions.
revoke all on public.service_areas, public.customer_addresses, public.home_visits, public.stylist_cash from public, anon;
revoke insert, update, delete, truncate, references, trigger
  on public.service_areas, public.customer_addresses, public.home_visits, public.stylist_cash from authenticated;
create policy "branch reads its areas" on public.service_areas for select to authenticated
  using (branch_id in (select public.my_branch_ids()));
create policy "customer book reads addresses" on public.customer_addresses for select to authenticated
  using (business_id in (select public.my_business_ids_can('manageCustomers')));
create policy "front desk and the visit's stylist read home visits" on public.home_visits for select to authenticated
  using (branch_id in (select public.my_branch_ids())
         and (business_id in (select public.my_business_ids_at('viewQueue', 'yes'))
              or public.stylist_home_visit(appointment_id)));
create policy "closing and the stylist read stylist cash" on public.stylist_cash for select to authenticated
  using ((branch_id in (select public.my_branch_ids()) and business_id in (select public.my_business_ids_can('viewClosing')))
         or employee_id in (select public.my_employee_ids()));

-- New ones stop on Starter. Visits already booked can be finished, paid and their cash handed in.
create trigger service_areas_feature before insert on public.service_areas
  for each row execute function public.gate_feature('home_service');
create trigger customer_addresses_feature before insert on public.customer_addresses
  for each row execute function public.gate_feature('home_service');
create trigger home_visits_feature before insert on public.home_visits
  for each row execute function public.gate_feature('home_service');

-- Whether a salon uses it, for the plan page.
select pg_temp.patch('public.plan_features_used(uuid)',
  $o$role = 'accountant' and active) then 'accountant' end
$o$, $n$role = 'accountant' and active) then 'accountant' end,
    case when exists (select 1 from home_visits where business_id = p_business) then 'home_service' end
$n$);

-- ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Home Service is on at a branch: its owner turned it on, and the salon's plan has it.
create function public.home_on(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((b.settings ->> 'home_service')::boolean, false) and public.plan_has(b.business_id, 'home_service')
  from branches b where b.id = p_branch
$$;
create function public.home_travel_min(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((b.settings ->> 'travel_min')::int, 30) from branches b where b.id = p_branch
$$;

-- Straight-line distance in metres (the usual formula on a round earth). Nothing without both pins.
create function public.distance_m(p_lat1 numeric, p_lng1 numeric, p_lat2 numeric, p_lng2 numeric) returns int
language sql immutable strict set search_path = public as $$
  select round(2 * 6371000 * asin(sqrt(least(1::float8,
           power(sin(radians((p_lat2 - p_lat1)::float8) / 2), 2)
           + cos(radians(p_lat1::float8)) * cos(radians(p_lat2::float8))
             * power(sin(radians((p_lng2 - p_lng1)::float8) / 2), 2)))))::int
$$;
-- An area's fee for a distance. Counted to one decimal of a km or mile, as it is shown, so the sum can be checked.
create function public.travel_fee_for(p_kind text, p_fee bigint, p_distance int) returns bigint
language sql immutable set search_path = public as $$
  select case p_kind when 'per_km' then round(p_fee * round(p_distance / 1000.0, 1))
                     when 'per_mile' then round(p_fee * round(p_distance / 1609.344, 1))
                     else p_fee end::bigint
$$;
-- A pin inside a drawn shape. The edge counts as inside.
create function public.inside_shape(p_points jsonb, p_lat numeric, p_lng numeric) returns boolean
language sql immutable set search_path = public as $$
  select ('(' || string_agg('(' || (x ->> 1) || ',' || (x ->> 0) || ')', ',' order by o) || ')')::polygon
         @> point(p_lng::float8, p_lat::float8)
  from jsonb_array_elements(p_points) with ordinality y(x, o)
$$;
-- The area a pin falls in. In two at once: the one with the lower fee.
create function public.area_for(p_branch uuid, p_lat numeric, p_lng numeric)
returns table (area_id uuid, distance_m int, fee_minor bigint, min_order_minor bigint)
language sql stable security definer set search_path = public as $$
  select s.id, d.m, public.travel_fee_for(s.fee_kind, s.fee_minor, d.m), s.min_order_minor
  from branches b
  join service_areas s on s.branch_id = b.id and s.active
  cross join lateral (select public.distance_m(b.lat, b.lng, p_lat, p_lng) as m) d
  where b.id = p_branch and b.lat is not null and p_lat is not null and p_lng is not null
    and case when s.shape = 'radius' then d.m <= s.radius_m else public.inside_shape(s.points, p_lat, p_lng) end
  order by 3, 4, s.created_at, s.id limit 1
$$;

-- An address as typed: short pieces of text under simple names, the empty ones left out.
create function public.clean_address(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  v jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'address_required' using errcode = '22023';
  end if;
  select jsonb_object_agg(k, btrim(x)) into v from jsonb_each_text(p) e(k, x) where btrim(coalesce(x, '')) <> '';
  if v is null then
    raise exception 'address_required' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(v)) > 12
     or exists (select 1 from jsonb_each_text(v) e(k, x) where k !~ '^[a-z][a-z0-9_]{1,19}$' or length(x) > 120) then
    raise exception 'invalid_address' using errcode = '22023';
  end if;
  return v;
end;
$$;
-- A pin given as lat and lng: both or neither, and somewhere on earth.
create function public.pin_ok(p_lat numeric, p_lng numeric) returns boolean
language sql immutable set search_path = public as $$
  select case when p_lat is null and p_lng is null then true
              else coalesce(p_lat between -90 and 90 and p_lng between -180 and 180, false) end
$$;

-- ── What the owner sets ─────────────────────────────────────────────────────────────────────────────────────────────
-- The switch, the pin and the rules of one branch. Its own function, because Branch Settings also marks the tax as checked.
create function public.save_home_service(p_branch uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  b branches;
  k text;
  v_new jsonb := '{}';
  v_lat numeric := nullif(p ->> 'lat', '')::numeric;
  v_lng numeric := nullif(p ->> 'lng', '')::numeric;
begin
  select * into b from branches where id = p_branch for update;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p) loop
    if k in ('home_service', 'travel_commission', 'staff_home_pay') then
      if jsonb_typeof(p -> k) <> 'boolean' then
        raise exception 'invalid_setting: %', k using errcode = '22023';
      end if;
      v_new := v_new || jsonb_build_object(k, p -> k);
    elsif k = 'travel_min' then
      if jsonb_typeof(p -> k) <> 'number' or (p ->> k) !~ '^[0-9]{1,3}$' or (p ->> k)::int > 240 then
        raise exception 'invalid_setting: %', k using errcode = '22023';
      end if;
      v_new := v_new || jsonb_build_object(k, p -> k);
    elsif k = 'travel_tax' then
      -- As the services of the visit; the country's usual rate for services; or no tax.
      if coalesce(p ->> k, '') not in ('as_services', 'standard', 'none') then
        raise exception 'invalid_setting: %', k using errcode = '22023';
      end if;
      v_new := v_new || jsonb_build_object(k, p -> k);
    elsif k not in ('lat', 'lng') then
      raise exception 'unknown_setting: %', k using errcode = '22023';
    end if;
  end loop;
  if (p ? 'lat' or p ? 'lng') and (v_lat is null or v_lng is null or not public.pin_ok(v_lat, v_lng)) then
    raise exception 'invalid_pin' using errcode = '22023';
  end if;
  if coalesce((v_new ->> 'home_service')::boolean, false) then
    if public.plan_locks_apply() and not public.plan_has(b.business_id, 'home_service') then
      raise exception 'plan_feature: home_service' using errcode = 'PT402';
    end if;
    perform public.add_home_accounts(b.business_id);
  end if;
  update branches set settings = settings || v_new, lat = coalesce(v_lat, lat), lng = coalesce(v_lng, lng)
  where id = p_branch;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Updated Home Service settings',
    (select jsonb_object_agg(x, b.settings -> x) from jsonb_object_keys(v_new) x), v_new);
end;
$$;

create function public.save_area(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_member(v_branch, array['owner']::member_role[]);
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_shape text := p ->> 'shape';
  v_radius int := case when p ->> 'shape' = 'radius' then nullif(p ->> 'radius_m', '')::int end;
  v_points jsonb := case when p ->> 'shape' = 'drawn' then p -> 'points' end;
  v_kind text := p ->> 'fee_kind';
  v_fee bigint := nullif(p ->> 'fee_minor', '')::bigint;
  v_min bigint := coalesce(nullif(p ->> 'min_order_minor', '')::bigint, 0);
  v_new boolean := nullif(p ->> 'id', '') is null;
begin
  if (select lat from branches where id = v_branch) is null then
    raise exception 'branch_pin_required' using errcode = '22023';
  end if;
  if length(v_name) not between 1 and 60 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if coalesce(v_shape, '') not in ('radius', 'drawn') or (v_shape = 'radius' and coalesce(v_radius, 0) not between 100 and 200000) then
    raise exception 'invalid_area' using errcode = '22023';
  end if;
  if v_shape = 'drawn' then
    if jsonb_typeof(v_points) is distinct from 'array' then
      raise exception 'invalid_area' using errcode = '22023';
    end if;
    if jsonb_array_length(v_points) not between 3 and 100 or exists (
         select 1 from jsonb_array_elements(v_points) x
         where case when jsonb_typeof(x) <> 'array' then true
                    when jsonb_array_length(x) <> 2 or jsonb_typeof(x -> 0) <> 'number' or jsonb_typeof(x -> 1) <> 'number' then true
                    else not public.pin_ok((x ->> 0)::numeric, (x ->> 1)::numeric) end) then
      raise exception 'invalid_area' using errcode = '22023';
    end if;
  end if;
  if coalesce(v_kind, '') not in ('fixed', 'per_km', 'per_mile') or coalesce(v_fee, -1) < 0 or v_min < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_new then
    insert into service_areas (business_id, branch_id, name, shape, radius_m, points, fee_kind, fee_minor, min_order_minor, active)
    values (m.business_id, v_branch, v_name, v_shape, v_radius, v_points, v_kind, v_fee, v_min,
            coalesce((p ->> 'active')::boolean, true))
    returning id into v_id;
  else
    update service_areas set name = v_name, shape = v_shape, radius_m = v_radius, points = v_points, fee_kind = v_kind,
      fee_minor = v_fee, min_order_minor = v_min, active = coalesce((p ->> 'active')::boolean, active)
    where id = v_id and branch_id = v_branch;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  perform public.write_audit(m.business_id, v_branch, m.id, case when v_new then 'create' else 'update' end, 'service_area',
    v_id, 'Saved service area ' || v_name, null,
    jsonb_build_object('fee_kind', v_kind, 'fee_minor', v_fee, 'min_order_minor', v_min));
  return v_id;
end;
$$;
-- Visits already booked keep their fee and distance.
create function public.delete_area(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s service_areas;
  m members;
begin
  select * into s from service_areas where id = p_id;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_member(s.branch_id, array['owner']::member_role[]);
  delete from service_areas where id = s.id;
  perform public.write_audit(s.business_id, s.branch_id, m.id, 'delete', 'service_area', s.id, 'Deleted service area ' || s.name);
end;
$$;

-- ── A customer's addresses ──────────────────────────────────────────────────────────────────────────────────────────
-- The activity log says an address was saved, never the address.
create function public.save_address(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'manageCustomers');
  v_customer uuid := public.customer_now(m.business_id, (p ->> 'customer_id')::uuid);
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_lines jsonb := public.clean_address(p -> 'lines');
  v_country text := upper(coalesce(nullif(p ->> 'country_code', ''), (select country_code from businesses where id = m.business_id)));
  v_label text := coalesce(nullif(btrim(p ->> 'label'), ''), 'home');
  v_note text := nullif(btrim(p ->> 'note'), '');
  v_lat numeric := nullif(p ->> 'lat', '')::numeric;
  v_lng numeric := nullif(p ->> 'lng', '')::numeric;
begin
  if v_customer is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if coalesce(v_country, '') !~ '^[A-Z]{2}$' or length(v_label) > 30 or length(coalesce(v_note, '')) > 300 then
    raise exception 'invalid_address' using errcode = '22023';
  end if;
  if not public.pin_ok(v_lat, v_lng) then
    raise exception 'invalid_pin' using errcode = '22023';
  end if;
  if v_id is null then
    if (select count(*) from customer_addresses where customer_id = v_customer and removed_at is null) >= 20 then
      raise exception 'too_many_addresses' using errcode = '22023';
    end if;
    insert into customer_addresses (business_id, customer_id, label, country_code, lines, note, lat, lng)
    values (m.business_id, v_customer, v_label, v_country, v_lines, v_note, v_lat, v_lng) returning id into v_id;
  else
    update customer_addresses set label = v_label, country_code = v_country, lines = v_lines, note = v_note, lat = v_lat, lng = v_lng
    where id = v_id and customer_id = v_customer and removed_at is null;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'customer', v_customer,
    'Saved an address of ' || (select name from customers where id = v_customer));
  return v_id;
end;
$$;
create function public.remove_address(p_branch uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  v_customer uuid;
begin
  update customer_addresses set removed_at = now() where id = p_id and business_id = m.business_id and removed_at is null
  returning customer_id into v_customer;
  if v_customer is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'customer', v_customer,
    'Removed an address of ' || (select name from customers where id = v_customer));
end;
$$;

-- ── Merging, deleting and exporting ─────────────────────────────────────────────────────────────────────────────────
create function public.forget_addresses(p_customer uuid) returns void
language sql security definer set search_path = public as $$
  update home_visits set address = '{}', address_id = null, lat = null, lng = null
  where appointment_id in (select id from appointments where customer_id = p_customer);
  delete from customer_addresses where customer_id = p_customer;
$$;
select pg_temp.patch('public.merge_customers(uuid, uuid, uuid)',
  $o$  update customer_notes set customer_id = k.id where customer_id = d.id;
$o$, $n$  update customer_notes set customer_id = k.id where customer_id = d.id;
  update customer_addresses set customer_id = k.id where customer_id = d.id;
$n$);
select pg_temp.patch('public.delete_customer(uuid, uuid, text)',
  $o$  delete from customer_notes where customer_id = c.id;
$o$, $n$  delete from customer_notes where customer_id = c.id;
  perform public.forget_addresses(c.id);
$n$);
select pg_temp.patch('public.admin_person_erase(uuid, text, uuid, text, text)',
  $o$    delete from customer_notes where customer_id = c.id;
$o$, $n$    delete from customer_notes where customer_id = c.id;
    perform public.forget_addresses(c.id);
$n$);
select pg_temp.patch('public.admin_person_export(uuid, text, uuid, text)',
  $o$from loyalty_entries le where le.customer_id = p_id));$o$, $n$from loyalty_entries le where le.customer_id = p_id),
      -- Release 4: their addresses and home visits.
      'customer_addresses', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb)
                             from customer_addresses x where x.customer_id = p_id),
      'home_visits', (select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at), '[]'::jsonb) from home_visits h
                      join appointments a on a.id = h.appointment_id where a.customer_id = p_id));$n$,
  $o$from leave_adjustments a where a.employee_id = p_id));$o$, $n$from leave_adjustments a where a.employee_id = p_id),
      'stylist_cash', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb)
                       from stylist_cash x where x.employee_id = p_id));$n$);
select pg_temp.patch('public.export_files()',
  $o$('membership_periods', null, null, 'id'), ('loyalty_entries', null, null, 'id'),
$o$, $n$('membership_periods', null, null, 'id'), ('loyalty_entries', null, null, 'id'),
    -- Home Service (Release 4).
    ('service_areas', null, null, 'id'), ('customer_addresses', null, null, 'id'),
    ('home_visits', null, null, 'appointment_id'), ('stylist_cash', null, null, 'id'),
$n$);
select pg_temp.patch('public.purge_salon(uuid)',
  $o$  delete from loyalty_entries where business_id = b.id;
$o$, $n$  delete from loyalty_entries where business_id = b.id;
  -- Release 4: Home Service.
  delete from stylist_cash where business_id = b.id;
  delete from home_visits where business_id = b.id;
  delete from customer_addresses where business_id = b.id;
  delete from service_areas where business_id = b.id;
$n$);

revoke execute on function public.add_home_accounts(uuid), public.home_on(uuid), public.home_travel_min(uuid),
  public.distance_m(numeric, numeric, numeric, numeric), public.travel_fee_for(text, bigint, int),
  public.inside_shape(jsonb, numeric, numeric), public.area_for(uuid, numeric, numeric), public.clean_address(jsonb),
  public.pin_ok(numeric, numeric), public.forget_addresses(uuid) from public, anon, authenticated;
revoke execute on function public.stylist_home_visit(uuid), public.save_home_service(uuid, jsonb), public.save_area(jsonb),
  public.delete_area(uuid), public.save_address(jsonb), public.remove_address(uuid, uuid) from public, anon;
grant execute on function public.stylist_home_visit(uuid), public.save_home_service(uuid, jsonb), public.save_area(jsonb),
  public.delete_area(uuid), public.save_address(jsonb), public.remove_address(uuid, uuid) to authenticated;
