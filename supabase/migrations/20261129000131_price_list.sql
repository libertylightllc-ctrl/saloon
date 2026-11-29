-- Console Part 2.1 (still-open brief of 29 Nov 2026): the price list in Settings, not in code. Per currency (USD, AED,
-- QAR, SAR, INR, EUR, GBP, CAD): the price per branch and per extra login for 1, 6 and 12 months. A change is new rows
-- (the old ones stay: the list's history) and a line in Changes with its reason.
--
-- Which list a salon is billed from: its own currency's when the list has it, otherwise USD. Card payments stay in
-- USD (the Creem products are in USD). AED and USD always have prices (the website shows them; USD is the fallback).
-- New prices apply to new periods only: a period asked for or paid keeps the amount it was given then.
--
-- The list starts with today's AED and USD prices (6 months = 5.4 months, 12 = 10, rounded to the cent or fils), so
-- nothing changes the day it goes live. The old price columns in platform_settings are kept in step with the AED and
-- USD monthly prices (anything still reading them reads the same).

-- 1. The list.
create table public.plan_prices (
  id bigint generated always as identity primary key,
  currency text not null check (currency in ('USD', 'AED', 'QAR', 'SAR', 'INR', 'EUR', 'GBP', 'CAD')),
  months int not null check (months in (1, 6, 12)),
  -- Both empty: the currency was taken off the list.
  branch_minor bigint check (branch_minor between 1 and 1000000000),
  login_minor bigint check (login_minor between 0 and 1000000000),
  reason text check (char_length(reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint plan_prices_both check ((branch_minor is null) = (login_minor is null))
);
comment on table public.plan_prices is
  'The price list (console Part 2.1): one row per currency and length per change, never edited; the newest wins.';
create index plan_prices_newest on public.plan_prices (currency, months, id desc);
alter table public.plan_prices enable row level security;
-- No policies: read through price_list() / admin_price_list() and the plan functions, written by admin_set_price().
revoke all on table public.plan_prices from public, anon, authenticated;

insert into public.plan_prices (currency, months, branch_minor, login_minor, reason)
select x.currency, m.months, round(x.branch * m.tenths / 10.0)::bigint, round(x.login * m.tenths / 10.0)::bigint,
       'The prices before the price list'
from public.platform_settings s
cross join lateral (values (s.currency, s.price_per_branch_minor, s.extra_person_minor),
                           (s.intl_currency, s.intl_price_per_branch_minor, s.intl_extra_person_minor)) x (currency, branch, login)
cross join (values (1, 10), (6, 54), (12, 100)) m (months, tenths)
where s.id;

-- 2. Today's list: the newest row per currency and length, without the currencies taken off.
create function public.current_prices()
returns table (currency text, months int, branch_minor bigint, login_minor bigint)
language sql stable security definer set search_path = public as $$
  select l.currency, l.months, l.branch_minor, l.login_minor
  from (select distinct on (p.currency, p.months) p.currency, p.months, p.branch_minor, p.login_minor
        from plan_prices p order by p.currency, p.months, p.id desc) l
  where l.branch_minor is not null;
$$;

-- The currency a salon is billed in: its own when the list has it, otherwise USD.
create function public.plan_currency(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.current_prices() c where c.currency = bu.currency and c.months = 1)
              then bu.currency else 'USD' end
  from businesses bu where bu.id = p_business;
$$;

-- A whole length's price for the salon as it is today: per branch, the branch price plus each login over the included
-- ones. p_card: in USD, the card currency.
create function public.plan_length_total(p_business uuid, p_months int, p_card boolean default false) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(cp.branch_minor + cp.login_minor * greatest(bp.people - s.included_people, 0)), 0)::bigint
  from platform_settings s
  join public.current_prices() cp
    on cp.months = p_months and cp.currency = case when p_card then 'USD' else public.plan_currency(p_business) end
  cross join lateral public.plan_branch_people(p_business) bp;
$$;

-- 3. The plan functions read the list (same answers as before for AED and USD).
create or replace function public.plan_quote(p_business uuid, out people integer, out included_people integer,
  out base_minor bigint, out extra_person_minor bigint, out monthly_minor bigint, out currency text)
returns record language sql stable security definer set search_path = public as $$
  select coalesce((select sum(bp.people) from public.plan_branch_people(bu.id) bp), 0)::int, s.included_people,
         cp.branch_minor, cp.login_minor,
         coalesce((select sum(cp.branch_minor + cp.login_minor * greatest(bp.people - s.included_people, 0))
                   from public.plan_branch_people(bu.id) bp), 0)::bigint,
         cp.currency
  from platform_settings s
  cross join businesses bu
  join public.current_prices() cp on cp.months = 1 and cp.currency = public.plan_currency(bu.id)
  where bu.id = p_business;
$$;

create or replace function public.plan_quotes()
returns table (business_id uuid, people integer, included_people integer, base_minor bigint, extra_person_minor bigint,
               monthly_minor bigint, currency text)
language sql stable security definer set search_path = public as $$
  with monthly as materialized (
    select c.currency, c.branch_minor, c.login_minor from public.current_prices() c where c.months = 1
  ),
  br as (
    select b.id, b.business_id, row_number() over (partition by b.business_id order by b.created_at, b.id) as n
    from branches b
  ),
  counted as (
    select case when m.role in ('owner', 'accountant') or own.id is null then first.id else own.id end as branch_id
    from members m
    left join br own on own.id = m.default_branch_id and own.business_id = m.business_id
    left join br first on first.business_id = m.business_id and first.n = 1
    where m.active
  ),
  heads as (select c.branch_id, count(*)::int as people from counted c where c.branch_id is not null group by 1),
  -- Per salon: its people, its branches, and the people over the included ones, branch by branch. A salon with no
  -- branch has no row here and costs nothing.
  per_salon as (
    select br.business_id, sum(coalesce(h.people, 0))::int as people, count(*) as branches,
           sum(greatest(coalesce(h.people, 0) - (select included_people from platform_settings), 0)) as over
    from br left join heads h on h.branch_id = br.id
    group by 1
  )
  select bu.id, coalesce(ps.people, 0), s.included_people, q.branch_minor, q.login_minor,
         coalesce(ps.branches * q.branch_minor + ps.over * q.login_minor, 0)::bigint, q.currency
  from platform_settings s
  cross join businesses bu
  join monthly q on q.currency = coalesce((select o.currency from monthly o where o.currency = bu.currency), 'USD')
  left join per_salon ps on ps.business_id = bu.id;
$$;

create or replace function public.plan_price(p_business uuid, out price_minor bigint, out currency text)
returns record language sql stable security definer set search_path = public as $$
  select cp.branch_minor, cp.currency
  from public.current_prices() cp
  where cp.months = 1 and cp.currency = public.plan_currency(p_business);
$$;

create or replace function public.plan_branch_lines(p_business uuid, p_card boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'branch_id', bp.branch_id, 'name', bp.name, 'people', bp.people,
           'extra_people', greatest(bp.people - s.included_people, 0),
           'monthly_minor', cp.branch_minor + cp.login_minor * greatest(bp.people - s.included_people, 0)) order by bp.ord), '[]'::jsonb)
  from platform_settings s
  join public.current_prices() cp
    on cp.months = 1 and cp.currency = case when p_card then 'USD' else public.plan_currency(p_business) end
  cross join lateral public.plan_branch_people(p_business) bp;
