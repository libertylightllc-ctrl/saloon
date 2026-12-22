-- Pricing plans, part 1 of 3 (owner's brief and answers of 22 Dec 2026): Starter, Advanced and Team, paid every 3, 6 or
-- 12 months in USD before tax; a lower price list for the countries in a list the Console edits; salons already paying
-- keep their old price and every feature.
--
-- Nothing changes the day this goes live: the new plans are off (platform_settings.new_plans_on) until a platform owner
-- switches them on in the Console. While off, every price, request and card payment works as before.
--
-- Prices are per branch, the whole salon on one plan. A branch of 6 or more people on Team pays the Team price, its
-- smaller branches the Advanced price (the features are the same). People = everyone who signs in, as before.
--
-- Also here: a Creem refund made in the customer's own currency was saved as if it were US dollars. Now it is turned
-- into the payment's currency by its share of what the customer was charged.

-- 0. Changes a few lines of a long function that is already live, and stops the migration if they are not there exactly
--    once (so the change is seen here line by line, and never made to a different version).
create function pg_temp.patch(p_fn text, p_old text, p_new text) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_times <> 1 then
    raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end;
$patch$;

-- 1. The switch.
alter table public.platform_settings add column new_plans_on boolean not null default false;
comment on column public.platform_settings.new_plans_on is 'Starter, Advanced and Team are sold (Console switch, 22 Dec 2026). Off: the one old plan.';

-- 2. The prices: rows are only added, the newest per list, plan and length counts. USD cents, before tax, for the whole
--    length: the price of a branch, and of each person above the included ones.
create table public.plan_list_prices (
  id bigint generated always as identity primary key,
  price_list text not null check (price_list in ('standard', 'lower', 'existing')),
  plan text not null check (plan in ('starter', 'advanced', 'team', 'existing')),
  months int not null check (months in (3, 6, 12)),
  branch_minor bigint not null check (branch_minor between 100 and 100000000),
  person_minor bigint not null default 0 check (person_minor between 0 and 100000000),
  included_people int not null check (included_people between 1 and 100),
  reason text not null check (char_length(reason) between 3 and 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((price_list = 'existing') = (plan = 'existing'))
);
create index plan_list_prices_newest on public.plan_list_prices (price_list, plan, months, id desc);
alter table public.plan_list_prices enable row level security;
revoke all on table public.plan_list_prices from public, anon, authenticated;

-- 3 months = the normal price, 6 = 10% off, 12 = 20% off, each rounded to the cent once.
insert into public.plan_list_prices (price_list, plan, months, branch_minor, person_minor, included_people, reason) values
  ('standard', 'starter',   3,  2997,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'starter',   6,  5395,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'starter',  12,  9590,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'advanced',  3,  5997,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'advanced',  6, 10795,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'advanced', 12, 19190,    0,  5, 'First prices, 22 Dec 2026'),
  ('standard', 'team',      3,  8997,  897, 10, 'First prices, 22 Dec 2026'),
  ('standard', 'team',      6, 16195, 1615, 10, 'First prices, 22 Dec 2026'),
  ('standard', 'team',     12, 28790, 2870, 10, 'First prices, 22 Dec 2026'),
  ('lower',    'starter',   3,  1797,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'starter',   6,  3235,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'starter',  12,  5750,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'advanced',  3,  2997,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'advanced',  6,  5395,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'advanced', 12,  9590,    0,  5, 'First prices, 22 Dec 2026'),
  ('lower',    'team',      3,  4197,  597, 10, 'First prices, 22 Dec 2026'),
  ('lower',    'team',      6,  7555, 1075, 10, 'First prices, 22 Dec 2026'),
  ('lower',    'team',     12, 13430, 1910, 10, 'First prices, 22 Dec 2026'),
  -- Salons already paying: 13.99 a month a branch for up to 4 people, 2.99 for each one more, every feature.
  ('existing', 'existing',  3,  4197,  897,  4, 'First prices, 22 Dec 2026'),
  ('existing', 'existing',  6,  7555, 1615,  4, 'First prices, 22 Dec 2026'),
  ('existing', 'existing', 12, 13430, 2870,  4, 'First prices, 22 Dec 2026');

create function public.current_plan_prices()
returns table (price_list text, plan text, months int, branch_minor bigint, person_minor bigint, included_people int)
language sql stable security definer set search_path = public as $$
  select distinct on (p.price_list, p.plan, p.months)
         p.price_list, p.plan, p.months, p.branch_minor, p.person_minor, p.included_people
  from plan_list_prices p order by p.price_list, p.plan, p.months, p.id desc;
$$;

-- 3. The countries with the lower prices, with the country's dialling code (a lower price asks for the owner's mobile
--    from that country). Rows are only added; the newest per country counts.
create table public.lower_price_countries (
  id bigint generated always as identity primary key,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  dial_code text not null check (dial_code ~ '^[1-9][0-9]{0,3}$'),
  included boolean not null,
  reason text not null check (char_length(reason) between 3 and 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index lower_price_countries_newest on public.lower_price_countries (country_code, id desc);
alter table public.lower_price_countries enable row level security;
revoke all on table public.lower_price_countries from public, anon, authenticated;
insert into public.lower_price_countries (country_code, dial_code, included, reason)
select x.code, x.dial, true, 'First list, 22 Dec 2026'
from (values ('IN', '91'), ('PK', '92'), ('BD', '880'), ('NP', '977'), ('LK', '94'), ('EG', '20'), ('MA', '212'), ('JO', '962'),
             ('TR', '90'), ('ZA', '27'), ('KE', '254'), ('NG', '234'), ('ID', '62'), ('MY', '60'), ('PH', '63'), ('VN', '84'),
             ('BR', '55'), ('MX', '52'), ('CO', '57'), ('AR', '54')) x (code, dial);

create function public.current_lower_countries() returns table (country_code text, dial_code text)
language sql stable security definer set search_path = public as $$
  select l.country_code, l.dial_code
  from (select distinct on (c.country_code) c.* from lower_price_countries c order by c.country_code, c.id desc) l
  where l.included;
$$;

-- 4. A salon's plan. plan null: free time, free for good, or before the new plans; every feature.
alter table public.subscriptions
  add column plan text check (plan in ('starter', 'advanced', 'team', 'existing')),
  add column period_months int check (period_months between 1 and 36),
  -- A move down, or a renewal on another plan: paid already, starts the day after the running period.
  add column next_plan text check (next_plan in ('starter', 'advanced', 'team', 'existing')),
  add column next_from date,
  -- The country the price follows: set by the first payment, then changed only by a platform owner with a reason.
  add column price_country text check (price_country ~ '^[A-Z]{2}$'),
  add constraint subscriptions_next check ((next_plan is null) = (next_from is null));

alter table public.plan_events
  add column plan text check (plan in ('starter', 'advanced', 'team', 'existing')),
  add column price_list text check (price_list in ('standard', 'lower', 'existing')),
  -- The whole price of the period in USD cents, before tax and before unused days were taken off.
  add column price_minor bigint check (price_minor >= 0),
  add column credit_minor bigint not null default 0 check (credit_minor >= 0),
  -- The day an upgrade took this period's unused days off the new price (they are never taken off twice).
  add column credited_on date;

alter table public.card_payments
  add column plan text check (plan in ('starter', 'advanced', 'team', 'existing')),
  add column price_list text check (price_list in ('standard', 'lower', 'existing')),
  add column price_minor bigint check (price_minor >= 0),
  add column credit_minor bigint not null default 0 check (credit_minor >= 0),
  -- As Creem sends them with the payment (for the Payments and Tax page, built after the plans).
  add column tax_minor bigint check (tax_minor >= 0),
  add column customer_country text check (customer_country ~ '^[A-Z]{2}$'),
  add column transaction_id text,
  -- What the customer was charged in their own currency, when it is not the payment's.
  add column charged_minor bigint check (charged_minor >= 0),
  add column charged_currency text check (charged_currency ~ '^[A-Z]{3}$');

-- The plan a salon is on today: null while every feature is open to it (free time, free for good, new plans off).
create function public.salon_plan(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when not (select new_plans_on and billing_enabled from platform_settings) then null
    when s.access_type = 'comp' or s.free_until >= d.today then null
    when s.next_from <= d.today then s.next_plan
    else s.plan end
  from subscriptions s cross join lateral (select public.business_today(p_business) as today) d
  where s.business_id = p_business;
$$;

-- 5. What it costs.
create function public.plan_price_country(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select s.price_country from subscriptions s where s.business_id = b.id), b.country_code)
  from businesses b where b.id = p_business;
$$;

create function public.plan_price_list(p_business uuid, p_plan text) returns text
language sql stable security definer set search_path = public as $$
  select case when p_plan = 'existing' then 'existing'
              when exists (select 1 from public.current_lower_countries() c
                           where c.country_code = public.plan_price_country(p_business)) then 'lower'
              else 'standard' end;
$$;

-- The whole price of a length, every branch together. On Team a branch of 6 or more pays the Team price and the others
-- the Advanced price; with no such branch yet (the owner is about to add the 6th person) the biggest one pays Team.
create function public.plan_total(p_business uuid, p_plan text, p_months int) returns bigint
language sql stable security definer set search_path = public as $$
  with bp as (
    select b.people, row_number() over (order by b.people desc, b.ord) as n from public.plan_branch_people(p_business) b
  )
  select sum(cp.branch_minor + cp.person_minor * greatest(bp.people - cp.included_people, 0))::bigint
  from bp
  join public.current_plan_prices() cp
    on cp.price_list = public.plan_price_list(p_business, p_plan) and cp.months = p_months
   and cp.plan = case when p_plan = 'team' and bp.people <= 5 and bp.n > 1 then 'advanced' else p_plan end;
$$;

-- The old price stays for a salon that keeps paying: until 30 days after its paid time ends.
create function public.keeps_old_price(p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from subscriptions s
                 where s.business_id = p_business and coalesce(s.next_plan, s.plan) = 'existing'
                   and s.paid_until + 30 >= public.business_today(p_business));
$$;

-- The owner's mobile: 'ok', 'missing' or 'other_country' (only a lower price asks).
create function public.plan_phone_state(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when c.phone is null then 'missing'
              when c.phone like '+' || (select l.dial_code from public.current_lower_countries() l
                                        where l.country_code = public.plan_price_country(p_business)) || '%' then 'ok'
              else 'other_country' end
  from (select 1) x
  left join lateral (select oc.phone from members m join owner_contacts oc on oc.user_id = m.user_id
                     where m.business_id = p_business and m.role = 'owner' and m.active order by m.created_at limit 1) c on true;
$$;

-- The value of the paid days not used yet, from a day on, in USD cents: each paid period's price, less anything
-- refunded, times its days left over its days. Payments in dirhams count at the fixed rate, 3.6725 a dollar.
create function public.plan_unused(p_business uuid, p_from date) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(floor(
           x.price * (x.last_day - greatest(x.first_day, p_from) + 1)::numeric / (x.until_day - x.first_day + 1)), 0)), 0)::bigint
  from (
    select coalesce(e.paid_from, (e.paid_until - make_interval(months => e.months))::date + 1) as first_day,
           e.paid_until as until_day, least(e.paid_until, s.paid_until) as last_day,
           coalesce(e.price_minor, case coalesce(e.currency, 'AED') when 'USD' then e.amount_minor
                                     when 'AED' then round(e.amount_minor / 3.6725) else 0 end)::numeric
             * case when e.amount_minor > 0 then 1 - least(public.payment_refunded(e.id)::numeric / e.amount_minor, 1) else 1 end as price
    from plan_events e join subscriptions s on s.business_id = e.business_id
    where e.business_id = p_business and e.kind = 'activate' and e.credited_on is null and e.amount_minor > 0
      and e.months is not null and e.paid_until >= p_from
  ) x
  where x.last_day >= greatest(x.first_day, p_from);
$$;

-- One place decides what choosing a plan means today:
--   new    no paid time running: starts today, or when the free time ends
--   renew  the same plan again: after the paid time
--   now    an upgrade: starts today, the unused days come off the price
--   next   any other change: after the paid time
-- problem: why it cannot be paid (the app words it), or null.
create function public.plan_choice(p_business uuid, p_plan text, p_months int,
  out change text, out price_list text, out price_minor bigint, out credit_minor bigint, out due_minor bigint,
  out starts_on date, out ends_on date, out anchor_day int, out problem text)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  v_today date := public.business_today(p_business);
  v_now text;
  v_free date;
  v_next record;
begin
  select * into s from subscriptions where business_id = p_business;
  price_list := public.plan_price_list(p_business, p_plan);
  price_minor := public.plan_total(p_business, p_plan, p_months);
  credit_minor := 0;
  if price_minor is null then
    problem := 'invalid_amount';
    return;
  end if;
  v_free := case when s.access_type in ('trial', 'pilot') then s.free_until end;
  v_now := case when s.next_from <= v_today then s.next_plan else s.plan end;
  if s.paid_until is null or s.paid_until < v_today then
    change := 'new';
  elsif s.next_from > v_today then
    -- Another plan is already paid for after this one: only more of that plan can be added.
    change := 'renew';
    if p_plan <> s.next_plan then
      problem := 'plan_change_waiting';
    end if;
  elsif v_now is null or v_now = p_plan then
    change := 'renew';
  elsif (v_now = 'starter' and p_plan in ('advanced', 'team')) or (v_now = 'advanced' and p_plan = 'team') then
    change := 'now';
  else
    change := 'next';
  end if;

  if change = 'now' then
    starts_on := greatest(v_today, v_free + 1);
    anchor_day := extract(day from starts_on)::int;
    ends_on := public.plan_end(starts_on, anchor_day, p_months);
    credit_minor := public.plan_unused(p_business, starts_on);
  else
    v_next := public.plan_next_period(p_business, p_months);
    starts_on := v_next.paid_from;
    ends_on := v_next.paid_until;
    anchor_day := v_next.anchor_day;
  end if;
  due_minor := price_minor - credit_minor;

  if problem is null then
    problem := case
      when p_plan = 'existing' and not public.keeps_old_price(p_business) then 'old_price_ended'
      when p_plan in ('starter', 'advanced')
           and exists (select 1 from public.plan_branch_people(p_business) bp where bp.people > 5) then 'too_many_people'
      -- Creem takes at least USD 1; a longer length is offered instead.
      when due_minor < 100 then 'credit_over_price' end;
  end if;
end;
$$;

-- 6. What of the salon's own work Starter does not have, so the owner sees it before choosing.
create function public.plan_features_used(p_business uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array_remove(array[
    case when exists (select 1 from payroll_runs where business_id = p_business)
           or exists (select 1 from payroll_adjustments where business_id = p_business) then 'payroll' end,
    case when exists (select 1 from attendance where business_id = p_business) then 'attendance' end,
    case when exists (select 1 from leaves where business_id = p_business) then 'leave' end,
    case when exists (select 1 from purchase_bills where business_id = p_business)
           or exists (select 1 from deliveries where business_id = p_business)
           or exists (select 1 from stock_counts where business_id = p_business) then 'stock' end,
    case when exists (select 1 from customer_packages where business_id = p_business) then 'packages' end,
    case when exists (select 1 from customer_memberships where business_id = p_business) then 'memberships' end,
    case when exists (select 1 from loyalty_entries where business_id = p_business) then 'loyalty' end,
    case when exists (select 1 from gift_cards where business_id = p_business) then 'gift_cards' end,
    case when exists (select 1 from compliance_documents where business_id = p_business)
           or exists (select 1 from hygiene_logs where business_id = p_business) then 'licences' end,
    case when exists (select 1 from periods where business_id = p_business and status = 'closed') then 'accounting' end,
    case when exists (select 1 from members where business_id = p_business and role = 'accountant' and active) then 'accountant' end
  ], null);
$$;

-- 7. Every plan and length for one salon: the Plan & Billing screen and the Console's payment form read this.
create function public.plan_offers_for(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  v_today date := public.business_today(p_business);
  v_list text := public.plan_price_list(p_business, 'starter');
begin
  select * into s from subscriptions where business_id = p_business;
  return jsonb_build_object(
    'today', v_today,
    'plan', case when s.next_from <= v_today then s.next_plan else s.plan end,
    'period_months', s.period_months,
    'next_plan', case when s.next_from > v_today then s.next_plan end,
    'next_from', case when s.next_from > v_today then s.next_from end,
    'price_list', v_list,
    'price_country', public.plan_price_country(p_business),
    'phone', case when v_list = 'lower' then public.plan_phone_state(p_business) end,
    'used', to_jsonb(public.plan_features_used(p_business)),
    'branches', (select jsonb_agg(jsonb_build_object('branch_id', bp.branch_id, 'name', bp.name, 'people', bp.people) order by bp.ord)
                 from public.plan_branch_people(p_business) bp),
    'plans', (select jsonb_agg(x.o order by x.ord)
              from (select p.ord, jsonb_build_object('plan', p.plan, 'lengths',
                             (select jsonb_agg(jsonb_build_object('months', m, 'change', c.change, 'price_minor', c.price_minor,
                                       'credit_minor', c.credit_minor, 'due_minor', c.due_minor, 'starts_on', c.starts_on,
                                       'ends_on', c.ends_on, 'problem', c.problem) order by m)
                              from unnest(array[3, 6, 12]) m cross join lateral public.plan_choice(p_business, p.plan, m) c)) as o
                    from unnest(array['existing', 'starter', 'advanced', 'team']) with ordinality p (plan, ord)
                    where p.plan <> 'existing' or public.keeps_old_price(p_business)) x));
end;
$$;

create function public.plan_offers(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from members where business_id = p_business and user_id = auth.uid() and active and role = 'owner') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not (select new_plans_on and billing_enabled from platform_settings) then
    return null;
  end if;
  return public.plan_offers_for(p_business);
end;
$$;

-- The checks before an owner pays for or asks for a plan.
create function public.plan_choice_checked(p_business uuid, p_plan text, p_months int,
  out change text, out price_list text, out price_minor bigint, out credit_minor bigint, out due_minor bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  v_phone text;
begin
  if p_plan is null or p_plan not in ('starter', 'advanced', 'team', 'existing')
     or p_months is null or p_months not in (3, 6, 12) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  select * into c from public.plan_choice(p_business, p_plan, p_months);
  if c.problem is not null then
    raise exception '%', c.problem using errcode = '22023';
  end if;
  if c.price_list = 'lower' then
    v_phone := public.plan_phone_state(p_business);
    if v_phone <> 'ok' then
      raise exception '%', case v_phone when 'missing' then 'phone_missing' else 'phone_other_country' end using errcode = '22023';
    end if;
  end if;
  change := c.change; price_list := c.price_list; price_minor := c.price_minor; credit_minor := c.credit_minor;
  due_minor := c.due_minor;
end;
$$;

-- 8. A paid plan starts. Never refuses: the money is here already. p_credit: the unused days taken off the price when it
--    was asked, so an upgrade starts today even if the day has changed since.
create function public.plan_apply(p_business uuid, p_plan text, p_months int, p_credit bigint,
  out paid_from date, out paid_until date)
language plpgsql security definer set search_path = public as $$
declare
  s subscriptions;
  c record;
  v_today date := public.business_today(p_business);
begin
  insert into subscriptions (business_id, paid_until, trial, access_type) values (p_business, null, false, 'trial')
  on conflict (business_id) do nothing;
  select * into s from subscriptions where business_id = p_business for update;
  if s.next_from <= v_today then
    update subscriptions set plan = s.next_plan, next_plan = null, next_from = null where business_id = p_business;
    select * into s from subscriptions where business_id = p_business;
  end if;
  select * into c from public.plan_choice(p_business, p_plan, p_months);
  if c.change = 'now' or (coalesce(p_credit, 0) > 0 and s.next_plan is null and c.change <> 'new') then
    -- An upgrade: the running periods end here, their unused days are in the price paid.
    paid_from := greatest(v_today, case when s.access_type in ('trial', 'pilot') then s.free_until end + 1);
    c.anchor_day := extract(day from paid_from)::int;
    paid_until := public.plan_end(paid_from, c.anchor_day, p_months);
    update plan_events e set credited_on = v_today
    where e.business_id = p_business and e.kind = 'activate' and e.credited_on is null and e.paid_until >= plan_apply.paid_from;
    update subscriptions set plan = p_plan, next_plan = null, next_from = null where business_id = p_business;
  else
    paid_from := c.starts_on;
    paid_until := c.ends_on;
    if c.change = 'next' then
      update subscriptions set next_plan = p_plan, next_from = plan_apply.paid_from where business_id = p_business;
    elsif s.next_plan is null then
      update subscriptions set plan = p_plan where business_id = p_business;
    end if;
    -- Another plan already waiting: this payment only adds time to it (two checkouts open at once; the console shows both).
  end if;
  update subscriptions u set paid_until = plan_apply.paid_until, trial = false, grace_until = null, updated_at = now(),
    access_type = case when u.access_type = 'comp' then 'comp' else 'paid' end, anchor_day = c.anchor_day,
    period_months = p_months, price_country = coalesce(u.price_country, (select country_code from businesses where id = p_business))
  where u.business_id = p_business;
end;
$$;
-- 'paid' ends the free access early only in name: free_until stays, and a period paid during free time starts after it.

-- 9. Asking for a plan (bank transfer) and paying by card, with the plan chosen.
drop function public.request_plan(uuid, integer, text);
create function public.request_plan(p_business uuid, p_months integer, p_note text, p_plan text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_new boolean := (select new_plans_on from platform_settings);
  c record;
begin
  if not public.has_role(p_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not public.email_confirmed(auth.uid()) then
    raise exception 'email_unconfirmed' using errcode = '22023';
  end if;
  if not (select billing_enabled from platform_settings) then
    raise exception 'billing_off' using errcode = '22023';
  end if;
  if v_new then
    select * into c from public.plan_choice_checked(p_business, p_plan, p_months);
  elsif p_plan is not null or p_months is null or public.plan_length_tenths(p_months) is null then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- Two requests sent at the same moment wait here for each other, so the second sees the first.
  perform pg_advisory_xact_lock(hashtext('plan_request:' || p_business::text));
  if exists (select 1 from plan_events e where e.business_id = p_business and e.kind = 'request'
             and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                             and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))) then
    raise exception 'plan_requested' using errcode = '22023';
  end if;
  -- The price as the list has it now: the period keeps it even if the list changes before it is paid.
  if v_new then
    insert into plan_events (business_id, kind, months, amount_minor, currency, note, created_by, plan, price_list, price_minor, credit_minor)
    values (p_business, 'request', p_months, c.due_minor, 'USD', nullif(btrim(coalesce(p_note, '')), ''), auth.uid(),
            p_plan, c.price_list, c.price_minor, c.credit_minor);
  else
    insert into plan_events (business_id, kind, months, amount_minor, currency, note, created_by)
    values (p_business, 'request', p_months, public.plan_length_total(p_business, p_months), public.plan_currency(p_business),
            nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  end if;
  perform public.write_audit(p_business, null, (select id from members where business_id = p_business and user_id = auth.uid()),
    'create', 'plan_request', null, 'Asked for the plan: ' || coalesce(initcap(p_plan) || ', ', '') || p_months || ' month(s)');
end;
$$;

drop function public.card_checkout_start(uuid, integer);
create function public.card_checkout_start(p_business uuid, p_months integer, p_plan text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s platform_settings;
  v_lines jsonb;
  v_people int;
  v_extra int;
  v_amount bigint;
  v_id uuid;
  c record;
begin
  select * into s from platform_settings;
  if not exists (select 1 from members where business_id = p_business and user_id = auth.uid() and active and role = 'owner') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not public.email_confirmed(auth.uid()) then
    raise exception 'email_unconfirmed' using errcode = '22023';
  end if;
  if not s.billing_enabled then
    raise exception 'billing_off' using errcode = '22023';
  end if;
  if s.card_payments = 'off' or (s.card_payments = 'test' and not public.is_platform_admin()) then
    raise exception 'card_unavailable' using errcode = '22023';
  end if;
  if s.new_plans_on then
    select * into c from public.plan_choice_checked(p_business, p_plan, p_months);
    select coalesce(sum(bp.people), 0), coalesce(sum(greatest(bp.people - case when p_plan = 'existing' then 4 when bp.people > 5 then 10 else 5 end, 0)), 0)
      into v_people, v_extra from public.plan_branch_people(p_business) bp;
    v_amount := c.due_minor;
    insert into card_payments (business_id, mode, months, people, extra_people, amount_minor, currency, created_by, plan,
                               price_list, price_minor, credit_minor)
    values (p_business, s.card_payments, p_months, v_people, v_extra, v_amount, 'USD', auth.uid(), p_plan, c.price_list,
            c.price_minor, c.credit_minor)
    returning id into v_id;
  else
    if p_plan is not null or p_months is null or public.plan_length_tenths(p_months) is null then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_lines := public.plan_branch_lines(p_business, true);
    select coalesce(sum((l ->> 'people')::int), 0), coalesce(sum((l ->> 'extra_people')::int), 0)
      into v_people, v_extra
    from jsonb_array_elements(v_lines) l;
    v_amount := public.plan_length_total(p_business, p_months, true);
    insert into card_payments (business_id, mode, months, people, extra_people, amount_minor, currency, created_by)
    values (p_business, s.card_payments, p_months, v_people, v_extra, v_amount, 'USD', auth.uid())
    returning id into v_id;
  end if;
  -- base_minor is null: the price list decides the amount, so Creem is always given it (custom_price), never the
  -- product's own price.
  return jsonb_build_object('request_id', v_id, 'mode', s.card_payments, 'plan', p_plan, 'months', p_months, 'people', v_people,
    'extra_people', v_extra, 'amount_minor', v_amount, 'base_minor', null,
    'currency', 'USD', 'branches', v_lines, 'email', (select email from auth.users where id = auth.uid()),
    'salon_code', (select code from businesses where id = p_business));
end;
$$;

-- 10. Creem says a payment is paid. A payment that starts no plan by itself (a plain payment link) goes to review once
--     the new plans are on: its product says nothing about the salon's own price.
select pg_temp.patch('public.card_payment_completed(jsonb)',
  'if v_business is null or v_months is null or v_months not in (1, 3, 6, 12) then',
  'if v_business is null or v_months is null or v_months not in (1, 3, 6, 12) or (select new_plans_on from platform_settings) then');
select pg_temp.patch('public.card_payment_completed(jsonb)', $old$  v := public.plan_next_period(c.business_id, c.months);
  insert into subscriptions$old$, $new$  if c.plan is not null then
    select * into v from public.plan_apply(c.business_id, c.plan, c.months, c.credit_minor);
  else
  v := public.plan_next_period(c.business_id, c.months);
  insert into subscriptions$new$);
select pg_temp.patch('public.card_payment_completed(jsonb)', $old$anchor_day = excluded.anchor_day;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, paid_from)$old$, $new$anchor_day = excluded.anchor_day;
  end if;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, paid_from, plan, price_list, price_minor, credit_minor)$new$);
select pg_temp.patch('public.card_payment_completed(jsonb)',
  $old$coalesce(nullif(p ->> 'checkout_id', ''), '')), v.paid_from);$old$,
  $new$coalesce(nullif(p ->> 'checkout_id', ''), '')), v.paid_from, c.plan, c.price_list, c.price_minor, c.credit_minor);$new$);
select pg_temp.patch('public.card_payment_completed(jsonb)', $old$    customer_email = nullif(p ->> 'email', '')
  where id = c.id;$old$, $new$    customer_email = nullif(p ->> 'email', ''), tax_minor = nullif(p ->> 'tax_minor', '')::bigint,
    customer_country = substring(upper(p ->> 'customer_country') from '^[A-Z]{2}$'),
    transaction_id = nullif(p ->> 'transaction_id', ''), charged_minor = nullif(p ->> 'charged_minor', '')::bigint,
    charged_currency = substring(upper(p ->> 'charged_currency') from '^[A-Z]{3}$')
  where id = c.id;$new$);

-- 11. The refund fix: Creem gives the refund in the currency the customer paid in. In another currency than the payment
--     is kept in, the refund is the same share of the payment. Creem's notice carries what was charged; without it the
--     whole of what is left counts as refunded, and the reason says to check it.
select pg_temp.patch('public.card_payment_refunded(jsonb)', '  v_amount bigint;
begin', $new$  v_amount bigint;
  v_given bigint := nullif(p ->> 'refund_minor', '')::bigint;
  v_currency text := upper(nullif(p ->> 'refund_currency', ''));
  v_charged bigint;
  v_reason text := 'Refunded through Creem';
begin$new$);
select pg_temp.patch('public.card_payment_refunded(jsonb)',
  $old$    v_amount := least(coalesce(nullif(p ->> 'refund_minor', '')::bigint, v_left), v_left);$old$,
  $new$    if v_given is not null and v_currency is not null and v_currency <> coalesce(e.currency, 'USD') then
      v_charged := case when upper(p ->> 'charged_currency') = v_currency then nullif(p ->> 'charged_minor', '')::bigint
                        when c.charged_currency = v_currency then c.charged_minor end;
      if v_charged > 0 then
        v_given := round(e.amount_minor::numeric * v_given / v_charged)::bigint;
      else
        v_given := null;
        v_reason := 'Refunded through Creem in ' || v_currency || ': check the amount';
      end if;
    end if;
    v_amount := least(coalesce(v_given, v_left), v_left);$new$);
select pg_temp.patch('public.card_payment_refunded(jsonb)',
  $old$v_amount, coalesce(e.currency, 'USD'), 'Refunded through Creem', 'creem',$old$,
  $new$v_amount, coalesce(e.currency, 'USD'), v_reason, 'creem',$new$);

-- 12. A payment recorded in the Console, with the plan (or the plan of the request it answers).
drop function public.admin_activate(uuid, integer, bigint, text, text);
create function public.admin_activate(p_business uuid, p_months integer, p_amount_minor bigint, p_note text,
                                      p_method text default null, p_plan text default null)
returns date language plpgsql security definer set search_path = public as $$
declare
  p record;
  c record;
  v_request plan_events;
  v_plan text;
  v_answers boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_months is null or p_months not between 1 and 36 or coalesce(p_amount_minor, 0) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if p_method is not null and p_method not in ('bank', 'other') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select * into v_request from plan_events e where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                    and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
    order by e.event_no desc nulls last, e.created_at desc limit 1;
  if (select new_plans_on from platform_settings) then
    v_plan := coalesce(p_plan, v_request.plan);
    if v_plan is null or v_plan not in ('starter', 'advanced', 'team', 'existing') or p_months not in (3, 6, 12) then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
    select * into c from public.plan_choice(p_business, v_plan, p_months);
    if c.problem in ('plan_change_waiting', 'too_many_people') then
      raise exception '%', c.problem using errcode = '22023';
    end if;
    -- The request's own price and credit when it is for the same plan and length.
    v_answers := coalesce(v_request.plan = v_plan and v_request.months = p_months, false);
    if v_answers then
      c.price_minor := v_request.price_minor;
      c.credit_minor := v_request.credit_minor;
      c.price_list := v_request.price_list;
    end if;
    select * into p from public.plan_apply(p_business, v_plan, p_months, c.credit_minor);
    insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, created_by, method, paid_from,
                             plan, price_list, price_minor, credit_minor)
    values (p_business, 'activate', p_months, p_amount_minor, 'USD', p.paid_until, nullif(btrim(coalesce(p_note, '')), ''),
            auth.uid(), p_method, p.paid_from, v_plan, c.price_list, c.price_minor, c.credit_minor);
    return p.paid_until;
  end if;
  if p_plan is not null then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  -- Paid time runs on from the end of a running plan or free time (no free day is lost); otherwise from today. Each
  -- month ends on the plan's day (1 month from 29 Sep runs to 29 Oct; 3 months from 30 Nov to 28 Feb, then 30 Mar).
  p := public.plan_next_period(p_business, p_months);
  insert into subscriptions (business_id, paid_until, trial, access_type, anchor_day)
  values (p_business, p.paid_until, false, 'paid', p.anchor_day)
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(), grace_until = null,
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end, anchor_day = excluded.anchor_day;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, created_by, method, paid_from)
  values (p_business, 'activate', p_months, p_amount_minor,
          case when v_request.months = p_months and v_request.currency is not null then v_request.currency
               else (select currency from public.plan_price(p_business)) end,
          p.paid_until, nullif(btrim(coalesce(p_note, '')), ''), auth.uid(), p_method, p.paid_from);
  return p.paid_until;
