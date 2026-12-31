-- Release 3.1 (the owner's brief of 20 Dec 2026, parts B, D, F and H; choices agreed the same day).
-- * B. Packages and memberships: what stopped selling can be sold again; each one's active and sold counts.
-- * D. Loyalty points in the salon's own numbers: "Earn 200 points for every QAR 200" (points_earn for every
--   points_earn_minor), whole numbers only. The old rate (points per 1 of the currency) is filled from it and kept for
--   older screens; the salon on live keeps its rule exactly.
-- * F. Services: Delete for a service never sold, booked or used in a package, membership or recipe (choice 6),
--   Archive otherwise; "Earns Stamps" on the service form, the Loyalty page's list; "Check Your Services" is done once a
--   service is changed, added or deleted, or the starter-services note is closed (Got It).
-- * H 30. The Member badge: each customer's membership and its state (Active, Due Soon, Grace, Paused, Paused Until).
-- * H 31. Membership rules on the plan, all optional: terms; visits a day (Unlimited); a joining fee (charged with the
--   first month, migration 174); minimum months (before them only the owner can cancel, with a reason: choice 5);
--   pause days a year: the owner or a manager pauses a membership from today for some days, its due date and grace move
--   by the same days, and no visit can be used while it is paused ("Paused Until …" in grey: choice 3).
-- * H 32. The member's details on the profile: start, months paid with their receipts, who sold it and where, notes.
-- * H 29. What the card shows (public_card): the salon, the customer and her number, the membership and its state,
--   visits left this month, the next payment, terms, stamps, points and gift card balance, in the salon's language.

-- B. Packages and memberships --------------------------------------------------------------------------------------
create function public.sell_again_package(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k packages;
  m members;
begin
  select * into k from packages where id = p_id and status = 'deleted';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  update packages set status = 'active', updated_at = now() where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'update', 'package', k.id, 'Started selling package ' || k.name || ' again',
    public.package_json(k.id) || '{"status":"deleted"}', public.package_json(k.id));
end;
$$;

create function public.sell_again_membership(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k memberships;
  m members;
begin
  select * into k from memberships where id = p_id and status = 'deleted';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  update memberships set status = 'active', updated_at = now() where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'update', 'membership', k.id,
    'Started selling membership ' || k.name || ' again',
    public.membership_json(k.id) || '{"status":"deleted"}', public.membership_json(k.id));
end;
$$;

-- Each package's and membership's customers: {packages: {id: {active, sold}}, memberships: {id: {active, sold}}}.
-- Active: a package still running with sessions left; a membership not cancelled.
create function public.prepaid_counts(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'managePrepaid');
  v_today date := public.business_today(p_business);
begin
  return jsonb_build_object(
    'packages', coalesce((select jsonb_object_agg(x.package_id, jsonb_build_object('active', x.active, 'sold', x.sold))
                          from (select package_id,
                                       count(*) filter (where status = 'active'
                                                          and (valid_until is null or valid_until >= v_today)) as active,
                                       count(*) as sold
                                from customer_packages where business_id = p_business and package_id is not null
                                group by package_id) x), '{}'::jsonb),
    'memberships', coalesce((select jsonb_object_agg(x.membership_id, jsonb_build_object('active', x.active, 'sold', x.sold))
                             from (select membership_id, count(*) filter (where status = 'active') as active,
                                          count(*) as sold
                                   from customer_memberships where business_id = p_business and membership_id is not null
                                   group by membership_id) x), '{}'::jsonb));
end;
$$;

-- H 31. Membership rules -------------------------------------------------------------------------------------------
alter table public.memberships
  add column terms text check (length(terms) between 1 and 200),
  add column daily_limit int check (daily_limit between 1 and 20),
  add column joining_fee_minor bigint check (joining_fee_minor > 0),
  add column min_months int check (min_months between 2 and 36),
  add column max_pause_days int check (max_pause_days between 1 and 365),
  add constraint memberships_daily_limit check (daily_limit is null or benefit = 'unlimited');
-- A customer's membership keeps the rules it was sold with (as its price and benefit), and her notes.
alter table public.customer_memberships
  add column terms text,
  add column daily_limit int,
  add column joining_fee_minor bigint,
  add column min_months int,
  add column max_pause_days int,
  add column notes text check (length(notes) <= 500);

-- A pause: from starts_on for days, ending before ends_on (starts_on + days).
create table public.membership_pauses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_membership_id uuid not null references public.customer_memberships (id) on delete cascade,
  starts_on date not null,
  days int not null check (days between 1 and 365),
  ends_on date not null,
  reason text not null,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on = starts_on + days)
);
create index membership_pauses_membership on public.membership_pauses (customer_membership_id, starts_on);
create trigger membership_pauses_broadcast after insert or update or delete on public.membership_pauses
  for each row execute function public.broadcast_change('business');
