-- Release 3 (docs/RELEASE-3-PLAN.md): what customers hold. Each copies the terms it was bought with, so later edits of
-- a package or membership never change it (the owner's brief: "customers who already bought keep what they paid for").
-- * customer_packages / customer_package_items: sessions bought, used, refunded and expired, and each part's value
--   (what was paid less tax, held in "Prepaid by customers" until a session is used); customer_package_users: who else
--   may use a shared package.
-- * customer_memberships / membership_periods: one period for each month paid, with its visits.
-- * loyalty_entries: every stamp and point earned, used, added or taken by hand, merged or expired.
-- Sale lines say which package, membership or reward they used, and a used session's value.

create table public.customer_packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,   -- sold at
  package_id uuid references public.packages (id) on delete set null,
  customer_id uuid not null references public.customers (id),                  -- the holder
  sale_id uuid not null references public.sales (id),
  name text not null,
  paid_minor bigint not null check (paid_minor >= 0),    -- what the customer paid, tax included
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  value_minor bigint not null check (value_minor >= 0),  -- paid less tax
  starts_on date not null,
  valid_until date,                                      -- null: no expiry
  shareable boolean not null default false,
  all_branches boolean not null default true,
  branch_ids uuid[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'used_up', 'expired', 'refunded')),
  ended_on date,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index customer_packages_customer on public.customer_packages (customer_id, status);
create index customer_packages_ending on public.customer_packages (valid_until) where status = 'active';
create index customer_packages_sale on public.customer_packages (sale_id);

create table public.customer_package_items (
  id uuid primary key default gen_random_uuid(),
  customer_package_id uuid not null references public.customer_packages (id) on delete cascade,
  service_id uuid not null references public.services (id),
  name text not null,
  sessions int not null check (sessions > 0),
  used int not null default 0,
  refunded int not null default 0,
  expired int not null default 0,
  value_minor bigint not null check (value_minor >= 0),   -- this part's share of the value
  tax_minor bigint not null default 0,                    -- this part's share of the tax
  used_value_minor bigint not null default 0,
  tax_codes jsonb,                                        -- this part's taxes [{code, rate, amount}]
  check (used + refunded + expired <= sessions)
);
create index customer_package_items_package on public.customer_package_items (customer_package_id);

-- Its own id as the key, so "a package with its customer" stays one plain path for the web layer.
create table public.customer_package_users (
  id uuid primary key default gen_random_uuid(),
  customer_package_id uuid not null references public.customer_packages (id) on delete cascade,
  customer_id uuid not null references public.customers (id)
);
create unique index customer_package_users_once on public.customer_package_users (customer_package_id, customer_id);
create index customer_package_users_customer on public.customer_package_users (customer_id);

create table public.customer_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,   -- sold at
  membership_id uuid references public.memberships (id) on delete set null,
  customer_id uuid not null references public.customers (id),
  name text not null,
  monthly_price_minor bigint not null check (monthly_price_minor > 0),
  benefit text not null check (benefit in ('visits', 'unlimited', 'percent_off')),
  visits_per_month int,
  value_per_visit_minor bigint,
  percent_bps int,
  all_services boolean not null default false,
  service_ids uuid[] not null default '{}',
  grace_days int not null default 3,
  carry_over boolean not null default false,
  all_branches boolean not null default true,
  branch_ids uuid[] not null default '{}',
  anchor_day int not null check (anchor_day between 1 and 31),
  starts_on date not null,
  paid_until date not null,     -- the due date: the day the next month starts
  status text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_on date,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index customer_memberships_customer on public.customer_memberships (customer_id, status);

