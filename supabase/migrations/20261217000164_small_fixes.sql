-- Small fixes (17 Dec 2026), after the staff leave release. Four changes and nothing else:
--  1. Notifications: the step that takes waiting notifications for sending takes at most the number it asks for.
--  2. Plan requests: a request counts as settled when a payment, an ending, an answer or an offer was recorded after
--     it, now judged by the order events were recorded in (a number each new event gets) instead of the clock.
--  3. Plan end dates keep the day the plan started: each added month ends on that day, or on a shorter month's last
--     day (paid 30 Nov for 3 months ends 28 Feb; one month more ends 30 Mar, not 28 Mar; another ends 30 Apr).
--  4. Plan invoices print the period from the day the paid time really starts.
-- No existing row is changed: the new columns stay empty on old rows (old plan events keep being compared by time,
-- which is how they were settled; existing plans keep their end dates until their next payment).

-- 1. "The oldest 300" is picked once (a materialized step), then marked. Before, the pick sat inside the update's
-- condition, where Postgres may run it more than once; each run skipped the rows just taken, so one call could take
-- more than it asked for (database test 43 once got 413 of 300).
create or replace function public.claim_pending_push(p_limit int default 300)
returns table (id uuid, member_id uuid, type text, title text, body text, entity_type text, entity_id uuid, tokens text[],
               data jsonb, language text, currency text, timezone text, web jsonb)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select x.id from notifications x
    where x.pushed_at is null and x.created_at > now() - interval '1 day'
    order by x.created_at limit greatest(p_limit, 1) for update skip locked
  ), taken as (
    update notifications n set pushed_at = now()
    from picked where n.id = picked.id
    returning n.id, n.member_id, n.type, n.title, n.body, n.entity_type, n.entity_id, n.created_at, n.data
  )
  select t.id, t.member_id, t.type, t.title, t.body, t.entity_type, t.entity_id,
         case when t.type = 'push_test' then '{}'::text[]
              else coalesce((select array_agg(p.token order by p.token) from push_tokens p where p.member_id = t.member_id), '{}') end,
         coalesce(t.data, '{}'::jsonb),
         coalesce(
           (select ms.language from member_seen ms where ms.member_id = t.member_id
              and ms.language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           (select u.raw_user_meta_data ->> 'language' from members mm join auth.users u on u.id = mm.user_id
            where mm.id = t.member_id and u.raw_user_meta_data ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           'en'),
         b.currency, b.timezone,
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', w.endpoint, 'p256dh', w.p256dh, 'auth', w.auth) order by w.created_at)
                   from web_push_subscriptions w
                   where w.member_id = t.member_id
                     and (t.type <> 'push_test' or w.endpoint = t.data ->> 'endpoint')), '[]'::jsonb)
  from taken t
  left join members m on m.id = t.member_id
  left join businesses b on b.id = m.business_id
  order by t.created_at
$$;
revoke execute on function public.claim_pending_push(int) from public, anon, authenticated;
grant execute on function public.claim_pending_push(int) to service_role;

-- 2. Each new plan event gets the next number, in the order it is recorded. Old events keep no number.
create sequence public.plan_events_event_no_seq;
alter table public.plan_events add column event_no bigint;
alter sequence public.plan_events_event_no_seq owned by public.plan_events.event_no;
alter table public.plan_events alter column event_no set default nextval('public.plan_events_event_no_seq');
create unique index plan_events_event_no_key on public.plan_events (event_no);

-- Whether plan event p was recorded after plan event q: by their numbers; a numbered event came after every old one;
-- two old events by their times, as before.
create function public.plan_event_after(p_no bigint, p_at timestamptz, q_no bigint, q_at timestamptz)
returns boolean language sql immutable parallel safe set search_path = public as $$
  select case when p_no is not null and q_no is not null then p_no > q_no
              when p_no is not null or q_no is not null then p_no is not null
              else p_at > q_at end
$$;

-- 3. The plan's day: the day of the month it started (1–31). Empty for plans paid before this change, which keep
-- their end dates; their next payment starts a period the day after their end, and that day becomes theirs.
alter table public.subscriptions add column anchor_day smallint check (anchor_day between 1 and 31);
-- The day each payment's time starts (for its invoice). Empty on old payments, whose invoices are already issued.
alter table public.plan_events add column paid_from date;

-- The end of a period of p_months: the plan's day in the month p_months after p_from's month, or that month's last
-- day if it is shorter. plan_end('2026-11-30', 30, 3) = 28 Feb 2027; plan_end('2027-02-28', 30, 1) = 30 Mar 2027.
create function public.plan_end(p_from date, p_anchor int, p_months int) returns date
language sql immutable parallel safe set search_path = public as $$
  select m + least(p_anchor, extract(day from m + interval '1 month' - interval '1 day')::int) - 1
  from (select (date_trunc('month', p_from) + make_interval(months => p_months))::date as m) x
