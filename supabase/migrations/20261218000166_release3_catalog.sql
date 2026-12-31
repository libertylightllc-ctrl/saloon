-- Release 3 (the owner's brief of 17 Dec 2026; docs/RELEASE-3-PLAN.md): what a salon sets up.
-- * Packages: services with a number of sessions each, a price, months it lasts (or no expiry), shared or not.
-- * Memberships (screens say "Memberships"; "plan" stays Saloqo's own plan): a monthly price and one benefit
--   (visits a month, unlimited, or a % off), grace days, carry over.
-- * Loyalty: a stamp card, points, both or off, one setting per salon.
-- All three: "All Branches" (every branch, also ones added later) or picked branches. Edits apply to new sales only
-- (customers keep what they bought); delete removes what was never sold, else stops selling it and hides it.
-- Every create, edit and delete is in the activity log. The owner sets them up (managePrepaid).
-- Also: account 2510 "Prepaid by customers" (sessions paid for and not yet used, a liability), and who may add stamps
-- or points by hand (adjustLoyalty: front desk with a manager's or the owner's PIN, manager and owner with a reason),
-- and who may change who can use a shared package (sharePackage, the same way).

-- Who may do what (role_capabilities; src/lib/permissions.ts and test 69 hold the same list).
insert into public.role_capabilities (capability, role, level) values
  ('managePrepaid', 'owner', 'yes'),
  ('adjustLoyalty', 'owner', 'reason'), ('adjustLoyalty', 'manager', 'reason'), ('adjustLoyalty', 'cashier', 'pin'),
  -- Who can use a shared package (the owner, 17 Dec): owner and manager with a reason, the front desk with a manager's or
  -- the owner's PIN, as stamps by hand.
  ('sharePackage', 'owner', 'reason'), ('sharePackage', 'manager', 'reason'), ('sharePackage', 'cashier', 'pin'),
  -- Owner or manager (the owner, 17 Dec): cancel a membership with no money back; return a session or visit used by
  -- mistake. Money back (unused sessions, this month) follows the refund rule, as refunding a sale.
  ('manageBalances', 'owner', 'yes'), ('manageBalances', 'manager', 'yes');

-- "Prepaid by customers": the first free code from 2510 (a salon may have used 2510 for an account of its own).
create function public.add_prepaid_account(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from accounts where business_id = p_business and system_key = 'prepaid_customers') then
    return;
  end if;
  insert into accounts (business_id, code, name, type, system_key)
  select p_business, c::text, 'Prepaid by customers', 'liability', 'prepaid_customers'
  from generate_series(2510, 2599) c
  where not exists (select 1 from accounts a where a.business_id = p_business and a.code = c::text)
  order by c limit 1;
end;
$$;
select public.add_prepaid_account(b.id) from public.businesses b;
create function public.on_business_prepaid_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.add_prepaid_account(new.id);
  return new;
end;
$$;
create trigger businesses_prepaid_account after insert on public.businesses
  for each row execute function public.on_business_prepaid_account();
revoke execute on function public.add_prepaid_account(uuid), public.on_business_prepaid_account()
  from public, anon, authenticated;

-- Packages ---------------------------------------------------------------------------------------------------------
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 80),
  price_minor bigint not null check (price_minor > 0),
  valid_months int check (valid_months between 1 and 60),   -- null: no expiry
  shareable boolean not null default false,
  all_branches boolean not null default true,
  status text not null default 'active' check (status in ('active', 'deleted')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index packages_business on public.packages (business_id, status);
create table public.package_items (
  package_id uuid not null references public.packages (id) on delete cascade,
  service_id uuid not null references public.services (id),
  sessions int not null check (sessions between 1 and 500),
  primary key (package_id, service_id)
);
create table public.package_branches (
  package_id uuid not null references public.packages (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  primary key (package_id, branch_id)
);

-- Memberships ------------------------------------------------------------------------------------------------------
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 80),
  monthly_price_minor bigint not null check (monthly_price_minor > 0),
  benefit text not null check (benefit in ('visits', 'unlimited', 'percent_off')),
  visits_per_month int check (visits_per_month between 1 and 100),
  value_per_visit_minor bigint check (value_per_visit_minor >= 0),   -- unlimited: what commission is paid on, each visit
  percent_bps int check (percent_bps between 1 and 10000),
  all_services boolean not null default false,                       -- % off: every service
  grace_days int not null default 3 check (grace_days between 0 and 60),
  carry_over boolean not null default false,
  all_branches boolean not null default true,
  status text not null default 'active' check (status in ('active', 'deleted')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((benefit = 'visits') = (visits_per_month is not null)),
  check ((benefit = 'unlimited') = (value_per_visit_minor is not null)),
  check ((benefit = 'percent_off') = (percent_bps is not null)),
  check (benefit = 'percent_off' or not all_services)
);
create index memberships_business on public.memberships (business_id, status);
create table public.membership_services (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  service_id uuid not null references public.services (id),
  primary key (membership_id, service_id)
);
create table public.membership_branches (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  primary key (membership_id, branch_id)
);

-- Loyalty ----------------------------------------------------------------------------------------------------------
create table public.loyalty_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  stamps_on boolean not null default false,
  stamps_needed int not null default 10 check (stamps_needed between 2 and 100),
  stamp_reward text not null default 'free_service' check (stamp_reward in ('free_service', 'percent_off')),
  stamp_reward_bps int check (stamp_reward_bps between 1 and 10000),
  stamp_expiry_months int not null default 12 check (stamp_expiry_months between 1 and 120),
  points_on boolean not null default false,
  points_per_unit numeric(10, 3) not null default 1 check (points_per_unit > 0 and points_per_unit <= 1000),
  points_reward_points int not null default 100 check (points_reward_points between 1 and 1000000),
  points_reward_minor bigint not null default 1000 check (points_reward_minor > 0),
  points_min int not null default 100 check (points_min >= 0),
  points_expiry_months int not null default 12 check (points_expiry_months between 1 and 120),
  free_reward_commission text not null default 'none' check (free_reward_commission in ('none', 'normal')),
  all_branches boolean not null default true,
  updated_by uuid references public.members (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (stamp_reward = 'free_service' or stamp_reward_bps is not null)
);
-- Keyed by the service or branch alone (each belongs to one salon), so the web layer never reads these two lists as a
-- second link between a salon and its services or branches: "a salon with its branches" stays one plain path.
create table public.loyalty_services (     -- the services that earn a stamp
  service_id uuid primary key references public.services (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade
);
create index loyalty_services_business on public.loyalty_services (business_id);
create table public.loyalty_branches (
  branch_id uuid primary key references public.branches (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade
);
create index loyalty_branches_business on public.loyalty_branches (business_id);

-- Live updates: a change tells the salon's phones "this list changed" (their lists rows change with them).
create trigger packages_broadcast after insert or update or delete on public.packages
  for each row execute function public.broadcast_change('business');
create trigger memberships_broadcast after insert or update or delete on public.memberships
  for each row execute function public.broadcast_change('business');
create trigger loyalty_settings_broadcast after insert or update or delete on public.loyalty_settings
  for each row execute function public.broadcast_change('business');

-- Reading: anyone in the salon who sells or sees sales (checkout and reports). Writing only through the functions.
alter table public.packages enable row level security;
alter table public.package_items enable row level security;
alter table public.package_branches enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_services enable row level security;
alter table public.membership_branches enable row level security;
alter table public.loyalty_settings enable row level security;
alter table public.loyalty_services enable row level security;
alter table public.loyalty_branches enable row level security;
-- Changed only through the functions below (as the leave tables).
revoke all on public.packages, public.package_items, public.package_branches, public.memberships,
  public.membership_services, public.membership_branches, public.loyalty_settings, public.loyalty_services,
  public.loyalty_branches from anon;
revoke insert, update, delete, truncate on public.packages, public.package_items, public.package_branches,
  public.memberships, public.membership_services, public.membership_branches, public.loyalty_settings,
  public.loyalty_services, public.loyalty_branches from authenticated;
create policy "salon reads packages" on public.packages for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads package items" on public.package_items for select to authenticated
  using (package_id in (select id from public.packages));
create policy "salon reads package branches" on public.package_branches for select to authenticated
  using (package_id in (select id from public.packages));
create policy "salon reads memberships" on public.memberships for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads membership services" on public.membership_services for select to authenticated
  using (membership_id in (select id from public.memberships));
create policy "salon reads membership branches" on public.membership_branches for select to authenticated
  using (membership_id in (select id from public.memberships));
create policy "salon reads loyalty" on public.loyalty_settings for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads loyalty services" on public.loyalty_services for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads loyalty branches" on public.loyalty_branches for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));

-- Branches given as a list: every one must be the salon's; "All Branches" needs none.
create function public.prepaid_branches_ok(p_business uuid, p_all boolean, p_ids jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_all then true
              else jsonb_typeof(p_ids) = 'array' and jsonb_array_length(p_ids) > 0
                   and not exists (select 1 from jsonb_array_elements_text(p_ids) x
                                   where not exists (select 1 from branches b where b.id = x::uuid
                                                     and b.business_id = p_business)) end
$$;
revoke execute on function public.prepaid_branches_ok(uuid, boolean, jsonb) from public, anon, authenticated;

-- Whether a package, membership or the loyalty card can be used at a branch.
create function public.prepaid_at_branch(p_all boolean, p_ids uuid[], p_branch uuid) returns boolean
language sql immutable set search_path = public as $$
  select p_all or p_branch = any (coalesce(p_ids, '{}'))
$$;

-- What the activity log keeps of a package or membership (before and after an edit).
create function public.package_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', p.name, 'price_minor', p.price_minor, 'valid_months', p.valid_months,
    'shareable', p.shareable, 'all_branches', p.all_branches, 'status', p.status,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('service_id', i.service_id, 'sessions', i.sessions)
                                        order by i.service_id), '[]') from package_items i where i.package_id = p.id),
    'branch_ids', (select coalesce(jsonb_agg(x.branch_id order by x.branch_id), '[]')
                   from package_branches x where x.package_id = p.id))
  from packages p where p.id = p_id