$$;

create or replace function public.plan_status(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  q record;
  s subscriptions;
  v_request plan_events;
  v_today date := public.business_today(p_business);
begin
  if not exists (select 1 from members where business_id = p_business and user_id = auth.uid() and active) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into q from public.plan_quote(p_business);
  select * into s from subscriptions where business_id = p_business;
  select * into v_request from plan_events e where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                    and a.created_at > e.created_at)
    order by created_at desc limit 1;
  return jsonb_build_object(
    'active', public.plan_active(p_business),
    'billing_enabled', (select billing_enabled from platform_settings),
    'access_type', coalesce(s.access_type, 'trial'),
    'free_until', s.free_until,
    'free', coalesce(s.access_type = 'comp' or s.free_until >= v_today, false),
    'pilot_code', s.pilot_code,
    'paid_until', s.paid_until,
    'paid', coalesce(s.paid_until >= v_today, false),
    'trial', coalesce(s.access_type = 'trial' and s.free_until >= v_today, false),
    'today', v_today,
    'people', q.people,
    'included_people', q.included_people,
    'base_minor', q.base_minor,
    'extra_person_minor', q.extra_person_minor,
    'monthly_minor', q.monthly_minor,
    'currency', q.currency,
    'branches', public.plan_branch_lines(p_business),
    -- Each length from the price list (Part 2.1); and by card, in USD.
    'lengths', (select jsonb_agg(jsonb_build_object('months', m, 'total_minor', public.plan_length_total(p_business, m)) order by m)
                from unnest(array[1, 6, 12]) m),
    'card_lengths', (select jsonb_agg(jsonb_build_object('months', m, 'total_minor', public.plan_length_total(p_business, m, true)) order by m)
                     from unnest(array[1, 6, 12]) m),
    'requested_at', v_request.created_at,
    'requested_months', v_request.months);