end;
$$;

-- 13. The functions that show a price. With the new plans on, everything is in USD, and a salon's month is a third of its
--     3-month price (a salon that has not chosen yet: Advanced, or Team when a branch has 6 or more).
create function public.plan_monthly(p_business uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(round(public.plan_total(p_business, coalesce(public.salon_plan(p_business),
    case when exists (select 1 from public.plan_branch_people(p_business) bp where bp.people > 5) then 'team' else 'advanced' end),
    3) / 3.0), 0)::bigint;
$$;

select pg_temp.patch('public.plan_currency(uuid)', 'select case when exists',
  'select case when (select new_plans_on from platform_settings) then ''USD'' when exists');
select pg_temp.patch('public.plan_quote(uuid)', 'coalesce((select sum(cp.branch_minor',
  'case when s.new_plans_on then public.plan_monthly(bu.id) else coalesce((select sum(cp.branch_minor');
select pg_temp.patch('public.plan_quote(uuid)', 'from public.plan_branch_people(bu.id) bp), 0)::bigint',
  'from public.plan_branch_people(bu.id) bp), 0)::bigint end');
select pg_temp.patch('public.plan_quotes()', 'coalesce(ps.branches * q.branch_minor + ps.over * q.login_minor, 0)::bigint, q.currency',
  'case when s.new_plans_on then public.plan_monthly(bu.id) else coalesce(ps.branches * q.branch_minor + ps.over * q.login_minor, 0)::bigint end, q.currency');
select pg_temp.patch('public.plan_quotes()', 'on q.currency = coalesce(',
  'on q.currency = case when s.new_plans_on then ''USD'' else coalesce(');
select pg_temp.patch('public.plan_quotes()', $old$where o.currency = bu.currency), 'USD')$old$,
  $new$where o.currency = bu.currency), 'USD') end$new$);

