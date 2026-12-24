-- Release 6A, file 2 of 5: pets, vaccinations, prices by size and coat, and the starter list of a pet salon.
-- Every other salon type stays as it is: nothing here writes to an existing row, except the new empty columns.
-- "pets" is compared as text everywhere, so these functions also work in the step that adds the type.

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

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────────────────────────────
create function public.pet_warnings_ok(p text[]) returns boolean
language sql immutable set search_path = public as $$
  select cardinality(p) <= 10 and array_position(p, null) is null
     and not exists (select 1 from unnest(p) w where length(btrim(w)) not between 1 and 40)
$$;
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id),
  name text not null check (length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('dog', 'cat', 'other')),
  breed text check (length(btrim(breed)) between 1 and 60),
  size text check (size in ('small', 'medium', 'large', 'giant')),
  weight_g int check (weight_g between 1 and 200000),
  coat text check (coat in ('short', 'long', 'curly', 'double')),
  born_on date check (born_on >= '1980-01-01'),
  allergies text check (length(btrim(allergies)) between 1 and 300),
  warnings text[] not null default '{}' check (public.pet_warnings_ok(warnings)),   -- for the staff only
  notes text check (length(btrim(notes)) between 1 and 1000),                       -- for the staff only
  gone_at timestamptz,                                                              -- "No longer with us"
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pets_customer on public.pets (customer_id);
create index pets_business on public.pets (business_id);

create table public.pet_vaccinations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  pet_id uuid not null references public.pets (id),
  name text not null check (length(btrim(name)) between 1 and 60),
  given_on date,
  expires_on date not null,                      -- good through this day
  reminded_at timestamptz,                       -- a message was opened to send
  reminded_by uuid references public.members (id) on delete set null,
  removed_at timestamptz,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  check (given_on is null or given_on <= expires_on)
);
create index pet_vaccinations_pet on public.pet_vaccinations (pet_id) where removed_at is null;
create index pet_vaccinations_due on public.pet_vaccinations (business_id, expires_on) where removed_at is null;

-- One line per salon, made when the owner first changes something; the defaults apply until then.
create table public.pet_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  small_max_g int not null default 10000,
  medium_max_g int not null default 25000,
  large_max_g int not null default 40000,
  weight_unit text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  vaccination_block boolean not null default false,
  required_dog text[] not null default '{}' check (public.pet_warnings_ok(required_dog)),
  required_cat text[] not null default '{}' check (public.pet_warnings_ok(required_cat)),
  updated_at timestamptz not null default now(),
  check (small_max_g between 500 and 200000 and small_max_g < medium_max_g and medium_max_g < large_max_g
         and large_max_g <= 200000)
);

-- A pet service, so a salon with a branch for people and one for pets never shows a dog bath on the barbershop's page.
alter table public.services add column for_pets boolean not null default false;
create table public.service_size_prices (
  service_id uuid not null references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  size text not null check (size in ('small', 'medium', 'large', 'giant')),
  price_minor bigint not null check (price_minor >= 0),
  duration_min int not null check (duration_min between 5 and 600),
  primary key (service_id, size)
);
create table public.service_coat_extras (
  service_id uuid not null references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  coat text not null check (coat in ('short', 'long', 'curly', 'double')),
  extra_minor bigint not null default 0 check (extra_minor >= 0),
  extra_min int not null default 0 check (extra_min between 0 and 240),
  primary key (service_id, coat)
);

-- Linked bookings: one booking per pet, one message, one arrival, one payment. Release 7's group bookings use the same.
create table public.booking_groups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  customer_id uuid references public.customers (id),
  token text not null unique default public.new_booking_token(),     -- the customer's private link for all of them
  how text not null check (how in ('together', 'after', 'custom')),  -- side by side, one after the other, own times
  created_at timestamptz not null default now()
);
create index booking_groups_customer on public.booking_groups (customer_id);
alter table public.appointments
  add column group_id uuid references public.booking_groups (id),
  add column pet_id uuid references public.pets (id),
  add column pet_size text check (pet_size in ('small', 'medium', 'large', 'giant')),   -- as this visit was priced
  add column pet_coat text check (pet_coat in ('short', 'long', 'curly', 'double')),
  add column ready_at timestamptz,
  add column picked_up_at timestamptz,
  add column let_in_by uuid references public.members (id) on delete set null,          -- let in without a valid vaccination
  add column let_in_reason text check (length(btrim(let_in_reason)) between 3 and 300);