$$;
create function public.membership_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', m.name, 'monthly_price_minor', m.monthly_price_minor, 'benefit', m.benefit,
    'visits_per_month', m.visits_per_month, 'value_per_visit_minor', m.value_per_visit_minor,
    'percent_bps', m.percent_bps, 'all_services', m.all_services, 'grace_days', m.grace_days,
    'carry_over', m.carry_over, 'all_branches', m.all_branches, 'status', m.status,
    'service_ids', (select coalesce(jsonb_agg(s.service_id order by s.service_id), '[]')
                    from membership_services s where s.membership_id = m.id),
    'branch_ids', (select coalesce(jsonb_agg(x.branch_id order by x.branch_id), '[]')
                   from membership_branches x where x.membership_id = m.id))
  from memberships m where m.id = p_id
$$;
revoke execute on function public.package_json(uuid), public.membership_json(uuid) from public, anon, authenticated;

-- Save a package: {business_id, id?, name, price_minor, valid_months?, shareable, all_branches, branch_ids,
-- items: [{service_id, sessions}]}.
create function public.save_package(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_before jsonb;
  v_name text := btrim(coalesce(p ->> 'name', ''));
begin
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if coalesce((p ->> 'price_minor')::bigint, 0) <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0
     or exists (select 1 from jsonb_array_elements(p -> 'items') x
                where coalesce((x ->> 'sessions')::int, 0) not between 1 and 500
                   or not exists (select 1 from services s where s.id = (x ->> 'service_id')::uuid
                                  and s.business_id = v_business and s.status = 'active'))
     or (select count(*) from jsonb_array_elements(p -> 'items')) <>
        (select count(distinct x ->> 'service_id') from jsonb_array_elements(p -> 'items') x) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  if v_id is null then
    insert into packages (business_id, name, price_minor, valid_months, shareable, all_branches, created_by)
    values (v_business, v_name, (p ->> 'price_minor')::bigint, nullif(p ->> 'valid_months', '')::int,
            coalesce((p ->> 'shareable')::boolean, false), v_all, m.id)
    returning id into v_id;
  else
    if not exists (select 1 from packages where id = v_id and business_id = v_business and status = 'active') then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_before := public.package_json(v_id);
    update packages set name = v_name, price_minor = (p ->> 'price_minor')::bigint,
      valid_months = nullif(p ->> 'valid_months', '')::int, shareable = coalesce((p ->> 'shareable')::boolean, false),
      all_branches = v_all, updated_at = now()
    where id = v_id;
    delete from package_items where package_id = v_id;
    delete from package_branches where package_id = v_id;
  end if;
  insert into package_items (package_id, service_id, sessions)
  select v_id, (x ->> 'service_id')::uuid, (x ->> 'sessions')::int from jsonb_array_elements(p -> 'items') x;
  if not v_all then
    insert into package_branches (package_id, branch_id)
    select distinct v_id, x::uuid from jsonb_array_elements_text(p -> 'branch_ids') x;
  end if;
  perform public.write_audit(v_business, null, m.id, case when v_before is null then 'create' else 'update' end,
    'package', v_id, case when v_before is null then 'Created package ' else 'Edited package ' end || v_name,
    v_before, public.package_json(v_id));
  return v_id;
end;
$$;

-- Delete: never sold, gone; sold, it stops selling and is hidden, and customers' sessions keep working.
create function public.delete_package(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k packages;
  m members;
  v_before jsonb;
begin
  select * into k from packages where id = p_id and status = 'active';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  v_before := public.package_json(k.id);
  if exists (select 1 from customer_packages where package_id = k.id) then
    update packages set status = 'deleted', updated_at = now() where id = k.id;
    perform public.write_audit(k.business_id, null, m.id, 'delete', 'package', k.id,
      'Stopped selling package ' || k.name, v_before, public.package_json(k.id));
    return jsonb_build_object('removed', false);
  end if;
  delete from packages where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'delete', 'package', k.id, 'Deleted package ' || k.name,
    v_before, null);
  return jsonb_build_object('removed', true);
end;
$$;

-- Save a membership: {business_id, id?, name, monthly_price_minor, benefit, visits_per_month?, value_per_visit_minor?,
-- percent_bps?, all_services?, service_ids, grace_days?, carry_over?, all_branches, branch_ids}.
create function public.save_membership(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_benefit text := p ->> 'benefit';
  v_every boolean := v_benefit = 'percent_off' and coalesce((p ->> 'all_services')::boolean, false);
  v_before jsonb;
  v_name text := btrim(coalesce(p ->> 'name', ''));
begin
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if coalesce((p ->> 'monthly_price_minor')::bigint, 0) <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_benefit is null or v_benefit not in ('visits', 'unlimited', 'percent_off')
     or (v_benefit = 'visits' and coalesce((p ->> 'visits_per_month')::int, 0) not between 1 and 100)
     or (v_benefit = 'unlimited' and coalesce((p ->> 'value_per_visit_minor')::bigint, -1) < 0)
     or (v_benefit = 'percent_off' and coalesce((p ->> 'percent_bps')::int, 0) not between 1 and 10000) then
    raise exception 'invalid_benefit' using errcode = '22023';
  end if;
  if not v_every and (jsonb_typeof(p -> 'service_ids') <> 'array' or jsonb_array_length(p -> 'service_ids') = 0
     or exists (select 1 from jsonb_array_elements_text(p -> 'service_ids') x
                where not exists (select 1 from services s where s.id = x::uuid and s.business_id = v_business
                                  and s.status = 'active'))) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  if v_id is not null then
    if not exists (select 1 from memberships where id = v_id and business_id = v_business and status = 'active') then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_before := public.membership_json(v_id);
    update memberships set name = v_name, monthly_price_minor = (p ->> 'monthly_price_minor')::bigint,
      benefit = v_benefit,
      visits_per_month = case when v_benefit = 'visits' then (p ->> 'visits_per_month')::int end,
      value_per_visit_minor = case when v_benefit = 'unlimited' then (p ->> 'value_per_visit_minor')::bigint end,
      percent_bps = case when v_benefit = 'percent_off' then (p ->> 'percent_bps')::int end,
      all_services = v_every, grace_days = coalesce((p ->> 'grace_days')::int, 3),
      carry_over = v_benefit = 'visits' and coalesce((p ->> 'carry_over')::boolean, false),
      all_branches = v_all, updated_at = now()
    where id = v_id;
    delete from membership_services where membership_id = v_id;
    delete from membership_branches where membership_id = v_id;
  else
    insert into memberships (business_id, name, monthly_price_minor, benefit, visits_per_month, value_per_visit_minor,
                             percent_bps, all_services, grace_days, carry_over, all_branches, created_by)
    values (v_business, v_name, (p ->> 'monthly_price_minor')::bigint, v_benefit,
            case when v_benefit = 'visits' then (p ->> 'visits_per_month')::int end,
            case when v_benefit = 'unlimited' then (p ->> 'value_per_visit_minor')::bigint end,
            case when v_benefit = 'percent_off' then (p ->> 'percent_bps')::int end,
            v_every, coalesce((p ->> 'grace_days')::int, 3),
            v_benefit = 'visits' and coalesce((p ->> 'carry_over')::boolean, false), v_all, m.id)
    returning id into v_id;
  end if;
  if not v_every then
    insert into membership_services (membership_id, service_id)
    select distinct v_id, x::uuid from jsonb_array_elements_text(p -> 'service_ids') x;
  end if;
  if not v_all then
    insert into membership_branches (membership_id, branch_id)
    select distinct v_id, x::uuid from jsonb_array_elements_text(p -> 'branch_ids') x;
  end if;
  perform public.write_audit(v_business, null, m.id, case when v_before is null then 'create' else 'update' end,
    'membership', v_id, case when v_before is null then 'Created membership ' else 'Edited membership ' end || v_name,
    v_before, public.membership_json(v_id));
  return v_id;
end;
$$;

create function public.delete_membership(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k memberships;
  m members;
  v_before jsonb;
begin
  select * into k from memberships where id = p_id and status = 'active';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  v_before := public.membership_json(k.id);
  if exists (select 1 from customer_memberships where membership_id = k.id) then
    update memberships set status = 'deleted', updated_at = now() where id = k.id;
    perform public.write_audit(k.business_id, null, m.id, 'delete', 'membership', k.id,
      'Stopped selling membership ' || k.name, v_before, public.membership_json(k.id));
    return jsonb_build_object('removed', false);
  end if;
  delete from memberships where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'delete', 'membership', k.id,
    'Deleted membership ' || k.name, v_before, null);
  return jsonb_build_object('removed', true);
end;
$$;

-- Loyalty settings: {business_id, stamps_on, stamps_needed, stamp_reward, stamp_reward_bps?, stamp_expiry_months,
-- stamp_service_ids, points_on, points_per_unit, points_reward_points, points_reward_minor, points_min,
-- points_expiry_months, free_reward_commission, all_branches, branch_ids}. Changes apply from now on; stamps and
-- points already earned stay.
create function public.save_loyalty(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_stamps boolean := coalesce((p ->> 'stamps_on')::boolean, false);
  v_before jsonb;
begin
  if v_stamps and (jsonb_typeof(p -> 'stamp_service_ids') <> 'array' or jsonb_array_length(p -> 'stamp_service_ids') = 0
     or exists (select 1 from jsonb_array_elements_text(p -> 'stamp_service_ids') x
                where not exists (select 1 from services s where s.id = x::uuid and s.business_id = v_business))) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  select to_jsonb(l) - 'updated_at' - 'updated_by' into v_before from loyalty_settings l where business_id = v_business;
  insert into loyalty_settings as l (business_id, stamps_on, stamps_needed, stamp_reward, stamp_reward_bps,
    stamp_expiry_months, points_on, points_per_unit, points_reward_points, points_reward_minor, points_min,
    points_expiry_months, free_reward_commission, all_branches, updated_by, updated_at)
  values (v_business, v_stamps, coalesce((p ->> 'stamps_needed')::int, 10),
    coalesce(nullif(p ->> 'stamp_reward', ''), 'free_service'),
    case when p ->> 'stamp_reward' = 'percent_off' then (p ->> 'stamp_reward_bps')::int end,
    coalesce((p ->> 'stamp_expiry_months')::int, 12), coalesce((p ->> 'points_on')::boolean, false),
    coalesce((p ->> 'points_per_unit')::numeric, 1), coalesce((p ->> 'points_reward_points')::int, 100),
    coalesce((p ->> 'points_reward_minor')::bigint, 1000), coalesce((p ->> 'points_min')::int, 100),
    coalesce((p ->> 'points_expiry_months')::int, 12), coalesce(nullif(p ->> 'free_reward_commission', ''), 'none'),
    v_all, m.id, now())
  on conflict (business_id) do update set stamps_on = excluded.stamps_on, stamps_needed = excluded.stamps_needed,
    stamp_reward = excluded.stamp_reward, stamp_reward_bps = excluded.stamp_reward_bps,
    stamp_expiry_months = excluded.stamp_expiry_months, points_on = excluded.points_on,
    points_per_unit = excluded.points_per_unit, points_reward_points = excluded.points_reward_points,
    points_reward_minor = excluded.points_reward_minor, points_min = excluded.points_min,
    points_expiry_months = excluded.points_expiry_months, free_reward_commission = excluded.free_reward_commission,
    all_branches = excluded.all_branches, updated_by = excluded.updated_by, updated_at = now();
  delete from loyalty_services where business_id = v_business;
  delete from loyalty_branches where business_id = v_business;
  if v_stamps then
    insert into loyalty_services (business_id, service_id)
    select distinct v_business, x::uuid from jsonb_array_elements_text(p -> 'stamp_service_ids') x;
  end if;
  if not v_all then
    insert into loyalty_branches (business_id, branch_id)
    select distinct v_business, x::uuid from jsonb_array_elements_text(p -> 'branch_ids') x;
  end if;
  perform public.write_audit(v_business, null, m.id, 'update', 'loyalty', v_business, 'Edited loyalty settings',
    v_before, (select to_jsonb(l) - 'updated_at' - 'updated_by' from loyalty_settings l where business_id = v_business));
end;
$$;

revoke execute on function public.save_package(jsonb), public.delete_package(uuid), public.save_membership(jsonb),
  public.delete_membership(uuid), public.save_loyalty(jsonb) from public, anon;
grant execute on function public.save_package(jsonb), public.delete_package(uuid), public.save_membership(jsonb),
  public.delete_membership(uuid), public.save_loyalty(jsonb) to authenticated;