create table public.membership_periods (
  id uuid primary key default gen_random_uuid(),
  customer_membership_id uuid not null references public.customer_memberships (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,        -- the next due date (not included)
  sale_id uuid not null references public.sales (id),
  paid_minor bigint not null,
  tax_minor bigint not null default 0,
  value_minor bigint not null,
  visits_allowed int,           -- visits: this month's visits and any carried over; otherwise null
  visits_used int not null default 0,
  refunded boolean not null default false,
  check (ends_on > starts_on)
);
create index membership_periods_membership on public.membership_periods (customer_membership_id, starts_on);

create table public.loyalty_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  customer_id uuid not null references public.customers (id),
  kind text not null check (kind in ('stamps', 'points')),
  delta int not null check (delta <> 0),
  -- refunded: taken back with a refund of the sale that earned them (never below 0; the owner, 17 Dec).
  reason text not null check (reason in ('earned', 'used', 'added', 'taken', 'expired', 'refunded')),
  business_date date not null,
  expires_on date,              -- stamps: when this one expires
  sale_id uuid references public.sales (id),
  approval_id uuid references public.approvals (id),
  note text,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index loyalty_entries_customer on public.loyalty_entries (customer_id, kind);

alter table public.sale_lines
  add column customer_package_id uuid references public.customer_packages (id),
  add column customer_package_item_id uuid references public.customer_package_items (id),
  add column customer_membership_id uuid references public.customer_memberships (id),
  add column membership_period_id uuid references public.membership_periods (id),
  -- A session or visit used: its value (what commission is paid on; a session's value also moves to income).
  add column value_minor bigint,
  -- Why the line has its own discount: a stamp card reward, points, or a membership's % off.
  add column benefit text check (benefit in ('stamp_reward', 'points', 'membership_off')),
  -- A session or visit used by mistake and returned (owner or manager, with a reason): no longer a service done; its
  -- commission comes off the month it was returned in, as a refund's does.
  add column returned_on date,
  add column returned_by uuid references public.members (id) on delete set null,
  add column return_reason text,
  -- Stamps this line earned (a counted service paid for): what a refund measures what the sale keeps against.
  add column stamps_earned int not null default 0,
  add constraint sale_lines_return check (returned_on is null or kind in ('package_use', 'membership_use'));
alter table public.refunds
  add column customer_package_id uuid references public.customer_packages (id),
  add column membership_period_id uuid references public.membership_periods (id);

-- Live updates, and the plan check every money and customer change has (a lapsed salon can't change balances by hand;
-- scheduled jobs, such as package expiry, are never blocked).
do $$
declare
  t text;
begin
  foreach t in array array['customer_packages', 'customer_memberships', 'membership_periods', 'loyalty_entries'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row
                    execute function public.broadcast_change(%L)', t || '_broadcast', t, 'business');
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.gate_plan()',
                   t || '_plan', t);
  end loop;
end $$;

alter table public.customer_packages enable row level security;
alter table public.customer_package_items enable row level security;
alter table public.customer_package_users enable row level security;
alter table public.customer_memberships enable row level security;
alter table public.membership_periods enable row level security;
alter table public.loyalty_entries enable row level security;
-- Changed only through the sale and the functions of migration 169.
revoke all on public.customer_packages, public.customer_package_items, public.customer_package_users,
  public.customer_memberships, public.membership_periods, public.loyalty_entries from anon;
revoke insert, update, delete, truncate on public.customer_packages, public.customer_package_items,
  public.customer_package_users, public.customer_memberships, public.membership_periods, public.loyalty_entries
  from authenticated;
create policy "salon reads customer packages" on public.customer_packages for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads customer package items" on public.customer_package_items for select to authenticated
  using (customer_package_id in (select id from public.customer_packages));
create policy "salon reads customer package users" on public.customer_package_users for select to authenticated
  using (customer_package_id in (select id from public.customer_packages));
create policy "salon reads customer memberships" on public.customer_memberships for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads membership periods" on public.membership_periods for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));
create policy "salon reads loyalty entries" on public.loyalty_entries for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));

-- Sessions (the owner, 17 Dec): after k of a part's N sessions, exactly k/N of its value has gone (rounded down), so the
-- n-th session is worth floor(V·n/N) − floor(V·(n−1)/N) and the last session, refund or expiry takes exactly what
-- remains: the part ends at exactly 0. The same rule on the price makes a refund an exact share of what was paid.
-- p_n is the session's number (1 = the first used, refunded or expired).
create function public.session_value(p_value bigint, p_sessions int, p_n int) returns bigint
language sql immutable set search_path = public as $$
  select (p_value * least(p_n, p_sessions)) / p_sessions - (p_value * least(p_n - 1, p_sessions)) / p_sessions
$$;
-- What n sessions from the next one on are worth.
create function public.sessions_value(p_value bigint, p_sessions int, p_done int, p_n int) returns bigint
language sql immutable set search_path = public as $$
  select (p_value * least(p_done + p_n, p_sessions)) / p_sessions - (p_value * least(p_done, p_sessions)) / p_sessions