-- The app's copy of the plan: the plan itself, and what comes after it.
select pg_temp.patch('public.plan_status(uuid)', $old$    'requested_at', v_request.created_at,$old$, $new$    'new_plans', (select new_plans_on from platform_settings),
    'plan', public.salon_plan(p_business),
    'period_months', s.period_months,
    'next_plan', case when s.next_from > v_today then s.next_plan end,
    'next_from', case when s.next_from > v_today then s.next_from end,
    'requested_plan', v_request.plan,
    'requested_amount_minor', case when v_request.plan is not null then v_request.amount_minor end,
    'requested_at', v_request.created_at,$new$);

-- The invoice says which plan was paid for.
select pg_temp.patch('public.invoice_json(uuid)', $old$'paid_at', e.created_at,$old$,
  $new$'paid_at', e.created_at, 'plan', e.plan, 'price_minor', e.price_minor, 'credit_minor', e.credit_minor,$new$);

-- The website and the app's public page: the new prices and the lower-price countries, next to the old list.
select pg_temp.patch('public.price_list()', $old$'public_free_days', s.public_free_days,$old$, $new$'public_free_days', s.public_free_days,
    'new_plans', s.new_plans_on,
    'plans', (select jsonb_agg(jsonb_build_object('list', c.price_list, 'plan', c.plan, 'months', c.months, 'branch_minor', c.branch_minor,
                                                  'person_minor', c.person_minor, 'included_people', c.included_people)
                               order by c.price_list, c.plan, c.months)
              from public.current_plan_prices() c where c.price_list <> 'existing'),
    'lower_countries', (select jsonb_agg(c.country_code order by c.country_code) from public.current_lower_countries() c),$new$);