create index appointments_group on public.appointments (group_id) where group_id is not null;
create index appointments_pet on public.appointments (pet_id) where pet_id is not null;

-- ── Who sees what ───────────────────────────────────────────────────────────────────────────────────────────────────
-- The pets a groomer may see: those of their own bookings, and of bookings nobody has yet at their branch.
create function public.my_pet_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.pet_id from appointments a
  where a.pet_id is not null and a.business_id in (select public.my_business_ids_at('viewQueue', 'own'))
    and (a.employee_id in (select public.my_employee_ids())
         or (a.employee_id is null and a.status in ('booked', 'waiting', 'in_progress')
             and a.branch_id in (select public.my_branch_ids())))
$$;
alter table public.pets enable row level security;
alter table public.pet_vaccinations enable row level security;
alter table public.pet_settings enable row level security;
alter table public.service_size_prices enable row level security;
alter table public.service_coat_extras enable row level security;
alter table public.booking_groups enable row level security;
-- Changed only through functions. The groups hold private links, so the app never reads that table itself.
revoke all on public.pets, public.pet_vaccinations, public.pet_settings, public.service_size_prices,
  public.service_coat_extras, public.booking_groups from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.pets, public.pet_vaccinations, public.pet_settings,
  public.service_size_prices, public.service_coat_extras from authenticated;
revoke all on public.booking_groups from authenticated;
-- No rule lets anyone read its rows from the app. The columns are named for the salon's backup, which leaves the link out.
grant select (id, business_id, branch_id, customer_id, how, created_at) on public.booking_groups to authenticated;
create policy "customer book and own groomer read pets" on public.pets for select to authenticated
  using (business_id in (select public.my_business_ids_can('manageCustomers')) or id in (select public.my_pet_ids()));
create policy "customer book and own groomer read vaccinations" on public.pet_vaccinations for select to authenticated
  using (business_id in (select public.my_business_ids_can('manageCustomers')) or pet_id in (select public.my_pet_ids()));
create policy "members read pet settings" on public.pet_settings for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
create policy "members read size prices" on public.service_size_prices for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
create policy "members read coat extras" on public.service_coat_extras for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
create trigger pets_plan before insert or update on public.pets for each row execute function public.gate_plan();
create trigger pet_vaccinations_plan before insert or update on public.pet_vaccinations
  for each row execute function public.gate_plan();
create trigger pets_broadcast after insert or update or delete on public.pets
  for each row execute function public.broadcast_change('business');
create trigger pet_vaccinations_broadcast after insert or update or delete on public.pet_vaccinations
  for each row execute function public.broadcast_change('business');
create trigger pet_settings_broadcast after insert or update on public.pet_settings
  for each row execute function public.broadcast_change('business');
create trigger service_size_prices_broadcast after insert or update or delete on public.service_size_prices
  for each row execute function public.broadcast_change('business');
create trigger service_coat_extras_broadcast after insert or update or delete on public.service_coat_extras
  for each row execute function public.broadcast_change('business');

-- ── Price and time ──────────────────────────────────────────────────────────────────────────────────────────────────
-- The one place that works out what a service costs and how long it takes for a pet: the size's own price and time (the
-- service's usual ones when the size isn't known or has none), plus the coat's extra. Cleaning time is added by the caller.
create function public.pet_price(p_service uuid, p_size text, p_coat text)
returns table (price_minor bigint, minutes int)
language sql stable security definer set search_path = public as $$
  select coalesce(z.price_minor, s.price_minor) + coalesce(c.extra_minor, 0),
         coalesce(z.duration_min, s.duration_min, 0) + coalesce(c.extra_min, 0)
  from services s
  left join service_size_prices z on z.service_id = s.id and z.size = p_size
  left join service_coat_extras c on c.service_id = s.id and c.coat = p_coat
  where s.id = p_service
$$;
-- How long one pet's services take, cleaning time included; nothing when one of them can't be booked.
create function public.pet_length(p_business uuid, p_services uuid[], p_size text, p_coat text) returns int
language sql stable security definer set search_path = public as $$
  select greatest(sum(x.minutes + s.buffer_min)::int, 5)
  from services s cross join lateral public.pet_price(s.id, p_size, p_coat) x
  where s.id = any (p_services) and s.business_id = p_business and s.status = 'active' and s.for_pets
    and s.place in ('salon', 'both')
  having count(*) = cardinality(p_services) and cardinality(p_services) between 1 and 20