end;
$$;

create or replace function public.request_plan(p_business uuid, p_months integer, p_note text) returns void
language plpgsql security definer set search_path = public as $$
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
  if p_months is null or public.plan_length_tenths(p_months) is null then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- Two requests sent at the same moment wait here for each other, so the second sees the first.
  perform pg_advisory_xact_lock(hashtext('plan_request:' || p_business::text));
  if exists (select 1 from plan_events e where e.business_id = p_business and e.kind = 'request'
             and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                             and a.created_at > e.created_at)) then
    raise exception 'plan_requested' using errcode = '22023';
  end if;
  -- The price as the list has it now: the period keeps it even if the list changes before it is paid.
  insert into plan_events (business_id, kind, months, amount_minor, currency, note, created_by)
  values (p_business, 'request', p_months, public.plan_length_total(p_business, p_months), public.plan_currency(p_business),
          nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  perform public.write_audit(p_business, null, (select id from members where business_id = p_business and user_id = auth.uid()),
    'create', 'plan_request', null, 'Asked for the plan: ' || p_months || ' month(s)');
end;
$$;

create or replace function public.card_checkout_start(p_business uuid, p_months integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s platform_settings;
  v_lines jsonb;
  v_people int;
  v_extra int;
  v_amount bigint;
  v_id uuid;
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
  if p_months is null or public.plan_length_tenths(p_months) is null then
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
  -- base_minor is null: the price list decides the amount, so Creem is always given it (custom_price), never the
  -- product's own price.
  return jsonb_build_object('request_id', v_id, 'mode', s.card_payments, 'months', p_months, 'people', v_people,
    'extra_people', v_extra, 'amount_minor', v_amount, 'base_minor', null,
    'currency', 'USD', 'branches', v_lines, 'email', (select email from auth.users where id = auth.uid()),
    'salon_code', (select code from businesses where id = p_business));
end;
$$;

-- A recorded payment is in the currency of the waiting request it answers when it is for the months asked (the price
-- it was asked at), otherwise in the salon's billing currency today.
create or replace function public.admin_activate(p_business uuid, p_months integer, p_amount_minor bigint, p_note text)
returns date language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.business_today(p_business);
  v_current date;
  v_until date;
  v_request plan_events;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_months is null or p_months not between 1 and 36 or coalesce(p_amount_minor, 0) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  select * into v_request from plan_events e where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                    and a.created_at > e.created_at)
    order by e.created_at desc limit 1;
  -- Paid time runs on from the end of a running plan or free time (no free day is lost); otherwise from today
  -- (1 month from 29 Sep runs to 28 Oct).
  select greatest(paid_until, case when access_type in ('trial', 'pilot') then free_until end) into v_current
  from subscriptions where business_id = p_business;
  v_until := (greatest(coalesce(v_current, v_today - 1), v_today - 1) + make_interval(months => p_months))::date;
  insert into subscriptions (business_id, paid_until, trial, access_type) values (p_business, v_until, false, 'paid')
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(),
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, created_by)
  values (p_business, 'activate', p_months, p_amount_minor,
          case when v_request.months = p_months and v_request.currency is not null then v_request.currency
               else (select currency from public.plan_price(p_business)) end,
          v_until, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  return v_until;
end;
$$;

-- 4. What anyone may read (the website, the app's landing page, the plan page): the list and the included logins.
create function public.price_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'included_people', s.included_people,
    'public_free_days', s.public_free_days,
    'prices', coalesce((select jsonb_agg(jsonb_build_object('currency', c.currency, 'months', c.months,
                                           'branch_minor', c.branch_minor, 'login_minor', c.login_minor)
                                         order by c.currency, c.months)
                        from public.current_prices() c), '[]'::jsonb))
  from platform_settings s where s.id;
$$;

-- 5. The console: the list with every currency (priced or not), when each last changed and how many open salons use
--    that currency; and a salon's own prices for "Switch on plan".
create function public.admin_price_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (
    select jsonb_agg(jsonb_build_object(
             'currency', c.cur,
             'lengths', (select jsonb_agg(jsonb_build_object('months', p.months, 'branch_minor', p.branch_minor,
                                                             'login_minor', p.login_minor) order by p.months)
                         from public.current_prices() p where p.currency = c.cur),
             'changed_at', (select max(p.created_at) from plan_prices p where p.currency = c.cur),
             'salons', (select count(*) from businesses b where b.currency = c.cur and not b.is_demo and b.closed_at is null))
           order by c.ord)
    from unnest(array['AED', 'USD', 'QAR', 'SAR', 'INR', 'EUR', 'GBP', 'CAD']) with ordinality c (cur, ord));
end;
$$;

create function public.admin_salon_prices(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r plan_events;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The request still waiting (its amount is the price when it was asked: new prices apply to new periods only).
  select * into r from plan_events e where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                    and a.created_at > e.created_at)
    order by e.created_at desc limit 1;
  return jsonb_build_object(
    'currency', public.plan_currency(p_business),
    'lengths', (select jsonb_agg(jsonb_build_object('months', m, 'total_minor', public.plan_length_total(p_business, m)) order by m)
                from unnest(array[1, 6, 12]) m),
    'request', case when r.id is not null then
                 jsonb_build_object('months', r.months, 'amount_minor', r.amount_minor, 'currency', r.currency) end);
end;
$$;

-- 6. Changing a currency's prices (all three lengths at once), or taking a currency off (p_lengths null; not AED or
--    USD). A reason is needed; the change is in Changes with the old and new prices.
create function public.admin_set_price(p_currency text, p_lengths jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_branch bigint;
  v_login bigint;
  v_m int;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_currency is null or p_currency not in ('USD', 'AED', 'QAR', 'SAR', 'INR', 'EUR', 'GBP', 'CAD') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_lengths is null and p_currency in ('AED', 'USD') then
    raise exception 'price_currency_required' using errcode = '22023';
  end if;
  if p_lengths is not null and jsonb_typeof(p_lengths) <> 'object' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- One change at a time: two saves at once would both compare against the same "before".
  perform pg_advisory_xact_lock(hashtext('plan_prices'));

  select jsonb_object_agg(p.months::text, jsonb_build_object('branch_minor', p.branch_minor, 'login_minor', p.login_minor))
    into v_before from public.current_prices() p where p.currency = p_currency;
  if p_lengths is not null then
    v_after := '{}';
    foreach v_m in array array[1, 6, 12] loop
      begin
        v_branch := (p_lengths -> v_m::text ->> 'branch_minor')::bigint;
        v_login := (p_lengths -> v_m::text ->> 'login_minor')::bigint;
      exception when others then
        raise exception 'invalid_amount' using errcode = '22023';
      end;
      if v_branch is null or v_login is null or v_branch not between 1 and 1000000000 or v_login not between 0 and 1000000000 then
        raise exception 'invalid_amount' using errcode = '22023';
      end if;
      v_after := v_after || jsonb_build_object(v_m::text, jsonb_build_object('branch_minor', v_branch, 'login_minor', v_login));
    end loop;
  end if;
  if v_after is not distinct from v_before then
    return public.admin_price_list();
  end if;

  insert into plan_prices (currency, months, branch_minor, login_minor, reason, created_by)
  select p_currency, m, (v_after -> m::text ->> 'branch_minor')::bigint, (v_after -> m::text ->> 'login_minor')::bigint,
         v_reason, auth.uid()
  from unnest(array[1, 6, 12]) m;
  -- The old columns follow the AED and USD monthly prices.
  update platform_settings set
    price_per_branch_minor = case when p_currency = currency then (v_after -> '1' ->> 'branch_minor')::bigint else price_per_branch_minor end,
    extra_person_minor = case when p_currency = currency then (v_after -> '1' ->> 'login_minor')::bigint else extra_person_minor end,
    intl_price_per_branch_minor = case when p_currency = intl_currency then (v_after -> '1' ->> 'branch_minor')::bigint else intl_price_per_branch_minor end,
    intl_extra_person_minor = case when p_currency = intl_currency then (v_after -> '1' ->> 'login_minor')::bigint else intl_extra_person_minor end
  where id and p_currency in (currency, intl_currency);
  perform public.platform_audit_write('settings:prices', null, p_currency,
    jsonb_build_object('currency', p_currency, 'lengths', v_before),
    jsonb_build_object('currency', p_currency, 'lengths', v_after, 'reason', v_reason));
  return public.admin_price_list();
end;
$$;

revoke execute on function public.current_prices(), public.plan_currency(uuid), public.plan_length_total(uuid, int, boolean),
  public.price_list(), public.admin_price_list(), public.admin_salon_prices(uuid), public.admin_set_price(text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.price_list() to anon, authenticated, service_role;
grant execute on function public.admin_price_list(), public.admin_salon_prices(uuid), public.admin_set_price(text, jsonb, text)
  to authenticated;