-- The Console's payment form: every plan and length for the salon.
select pg_temp.patch('public.admin_salon_prices(uuid)', $old$    'currency', public.plan_currency(p_business),$old$,
  $new$    'currency', public.plan_currency(p_business),
    'offers', case when (select new_plans_on from platform_settings) then public.plan_offers_for(p_business) end,$new$);
select pg_temp.patch('public.admin_salon_prices(uuid)',
  $old$jsonb_build_object('months', r.months, 'amount_minor', r.amount_minor, 'currency', r.currency)$old$,
  $new$jsonb_build_object('months', r.months, 'amount_minor', r.amount_minor, 'currency', r.currency, 'plan', r.plan)$new$);

-- The email to the platform owners about a request says the plan and the amount asked.
drop function public.claim_plan_alerts();
create function public.claim_plan_alerts()
returns table (event_id uuid, salon text, code text, country_code text, owner_name text, owner_email text,
               people int, included_people int, base_minor bigint, extra_person_minor bigint, monthly_minor bigint,
               months int, note text, currency text, admin_emails text[], requested_at timestamptz, plan text, amount_minor bigint)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with claimed as (
    update plan_events e set alerted_at = clock_timestamp()
    where e.kind = 'request' and e.alerted_at is null and e.created_at > now() - interval '7 days'
    returning e.*
  )
  select c.id, b.name, b.code, b.country_code, m.display_name, u.email::text,
         q.people, q.included_people, q.base_minor, q.extra_person_minor, q.monthly_minor, c.months, c.note, q.currency,
         (select array_agg(au.email::text order by au.email) from platform_admins pa join auth.users au on au.id = pa.user_id
          where au.email is not null),
         c.created_at, c.plan, c.amount_minor
  from claimed c
  join businesses b on b.id = c.business_id
  cross join lateral public.plan_quote(b.id) q
  left join lateral (select * from members mm where mm.business_id = b.id and mm.role = 'owner'
                     order by mm.created_at limit 1) m on true
  left join auth.users u on u.id = m.user_id
  order by c.created_at;