$$;
create function public.pet_settings_of(p_business uuid) returns public.pet_settings
language plpgsql stable security definer set search_path = public as $$
declare
  s pet_settings;
begin
  select * into s from pet_settings where business_id = p_business;
  if s.business_id is null then
    s.business_id := p_business;
    s.small_max_g := 10000;
    s.medium_max_g := 25000;
    s.large_max_g := 40000;
    s.weight_unit := 'kg';
    s.vaccination_block := false;
    s.required_dog := '{}';
    s.required_cat := '{}';
  end if;
  return s;
end;
$$;
create function public.pet_size_for(p_business uuid, p_weight_g int) returns text
language sql stable security definer set search_path = public as $$
  select case when p_weight_g is null then null when p_weight_g <= s.small_max_g then 'small'
              when p_weight_g <= s.medium_max_g then 'medium' when p_weight_g <= s.large_max_g then 'large' else 'giant' end
  from public.pet_settings_of(p_business) s
$$;
-- For the calendar's form: each service's price and time for this size and coat, and the whole length.
create function public.pet_quote(p_branch uuid, p_services uuid[], p_size text, p_coat text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
begin
  return jsonb_build_object(
    'minutes', public.pet_length(m.business_id, p_services, p_size, p_coat),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'price_minor', x.price_minor, 'minutes', x.minutes)
                                           order by s.name)
                          from services s cross join lateral public.pet_price(s.id, p_size, p_coat) x
                          where s.id = any (p_services) and s.business_id = m.business_id), '[]'));
end;
$$;
create function public.save_pet_settings(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'manageServices');
  s pet_settings := public.pet_settings_of(v_business);
  n pet_settings := s;
begin
  perform public.require_plan(v_business);
  n.small_max_g := coalesce((p ->> 'small_max_g')::int, s.small_max_g);
  n.medium_max_g := coalesce((p ->> 'medium_max_g')::int, s.medium_max_g);
  n.large_max_g := coalesce((p ->> 'large_max_g')::int, s.large_max_g);
  n.weight_unit := coalesce(p ->> 'weight_unit', s.weight_unit);
  n.vaccination_block := coalesce((p ->> 'vaccination_block')::boolean, s.vaccination_block);
  if p ? 'required_dog' then
    n.required_dog := array(select distinct btrim(x) from jsonb_array_elements_text(p -> 'required_dog') x);
  end if;
  if p ? 'required_cat' then
    n.required_cat := array(select distinct btrim(x) from jsonb_array_elements_text(p -> 'required_cat') x);
  end if;
  if n.weight_unit not in ('kg', 'lb') or not (n.small_max_g between 500 and 200000 and n.small_max_g < n.medium_max_g
       and n.medium_max_g < n.large_max_g and n.large_max_g <= 200000)
     or not public.pet_warnings_ok(n.required_dog) or not public.pet_warnings_ok(n.required_cat) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  insert into pet_settings (business_id, small_max_g, medium_max_g, large_max_g, weight_unit, vaccination_block, required_dog, required_cat)
  values (v_business, n.small_max_g, n.medium_max_g, n.large_max_g, n.weight_unit, n.vaccination_block, n.required_dog, n.required_cat)
  on conflict (business_id) do update set small_max_g = excluded.small_max_g, medium_max_g = excluded.medium_max_g,
    large_max_g = excluded.large_max_g, weight_unit = excluded.weight_unit, vaccination_block = excluded.vaccination_block,
    required_dog = excluded.required_dog, required_cat = excluded.required_cat, updated_at = now();
  perform public.write_audit(v_business, null, m.id, 'update', 'pet_settings', v_business, 'Changed the pet settings',
    to_jsonb(s) - 'updated_at', to_jsonb(n) - 'updated_at');
