-- Console Part 2.4 (still-open brief of 29 Nov 2026): refunds, and card payments that are disputed.
--
-- Refunds: a platform owner records a refund of a plan payment, all of it or part, with a reason (Console → Overview
-- → the payment). A refund never goes above what is left of the payment. A refund through Creem is recorded from its
-- notice too. Nothing is changed or deleted: the payment and its invoice stay, the refund is a row of its own, the
-- invoice lists it, and every total (plan income, a salon's revenue, monthly revenue) counts the payment less its
-- refunds. Each refund is in Changes. A refund does not change the salon's paid time; "End plan" does that.
--
-- Disputes: Creem has no "payment failed" notice for a one-off payment (it is paid at checkout, or not at all); when a
-- card payment is disputed (dispute.created), the salon keeps working for 7 more days ("Payment failed · access until
-- <date>" on Home and Plan & billing), its owners get an email in their language, and the platform owners see it in
-- Changes. A new payment ends the grace; free time given in the console still opens the salon.

create table public.plan_refunds (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.plan_events (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  reason text not null check (char_length(reason) between 3 and 300),
  source text not null check (source in ('console', 'creem')),
  -- Creem's refund, so its notice sent twice is recorded once.
  creem_refund_id text unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
comment on table public.plan_refunds is
  'Refunds of plan payments (console Part 2.4): never above what is left of the payment; totals count payments less these.';
create index plan_refunds_event on public.plan_refunds (event_id);
alter table public.plan_refunds enable row level security;
-- No policies: written by admin_record_refund() and card_payment_refunded(); read through the console's functions.
revoke all on table public.plan_refunds from public, anon, authenticated;

-- What has been refunded of a payment.
create function public.payment_refunded(p_event uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(r.amount_minor), 0)::bigint from plan_refunds r where r.event_id = p_event;
$$;

alter table public.subscriptions add column grace_until date;
comment on column public.subscriptions.grace_until is
  'A disputed card payment (console Part 2.4): paid time works until this day; cleared by the next payment.';
alter table public.card_payments drop constraint card_payments_status_check;
alter table public.card_payments add constraint card_payments_status_check
  check (status in ('pending', 'paid', 'refunded', 'review', 'disputed'));
alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning', 'payment_failed'));

-- A platform owner records a refund: all that is left of the payment, or part of it, with a reason.
create function public.admin_record_refund(p_event uuid, p_amount_minor bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e plan_events;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before bigint;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into e from plan_events where id = p_event and kind = 'activate' and amount_minor > 0 for update;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_before := public.payment_refunded(e.id);
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > e.amount_minor - v_before then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  insert into plan_refunds (event_id, business_id, amount_minor, currency, reason, source, created_by)
  values (e.id, e.business_id, p_amount_minor, coalesce(e.currency, 'AED'), left(v_reason, 300), 'console', auth.uid());
  perform public.platform_audit_write('payment:refund', e.business_id, (select name from businesses where id = e.business_id),
    jsonb_build_object('refunded_minor', v_before),
    jsonb_build_object('refunded_minor', v_before + p_amount_minor, 'amount_minor', p_amount_minor, 'paid_minor', e.amount_minor,
                       'currency', coalesce(e.currency, 'AED'), 'months', e.months,
                       'paid_on', (e.created_at at time zone 'Asia/Dubai')::date, 'reason', left(v_reason, 300)));
  return jsonb_build_object('refunded_minor', v_before + p_amount_minor, 'left_minor', e.amount_minor - v_before - p_amount_minor);
end;
$$;

-- The card payment a Creem notice is about, and the plan payment it made.
create function public.card_payment_of(p jsonb) returns card_payments
language sql stable security definer set search_path = public as $$
  select * from card_payments
  where (nullif(p ->> 'request_id', '') is not null and id::text = p ->> 'request_id')
     or (nullif(p ->> 'checkout_id', '') is not null and checkout_id = p ->> 'checkout_id')
     or (nullif(p ->> 'order_id', '') is not null and order_id = p ->> 'order_id')
  order by created_at limit 1;
$$;
create function public.card_payment_event(c card_payments) returns uuid
language sql stable security definer set search_path = public as $$
  select e.id from plan_events e
  where e.business_id = c.business_id and e.kind = 'activate' and coalesce(c.order_id, c.checkout_id) is not null
    and e.note in ('Card payment (Creem) ' || coalesce(c.order_id, c.checkout_id),
                   'Card payment (Creem, test) ' || coalesce(c.order_id, c.checkout_id))
  order by e.created_at limit 1;
$$;

-- Creem's refund.created: the card payment is marked refunded (as before) and the refund is recorded against its plan
-- payment, at most what is left of it (all that is left when Creem does not say how much).
create or replace function public.card_payment_refunded(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c card_payments;
  v_event uuid;
  e plan_events;
  v_left bigint;
  v_amount bigint;
begin
  c := public.card_payment_of(p);
  if c.id is null then
    return jsonb_build_object('result', 'unknown');
  end if;
  select * into c from card_payments where id = c.id for update;
  if nullif(p ->> 'refund_id', '') is not null and exists (select 1 from plan_refunds where creem_refund_id = p ->> 'refund_id') then
    return jsonb_build_object('result', 'duplicate');
  end if;
  if nullif(p ->> 'refund_id', '') is null and c.status = 'refunded' then
    return jsonb_build_object('result', 'duplicate');
  end if;
  update card_payments set status = 'refunded', refunded_at = coalesce(refunded_at, now()),
    note = concat_ws(' · ', note, 'Refunded ' || coalesce(p ->> 'refund_minor', '?') || ' ' || coalesce(p ->> 'refund_currency', ''))
  where id = c.id;
  v_event := public.card_payment_event(c);
  if v_event is not null then
    select * into e from plan_events where id = v_event for update;
    v_left := e.amount_minor - public.payment_refunded(e.id);
    v_amount := least(coalesce(nullif(p ->> 'refund_minor', '')::bigint, v_left), v_left);
    if v_amount > 0 then
      insert into plan_refunds (event_id, business_id, amount_minor, currency, reason, source, creem_refund_id)
      values (e.id, e.business_id, v_amount, coalesce(e.currency, 'USD'), 'Refunded through Creem', 'creem',
              nullif(p ->> 'refund_id', ''));
      perform public.platform_audit_write('payment:refund', e.business_id, (select name from businesses where id = e.business_id),
        jsonb_build_object('refunded_minor', e.amount_minor - v_left),
        jsonb_build_object('refunded_minor', e.amount_minor - v_left + v_amount, 'amount_minor', v_amount, 'paid_minor', e.amount_minor,
                           'currency', coalesce(e.currency, 'USD'), 'months', e.months,
                           'paid_on', (e.created_at at time zone 'Asia/Dubai')::date, 'reason', 'Refunded through Creem'));
    end if;
  end if;
  return jsonb_build_object('result', 'refunded');
end;
$$;

-- Creem's dispute.created: 7 more days, the owners told in their language, and a line in Changes.
create function public.card_payment_disputed(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c card_payments;
  v_until date;
begin
  c := public.card_payment_of(p);
  if c.id is null or c.business_id is null then
    return jsonb_build_object('result', 'unknown');
  end if;
  select * into c from card_payments where id = c.id for update;
  if c.status = 'disputed' then
    return jsonb_build_object('result', 'duplicate');
  end if;
  v_until := public.business_today(c.business_id) + 7;
  update card_payments set status = 'disputed',
    note = concat_ws(' · ', note, 'Disputed ' || to_char(now() at time zone 'Asia/Dubai', 'YYYY-MM-DD'))
  where id = c.id;
  update subscriptions set grace_until = least(coalesce(grace_until, v_until), v_until), updated_at = now()
  where business_id = c.business_id;
  select grace_until into v_until from subscriptions where business_id = c.business_id;
  insert into owner_emails (business_id, user_id, kind, data, language)
  select c.business_id, m.user_id, 'payment_failed', jsonb_build_object('until', v_until),
         coalesce((select s.language from member_seen s where s.member_id = m.id), 'en')
  from members m where m.business_id = c.business_id and m.role = 'owner' and m.active and m.user_id is not null;
  perform public.platform_audit_write('payment:dispute', c.business_id, (select name from businesses where id = c.business_id),
    null, jsonb_build_object('until', v_until, 'amount_minor', coalesce(c.paid_minor, c.amount_minor),
                             'currency', coalesce(c.paid_currency, c.currency)));
  perform public.dispatch_plan_alerts();
  return jsonb_build_object('result', 'grace', 'until', v_until);
end;
$$;

-- Totals net of refunds: plan income on the Overview (all time and this month).
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Asia/Dubai')::date;
  v_groups jsonb;
  v_accounts jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Materialized: each salon's status is worked out once, then counted.
  with signed_in as materialized (
    select distinct m.business_id from members m join auth.users u on u.id = m.user_id
    where u.last_sign_in_at > now() - interval '7 days'
  ), g as materialized (
    select public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until,
                               (now() at time zone coalesce(b.timezone, 'Asia/Dubai'))::date) as st,
           b.created_at, si.business_id is not null as signed_in_7d
    from businesses b
    left join subscriptions s on s.business_id = b.id
    left join signed_in si on si.business_id = b.id
    where not b.is_demo and not exists (select 1 from test_salons t where t.business_id = b.id and t.test)
  )
  select jsonb_build_object(
           'salons', count(*) filter (where st <> 'closed'),
           'salons_closed', count(*) filter (where st = 'closed'),
           'salons_plan_active', count(*) filter (where st = 'paid'),
           'salons_trial', count(*) filter (where st = 'free'),
           'salons_pilot', count(*) filter (where st = 'pilot'),
           'salons_comp', count(*) filter (where st = 'comp'),
           'salons_ended', count(*) filter (where st = 'ended'),
           'new_salons_7d', count(*) filter (where created_at > now() - interval '7 days'),
           'new_salons_30d', count(*) filter (where created_at > now() - interval '30 days'),
           'salons_signed_in_7d', count(*) filter (where st <> 'closed' and signed_in_7d))
    into v_groups
    from g;

  -- Every account once (a person with two logins is one account): is it a test salon's, deleted, switched off (every
  -- login it has is off) or active (a login on, or no salon yet).
  select jsonb_build_object(
           'accounts', count(*) filter (where real_account),
           'accounts_active', count(*) filter (where real_account and not deleted and (not has_salon or any_on)),
           'accounts_off', count(*) filter (where real_account and not deleted and has_salon and not any_on),
           'accounts_deleted', count(*) filter (where real_account and deleted),
           'accounts_test', count(*) filter (where not real_account),
           'no_salon', count(*) filter (where real_account and not deleted and not has_salon),
           'signups_7d', count(*) filter (where real_account and created_at > now() - interval '7 days'),
           'signups_30d', count(*) filter (where real_account and created_at > now() - interval '30 days'),
           'signed_in_7d', count(*) filter (where real_account and not deleted and last_sign_in_at > now() - interval '7 days'))
    into v_accounts
    from (select u.created_at, u.last_sign_in_at, u.deleted_at is not null as deleted, m.user_id is not null as has_salon,
                 coalesce(m.any_on, false) as any_on, m.user_id is null or m.real_salon as real_account
          from auth.users u
          left join (select m.user_id, bool_or(coalesce(not t.test, true)) as real_salon, bool_or(m.active) as any_on
                     from members m left join test_salons t on t.business_id = m.business_id
                     group by m.user_id) m on m.user_id = u.id) a;

  return v_groups || v_accounts || jsonb_build_object(
    'salons_test', (select count(*) from businesses where not is_demo and exists (select 1 from test_salons t where t.business_id = businesses.id and t.test)),
    'billing_enabled', (select billing_enabled from platform_settings),
    'pilot_places_left', (select greatest(pilot_max_salons - public.pilot_active_count(), 0) from platform_settings),
    'pilot_applications_new', (select count(*) from pilot_applications where status = 'new'),
    'plan_requests_open', (select count(distinct e.business_id) from plan_events e where e.kind = 'request'
                             and not exists (select 1 from test_salons t where t.business_id = e.business_id and t.test)
                             and not exists (select 1 from plan_events a where a.business_id = e.business_id
                                             and a.kind in ('activate', 'end', 'decline', 'offer') and a.created_at > e.created_at)),
    -- Open salons only from here (A3): test and closed salons are left out.
    'branches', (select count(*) from branches br join businesses b on b.id = br.business_id
                 where not b.is_demo and b.closed_at is null
                   and not exists (select 1 from test_salons t where t.business_id = b.id and t.test)),
    'owners', (select count(*) from members m join businesses b on b.id = m.business_id
               where m.role = 'owner' and m.active and not b.is_demo and b.closed_at is null
                 and not exists (select 1 from test_salons t where t.business_id = b.id and t.test)),
    'staff_logins', (select count(*) from members m join businesses b on b.id = m.business_id
                     where m.role <> 'owner' and m.active and not b.is_demo and b.closed_at is null
                       and not exists (select 1 from test_salons t where t.business_id = b.id and t.test)),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('code', country_code, 'salons', n) order by n desc)
                           from (select country_code, count(*) as n from businesses
                                 where not is_demo and closed_at is null
                                   and not exists (select 1 from test_salons t where t.business_id = businesses.id and t.test)
                                 group by 1) c), '[]'),
    'sales_month', coalesce((select jsonb_agg(jsonb_build_object('currency', currency, 'count', n, 'total_minor', total) order by total desc)
                             from (select b.currency, count(*) as n, sum(s.total_minor) as total from sales s
                                   join businesses b on b.id = s.business_id
                                   where not b.is_demo and not exists (select 1 from test_salons t where t.business_id = b.id and t.test) and s.business_date >= v_month
                                   group by 1) x), '[]'),
    -- Plan payments (A4): this month (Dubai's calendar, as the console's) and all time; payments on test salons and
    -- payments marked Test or Void are left out.
    'plan_income', coalesce((select jsonb_agg(jsonb_build_object('currency', currency, 'total_minor', total) order by total desc)
                             from (select coalesce(e.currency, 'AED') as currency, sum(e.amount_minor - public.payment_refunded(e.id)) as total from plan_events e
                                   where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
                                   group by 1) y), '[]'),
    'plan_income_month', coalesce((select jsonb_agg(jsonb_build_object('currency', currency, 'total_minor', total) order by total desc)
                                   from (select coalesce(e.currency, 'AED') as currency, sum(e.amount_minor - public.payment_refunded(e.id)) as total from plan_events e
                                         where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
                                           and (e.created_at at time zone 'Asia/Dubai')::date >= v_month
                                         group by 1) y), '[]')
  );
end;
$$;

-- A salon's revenue in the console's list, net of refunds.
create or replace function public.admin_salon_extras()
returns table (business_id uuid, local_currency text, revenue jsonb, email text, whatsapp text, whatsapp_ok_at timestamptz,
               language text, contacted_at timestamptz, request_first_at timestamptz, request_times integer,
               phone text, owner_last_sign_in_at timestamptz, mode text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    with owner_of as materialized (
      select distinct on (mm.business_id) mm.business_id, mm.id, mm.user_id
      from members mm where mm.role = 'owner' order by mm.business_id, mm.created_at
    ), paid as materialized (
      select y.business_id, jsonb_agg(jsonb_build_object('currency', y.currency, 'minor', y.total) order by y.total desc) as list
      from (select e.business_id, coalesce(e.currency, 'AED') as currency, sum(e.amount_minor - public.payment_refunded(e.id))::bigint as total
            from plan_events e
            where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
            group by 1, 2) y
      group by 1
    ), waiting as materialized (
      -- As the list and Coming up: a request waits until a payment or an ending comes after it.
      select e.business_id, min(e.created_at) as first_at, count(*)::int as times
      from plan_events e
      where e.kind = 'request'
        and not exists (select 1 from plan_events a where a.business_id = e.business_id and a.kind in ('activate', 'end', 'decline', 'offer')
                        and a.created_at > e.created_at)
      group by 1
    ), contacted as materialized (
      select p.business_id, max(p.created_at) as at from platform_audit p where p.action = 'salon:contact' group by 1
    ), modes as materialized (
      select br.business_id, string_agg(distinct br.mode::text, ', ' order by br.mode::text) as mode
      from branches br group by 1
    )
    select b.id, b.currency, coalesce(pd.list, '[]'::jsonb),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end,
           case when u.deleted_at is null and c.whatsapp_ok then c.phone end,
           case when u.deleted_at is null and c.whatsapp_ok then c.whatsapp_ok_at end,
           coalesce(ms.language, 'en'),
           ct.at, w.first_at, coalesce(w.times, 0),
           case when u.deleted_at is null then c.phone end,
           case when u.deleted_at is null then u.last_sign_in_at end,
           md.mode
    from businesses b
    left join owner_of m on m.business_id = b.id
    left join auth.users u on u.id = m.user_id
    left join owner_contacts c on c.user_id = m.user_id
    left join member_seen ms on ms.member_id = m.id
    left join paid pd on pd.business_id = b.id
    left join waiting w on w.business_id = b.id
    left join contacted ct on ct.business_id = b.id
    left join modes md on md.business_id = b.id
    where not b.is_demo;
end;
$$;

-- Monthly revenue (MRR) from a salon's latest payment, net of its refunds.
create or replace function public.salons_monthly(p_at timestamptz)
returns table (business_id uuid, currency text, monthly_minor bigint)
language sql stable security definer set search_path = public as $$
  select distinct on (e.business_id) e.business_id, coalesce(e.currency, 'AED'), round((e.amount_minor - public.payment_refunded(e.id))::numeric / e.months)::bigint
  from plan_events e
  where e.kind = 'activate' and e.amount_minor > 0 and e.months > 0
    and e.created_at <= p_at and public.payment_counted(e.id, e.business_id)
  order by e.business_id, e.created_at desc
$$;

-- Access: a disputed card payment leaves 7 days (grace_until); free time and "free for good" are not affected.
create or replace function public.plan_active(p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from businesses b where b.id = p_business and b.closed_at is null)
    and (not (select billing_enabled from platform_settings)
         or exists (select 1 from subscriptions s
                    where s.business_id = p_business
                      and (s.access_type = 'comp'
                           or s.free_until >= public.business_today(p_business)
                           or (s.paid_until >= public.business_today(p_business)
                               and (s.grace_until is null or s.grace_until >= public.business_today(p_business))))));
$$;

-- The plan page: "Payment failed · access until <date>" while a disputed payment's grace runs.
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
    'grace_until', s.grace_until,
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

-- A new payment ends a grace.
create or replace function public.admin_activate(p_business uuid, p_months integer, p_amount_minor bigint, p_note text,
                                      p_method text default null)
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
  if p_method is not null and p_method not in ('bank', 'other') then
    raise exception 'invalid_setting' using errcode = '22023';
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
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(), grace_until = null,
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, created_by, method)
  values (p_business, 'activate', p_months, p_amount_minor,
          case when v_request.months = p_months and v_request.currency is not null then v_request.currency
               else (select currency from public.plan_price(p_business)) end,
          v_until, nullif(btrim(coalesce(p_note, '')), ''), auth.uid(), p_method);
  return v_until;
end;
$$;

create or replace function public.card_payment_completed(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c card_payments;
  v_business uuid;
  v_months int := nullif(p ->> 'months', '')::int;
  v_today date;
  v_current date;
  v_until date;
begin
  if nullif(p ->> 'order_id', '') is not null and exists (select 1 from card_payments where order_id = p ->> 'order_id') then
    return jsonb_build_object('result', 'duplicate');
  end if;
  select * into c from card_payments
  where (nullif(p ->> 'request_id', '') is not null and id::text = p ->> 'request_id')
     or (nullif(p ->> 'checkout_id', '') is not null and checkout_id = p ->> 'checkout_id')
  order by created_at limit 1 for update;
  if c.id is not null and c.status <> 'pending' then
    return jsonb_build_object('result', 'duplicate');
  end if;
  if c.id is null then
    -- A plain payment link: the salon code typed at checkout, and the months of the product bought.
    select id into v_business from businesses where code = lower(btrim(coalesce(p ->> 'salon_code', '')));
    if v_business is null or v_months is null or v_months not in (1, 3, 6, 12) then
      insert into card_payments (business_id, mode, months, amount_minor, currency, status, checkout_id, order_id,
                                 paid_minor, paid_currency, customer_email, note, paid_at)
      values (v_business, coalesce(nullif(p ->> 'mode', ''), 'live'), coalesce(v_months, 1),
              coalesce((p ->> 'paid_minor')::bigint, 0), coalesce(nullif(p ->> 'paid_currency', ''), 'USD'), 'review',
              nullif(p ->> 'checkout_id', ''), nullif(p ->> 'order_id', ''), (p ->> 'paid_minor')::bigint,
              nullif(p ->> 'paid_currency', ''), nullif(p ->> 'email', ''),
              'No salon matched (salon code: ' || coalesce(nullif(p ->> 'salon_code', ''), 'none') || ')', now());
      return jsonb_build_object('result', 'review');
    end if;
    insert into card_payments (business_id, mode, months, amount_minor, currency, checkout_id, note)
    values (v_business, coalesce(nullif(p ->> 'mode', ''), 'live'), v_months, coalesce((p ->> 'paid_minor')::bigint, 0),
            coalesce(nullif(p ->> 'paid_currency', ''), 'USD'), nullif(p ->> 'checkout_id', ''), 'Paid from a payment link')
    returning * into c;
  end if;

  -- Extend the plan as a recorded payment does: from the end of a running plan or free time, else from today.
  v_today := public.business_today(c.business_id);
  select greatest(paid_until, case when access_type in ('trial', 'pilot') then free_until end) into v_current
  from subscriptions where business_id = c.business_id;
  v_until := (greatest(coalesce(v_current, v_today - 1), v_today - 1) + make_interval(months => c.months))::date;
  insert into subscriptions (business_id, paid_until, trial, access_type) values (c.business_id, v_until, false, 'paid')
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(), grace_until = null,
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note)
  values (c.business_id, 'activate', c.months, coalesce((p ->> 'paid_minor')::bigint, c.amount_minor),
          coalesce(nullif(p ->> 'paid_currency', ''), c.currency), v_until,
          'Card payment (Creem' || case when c.mode = 'test' then ', test' else '' end || ') '
            || coalesce(nullif(p ->> 'order_id', ''), coalesce(nullif(p ->> 'checkout_id', ''), '')));
  update card_payments set status = 'paid', paid_at = now(), paid_until = v_until,
    checkout_id = coalesce(checkout_id, nullif(p ->> 'checkout_id', '')), order_id = nullif(p ->> 'order_id', ''),
    paid_minor = (p ->> 'paid_minor')::bigint, paid_currency = nullif(p ->> 'paid_currency', ''),
    customer_email = nullif(p ->> 'email', '')
  where id = c.id;
  return jsonb_build_object('result', 'paid', 'business_id', c.business_id, 'paid_until', v_until);
end;
$$;

-- The console's payments list: what has been refunded of each payment, and what is left of it.
drop function public.admin_payments();
create function public.admin_payments()
returns table (id uuid, business_id uuid, salon text, code text, closed boolean, test_salon boolean, months integer,
               amount_minor bigint, currency text, paid_until date, note text, by_name text, created_at timestamptz,
               mark text, mark_reason text, marked_at timestamptz, marked_by_name text, counted boolean,
               refunded_minor bigint, method text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select e.id, e.business_id, b.name, b.code, b.closed_at is not null,
           exists (select 1 from test_salons t where t.business_id = b.id and t.test),
           e.months, e.amount_minor, e.currency, e.paid_until, e.note,
           coalesce((select m.display_name from members m where m.user_id = e.created_by and m.business_id = e.business_id limit 1),
                    (select u.email::text from auth.users u where u.id = e.created_by)),
           e.created_at, pm.mark, pm.reason, pm.marked_at,
           (select coalesce((select m.display_name from members m where m.user_id = mu.id and m.display_name <> 'Deleted user'
                             order by m.created_at limit 1), mu.email::text)
            from auth.users mu where mu.id = pm.marked_by),
           public.payment_counted(e.id, e.business_id),
           public.payment_refunded(e.id),
           coalesce(e.method, case when e.note like 'Card payment (Creem%' then 'card' end)
    from plan_events e
    join businesses b on b.id = e.business_id
    left join payment_marks pm on pm.event_id = e.id
    where e.kind = 'activate' and not b.is_demo
    order by e.created_at desc;
end;
$$;

-- An invoice lists the refunds of its payment.
create or replace function public.invoice_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select (to_jsonb(i) - 'seller' - 'created_at') || jsonb_build_object(
    'seller', case when i.seller ->> 'company_name' = '' then public.invoice_seller() else i.seller end,
    'paid_at', e.created_at,
    'void', exists (select 1 from payment_marks pm where pm.event_id = i.event_id and pm.mark = 'void')
            or (i.series = 'SLQ' and not public.payment_counted(i.event_id, i.business_id)),
    'refunded_minor', public.payment_refunded(i.event_id),
    'refunds', coalesce((select jsonb_agg(jsonb_build_object('amount_minor', r.amount_minor, 'created_at', r.created_at,
                                                             'on', (r.created_at at time zone 'Asia/Dubai')::date, 'reason', r.reason)
                                          order by r.created_at)
                         from plan_refunds r where r.event_id = i.event_id), '[]'))
  from plan_invoices i join plan_events e on e.id = i.event_id
  where i.id = p_id;
$$;

revoke execute on function public.payment_refunded(uuid), public.card_payment_of(jsonb), public.card_payment_event(card_payments),
  public.card_payment_disputed(jsonb), public.card_payment_refunded(jsonb) from public, anon, authenticated;
grant execute on function public.card_payment_disputed(jsonb), public.card_payment_refunded(jsonb) to service_role;
revoke execute on function public.admin_record_refund(uuid, bigint, text), public.admin_payments() from public, anon;
grant execute on function public.admin_record_refund(uuid, bigint, text), public.admin_payments() to authenticated;