$$;

-- A price split over parts by weight, the parts adding up exactly to it, the rounding on the last part (the owner, 17 Dec).
create function public.split_last(p_total bigint, p_weights bigint[]) returns bigint[]
language plpgsql immutable set search_path = public as $$
declare
  n int := coalesce(array_length(p_weights, 1), 0);
  w numeric := 0;
  out bigint[] := '{}';
  done bigint := 0;
  x bigint;
  i int;
begin
  if n = 0 then
    return out;
  end if;
  for i in 1..n loop
    w := w + greatest(p_weights[i], 0);
  end loop;
  for i in 1..n loop
    if i = n then
      x := p_total - done;
    elsif w = 0 then
      x := p_total / n;
    else
      x := floor(p_total * greatest(p_weights[i], 0) / w)::bigint;
    end if;
    out := out || x;
    done := done + x;
  end loop;
  return out;
end;
$$;

-- Valid until: the day before the same date N months on; a month without that date ends on its last day
-- (31 Jan + 1 month: 28 Feb; 1 Jan + 3 months: 31 Mar).
create function public.package_valid_until(p_from date, p_months int) returns date
language sql immutable set search_path = public as $$
  select case when p_months is null then null
              when extract(day from e) = extract(day from p_from) then e - 1 else e end
  from (select public.plan_end(p_from, extract(day from p_from)::int, p_months) as e) x
$$;

-- A customer's stamps and points on a day: the expired ones are left out (stamps: gone on the day 12 months, by
-- default, after each was earned, the oldest used first; points: all of them once the customer has had no visit, and nothing added by hand,
-- for the salon's months). p_write: write the expiry down (sales and hand changes do, before they add or take).
create function public.loyalty_balance(p_customer uuid, p_date date, p_write boolean default false,
                                       out stamps int, out points int, out next_stamp_expiry date)
language plpgsql security definer set search_path = public as $$
declare
  c customers;
  s loyalty_settings;
  v_pos bigint;
  v_neg bigint;
  v_old bigint;
  v_gone int;
  v_last date;
begin
  -- Writing (a sale, a hand change, a refund): the customer is locked first, so two sales at once can't both spend
  -- the same reward or points; the second waits and then reads the balance the first left.
  if p_write then
    select * into c from customers where id = p_customer for update;
  else
    select * into c from customers where id = p_customer;
  end if;
  select * into s from loyalty_settings where business_id = c.business_id;
  select coalesce(sum(delta) filter (where delta > 0), 0), coalesce(-sum(delta) filter (where delta < 0), 0),
         coalesce(sum(delta) filter (where delta > 0 and expires_on <= p_date), 0)
    into v_pos, v_neg, v_old
  from loyalty_entries where customer_id = p_customer and kind = 'stamps';
  v_gone := greatest(v_old - v_neg, 0);
  stamps := (v_pos - v_neg - v_gone)::int;
  if p_write and v_gone > 0 then
    insert into loyalty_entries (business_id, customer_id, kind, delta, reason, business_date)
    values (c.business_id, c.id, 'stamps', -v_gone, 'expired', p_date);
  end if;
  -- The oldest stamp still counted: when it goes.
  select min(e.expires_on) into next_stamp_expiry
  from (select expires_on, sum(delta) over (order by expires_on, created_at, id) as upto
        from loyalty_entries where customer_id = p_customer and kind = 'stamps' and delta > 0) e
  where e.upto > v_neg + v_gone;

  select coalesce(sum(delta), 0) into points from loyalty_entries where customer_id = p_customer and kind = 'points';
  v_last := greatest((c.last_visit_at at time zone 'UTC')::date,
                     (select max(business_date) from loyalty_entries
                      where customer_id = p_customer and kind = 'points' and reason = 'added'));
  if points > 0 and v_last is not null
     and v_last < (p_date - make_interval(months => coalesce(s.points_expiry_months, 12)))::date then
    if p_write then
      insert into loyalty_entries (business_id, customer_id, kind, delta, reason, business_date)
      values (c.business_id, c.id, 'points', -points, 'expired', p_date);
    end if;
    points := 0;
  end if;
end;
$$;
revoke execute on function public.loyalty_balance(uuid, date, boolean) from public, anon, authenticated;