end;
$$;
-- The whole price table of one service, replaced as sent: at most 4 sizes and 4 coats.
create function public.save_size_prices(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
  v_before jsonb;
begin
  select * into sv from services where id = (p ->> 'service_id')::uuid;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  perform public.require_plan(sv.business_id);
  if not sv.for_pets then
    raise exception 'not_a_pet_service' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'sizes', '[]')) x
             where coalesce(x ->> 'size', '') not in ('small', 'medium', 'large', 'giant')
                or coalesce((x ->> 'price_minor')::bigint, -1) < 0
                or coalesce((x ->> 'duration_min')::int, 0) not between 5 and 600)
     or exists (select 1 from jsonb_array_elements(coalesce(p -> 'coats', '[]')) x
                where coalesce(x ->> 'coat', '') not in ('short', 'long', 'curly', 'double')
                   or coalesce((x ->> 'extra_minor')::bigint, 0) < 0
                   or coalesce((x ->> 'extra_min')::int, 0) not between 0 and 240) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_before := public.pet_prices_json(sv.id);
  delete from service_size_prices where service_id = sv.id;
  delete from service_coat_extras where service_id = sv.id;
  insert into service_size_prices (service_id, business_id, size, price_minor, duration_min)
  select sv.id, sv.business_id, x ->> 'size', (x ->> 'price_minor')::bigint, (x ->> 'duration_min')::int
  from jsonb_array_elements(coalesce(p -> 'sizes', '[]')) x;
  insert into service_coat_extras (service_id, business_id, coat, extra_minor, extra_min)
  select sv.id, sv.business_id, x ->> 'coat', coalesce((x ->> 'extra_minor')::bigint, 0), coalesce((x ->> 'extra_min')::int, 0)
  from jsonb_array_elements(coalesce(p -> 'coats', '[]')) x
  where coalesce((x ->> 'extra_minor')::bigint, 0) > 0 or coalesce((x ->> 'extra_min')::int, 0) > 0;
  perform public.write_audit(sv.business_id, null, m.id, 'update', 'service', sv.id, 'Changed the size prices of ' || sv.name,
    v_before, public.pet_prices_json(sv.id));
end;
$$;
create function public.pet_prices_json(p_service uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sizes', coalesce((select jsonb_agg(jsonb_build_object('size', z.size, 'price_minor', z.price_minor,
                'duration_min', z.duration_min) order by z.price_minor, z.size)
              from service_size_prices z where z.service_id = p_service), '[]'),
    'coats', coalesce((select jsonb_agg(jsonb_build_object('coat', c.coat, 'extra_minor', c.extra_minor,
                'extra_min', c.extra_min) order by c.coat)
              from service_coat_extras c where c.service_id = p_service), '[]'))
$$;
select pg_temp.patch('public.save_service(jsonb)',
$o$  -- Earns Stamps: the same list the Loyalty page edits.$o$,
$n$  -- For pets (Release 6): taxed as "other service", like the services of ladies and wellness salons, unless changed after.
  if p ? 'for_pets' and (p ->> 'for_pets')::boolean is distinct from (select for_pets from services where id = v_id) then
    update services set for_pets = coalesce((p ->> 'for_pets')::boolean, false),
      tax_category = case when coalesce((p ->> 'for_pets')::boolean, false) and tax_category = 'hair_service'
                          then 'other_service' else tax_category end
    where id = v_id;
  end if;

  -- Earns Stamps: the same list the Loyalty page edits.$n$);

-- Services brought from a file (Release 5) are pet services when the salon has only pet branches.
select pg_temp.patch('public.import_service(imports,integer,jsonb)',
$o$  insert into services (business_id, category_id, name, price_minor, duration_min)
  values (i.business_id, v_cat, v_name, v_price, v_minutes) returning * into s;$o$,
$n$  insert into services (business_id, category_id, name, price_minor, duration_min, for_pets, tax_category)
  select i.business_id, v_cat, v_name, v_price, v_minutes, y.pets, case when y.pets then 'other_service' end
  from (select not exists (select 1 from branches b where b.business_id = i.business_id and b.mode::text <> 'pets') as pets) y
  returning * into s;$n$);