end;
$$;

-- 14. The country locks after the first payment. The owner's own change and a platform owner's share one function.
alter function public.change_country(jsonb) rename to apply_country;
select pg_temp.patch('public.apply_country(jsonb)', $old$  if m.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;$old$, '');
create function public.change_country(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
begin
  if not exists (select 1 from businesses where id = v_business) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from members where business_id = v_business and user_id = auth.uid() and active and role = 'owner') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from subscriptions where business_id = v_business and price_country is not null) then
    raise exception 'country_paid' using errcode = '22023';
  end if;
  perform public.apply_country(p);
end;
$$;

-- p: business_id, country_code and reason; before the salon's first entry in its books also currency, timezone and the
-- tax fields, as the owner's own change sends them (then the whole country changes, not only the price's).
create function public.admin_set_price_country(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  v_country text := upper(nullif(btrim(p ->> 'country_code'), ''));
  v_reason text := nullif(btrim(coalesce(p ->> 'reason', '')), '');
  v_before text;
  v_whole boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from businesses where id = (p ->> 'business_id')::uuid for update;
  if b.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if coalesce(v_country, '') !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  v_before := public.plan_price_country(b.id);
  v_whole := nullif(p ->> 'currency', '') is not null and not exists (select 1 from journal_entries where business_id = b.id);
  if v_whole then
    perform public.apply_country(p);
  end if;
  insert into subscriptions (business_id, paid_until, trial, access_type, price_country) values (b.id, null, false, 'trial', v_country)
  on conflict (business_id) do update set price_country = excluded.price_country, updated_at = now();
  perform public.platform_audit_write('plan:country', b.id, b.name,
    jsonb_build_object('country', v_before),
    jsonb_build_object('country', v_country, 'whole_salon', v_whole, 'reason', v_reason));
end;
$$;

-- 15. The Console: the switch, the price lists, the countries, and each salon's plan.
create function public.admin_set_new_plans(p_on boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_kept int := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_on is null or v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_on = (select new_plans_on from platform_settings) then
    return jsonb_build_object('on', p_on, 'kept_old_price', 0);
  end if;
  update platform_settings set new_plans_on = p_on where id;
  if p_on then
    -- Salons whose paid time is running keep the old price and every feature.
    update subscriptions s set plan = 'existing', price_country = coalesce(s.price_country, b.country_code), updated_at = now()
    from businesses b
    where b.id = s.business_id and s.plan is null and s.access_type = 'paid' and b.closed_at is null
      and s.paid_until >= public.business_today(b.id);
    get diagnostics v_kept = row_count;
  end if;
  perform public.platform_audit_write('settings:new_plans', null, null, jsonb_build_object('on', not p_on),
    jsonb_build_object('on', p_on, 'kept_old_price', v_kept, 'reason', v_reason));
  return jsonb_build_object('on', p_on, 'kept_old_price', v_kept);
end;
$$;

create function public.admin_plan_lists() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'on', (select new_plans_on from platform_settings),
    'would_keep_old_price', (select count(*) from subscriptions s join businesses b on b.id = s.business_id
                             where s.plan is null and s.access_type = 'paid' and b.closed_at is null
                               and s.paid_until >= public.business_today(b.id)),
    'prices', (select jsonb_agg(to_jsonb(c) order by c.price_list, c.plan, c.months) from public.current_plan_prices() c),
    'countries', (select jsonb_agg(jsonb_build_object('code', l.country_code, 'dial', l.dial_code, 'included', l.included,
                                                      'reason', l.reason, 'changed_at', l.created_at) order by l.country_code)
                  from (select distinct on (c.country_code) c.* from lower_price_countries c order by c.country_code, c.id desc) l));
end;
$$;

-- p_lengths: {"3": {"branch_minor", "person_minor"}, "6": ..., "12": ...}. New prices are for new periods only.
create function public.admin_set_plan_price(p_list text, p_plan text, p_lengths jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb := '{}';
  v_branch bigint;
  v_person bigint;
  v_m int;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  -- One change at a time: two saves at once would both compare against the same "before".
  perform pg_advisory_xact_lock(hashtext('plan_list_prices'));
  select jsonb_object_agg(c.months::text, jsonb_build_object('branch_minor', c.branch_minor, 'person_minor', c.person_minor))
    into v_before from public.current_plan_prices() c where c.price_list = p_list and c.plan = p_plan;
  if v_before is null or p_lengths is null or jsonb_typeof(p_lengths) <> 'object' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  foreach v_m in array array[3, 6, 12] loop
    begin
      v_branch := (p_lengths -> v_m::text ->> 'branch_minor')::bigint;
      v_person := (p_lengths -> v_m::text ->> 'person_minor')::bigint;
    exception when others then
      raise exception 'invalid_amount' using errcode = '22023';
    end;
    if v_branch is null or v_person is null or v_branch not between 100 and 100000000 or v_person not between 0 and 100000000 then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_after := v_after || jsonb_build_object(v_m::text, jsonb_build_object('branch_minor', v_branch, 'person_minor', v_person));
  end loop;
  if v_after <> v_before then
    insert into plan_list_prices (price_list, plan, months, branch_minor, person_minor, included_people, reason, created_by)
    select c.price_list, c.plan, c.months, (v_after -> c.months::text ->> 'branch_minor')::bigint,
           (v_after -> c.months::text ->> 'person_minor')::bigint, c.included_people, v_reason, auth.uid()
    from public.current_plan_prices() c where c.price_list = p_list and c.plan = p_plan;
    perform public.platform_audit_write('settings:plan_prices', null, p_list || ' ' || p_plan,
      jsonb_build_object('list', p_list, 'plan', p_plan, 'lengths', v_before),
      jsonb_build_object('list', p_list, 'plan', p_plan, 'lengths', v_after, 'reason', v_reason));
  end if;
  return public.admin_plan_lists();
end;
$$;

create function public.admin_set_lower_country(p_country text, p_dial text, p_included boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_dial text := regexp_replace(coalesce(p_dial, ''), '\D', '', 'g');
  v_before lower_price_countries;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_country, '') !~ '^[A-Z]{2}$' or v_dial !~ '^[1-9][0-9]{0,3}$' or p_included is null then
    raise exception 'invalid_country' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('lower_price_countries'));
  select * into v_before from lower_price_countries where country_code = p_country order by id desc limit 1;
  if coalesce(v_before.included, false) <> p_included or (p_included and v_before.dial_code <> v_dial) then
    insert into lower_price_countries (country_code, dial_code, included, reason, created_by)
    values (p_country, v_dial, p_included, v_reason, auth.uid());
    perform public.platform_audit_write('settings:lower_country', null, p_country,
      jsonb_build_object('included', coalesce(v_before.included, false)), jsonb_build_object('included', p_included, 'reason', v_reason));
  end if;
  return public.admin_plan_lists();
end;
$$;

-- Each salon's plan for the Console's list and its counts. card_country: the last card's, to compare with the price's.
create function public.admin_salon_plans()
returns table (business_id uuid, plan text, period_months int, next_plan text, next_from date, price_country text,
               price_list text, card_country text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select b.id, public.salon_plan(b.id), s.period_months,
           case when s.next_from > d.today then s.next_plan end, case when s.next_from > d.today then s.next_from end,
           coalesce(s.price_country, b.country_code), public.plan_price_list(b.id, coalesce(public.salon_plan(b.id), 'starter')),
           (select cp.customer_country from card_payments cp where cp.business_id = b.id and cp.status = 'paid'
              and cp.customer_country is not null order by cp.paid_at desc limit 1)
    from businesses b left join subscriptions s on s.business_id = b.id
    cross join lateral (select public.business_today(b.id) as today) d
    where not b.is_demo;
end;
$$;

-- 16. Who may call what. Helpers are the server's only; the rest check the caller themselves.
revoke execute on function public.current_plan_prices(), public.current_lower_countries(), public.salon_plan(uuid),
  public.plan_price_country(uuid), public.plan_price_list(uuid, text), public.plan_total(uuid, text, int),
  public.keeps_old_price(uuid), public.plan_phone_state(uuid), public.plan_unused(uuid, date), public.plan_choice(uuid, text, int),
  public.plan_features_used(uuid), public.plan_offers_for(uuid), public.plan_choice_checked(uuid, text, int),
  public.plan_apply(uuid, text, int, bigint), public.plan_monthly(uuid), public.apply_country(jsonb), public.claim_plan_alerts(),
  public.plan_offers(uuid), public.request_plan(uuid, integer, text, text), public.card_checkout_start(uuid, integer, text),
  public.admin_activate(uuid, integer, bigint, text, text, text), public.change_country(jsonb), public.admin_set_price_country(jsonb),
  public.admin_set_new_plans(boolean, text), public.admin_plan_lists(), public.admin_set_plan_price(text, text, jsonb, text),
  public.admin_set_lower_country(text, text, boolean, text), public.admin_salon_plans()
  from public, anon, authenticated;
grant execute on function public.plan_offers(uuid), public.request_plan(uuid, integer, text, text),
  public.card_checkout_start(uuid, integer, text), public.admin_activate(uuid, integer, bigint, text, text, text),
  public.change_country(jsonb), public.admin_set_price_country(jsonb), public.admin_set_new_plans(boolean, text),
  public.admin_plan_lists(), public.admin_set_plan_price(text, text, jsonb, text),
  public.admin_set_lower_country(text, text, boolean, text), public.admin_salon_plans() to authenticated;
grant execute on function public.claim_plan_alerts() to service_role;