$$;

-- The period a payment of p_months buys: a running paid plan carries on to its own day; otherwise the time starts
-- today, or the day after the running plan or free time ends (no free day is lost), and that day is the plan's day.
create function public.plan_next_period(p_business uuid, p_months int,
                                        out paid_from date, out paid_until date, out anchor_day int)
language plpgsql stable set search_path = public as $$
declare
  s subscriptions;
  v_today date := public.business_today(p_business);
  v_free date;
begin
  select * into s from subscriptions where business_id = p_business;
  v_free := case when s.access_type in ('trial', 'pilot') then s.free_until end;
  if s.anchor_day is not null and s.paid_until >= v_today and s.paid_until >= coalesce(v_free, s.paid_until) then
    paid_from := s.paid_until + 1;
    anchor_day := s.anchor_day;
    paid_until := public.plan_end(s.paid_until, anchor_day, p_months);
  else
    paid_from := greatest(coalesce(greatest(s.paid_until, v_free), v_today - 1), v_today - 1) + 1;
    anchor_day := extract(day from paid_from)::int;
    paid_until := public.plan_end(paid_from, anchor_day, p_months);
  end if;
end;
$$;
revoke execute on function public.plan_next_period(uuid, int) from public, anon, authenticated;

create or replace function public.admin_activate(p_business uuid, p_months integer, p_amount_minor bigint, p_note text,
                                      p_method text default null)
returns date language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.business_today(p_business);
  p record;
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
                    and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
    order by e.event_no desc nulls last, e.created_at desc limit 1;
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

create or replace function public.card_payment_completed(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c card_payments;
  v_business uuid;
  v_months int := nullif(p ->> 'months', '')::int;
  v record;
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

  -- Extend the plan as a recorded payment does: from the end of a running plan or free time, else from today, to the
  -- plan's day.
  v := public.plan_next_period(c.business_id, c.months);
  insert into subscriptions (business_id, paid_until, trial, access_type, anchor_day)
  values (c.business_id, v.paid_until, false, 'paid', v.anchor_day)
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(), grace_until = null,
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end, anchor_day = excluded.anchor_day;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, paid_from)
  values (c.business_id, 'activate', c.months, coalesce((p ->> 'paid_minor')::bigint, c.amount_minor),
          coalesce(nullif(p ->> 'paid_currency', ''), c.currency), v.paid_until,
          'Card payment (Creem' || case when c.mode = 'test' then ', test' else '' end || ') '
            || coalesce(nullif(p ->> 'order_id', ''), coalesce(nullif(p ->> 'checkout_id', ''), '')), v.paid_from);
  update card_payments set status = 'paid', paid_at = now(), paid_until = v.paid_until,
    checkout_id = coalesce(checkout_id, nullif(p ->> 'checkout_id', '')), order_id = nullif(p ->> 'order_id', ''),
    paid_minor = (p ->> 'paid_minor')::bigint, paid_currency = nullif(p ->> 'paid_currency', ''),
    customer_email = nullif(p ->> 'email', '')
  where id = c.id;
  return jsonb_build_object('result', 'paid', 'business_id', c.business_id, 'paid_until', v.paid_until);
end;
$$;