-- ── The starter list, and switching an existing branch ──────────────────────────────────────────────────────────────
select pg_temp.patch('public.seed_mode_catalogue(uuid,uuid,salon_mode,jsonb)',
$o$  cats jsonb := case p_mode
$o$, $n$  cats jsonb := case p_mode::text
    when 'pets' then '[["Bath & Coat","sparkles"],["Grooming","scissors"],["Nails & Ears","hand"]]'
$n$,
$o$  items jsonb := case p_mode
$o$, $n$  items jsonb := case p_mode::text
    when 'pets' then '[["Pet Shampoo","ml"],["Pet Conditioner","ml"],["Ear Cleaner","ml"],["Cotton Pads","pcs"],["Styptic Powder","g"]]'
$n$,
$o$  svcs jsonb := case p_mode
$o$, $n$  svcs jsonb := case p_mode::text
    when 'pets' then '[
      ["Bath","Bath & Coat",8000,45,false,false,[["Pet Shampoo",40]]],
      ["Full Groom","Grooming",15000,90,false,false,[["Pet Shampoo",40],["Pet Conditioner",20]]],
      ["Nail Trim","Nails & Ears",3000,15,false,false,[]],
      ["Ear Cleaning","Nails & Ears",3000,15,false,false,[["Ear Cleaner",5],["Cotton Pads",2]]],
      ["De-shedding","Bath & Coat",12000,60,false,false,[["Pet Shampoo",40]]]]'
$n$,
$o$    returning id into v_service;
$o$, $n$    returning id into v_service;
    if p_mode::text = 'pets' then
      update services set for_pets = true, tax_category = 'other_service' where id = v_service;
      -- Small is the price above; each size up costs and takes a quarter, a half and all of it more, to be changed by
      -- the owner. Nails and ears cost the same for every size.
      insert into service_size_prices (service_id, business_id, size, price_minor, duration_min)
      select v_service, p_business, z.size, public.starter_price((s ->> 2)::bigint * z.pct / 100, v_currency),
             (((s ->> 3)::int * z.pct / 100 + 4) / 5) * 5
      from (values ('small', 100), ('medium', 125), ('large', 150), ('giant', 200)) z(size, pct)
      where s ->> 1 <> 'Nails & Ears';
    end if;
$n$);

-- A pet branch added to a salon, or an existing branch switched to pets, gets the starter services once, in the owner's
-- language. Nothing happens when the salon already has a pet service.
create function public.start_pet_services(p_branch uuid, p_names jsonb default '{}') returns boolean
language plpgsql security definer set search_path = public as $$
declare
  b branches;
  m members;
begin
  select * into b from branches where id = p_branch;
  if b.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  m := public.require_can_business(b.business_id, 'manageServices');
  perform public.require_plan(b.business_id);
  perform 1 from businesses where id = b.business_id for update;
  if b.mode::text <> 'pets' or exists (select 1 from services where business_id = b.business_id and for_pets) then
    return false;
  end if;
  perform public.seed_mode_catalogue(b.business_id, b.id, b.mode,
    case when jsonb_typeof(p_names) = 'object' then p_names else '{}'::jsonb end);
  perform public.write_audit(b.business_id, b.id, m.id, 'create', 'service', b.id, 'Added the pet starter services');
  return true;
end;
$$;
-- To Pet Grooming or back: only while the branch has no sales and nothing open, so no past sale or booking changes its words.
select pg_temp.patch('public.set_branch_mode(uuid,salon_mode)',
$o$  select mode into v_old from branches where id = p_branch;
$o$, $n$  select mode into v_old from branches where id = p_branch;
  if (v_old::text = 'pets') <> (p_mode::text = 'pets') then
    if exists (select 1 from sales where branch_id = p_branch) then
      raise exception 'branch_has_sales' using errcode = '22023';
    end if;
    if exists (select 1 from appointments where branch_id = p_branch and status in ('booked', 'waiting', 'in_progress')) then
      raise exception 'branch_has_bookings' using errcode = '22023';
    end if;
  end if;
$n$);
-- Vans come with 6B: until then a pet branch has no Home Service, whatever its settings say.
select pg_temp.patch('public.home_on(uuid)',
$o$  select coalesce((b.settings ->> 'home_service')::boolean, false) and$o$,
$n$  select coalesce((b.settings ->> 'home_service')::boolean, false) and b.mode::text <> 'pets' and$n$);