-- A membership on a day: 'active' (a paid month runs), 'grace' (past the due date, within the grace days; visits left
-- from the last paid month can still be used), 'paused' (unpaid after that, nothing can be used until paid),
-- 'cancelled' (ended: past its last paid month). p_period: the paid month whose visits count now.
create function public.membership_state(p_id uuid, p_date date, out state text, out period_id uuid,
                                        out visits_left int)
language plpgsql stable security definer set search_path = public as $$
declare
  cm customer_memberships;
  pr membership_periods;
begin
  select * into cm from customer_memberships where id = p_id;
  select * into pr from membership_periods
  where customer_membership_id = p_id and not refunded and starts_on <= p_date
  order by starts_on desc limit 1;
  if pr.id is not null and p_date < pr.ends_on then
    state := 'active';
  elsif cm.status = 'cancelled' then
    state := 'cancelled';
  elsif pr.id is not null and p_date < cm.paid_until + cm.grace_days + 1 then
    state := 'grace';
  else
    state := 'paused';
  end if;
  if state in ('active', 'grace') then
    period_id := pr.id;
    visits_left := case when pr.visits_allowed is null then null else greatest(pr.visits_allowed - pr.visits_used, 0) end;
  end if;
end;
$$;
revoke execute on function public.membership_state(uuid, date) from public, anon, authenticated;

-- What a customer can use at a branch today: packages (their own and those shared with them), memberships, and the
-- stamp card and points. Checkout shows "Use Package (7 left)", "Free Haircut Ready!" and points from it.
create function public.customer_benefits(p_branch uuid, p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'sell');
  c customers;
  s loyalty_settings;
  v_today date := public.branch_today(p_branch);
  lb record;
  v_loyal boolean;
begin
  select * into c from customers where id = public.customer_now(m.business_id, p_customer);
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into s from loyalty_settings where business_id = m.business_id;
  v_loyal := s.business_id is not null and (s.stamps_on or s.points_on)
             and (s.all_branches or exists (select 1 from loyalty_branches where business_id = s.business_id
                                            and branch_id = p_branch));
  select * into lb from public.loyalty_balance(c.id, v_today);
  return jsonb_build_object(
    'customer_id', c.id,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'valid_until', k.valid_until,
        'holder_id', k.customer_id, 'holder_name', h.name, 'shared', k.customer_id <> c.id,
        'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'service_id', i.service_id, 'name', i.name,
                                                      'sessions', i.sessions,
                                                      'left', i.sessions - i.used - i.refunded - i.expired)
                                   order by i.name)
                  from customer_package_items i where i.customer_package_id = k.id))
        order by k.valid_until nulls last, k.created_at)
      from customer_packages k join customers h on h.id = k.customer_id
      where k.business_id = m.business_id and k.status = 'active'
        and (k.valid_until is null or k.valid_until >= v_today)
        and public.prepaid_at_branch(k.all_branches, k.branch_ids, p_branch)
        and (k.customer_id = c.id or (k.shareable and exists (select 1 from customer_package_users u
                                                              where u.customer_package_id = k.id
                                                                and u.customer_id = c.id)))), '[]'),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('id', cm.id, 'name', cm.name, 'benefit', cm.benefit, 'state', st.state,
        'due_on', cm.paid_until, 'visits_per_month', cm.visits_per_month, 'visits_left', st.visits_left,
        'percent_bps', cm.percent_bps, 'all_services', cm.all_services, 'service_ids', to_jsonb(cm.service_ids),
        'monthly_price_minor', cm.monthly_price_minor,
        'usable', st.state in ('active', 'grace') and public.prepaid_at_branch(cm.all_branches, cm.branch_ids, p_branch))
        order by cm.created_at)
      from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
      where cm.customer_id = c.id and cm.business_id = m.business_id
        and (cm.status = 'active' or st.state <> 'cancelled')), '[]'),
    'loyalty', case when not v_loyal then null else jsonb_build_object(
      'stamps_on', s.stamps_on, 'stamps', lb.stamps, 'stamps_needed', s.stamps_needed,
      'stamp_reward', s.stamp_reward, 'stamp_reward_bps', s.stamp_reward_bps,
      'reward_ready', s.stamps_on and lb.stamps >= s.stamps_needed,
      'stamp_service_ids', (select coalesce(jsonb_agg(service_id), '[]') from loyalty_services
                            where business_id = s.business_id),
      'next_stamp_expiry', lb.next_stamp_expiry,
      'points_on', s.points_on, 'points', lb.points, 'points_min', s.points_min,
      'points_reward_points', s.points_reward_points, 'points_reward_minor', s.points_reward_minor,
      'points_per_unit', s.points_per_unit,
      'points_ready', s.points_on and lb.points >= greatest(s.points_min, s.points_reward_points)) end);