create trigger membership_pauses_plan before insert or update on public.membership_pauses
  for each row execute function public.gate_plan();
alter table public.membership_pauses enable row level security;
revoke all on public.membership_pauses from anon;
revoke insert, update, delete, truncate on public.membership_pauses from authenticated;
create policy "salon reads membership pauses" on public.membership_pauses for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));

-- The last paused day when a pause covers p_date, else null.
create function public.membership_held_until(p_id uuid, p_date date) returns date
language sql stable security definer set search_path = public as $$
  select max(ends_on) - 1 from membership_pauses
  where customer_membership_id = p_id and starts_on <= p_date and p_date < ends_on
$$;
revoke execute on function public.membership_held_until(uuid, date) from public, anon, authenticated;

-- Pause days used in a calendar year (by the day each pause started).
create function public.membership_pause_days(p_id uuid, p_year int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(days), 0)::int from membership_pauses
  where customer_membership_id = p_id and extract(year from starts_on)::int = p_year
$$;
revoke execute on function public.membership_pause_days(uuid, int) from public, anon, authenticated;

-- A membership on a day, as in migration 167, plus 'held': a paid month running while a pause covers the day. Nothing
-- can be used then; its month (and the due date) was moved on by the pause's days.
create or replace function public.membership_state(p_id uuid, p_date date, out state text, out period_id uuid,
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
    state := case when public.membership_held_until(p_id, p_date) is not null then 'held' else 'active' end;
  elsif cm.status = 'cancelled' then
    state := 'cancelled';
  elsif pr.id is not null and p_date < cm.paid_until + cm.grace_days + 1 then
    state := 'grace';
  else
    state := 'paused';
  end if;
  if state in ('active', 'grace', 'held') then
    period_id := pr.id;
    visits_left := case when pr.visits_allowed is null then null else greatest(pr.visits_allowed - pr.visits_used, 0) end;
  end if;
end;
$$;

-- Pause: {branch_id, customer_membership_id, days, reason}. The owner or a manager, for a membership whose month is
-- running today and whose plan allows pauses, within the year's pause days left. From today: the month in progress and
-- any months paid ahead move on by the days, and so does the due date (and with it the grace days); later months start
-- on the new day of the month. In the activity log.
create function public.pause_membership(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'manageBalances');
  cm customer_memberships;
  pr membership_periods;
  st record;
  v_today date := public.branch_today(v_branch);
  v_days int;
  v_left int;
  v_until date;
begin
  if coalesce(p ->> 'days', '') !~ '^[0-9]{1,3}$' then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  v_days := (p ->> 'days')::int;
  select * into cm from customer_memberships where id = nullif(p ->> 'customer_membership_id', '')::uuid
    and business_id = m.business_id for update;
  if cm.id is null or cm.status <> 'active' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into st from public.membership_state(cm.id, v_today);
  if cm.max_pause_days is null or st.state <> 'active' then
    raise exception 'pause_not_allowed' using errcode = '22023';
  end if;
  v_left := cm.max_pause_days - public.membership_pause_days(cm.id, extract(year from v_today)::int);
  if v_days < 1 or v_days > v_left then
    raise exception 'pause_too_long' using errcode = '22023';
  end if;
  select * into pr from membership_periods where id = st.period_id for update;
  update membership_periods set starts_on = starts_on + v_days, ends_on = ends_on + v_days
  where customer_membership_id = cm.id and not refunded and starts_on >= pr.ends_on;
  update membership_periods set ends_on = ends_on + v_days where id = pr.id;
  update customer_memberships set paid_until = paid_until + v_days,
    anchor_day = extract(day from paid_until + v_days)::int
  where id = cm.id;
  insert into membership_pauses (business_id, customer_membership_id, starts_on, days, ends_on, reason, created_by)
  values (m.business_id, cm.id, v_today, v_days, v_today + v_days, btrim(p ->> 'reason'), m.id);
  v_until := v_today + v_days - 1;
  perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'customer_membership', cm.id,
    'Paused ' || cm.name || ' of ' || (select name from customers where id = cm.customer_id) || ' until '
    || to_char(v_until, 'DD Mon YYYY') || ': ' || btrim(p ->> 'reason'),
    jsonb_build_object('due_on', cm.paid_until), jsonb_build_object('due_on', cm.paid_until + v_days, 'days', v_days));
  return jsonb_build_object('paused_until', v_until, 'due_on', cm.paid_until + v_days, 'days_left', v_left - v_days);