-- ── Pets ────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Owner, managers and front desk: every pet. A groomer: the pets of their own customers.
create function public.pet_editor(p_business uuid, p_customer uuid) returns public.members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'viewCustomers');
begin
  if public.role_level(m.role, 'viewCustomers') <> 'yes' and p_customer not in (select public.my_client_ids(m.id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return m;
end;
$$;
create function public.save_pet(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  t pets;
  c customers;
  m members;
  v_weight int := nullif(p ->> 'weight_g', '')::int;
  v_kind text;
  v_size text := nullif(p ->> 'size', '');
  v_warnings text[] := array(select distinct btrim(x) from jsonb_array_elements_text(coalesce(p -> 'warnings', '[]')) x
                             where btrim(x) <> '');
begin
  if v_id is not null then
    select * into t from pets where id = v_id for update;
    if t.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  select * into c from customers where id = coalesce(t.customer_id, (p ->> 'customer_id')::uuid);
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.pet_editor(c.business_id, c.id);
  if c.merged_into is not null or c.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if m.role = 'staff' and t.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_kind := case when m.role = 'staff' then t.kind else coalesce(nullif(p ->> 'kind', ''), t.kind) end;
  if coalesce(v_kind, '') not in ('dog', 'cat', 'other') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'name', t.name, ''))) not between 1 and 40 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if not public.pet_warnings_ok(v_warnings) or coalesce(v_weight, 1) not between 1 and 200000
     or coalesce(v_size, 'small') not in ('small', 'medium', 'large', 'giant')
     or coalesce(nullif(p ->> 'coat', ''), 'short') not in ('short', 'long', 'curly', 'double')
     or length(coalesce(p ->> 'notes', '')) > 1000 or length(coalesce(p ->> 'allergies', '')) > 300
     or length(coalesce(p ->> 'breed', '')) > 60
     or coalesce(nullif(p ->> 'born_on', '')::date, '2000-01-01') not between '1980-01-01' and (now() + interval '1 day')::date then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  -- A dog's size follows its weight unless someone picked one. Cats and others have none unless picked.
  if v_size is null and v_kind = 'dog' then
    v_size := public.pet_size_for(c.business_id, v_weight);
  end if;
  if t.id is null then
    if (select count(*) from pets where customer_id = c.id and gone_at is null) >= 30 then
      raise exception 'too_many_pets' using errcode = '22023';
    end if;
    insert into pets (business_id, customer_id, name, kind, breed, size, weight_g, coat, born_on, allergies, warnings, notes, created_by)
    values (c.business_id, c.id, btrim(p ->> 'name'), v_kind, nullif(btrim(p ->> 'breed'), ''), v_size, v_weight,
            nullif(p ->> 'coat', ''), nullif(p ->> 'born_on', '')::date, nullif(btrim(p ->> 'allergies'), ''), v_warnings,
            nullif(btrim(p ->> 'notes'), ''), m.id)
    returning id into v_id;
  else
    -- A groomer keeps what they see on the table: weight, size, coat, allergies, warnings and notes.
    update pets set
      name = case when m.role = 'staff' then name else btrim(coalesce(p ->> 'name', name)) end,
      kind = v_kind,
      breed = case when m.role = 'staff' then breed else nullif(btrim(p ->> 'breed'), '') end,
      born_on = case when m.role = 'staff' then born_on else nullif(p ->> 'born_on', '')::date end,
      size = v_size, weight_g = v_weight, coat = nullif(p ->> 'coat', ''),
      allergies = nullif(btrim(p ->> 'allergies'), ''), warnings = v_warnings, notes = nullif(btrim(p ->> 'notes'), ''),
      updated_at = now()
    where id = t.id;
  end if;
  -- Changes names the customer, not the pet, so erasing the customer clears it like every other line about them.
  perform public.write_audit(c.business_id, null, m.id, case when t.id is null then 'create' else 'update' end, 'pet', v_id,
    case when t.id is null then 'Added a pet for ' else 'Edited a pet of ' end || c.name);
  return v_id;