-- 4. The invoice period starts on the day the payment's time starts (worked out as before for old payments).
create or replace function public.issue_plan_invoice(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e plan_events;
  b businesses;
  v_id uuid;
  v_series text;
  v_year int;
  v_seq int;
  v_method text;
  v_mode text;
  v_rate int;
  v_net bigint;
begin
  select * into e from plan_events where id = p_event;
  if e.id is null or e.kind <> 'activate' or coalesce(e.amount_minor, 0) <= 0 then
    return null;
  end if;
  select id into v_id from plan_invoices where event_id = e.id;
  if v_id is not null then
    return v_id;
  end if;
  select * into b from businesses where id = e.business_id;
  v_series := case when b.is_demo or public.is_test_salon(b.id) or coalesce(e.note, '') like 'Card payment (Creem, test)%'
                   then 'TEST' else 'SLQ' end;
  v_year := extract(year from e.created_at at time zone 'Asia/Dubai')::int;
  insert into invoice_counters (series, year, last_seq) values (v_series, v_year, 1)
  on conflict (series, year) do update set last_seq = invoice_counters.last_seq + 1
  returning last_seq into v_seq;
  v_method := coalesce(e.method,
                       case when coalesce(e.note, '') like 'Card payment (Creem%' then 'card'
                            when coalesce(e.note, '') ilike '%bank%' then 'bank' else 'other' end);
  if v_method = 'card' then
    v_mode := 'creem';
  else
    v_rate := public.plan_tax_rate(b.id);
    v_mode := case when v_rate is null then 'none' else 'vat' end;
  end if;
  v_net := case when v_mode = 'vat' then round(e.amount_minor::numeric * 10000 / (10000 + v_rate))::bigint
                else e.amount_minor end;
  insert into plan_invoices (event_id, business_id, series, year, seq, issued_on, months, period_from, period_to,
                             amount_minor, currency, method, tax_mode, tax_rate_bps, net_minor, tax_minor, seller, buyer)
  values (e.id, b.id, v_series, v_year, v_seq, (e.created_at at time zone 'Asia/Dubai')::date, e.months,
          coalesce(e.paid_from,
                   case when e.paid_until is not null and e.months is not null
                        then (e.paid_until - make_interval(months => e.months) + interval '1 day')::date end),
          e.paid_until, e.amount_minor, coalesce(e.currency, b.currency), v_method, v_mode, v_rate, v_net,
          e.amount_minor - v_net, public.invoice_seller(), public.invoice_buyer(b.id))
  returning id into v_id;
  return v_id;
end;
$$;

-- 2 (continued). Every "is the request settled" check, by the order events were recorded in.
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
                    and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
    order by e.event_no desc nulls last, e.created_at desc limit 1;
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

create or replace function public.admin_salon_prices(p_business uuid) returns jsonb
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
                    and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
    order by e.event_no desc nulls last, e.created_at desc limit 1;
  return jsonb_build_object(
    'currency', public.plan_currency(p_business),
    'lengths', (select jsonb_agg(jsonb_build_object('months', m, 'total_minor', public.plan_length_total(p_business, m)) order by m)
                from unnest(array[1, 6, 12]) m),
    'request', case when r.id is not null then
                 jsonb_build_object('months', r.months, 'amount_minor', r.amount_minor, 'currency', r.currency) end);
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
                             and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))) then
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

create or replace function public.waiting_request(p_business uuid)
returns table (first_at timestamptz, times int, months int)
language sql stable security definer set search_path = public as $$
  select min(e.created_at), count(*)::int, (array_agg(e.months order by e.event_no desc nulls last, e.created_at desc))[1]
  from plan_events e
  where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = e.business_id
                    and a.kind in ('activate', 'end', 'decline', 'offer') and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
  having count(*) > 0
$$;