end;
$$;

-- The customer page: every package and membership the customer has had (newest first) and the stamps and points.
create function public.customer_balances(p_branch uuid, p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  c customers;
  s loyalty_settings;
  v_today date := public.branch_today(p_branch);
  lb record;
begin
  select * into c from customers where id = public.customer_now(m.business_id, p_customer);
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into s from loyalty_settings where business_id = m.business_id;
  select * into lb from public.loyalty_balance(c.id, v_today);
  return jsonb_build_object(
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'status',
          case when k.status = 'active' and k.valid_until < v_today then 'expired' else k.status end,
        'starts_on', k.starts_on, 'valid_until', k.valid_until, 'paid_minor', k.paid_minor,
        'holder_id', k.customer_id, 'holder_name', h.name, 'shareable', k.shareable,
        'ends_soon', k.status = 'active' and k.valid_until between v_today and v_today + 14,
        'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.customer_id, 'name', uc.name) order by uc.name), '[]')
                  from customer_package_users u join customers uc on uc.id = u.customer_id
                  where u.customer_package_id = k.id),
        'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'sessions', i.sessions,
                                                      'used', i.used, 'refunded', i.refunded, 'expired', i.expired,
                                                      'left', i.sessions - i.used - i.refunded - i.expired,
                                                      -- what was paid for this service's sessions, tax included: the
                                                      -- refund of unused ones is shown before it is confirmed
                                                      'paid_minor', i.value_minor + i.tax_minor)
                                   order by i.name)
                  from customer_package_items i where i.customer_package_id = k.id))
        order by (k.status = 'active') desc, k.created_at desc)
      from customer_packages k join customers h on h.id = k.customer_id
      where k.business_id = m.business_id
        and (k.customer_id = c.id or exists (select 1 from customer_package_users u
                                             where u.customer_package_id = k.id and u.customer_id = c.id))), '[]'),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('id', cm.id, 'name', cm.name, 'benefit', cm.benefit, 'state', st.state,
        'status', cm.status, 'starts_on', cm.starts_on, 'due_on', cm.paid_until, 'grace_days', cm.grace_days,
        'visits_per_month', cm.visits_per_month, 'visits_left', st.visits_left, 'percent_bps', cm.percent_bps,
        'monthly_price_minor', cm.monthly_price_minor, 'cancelled_on', cm.cancelled_on,
        'due_soon', cm.status = 'active' and cm.paid_until between v_today and v_today + 7,
        -- "Refund This Month" gives back this month's payment, tax included (cancel_membership): shown before it is
        -- confirmed, and the amount a PIN approval covers
        'month_refund_minor', (select pr.value_minor + pr.tax_minor from membership_periods pr
                               where pr.customer_membership_id = cm.id and not pr.refunded
                                 and pr.starts_on <= v_today and v_today < pr.ends_on))
        order by (cm.status = 'active') desc, cm.created_at desc)
      from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
      where cm.customer_id = c.id and cm.business_id = m.business_id), '[]'),
    'loyalty', case when s.business_id is null or not (s.stamps_on or s.points_on) then null else jsonb_build_object(
      'stamps_on', s.stamps_on, 'stamps', lb.stamps, 'stamps_needed', s.stamps_needed,
      'next_stamp_expiry', lb.next_stamp_expiry, 'points_on', s.points_on, 'points', lb.points,
      'points_reward_points', s.points_reward_points, 'points_reward_minor', s.points_reward_minor,
      'history', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'delta', e.delta, 'reason', e.reason,
                                                               'date', e.business_date, 'note', e.note)
                                            order by e.created_at desc), '[]')
                  from (select * from loyalty_entries where customer_id = c.id order by created_at desc limit 30) e))
    end);
end;
$$;

revoke execute on function public.customer_benefits(uuid, uuid), public.customer_balances(uuid, uuid) from public, anon;
grant execute on function public.customer_benefits(uuid, uuid), public.customer_balances(uuid, uuid) to authenticated;