end;
$$;
revoke execute on function public.pause_membership(jsonb) from public, anon;
grant execute on function public.pause_membership(jsonb) to authenticated;

-- Notes on a customer's membership (H 32): whoever edits customers.
create function public.set_membership_notes(p_branch uuid, p_id uuid, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
begin
  if length(coalesce(p_notes, '')) > 500 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  update customer_memberships set notes = nullif(btrim(coalesce(p_notes, '')), '')
  where id = p_id and business_id = m.business_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.set_membership_notes(uuid, uuid, text) from public, anon;
grant execute on function public.set_membership_notes(uuid, uuid, text) to authenticated;

-- Cancel, as in migration 169, with the plan's minimum months (choice 5): before they are paid, only the owner can
-- cancel (always with a reason); the activity log keeps the months paid and the minimum.
create or replace function public.cancel_membership(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  -- No money back: owner or manager. This month's money back: whoever can refund a sale (the owner, 17 Dec).
  m members := public.require_can(v_branch, case when coalesce((p ->> 'refund')::boolean, false) then 'refund'
                                                 else 'manageBalances' end);
  cm customer_memberships;
  pr membership_periods;
  sl sale_lines;
  v_today date := public.branch_today(v_branch);
  v_refund boolean := coalesce((p ->> 'refund')::boolean, false);
  v_method payment_method := nullif(p ->> 'method', '')::payment_method;
  v_out jsonb;
  v_incl boolean;
  v_paid int;
begin
  select * into cm from customer_memberships where id = (p ->> 'customer_membership_id')::uuid
    and business_id = m.business_id for update;
  if cm.id is null or cm.status <> 'active' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select count(*)::int into v_paid from membership_periods where customer_membership_id = cm.id and not refunded;
  if cm.min_months is not null and v_paid < cm.min_months and m.role <> 'owner' then
    raise exception 'min_months' using errcode = '42501';
  end if;
  if v_refund then
    if v_method is null or v_method = 'bank' then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    select * into pr from membership_periods where customer_membership_id = cm.id and not refunded
      and starts_on <= v_today and v_today < ends_on for update;
    if pr.id is null then
      raise exception 'nothing_to_refund' using errcode = '22023';
    end if;
    select * into sl from sale_lines where membership_period_id = pr.id and kind = 'membership';
    v_incl := coalesce((select (tax_snapshot ->> 'inclusive')::boolean from sales where id = pr.sale_id), true);
    v_out := public.prepaid_refund(m.id, v_branch, pr.sale_id, pr.value_minor,
      (select coalesce(jsonb_agg(jsonb_build_object('code', x ->> 'code', 'rate', (x ->> 'rate')::numeric,
                                                    'amount', (x ->> 'amount')::bigint,
                                                    'base', case when sl.vat_minor = 0 then 0 else
                                                      round((case when v_incl then sl.net_minor else sl.net_minor - sl.vat_minor end)
                                                            * (x ->> 'amount')::numeric / sl.vat_minor)::bigint end)), '[]')
       from jsonb_array_elements(coalesce(sl.tax_codes, '[]')) x),
      v_method, p ->> 'reason', 'service_revenue', null, pr.id, nullif(p ->> 'idempotency_key', ''),
      nullif(p ->> 'approval_id', '')::uuid);
    update membership_periods set refunded = true where id = pr.id;
    -- Later months paid ahead are refunded the same way, one by one, by the owner; this month ends today.
    update customer_memberships set paid_until = v_today where id = cm.id;
  end if;
  update customer_memberships set status = 'cancelled', cancelled_on = v_today where id = cm.id;
  perform public.write_audit(cm.business_id, v_branch, m.id, 'update', 'customer_membership', cm.id,
    'Cancelled membership ' || cm.name || ' for ' || (select name from customers where id = cm.customer_id) || ': '
    || btrim(p ->> 'reason'), null,
    jsonb_build_object('refund', v_out, 'months_paid', v_paid, 'min_months', cm.min_months));
  return coalesce(v_out, '{}'::jsonb) || jsonb_build_object('cancelled', true);
end;
$$;

-- What the activity log keeps of a membership plan, now with its rules.
create or replace function public.membership_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', m.name, 'monthly_price_minor', m.monthly_price_minor, 'benefit', m.benefit,
    'visits_per_month', m.visits_per_month, 'value_per_visit_minor', m.value_per_visit_minor,
    'percent_bps', m.percent_bps, 'all_services', m.all_services, 'grace_days', m.grace_days,
    'carry_over', m.carry_over, 'all_branches', m.all_branches, 'status', m.status,
    'terms', m.terms, 'daily_limit', m.daily_limit, 'joining_fee_minor', m.joining_fee_minor,
    'min_months', m.min_months, 'max_pause_days', m.max_pause_days,
    'service_ids', (select coalesce(jsonb_agg(s.service_id order by s.service_id), '[]')
                    from membership_services s where s.membership_id = m.id),
    'branch_ids', (select coalesce(jsonb_agg(x.branch_id order by x.branch_id), '[]')
                   from membership_branches x where x.membership_id = m.id))
  from memberships m where m.id = p_id
$$;

-- Save a membership, as in migration 166, with the rules: {…, terms?, daily_limit? (Unlimited), joining_fee_minor?,
-- min_months?, max_pause_days?}; empty means none.
create or replace function public.save_membership(p jsonb) returns uuid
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
  v_terms text := nullif(btrim(coalesce(p ->> 'terms', '')), '');
  v_daily int;
  v_fee bigint;
  v_min int;
  v_pause int;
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
  -- The rules: whole numbers in range, or none.
  if coalesce(nullif(p ->> 'daily_limit', ''), '1') !~ '^[0-9]{1,2}$'
     or coalesce(nullif(p ->> 'joining_fee_minor', ''), '1') !~ '^[0-9]{1,12}$'
     or coalesce(nullif(p ->> 'min_months', ''), '2') !~ '^[0-9]{1,2}$'
     or coalesce(nullif(p ->> 'max_pause_days', ''), '1') !~ '^[0-9]{1,3}$' then
    raise exception 'invalid_rules' using errcode = '22023';
  end if;
  v_daily := case when v_benefit = 'unlimited' then nullif(p ->> 'daily_limit', '')::int end;
  v_fee := nullif(nullif(p ->> 'joining_fee_minor', '')::bigint, 0);
  v_min := nullif(p ->> 'min_months', '')::int;
  v_pause := nullif(nullif(p ->> 'max_pause_days', '')::int, 0);
  if coalesce(v_daily, 1) not between 1 and 20 or coalesce(v_min, 2) not between 2 and 36
     or coalesce(v_pause, 1) not between 1 and 365 or length(coalesce(v_terms, '')) > 200 then
    raise exception 'invalid_rules' using errcode = '22023';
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
      all_branches = v_all, terms = v_terms, daily_limit = v_daily, joining_fee_minor = v_fee, min_months = v_min,
      max_pause_days = v_pause, updated_at = now()
    where id = v_id;
    delete from membership_services where membership_id = v_id;
    delete from membership_branches where membership_id = v_id;
  else
    insert into memberships (business_id, name, monthly_price_minor, benefit, visits_per_month, value_per_visit_minor,
                             percent_bps, all_services, grace_days, carry_over, all_branches, terms, daily_limit,
                             joining_fee_minor, min_months, max_pause_days, created_by)
    values (v_business, v_name, (p ->> 'monthly_price_minor')::bigint, v_benefit,
            case when v_benefit = 'visits' then (p ->> 'visits_per_month')::int end,
            case when v_benefit = 'unlimited' then (p ->> 'value_per_visit_minor')::bigint end,
            case when v_benefit = 'percent_off' then (p ->> 'percent_bps')::int end,
            v_every, coalesce((p ->> 'grace_days')::int, 3),
            v_benefit = 'visits' and coalesce((p ->> 'carry_over')::boolean, false), v_all, v_terms, v_daily, v_fee,
            v_min, v_pause, m.id)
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

-- D. Points in the salon's own numbers -----------------------------------------------------------------------------
alter table public.loyalty_settings
  add column points_earn int check (points_earn between 1 and 1000000),
  add column points_earn_minor bigint check (points_earn_minor between 1 and 1000000000000);
-- The same rule as before, in whole numbers: 1 point per AED 1 becomes 1 for every 100 fils; 0.5 per AED 1 becomes
-- 1 for every 200 fils.
update public.loyalty_settings l set points_earn = (x.e / x.g)::int, points_earn_minor = x.u / x.g
from (select s.business_id, round(s.points_per_unit * 1000)::bigint as e,
             (1000 * power(10, public.currency_decimals(b.currency)))::bigint as u,
             gcd(round(s.points_per_unit * 1000)::bigint, (1000 * power(10, public.currency_decimals(b.currency)))::bigint) as g
      from public.loyalty_settings s join public.businesses b on b.id = s.business_id) x
where x.business_id = l.business_id;
alter table public.loyalty_settings
  alter column points_earn set default 1, alter column points_earn set not null,
  alter column points_earn_minor set default 100, alter column points_earn_minor set not null;

-- Loyalty settings, as in migration 166, with the points rule as {points_earn, points_earn_minor} (whole numbers; "Earn
-- 200 points for every QAR 200"). An older screen's points_per_unit is still taken. points_per_unit follows the rule
-- (rounded to 3 places) for anything that reads it; the sale uses the rule itself (migration 174).
create or replace function public.save_loyalty(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_stamps boolean := coalesce((p ->> 'stamps_on')::boolean, false);
  v_before jsonb;
  v_scale numeric := power(10, public.currency_decimals((select currency from businesses where id = v_business)));
  v_earn bigint;
  v_earn_minor bigint;
  v_g bigint;
begin
  if v_stamps and (jsonb_typeof(p -> 'stamp_service_ids') <> 'array' or jsonb_array_length(p -> 'stamp_service_ids') = 0
     or exists (select 1 from jsonb_array_elements_text(p -> 'stamp_service_ids') x
                where not exists (select 1 from services s where s.id = x::uuid and s.business_id = v_business))) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  if p ? 'points_earn' or p ? 'points_earn_minor' then
    if coalesce(p ->> 'points_earn', '') !~ '^[0-9]{1,7}$' or coalesce(p ->> 'points_earn_minor', '') !~ '^[0-9]{1,13}$' then
      raise exception 'invalid_rule' using errcode = '22023';
    end if;
    v_earn := (p ->> 'points_earn')::bigint;
    v_earn_minor := (p ->> 'points_earn_minor')::bigint;
  else
    -- An older screen: points per 1 of the currency, as whole numbers.
    v_earn := round(coalesce((p ->> 'points_per_unit')::numeric, 1) * 1000)::bigint;
    v_earn_minor := (1000 * v_scale)::bigint;
    v_g := gcd(v_earn, v_earn_minor);
    if v_g > 0 then
      v_earn := v_earn / v_g;
      v_earn_minor := v_earn_minor / v_g;
    end if;
  end if;
  -- At most 1,000 points for each 1 of the currency (as before).
  if v_earn not between 1 and 1000000 or v_earn_minor not between 1 and 1000000000000
     or v_earn * v_scale > 1000 * v_earn_minor then
    raise exception 'invalid_rule' using errcode = '22023';
  end if;
  select to_jsonb(l) - 'updated_at' - 'updated_by' into v_before from loyalty_settings l where business_id = v_business;
  insert into loyalty_settings as l (business_id, stamps_on, stamps_needed, stamp_reward, stamp_reward_bps,
    stamp_expiry_months, points_on, points_per_unit, points_earn, points_earn_minor, points_reward_points,
    points_reward_minor, points_min, points_expiry_months, free_reward_commission, all_branches, updated_by, updated_at)
  values (v_business, v_stamps, coalesce((p ->> 'stamps_needed')::int, 10),
    coalesce(nullif(p ->> 'stamp_reward', ''), 'free_service'),
    case when p ->> 'stamp_reward' = 'percent_off' then (p ->> 'stamp_reward_bps')::int end,
    coalesce((p ->> 'stamp_expiry_months')::int, 12), coalesce((p ->> 'points_on')::boolean, false),
    greatest(0.001, least(1000, round(v_earn * v_scale / v_earn_minor, 3))), v_earn, v_earn_minor,
    coalesce((p ->> 'points_reward_points')::int, 100),
    coalesce((p ->> 'points_reward_minor')::bigint, 1000), coalesce((p ->> 'points_min')::int, 100),
    coalesce((p ->> 'points_expiry_months')::int, 12), coalesce(nullif(p ->> 'free_reward_commission', ''), 'none'),
    v_all, m.id, now())
  on conflict (business_id) do update set stamps_on = excluded.stamps_on, stamps_needed = excluded.stamps_needed,
    stamp_reward = excluded.stamp_reward, stamp_reward_bps = excluded.stamp_reward_bps,
    stamp_expiry_months = excluded.stamp_expiry_months, points_on = excluded.points_on,
    points_per_unit = excluded.points_per_unit, points_earn = excluded.points_earn,
    points_earn_minor = excluded.points_earn_minor, points_reward_points = excluded.points_reward_points,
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

-- F. Services ------------------------------------------------------------------------------------------------------
-- When the salon has looked at its services: a service changed, added or deleted, or Got It on the starter note. Salons
-- that exist today are not asked again (the column's default fills them once, then new salons start empty).
alter table public.businesses add column services_checked_at timestamptz default now();
alter table public.businesses alter column services_checked_at drop default;

-- Save a service, as in migration 5, plus "Earns Stamps" (earns_stamps, when given: the Loyalty page's list) and the
-- services check.
create or replace function public.save_service(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  v_member uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_item uuid;
  r jsonb;
  v_branch uuid;
begin
  if not public.has_role(v_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_member := public.current_member_id(v_business);
  if not exists (select 1 from service_categories where id = (p ->> 'category_id')::uuid and business_id = v_business) then
    raise exception 'category_required' using errcode = '22023';
  end if;
  if coalesce((p ->> 'price_minor')::bigint, -1) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;

  if v_id is null then
    insert into services (business_id, category_id, name, price_minor, duration_min, buffer_min,
                          requires_room, requires_patch_test)
    values (v_business, (p ->> 'category_id')::uuid, btrim(p ->> 'name'), (p ->> 'price_minor')::bigint,
            (p ->> 'duration_min')::int, coalesce((p ->> 'buffer_min')::int, 0),
            coalesce((p ->> 'requires_room')::boolean, false), coalesce((p ->> 'requires_patch_test')::boolean, false))
    returning id into v_id;
  else
    if not exists (select 1 from services where id = v_id and business_id = v_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    update services set
      category_id = (p ->> 'category_id')::uuid,
      name = btrim(p ->> 'name'),
      price_minor = (p ->> 'price_minor')::bigint,
      duration_min = (p ->> 'duration_min')::int,
      buffer_min = coalesce((p ->> 'buffer_min')::int, 0),
      requires_room = coalesce((p ->> 'requires_room')::boolean, false),
      requires_patch_test = coalesce((p ->> 'requires_patch_test')::boolean, false),
      status = coalesce(nullif(p ->> 'status', ''), status)
    where id = v_id;
  end if;

  if p ? 'recipe' then
    delete from service_recipe_items where service_id = v_id;
    for r in select * from jsonb_array_elements(p -> 'recipe') loop
      v_item := nullif(r ->> 'item_id', '')::uuid;
      if v_item is null then
        select id into v_item from inventory_items
        where business_id = v_business and lower(name) = lower(btrim(r ->> 'item_name'));
        if v_item is null then
          insert into inventory_items (business_id, name, kind, unit)
          values (v_business, btrim(r ->> 'item_name'), 'consumable', coalesce(nullif(r ->> 'unit', ''), 'pcs'))
          returning id into v_item;
          for v_branch in select id from branches where business_id = v_business loop
            insert into stock_levels (item_id, branch_id, qty) values (v_item, v_branch, 0) on conflict do nothing;
          end loop;
        end if;
      elsif not exists (select 1 from inventory_items where id = v_item and business_id = v_business) then
        raise exception 'not_found' using errcode = 'P0002';
      end if;
      insert into service_recipe_items (service_id, item_id, qty) values (v_id, v_item, (r ->> 'qty')::numeric)
      on conflict (service_id, item_id) do update set qty = service_recipe_items.qty + excluded.qty;
    end loop;
  end if;

  -- Earns Stamps: the same list the Loyalty page edits.
  if p ? 'earns_stamps' then
    if coalesce((p ->> 'earns_stamps')::boolean, false) then
      insert into loyalty_services (service_id, business_id) values (v_id, v_business) on conflict do nothing;
    else
      delete from loyalty_services where service_id = v_id;
    end if;
  end if;
  update businesses set services_checked_at = now() where id = v_business and services_checked_at is null;

  perform public.write_audit(v_business, null, v_member,
    case when p ? 'id' then 'update' else 'create' end, 'service', v_id, 'Saved service ' || btrim(p ->> 'name'));
  return v_id;
end;
$$;

-- Delete a service never used (choice 6): no sale, booking, package, membership (sold or on sale) or recipe has it.
-- Otherwise it can only be archived, so old receipts and reports stay right.
create function public.delete_service(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
begin
  select * into sv from services where id = p_id;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  if exists (select 1 from sale_lines where service_id = p_id)
     or exists (select 1 from appointment_services where service_id = p_id)
     or exists (select 1 from package_items where service_id = p_id)
     or exists (select 1 from customer_package_items where service_id = p_id)
     or exists (select 1 from membership_services where service_id = p_id)
     or exists (select 1 from customer_memberships where business_id = sv.business_id and p_id = any (service_ids))
     or exists (select 1 from service_recipe_items where service_id = p_id) then
    raise exception 'service_in_use' using errcode = '22023';
  end if;
  begin
    delete from services where id = p_id;
  exception when foreign_key_violation then
    raise exception 'service_in_use' using errcode = '22023';
  end;
  update businesses set services_checked_at = now() where id = sv.business_id and services_checked_at is null;
  perform public.write_audit(sv.business_id, null, m.id, 'delete', 'service', p_id, 'Deleted service ' || sv.name,
    to_jsonb(sv), null);
end;
$$;

-- Got It on the starter-services note.
create function public.mark_services_checked(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'manageServices');
begin
  update businesses set services_checked_at = now() where id = p_business and services_checked_at is null;
end;
$$;

revoke execute on function public.sell_again_package(uuid), public.sell_again_membership(uuid),
  public.prepaid_counts(uuid), public.delete_service(uuid), public.mark_services_checked(uuid) from public, anon;
grant execute on function public.sell_again_package(uuid), public.sell_again_membership(uuid),
  public.prepaid_counts(uuid), public.delete_service(uuid), public.mark_services_checked(uuid) to authenticated;

-- H 30. The Member badge -------------------------------------------------------------------------------------------
-- For the customers on a screen (lists, search, queue, calendar, checkout): [{customer_id, membership_id, name, state,
-- held_until}], one membership each (a running one first). state: active, due_soon (due within 7 days), grace,
-- paused (unpaid after its grace days) or held (a pause: "Paused Until …").
create function public.customer_member_status(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  v_today date := public.branch_today(p_branch);
begin
  return coalesce((
    select jsonb_agg(x.j)
    from (select distinct on (cm.customer_id) jsonb_build_object('customer_id', cm.customer_id,
                   'membership_id', cm.id, 'name', cm.name,
                   'state', case when st.state = 'active' and cm.status = 'active'
                                      and cm.paid_until between v_today and v_today + 7 then 'due_soon'
                                 else st.state end,
                   'held_until', public.membership_held_until(cm.id, v_today)) as j
          from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
          where cm.business_id = m.business_id and cm.customer_id = any (p_ids) and st.state <> 'cancelled'
          order by cm.customer_id,
                   case st.state when 'active' then 0 when 'held' then 1 when 'grace' then 2 else 3 end,
                   cm.created_at desc) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.customer_member_status(uuid, uuid[]) from public, anon;
grant execute on function public.customer_member_status(uuid, uuid[]) to authenticated;

-- A customer's gift cards with money left.
create function public.customer_gift_balance(p_customer uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(balance_minor), 0)::bigint from gift_cards where customer_id = p_customer and status = 'active'
$$;
revoke execute on function public.customer_gift_balance(uuid) from public, anon, authenticated;

-- What a customer can use at a branch today, as in migration 167, plus: a membership's pause, its visits a day and the
-- visits used today (checkout says why it can't be used); the points rule in whole numbers.
create or replace function public.customer_benefits(p_branch uuid, p_customer uuid) returns jsonb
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
    'phone', c.phone,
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
        'held_until', public.membership_held_until(cm.id, v_today),
        'daily_limit', cm.daily_limit,
        'visits_today', (select count(*) from sale_lines sl join sales sa on sa.id = sl.sale_id
                         where sl.customer_membership_id = cm.id and sl.kind = 'membership_use'
                           and sl.returned_on is null and sa.business_date = v_today),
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
      'points_per_unit', s.points_per_unit, 'points_earn', s.points_earn, 'points_earn_minor', s.points_earn_minor,
      'points_ready', s.points_on and lb.points >= greatest(s.points_min, s.points_reward_points)) end);
end;
$$;

-- The customer page, as in migration 167, plus her number and gift card balance, and for each membership (H 32): its
-- rules, pause, where and by whom it was sold, its notes and the months paid with their sales.
create or replace function public.customer_balances(p_branch uuid, p_customer uuid) returns jsonb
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
    'number', c.number,
    'gift_card_minor', public.customer_gift_balance(c.id),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'status',
          case when k.status = 'active' and k.valid_until < v_today then 'expired' else k.status end,
        'starts_on', k.starts_on, 'valid_until', k.valid_until, 'paid_minor', k.paid_minor, 'sale_id', k.sale_id,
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
                                 and pr.starts_on <= v_today and v_today < pr.ends_on),
        'terms', cm.terms, 'notes', cm.notes, 'daily_limit', cm.daily_limit, 'joining_fee_minor', cm.joining_fee_minor,
        'min_months', cm.min_months,
        'months_paid', (select count(*) from membership_periods pr where pr.customer_membership_id = cm.id
                        and not pr.refunded),
        'max_pause_days', cm.max_pause_days,
        'pause_days_left', case when cm.max_pause_days is not null then cm.max_pause_days
                                - public.membership_pause_days(cm.id, extract(year from v_today)::int) end,
        'held_until', public.membership_held_until(cm.id, v_today),
        'branch_name', (select name from branches where id = cm.branch_id),
        'sold_by', (select coalesce(e.full_name, mb.display_name)
                    from membership_periods pr join sales sa on sa.id = pr.sale_id
                    left join employees e on e.id = sa.employee_id left join members mb on mb.id = sa.created_by
                    where pr.customer_membership_id = cm.id order by pr.starts_on, pr.id limit 1),
        'periods', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'starts_on', pr.starts_on,
                                                                 'ends_on', pr.ends_on, 'paid_minor', pr.paid_minor,
                                                                 'refunded', pr.refunded, 'sale_id', pr.sale_id,
                                                                 'receipt_no', sa.receipt_no)
                                              order by pr.starts_on desc, pr.id), '[]')
                    from membership_periods pr join sales sa on sa.id = pr.sale_id
                    where pr.customer_membership_id = cm.id))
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

-- H 29. The card, for whoever holds its link (no sign-in) ---------------------------------------------------------
-- Null for an unknown link; {gone: true} for a link replaced by "New Card Link". Otherwise what the card shows, always
-- up to date, in the salon's receipt language: the salon (name and logo of the branch she joined at, or her last
-- visit's, or the first), the customer and her number, her membership (a running one first) with its state, visits
-- left this month, next payment and terms, the stamp card and points when the salon has them, and her gift card
-- balance. kind: membership, or loyalty when she has no membership.
create function public.public_card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  k customer_cards;
  c customers;
  bu businesses;
  b branches;
  s loyalty_settings;
  cm customer_memberships;
  v_state text;
  v_left int;
  lb record;
  v_today date;
  v_loyal boolean;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select * into k from customer_cards where token = p_token;
  if k.id is null then
    return null;
  end if;
  if k.replaced_at is not null then
    return jsonb_build_object('gone', true);
  end if;
  select * into c from customers where id = public.customer_now(k.business_id, k.customer_id);
  if c.id is null then
    return jsonb_build_object('gone', true);
  end if;
  select * into bu from businesses where id = c.business_id;
  v_today := public.business_today(bu.id);
  select x.* into cm from customer_memberships x, lateral public.membership_state(x.id, v_today) y
  where x.customer_id = c.id and y.state <> 'cancelled'
  order by case y.state when 'active' then 0 when 'held' then 1 when 'grace' then 2 else 3 end, x.created_at desc
  limit 1;
  select * into b from branches where id = coalesce(cm.branch_id,
    (select branch_id from sales where customer_id = c.id order by created_at desc limit 1),
    (select id from branches where business_id = bu.id order by created_at, id limit 1));
  select * into s from loyalty_settings where business_id = bu.id;
  v_loyal := s.business_id is not null and (s.stamps_on or s.points_on);
  select * into lb from public.loyalty_balance(c.id, v_today);
  -- (Plain values, not a record: the card of a customer without a membership reads them too, as null.)
  if cm.id is not null then
    select y.state, y.visits_left into v_state, v_left from public.membership_state(cm.id, v_today) y;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'kind', case when cm.id is not null then 'membership' else 'loyalty' end,
    'salon', jsonb_build_object('name', bu.name, 'branch_name', b.name, 'logo_path', b.logo_path, 'phone', b.phone),
    'language', b.receipt_language,
    'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', (select number_format from tax_country_profiles where country_code = bu.country_code),
    'today', v_today,
    'customer', jsonb_build_object('name', c.name, 'number', c.number),
    'membership', case when cm.id is not null then jsonb_build_object(
      'name', cm.name, 'benefit', cm.benefit, 'starts_on', cm.starts_on,
      'state', case when v_state = 'active' and cm.status = 'active' and cm.paid_until between v_today and v_today + 7
                    then 'due_soon' else v_state end,
      'held_until', public.membership_held_until(cm.id, v_today),
      'visits_per_month', cm.visits_per_month, 'visits_left', v_left, 'percent_bps', cm.percent_bps,
      'due_on', case when cm.status = 'active' then cm.paid_until end,
      'cancelled', cm.status = 'cancelled',
      'terms', cm.terms) end,
    'stamps', case when v_loyal and s.stamps_on then jsonb_build_object('have', lb.stamps, 'needed', s.stamps_needed,
                     'reward', s.stamp_reward, 'reward_bps', s.stamp_reward_bps) end,
    'points', case when v_loyal and s.points_on then jsonb_build_object('have', lb.points,
                     'reward_points', s.points_reward_points, 'reward_minor', s.points_reward_minor) end,
    'gift_card_minor', nullif(public.customer_gift_balance(c.id), 0)));
end;
$$;
revoke execute on function public.public_card(text) from public;
grant execute on function public.public_card(text) to anon, authenticated;