end;
$$;
-- "No longer with us": out of every list, no reminders; the visits stay. Can be taken back.
create function public.pet_gone(p_pet uuid, p_gone boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  t pets;
  m members;
begin
  select * into t from pets where id = p_pet for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(t.business_id, 'manageCustomers');
  if p_gone and exists (select 1 from appointments where pet_id = t.id and status in ('booked', 'waiting', 'in_progress')) then
    raise exception 'pet_has_bookings' using errcode = '22023';
  end if;
  update pets set gone_at = case when p_gone then coalesce(gone_at, now()) end, updated_at = now() where id = t.id;
  perform public.write_audit(t.business_id, null, m.id, 'update', 'pet', t.id,
    case when p_gone then 'Marked a pet as no longer with us: ' else 'Brought back a pet of ' end
    || (select name from customers where id = t.customer_id));
end;
$$;

-- ── Vaccinations ────────────────────────────────────────────────────────────────────────────────────────────────────
create function public.save_vaccination(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t pets;
  m members;
  v_id uuid;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_given date := nullif(p ->> 'given_on', '')::date;
  v_expires date := nullif(p ->> 'expires_on', '')::date;
begin
  select * into t from pets where id = (p ->> 'pet_id')::uuid for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.pet_editor(t.business_id, t.customer_id);
  if length(v_name) not between 1 and 60 or v_expires is null or v_expires not between '2000-01-01' and '2100-12-31'
     or v_given > v_expires then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if (select count(*) from pet_vaccinations where pet_id = t.id and removed_at is null) >= 100 then
    raise exception 'too_many' using errcode = '22023';
  end if;
  insert into pet_vaccinations (business_id, pet_id, name, given_on, expires_on, created_by)
  values (t.business_id, t.id, v_name, v_given, v_expires, m.id) returning id into v_id;
  perform public.write_audit(t.business_id, null, m.id, 'create', 'pet_vaccination', v_id,
    'Added a vaccination: ' || v_name || ', until ' || to_char(v_expires, 'FMDD Mon YYYY'));
  return v_id;
end;
$$;
create function public.remove_vaccination(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v pet_vaccinations;
  m members;
begin
  select * into v from pet_vaccinations where id = p_id and removed_at is null for update;
  if v.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(v.business_id, 'manageCustomers');
  update pet_vaccinations set removed_at = now() where id = v.id;
  perform public.write_audit(v.business_id, null, m.id, 'delete', 'pet_vaccination', v.id, 'Removed a vaccination: ' || v.name);
end;
$$;
-- What is wrong on a day (the salon's own): required ones never given, and any whose newest date has passed. The last day
-- itself is still good. "stop" says whether check-in stops: only for a required one, and only when the owner turned it on.
create function public.pet_vaccination_state(p_pet uuid, p_on date) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select * from pets where id = p_pet),
  s as (select x.* from t, public.pet_settings_of(t.business_id) x),
  need as (select distinct lower(n) as key, n as name from t, s,
             unnest(case t.kind when 'dog' then s.required_dog when 'cat' then s.required_cat else '{}'::text[] end) n),
  have as (select lower(btrim(v.name)) as key, min(v.name) as name, max(v.expires_on) as until from pet_vaccinations v
           where v.pet_id = p_pet and v.removed_at is null group by 1)
  select jsonb_build_object(
    'missing', coalesce((select jsonb_agg(n.name order by n.name) from need n where not exists (select 1 from have h where h.key = n.key)), '[]'),
    'expired', coalesce((select jsonb_agg(h.name order by h.name) from have h where h.until < p_on), '[]'),
    'stop', coalesce((select s.vaccination_block from s), false)
            and exists (select 1 from need n left join have h on h.key = n.key where h.until is null or h.until < p_on))
$$;
-- A customer's pets for the staff: with warnings, notes and vaccinations.
create function public.pets_json(p_customer uuid, p_on date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'breed', t.breed, 'size', t.size,
    'weight_g', t.weight_g, 'coat', t.coat, 'born_on', t.born_on, 'allergies', t.allergies, 'warnings', t.warnings,
    'notes', t.notes, 'gone_at', t.gone_at, 'state', public.pet_vaccination_state(t.id, p_on),
    'vaccinations', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'given_on', v.given_on,
                       'expires_on', v.expires_on) order by v.expires_on desc, v.name)
                     from pet_vaccinations v where v.pet_id = t.id and v.removed_at is null), '[]'))
    order by t.gone_at nulls first, t.created_at, t.id), '[]')
  from pets t where t.customer_id = p_customer