create or replace function public.admin_coming_up() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_ending jsonb;
  v_requests jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  with salons as materialized (
    select b.id, b.name, b.code, b.timezone, s.free_until, d.today,
           public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until, d.today) as status
    from businesses b join subscriptions s on s.business_id = b.id
    cross join lateral (select (now() at time zone coalesce(b.timezone, 'Asia/Dubai'))::date as today) d
    where not b.is_demo and b.closed_at is null
      and not exists (select 1 from test_salons t where t.business_id = b.id and t.test)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'business_id', x.id, 'name', x.name, 'code', x.code, 'timezone', x.timezone, 'status', x.status,
           'ends_on', x.free_until, 'days_left', x.free_until - x.today,
           'owner_name', case when u.deleted_at is null or m.display_name <> 'Deleted user' then m.display_name end,
           'email', case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end,
           'whatsapp', case when u.deleted_at is null and c.whatsapp_ok then c.phone end,
           'language', coalesce(ms.language, 'en'),
           'contacted_at', (select max(p.created_at) from platform_audit p where p.business_id = x.id and p.action = 'salon:contact'))
           order by x.free_until, x.name), '[]')
    into v_ending
  from salons x
  left join lateral (select * from members mm where mm.business_id = x.id and mm.role = 'owner'
                     order by mm.created_at limit 1) m on true
  left join auth.users u on u.id = m.user_id
  left join owner_contacts c on c.user_id = m.user_id
  left join member_seen ms on ms.member_id = m.id
  where x.status in ('free', 'pilot') and x.free_until between x.today and x.today + 7;

  -- A request is waiting until a payment or an ending comes after it (as the Salons list).
  select coalesce(jsonb_agg(jsonb_build_object('business_id', r.business_id, 'name', b.name, 'code', b.code,
                                               'timezone', b.timezone, 'first_asked_at', r.first_at,
                                               'last_asked_at', r.last_at, 'times', r.times, 'months', r.months,
                                               'waiting_days', extract(day from now() - r.first_at)::int)
                            order by r.first_at, b.name), '[]')
    into v_requests
  from (select e.business_id, min(e.created_at) as first_at, max(e.created_at) as last_at, count(*)::int as times,
               (array_agg(e.months order by e.event_no desc nulls last, e.created_at desc))[1] as months
        from plan_events e
        where e.kind = 'request'
          and not exists (select 1 from plan_events a where a.business_id = e.business_id and a.kind in ('activate', 'end', 'decline', 'offer')
                          and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
        group by e.business_id) r
  join businesses b on b.id = r.business_id
  where not b.is_demo and b.closed_at is null
    and not exists (select 1 from test_salons t where t.business_id = b.id and t.test);

  return jsonb_build_object('ending', v_ending, 'requests', v_requests);
end;
$$;

create or replace function public.admin_salons()
 RETURNS TABLE(business_id uuid, name text, code text, created_at timestamp with time zone, owner_name text,
               owner_email text, branches integer, paid_until date, active boolean, requested_at timestamp with time zone,
               requested_months integer, request_note text, country_code text, timezone text, people integer,
               monthly_minor bigint, plan_currency text, trial boolean, access_type text, free_until date,
               pilot_code text, admin_note text, staff integer, last_active timestamp with time zone,
               status text, ended_on date, owner_deleted_at timestamptz, closed_at timestamptz, close_note text,
               closed_by_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    with owner_of as materialized (
      select distinct on (mm.business_id) mm.* from members mm where mm.role = 'owner' order by mm.business_id, mm.created_at
    ), branch_count as materialized (
      select br.business_id, count(*)::int as n from branches br group by 1
    ), people_of as materialized (
      select mm.business_id, (count(*) filter (where mm.active and mm.role <> 'owner'))::int as staff,
             max(au.last_sign_in_at) as last_active
      from members mm left join auth.users au on au.id = mm.user_id group by 1
    ), waiting as materialized (
      -- The latest request with no payment or ending after it.
      select distinct on (e.business_id) e.business_id, e.created_at, e.months, e.note
      from plan_events e
      where e.kind = 'request' and not exists (select 1 from plan_events a where a.business_id = e.business_id
                                                 and a.kind in ('activate', 'end', 'decline', 'offer') and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
      order by e.business_id, e.event_no desc nulls last, e.created_at desc
    ), quotes as materialized (
      select pq.business_id, pq.people, pq.monthly_minor, pq.currency from public.plan_quotes() pq
    )
    select b.id, b.name, b.code, b.created_at,
           case when od.deleted_at is null then m.display_name end,
           case when od.deleted_at is null then u.email::text end,
           coalesce(bc.n, 0),
           s.paid_until,
           b.closed_at is null
             and (not ps.billing_enabled
                  or coalesce(s.access_type = 'comp' or s.free_until >= d.today or s.paid_until >= d.today, false)),
           r.created_at, r.months, r.note, b.country_code, b.timezone, q.people, q.monthly_minor, q.currency,
           coalesce(s.access_type = 'trial', false), s.access_type, s.free_until, s.pilot_code, s.admin_note,
           coalesce(po.staff, 0), po.last_active,
           st.status,
           case when st.status = 'ended' then greatest(s.paid_until, s.free_until) end,
           od.deleted_at, b.closed_at, b.close_note,
           (select coalesce((select mm.display_name from members mm where mm.user_id = cu.id and mm.display_name <> 'Deleted user'
                             order by mm.created_at limit 1), cu.email::text)
            from auth.users cu where cu.id = b.closed_by)
    from businesses b
    cross join platform_settings ps
    cross join lateral (select (now() at time zone coalesce(b.timezone, 'Asia/Dubai'))::date as today) d
    left join owner_of m on m.business_id = b.id
    left join auth.users u on u.id = m.user_id
    -- Deleted: the sign-in service marked the account deleted, or it is gone altogether (then the salon's closing is
    -- the nearest date there is).
    cross join lateral (select case when m.id is null then null
                                    when u.id is null then coalesce(b.closed_at, m.created_at)
                                    else u.deleted_at end as deleted_at) od
    left join subscriptions s on s.business_id = b.id
    -- offset 0: the status is worked out once a salon.
    cross join lateral (select public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until, d.today) as status offset 0) st
    join quotes q on q.business_id = b.id
    left join branch_count bc on bc.business_id = b.id
    left join people_of po on po.business_id = b.id
    left join waiting r on r.business_id = b.id
    where not b.is_demo
    order by (r.created_at is not null) desc, b.created_at desc, b.id;
end;
$$;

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
                        and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))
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
                                             and a.kind in ('activate', 'end', 'decline', 'offer') and public.plan_event_after(a.event_no, a.created_at, e.event_no, e.created_at))),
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