$$;
-- The newest date of each vaccination that ends in these days: the staff's list and the weekly notification use the same.
create function public.vaccinations_ending(p_business uuid, p_from date, p_to date)
returns table (id uuid, pet_id uuid, name text, expires_on date, reminded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select x.id, x.pet_id, x.name, x.expires_on, x.reminded_at
  from (select distinct on (v.pet_id, lower(btrim(v.name))) v.* from pet_vaccinations v
        where v.business_id = p_business and v.removed_at is null
        order by v.pet_id, lower(btrim(v.name)), v.expires_on desc, v.created_at desc) x
  join pets t on t.id = x.pet_id and t.gone_at is null
  join customers c on c.id = t.customer_id and c.deleted_at is null and c.merged_into is null
  where x.expires_on between p_from and p_to
$$;
-- "Expiring This Month": the month of the day given (this month when none), with what the ready WhatsApp message needs.
create function public.vaccinations_due(p_branch uuid, p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  v_from date := date_trunc('month', coalesce(p_month, public.branch_today(p_branch))::timestamp)::date;
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'pet_id', t.id, 'pet_name', t.name, 'kind', t.kind,
      'name', x.name, 'expires_on', x.expires_on, 'reminded_at', x.reminded_at, 'customer_id', c.id, 'customer_name', c.name,
      'language', c.language, 'phone', case when public.sees_phones(m, p_branch) then c.phone end) order by x.expires_on, t.name)
    from public.vaccinations_ending(m.business_id, v_from, (v_from + interval '1 month - 1 day')::date) x
    join pets t on t.id = x.pet_id join customers c on c.id = t.customer_id), '[]');
end;
$$;
create function public.log_vaccination_message(p_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  v pet_vaccinations;
  m members;
begin
  select * into v from pet_vaccinations where id = p_id and removed_at is null for update;
  if v.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(v.business_id, 'manageCustomers');
  update pet_vaccinations set reminded_at = now(), reminded_by = m.id where id = v.id returning * into v;
  return v.reminded_at;
end;
$$;
-- Monday 9 in the morning at the branch: how many end this month, to its managers (the owner when it has none). Once a
-- week, however often the job runs. No pet's or customer's name is in it.
create function public.notify_vaccinations_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  b branches;
  v_local timestamp;
  v_from date;
  v_count int;
  n int := 0;
begin
  for b in select * from branches where mode::text = 'pets' loop
    v_local := p_now at time zone public.branch_tz(b.id);
    if extract(isodow from v_local) <> 1 or extract(hour from v_local) <> 9 then
      continue;
    end if;
    v_from := date_trunc('month', v_local)::date;
    select count(*) into v_count
    from public.vaccinations_ending(b.business_id, v_from, (v_from + interval '1 month - 1 day')::date);
    if v_count > 0 then
      n := n + public.notify(b.business_id, b.id, array['manager']::member_role[], 'vaccinations_due',
        'Vaccinations expiring this month', v_count || ' to remind', 'pet_vaccinations', null,
        jsonb_build_object('count', v_count), 'vaccinations:' || b.business_id || ':' || to_char(v_local, 'IYYY-IW'),
        p_now + interval '6 days', false, true);
    end if;
  end loop;
  return n;
end;
$$;
select cron.schedule('pet-vaccinations', '12 * * * *', 'select public.notify_vaccinations_due()');

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.pet_price(uuid, text, text), public.pet_length(uuid, uuid[], text, text),
  public.pet_settings_of(uuid), public.pet_size_for(uuid, int), public.pet_prices_json(uuid), public.pet_editor(uuid, uuid),
  public.pet_vaccination_state(uuid, date), public.pets_json(uuid, date), public.vaccinations_ending(uuid, date, date),
  public.notify_vaccinations_due(timestamptz) from public, anon, authenticated;
revoke all on function public.pet_warnings_ok(text[]) from public, anon;
revoke all on function public.my_pet_ids(), public.pet_quote(uuid, uuid[], text, text), public.save_pet_settings(jsonb),
  public.save_size_prices(jsonb), public.start_pet_services(uuid, jsonb), public.save_pet(jsonb), public.pet_gone(uuid, boolean),
  public.save_vaccination(jsonb), public.remove_vaccination(uuid), public.vaccinations_due(uuid, date),
  public.log_vaccination_message(uuid) from public, anon;
grant execute on function public.my_pet_ids(), public.pet_quote(uuid, uuid[], text, text), public.save_pet_settings(jsonb),
  public.save_size_prices(jsonb), public.start_pet_services(uuid, jsonb), public.save_pet(jsonb), public.pet_gone(uuid, boolean),
  public.save_vaccination(jsonb), public.remove_vaccination(uuid), public.vaccinations_due(uuid, date),
  public.log_vaccination_message(uuid) to authenticated;
