-- Platform console, Part C (owner's brief, 24 Nov 2026): C4 plan requests answered from the salon's card.
-- A request waits until it is answered. Until now only a payment ("Switch on plan") or an ending answered it; now
--    "Offer pilot / free time" and "Decline" (with a message to the owner) do too, each a plan event of its own
--    ('offer', 'decline'), so the owner can ask again after a decline. Every function that judges a request waiting
--    counts them (copies below, nothing else changed in them).
-- The owner is told of each answer, by a notice in the app and by email, in their language: a payment recorded from
--    the console, free time or a pilot offered, a request declined. A card payment (the owner paid) is not told again.
--    Emails wait in owner_emails until plan-alert sends them (to the owner's email at that moment) and are kept.
-- Every answer is in Changes (who, when, the request before, the answer after) and in the salon's own history.

alter table public.plan_events drop constraint plan_events_kind_check;
alter table public.plan_events add constraint plan_events_kind_check
  check (kind in ('request', 'activate', 'end', 'trial', 'pilot', 'access', 'decline', 'offer'));

-- Emails to salon owners. The text is written by plan-alert in the owner's language (the app's own translations).
create table public.owner_emails (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('plan_activated', 'plan_offer', 'plan_declined')),
  data jsonb not null default '{}',
  language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  -- Taken by plan-alert (sent, unless it was given back after a failure).
  claimed_at timestamptz
);
create index owner_emails_waiting_idx on public.owner_emails (created_at) where claimed_at is null;
alter table public.owner_emails enable row level security;
revoke all on public.owner_emails from anon, authenticated;

-- request_plan: as in 20261031000074_email_confirmation.sql, the answers counted (1).
create or replace function public.request_plan(p_business uuid, p_months int, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  q record;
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
  select * into q from public.plan_quote(p_business);
  insert into plan_events (business_id, kind, months, amount_minor, currency, note, created_by)
  values (p_business, 'request', p_months, round(q.monthly_minor * public.plan_length_tenths(p_months) / 10.0)::bigint,
          q.currency, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  perform public.write_audit(p_business, null, (select id from members where business_id = p_business and user_id = auth.uid()),
    'create', 'plan_request', null, 'Asked for the plan: ' || p_months || ' month(s)');
end;
$$;

-- plan_status: as in 20261025000067_branches_per_branch_billing.sql, the answers counted (1).
create or replace function public.plan_status(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
    'lengths', (select jsonb_agg(jsonb_build_object('months', m, 'total_minor',
                  round(q.monthly_minor * public.plan_length_tenths(m) / 10.0)::bigint) order by m)
                from unnest(array[1, 6, 12]) m),
    'requested_at', v_request.created_at,
    'requested_months', v_request.months);
end;
$$;

-- admin_salons: as in 20261125000122_console_speed.sql, the answers counted (1).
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
                                                 and a.kind in ('activate', 'end', 'decline', 'offer') and a.created_at > e.created_at)
      order by e.business_id, e.created_at desc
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

-- admin_overview: as in 20261125000122_console_speed.sql, the answers counted (1).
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
                             from (select coalesce(e.currency, 'AED') as currency, sum(e.amount_minor) as total from plan_events e
                                   where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
                                   group by 1) y), '[]'),
    'plan_income_month', coalesce((select jsonb_agg(jsonb_build_object('currency', currency, 'total_minor', total) order by total desc)
                                   from (select coalesce(e.currency, 'AED') as currency, sum(e.amount_minor) as total from plan_events e
                                         where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
                                           and (e.created_at at time zone 'Asia/Dubai')::date >= v_month
                                         group by 1) y), '[]')
  );
end;
$$;

-- admin_coming_up: as in 20261125000119_coming_up.sql, the answers counted (1).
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
               (array_agg(e.months order by e.created_at desc))[1] as months
        from plan_events e
        where e.kind = 'request'
          and not exists (select 1 from plan_events a where a.business_id = e.business_id and a.kind in ('activate', 'end', 'decline', 'offer')
                          and a.created_at > e.created_at)
        group by e.business_id) r
  join businesses b on b.id = r.business_id
  where not b.is_demo and b.closed_at is null
    and not exists (select 1 from test_salons t where t.business_id = b.id and t.test);

  return jsonb_build_object('ending', v_ending, 'requests', v_requests);
end;
$$;

-- admin_salon_extras: as in 20261128000125_salon_list_extras.sql (with the export's phone, last sign-in and type),
-- the answers counted (1).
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
      from (select e.business_id, coalesce(e.currency, 'AED') as currency, sum(e.amount_minor)::bigint as total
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

-- The request still waiting: when first asked, how many times, the months last asked for.
create function public.waiting_request(p_business uuid)
returns table (first_at timestamptz, times int, months int)
language sql stable security definer set search_path = public as $$
  select min(e.created_at), count(*)::int, (array_agg(e.months order by e.created_at desc))[1]
  from plan_events e
  where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = e.business_id
                    and a.kind in ('activate', 'end', 'decline', 'offer') and a.created_at > e.created_at)
  having count(*) > 0
$$;
revoke execute on function public.waiting_request(uuid) from public, anon, authenticated;

-- C4 "Offer pilot / free time" (p_access as Salons' access form: {"action": "pilot", "days": 30} or
-- {"action": "extend"}, 30 more days) and "Decline" (a message to the owner is needed). Platform owners only; a request
-- must be waiting.
create function public.admin_answer_request(p_business uuid, p_answer text, p_message text, p_access jsonb default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_message text := left(nullif(btrim(coalesce(p_message, '')), ''), 500);
  v_access jsonb;
  v_until date;
  v_pilot boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_answer is null or p_answer not in ('offer', 'decline') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if not exists (select 1 from businesses where id = p_business) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- As request_plan: an answer and a new request wait for each other.
  perform pg_advisory_xact_lock(hashtext('plan_request:' || p_business::text));
  select * into r from public.waiting_request(p_business);
  if r.times is null then
    raise exception 'no_request' using errcode = '22023';
  end if;
  if p_answer = 'decline' and (v_message is null or char_length(v_message) < 3) then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_answer = 'offer' then
    if p_access is null or coalesce(p_access ->> 'action', '') not in ('pilot', 'extend') then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
    -- The free time itself, as the access form gives it (logged in Changes there).
    v_access := public.admin_set_access(p_business, p_access);
    v_until := (v_access ->> 'free_until')::date;
    v_pilot := v_access ->> 'access_type' = 'pilot';
  end if;
  insert into plan_events (business_id, kind, months, paid_until, note, created_by, currency)
  values (p_business, p_answer, r.months, v_until, v_message, auth.uid(), (select currency from public.plan_price(p_business)));
  perform public.platform_audit_write('plan_request:' || p_answer, p_business, null,
    jsonb_build_object('months', r.months, 'times', r.times, 'first_asked_at', r.first_at),
    jsonb_strip_nulls(jsonb_build_object('message', v_message, 'until', v_until, 'pilot', v_pilot)));
  perform public.write_audit(p_business, null, null, 'update', 'plan_request', null,
    case when p_answer = 'decline' then 'Plan request declined by the platform owner: ' || v_message
         else 'Plan request answered with ' || case when v_pilot then 'a pilot' else 'free time' end || ' until '
              || to_char(v_until, 'YYYY-MM-DD') end);
end;
$$;
revoke execute on function public.admin_answer_request(uuid, text, text, jsonb) from public, anon;
grant execute on function public.admin_answer_request(uuid, text, text, jsonb) to authenticated;

-- The owner is told of an answer from the console: a notice in the app (worded on their phone) and an email.
create function public.on_plan_answer() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m members;
  v_kind text;
  v_title text;
  v_body text;
  v_data jsonb;
  v_pilot boolean;
begin
  -- A payment is the console's (a platform owner recorded it); a card payment is the owner's own.
  if new.kind = 'activate' and (new.created_by is null or not exists (select 1 from platform_admins pa where pa.user_id = new.created_by)) then
    return null;
  end if;
  select * into m from members where business_id = new.business_id and role = 'owner' and active order by created_at limit 1;
  if m.id is null then
    return null;
  end if;
  v_pilot := new.kind = 'offer' and (select access_type = 'pilot' from subscriptions where business_id = new.business_id);
  v_kind := case new.kind when 'activate' then 'plan_activated' when 'offer' then 'plan_offer' else 'plan_declined' end;
  v_data := jsonb_strip_nulls(jsonb_build_object('until', new.paid_until, 'months', new.months, 'pilot', v_pilot,
                                                 'message', case when new.kind <> 'activate' then new.note end));
  v_title := case v_kind when 'plan_activated' then 'Your plan is on'
                         when 'plan_offer' then case when v_pilot then 'You have a pilot' else 'You have more free time' end
                         else 'Your plan request was declined' end;
  v_body := left(concat_ws(' ', case when new.paid_until is not null then
                                  case when new.kind = 'activate' then 'Paid until ' else 'Free until ' end || to_char(new.paid_until, 'DD Mon YYYY') end,
                           case when new.kind <> 'activate' then new.note end), 140);
  perform public.notify_member(m.id, null, v_kind, v_title, coalesce(nullif(v_body, ''), v_title), 'plan', new.id, v_data, null, null);
  insert into owner_emails (business_id, user_id, kind, data, language, created_by)
  values (new.business_id, m.user_id, v_kind, v_data,
          coalesce((select s.language from member_seen s where s.member_id = m.id), 'en'), new.created_by);
  perform public.dispatch_plan_alerts();
  return null;
end;
$$;
revoke execute on function public.on_plan_answer() from public, anon, authenticated;
create trigger plan_answer_told after insert on public.plan_events
  for each row when (new.kind in ('activate', 'offer', 'decline')) execute function public.on_plan_answer();

-- plan-alert takes the emails waiting (at most a week old), with the owner's email as it is now and the salon's name.
create function public.claim_owner_emails()
returns table (id uuid, kind text, data jsonb, language text, salon text, owner_name text, email text)
language plpgsql security definer set search_path = public as $$
begin
  return query
    with claimed as (
      update owner_emails o set claimed_at = clock_timestamp()
      where o.claimed_at is null and o.created_at > now() - interval '7 days'
      returning o.*
    )
    select c.id, c.kind, c.data, c.language, b.name,
           (select mm.display_name from members mm where mm.user_id = c.user_id and mm.business_id = c.business_id
            order by mm.created_at limit 1),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end
    from claimed c
    join businesses b on b.id = c.business_id
    join auth.users u on u.id = c.user_id;
end;
$$;
revoke execute on function public.claim_owner_emails() from public, anon, authenticated;
grant execute on function public.claim_owner_emails() to service_role;

-- An email that could not be sent goes back to wait for the next try.
create function public.unclaim_owner_email(p_email uuid) returns void
language sql security definer set search_path = public as $$
  update owner_emails set claimed_at = null where id = p_email
$$;
revoke execute on function public.unclaim_owner_email(uuid) from public, anon, authenticated;
grant execute on function public.unclaim_owner_email(uuid) to service_role;

-- plan-alert is called when there is something to send: now owners' emails too.
create or replace function public.dispatch_plan_alerts() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
begin
  if v_url is null or v_key is null
     or (not exists (select 1 from plan_events where kind = 'request' and alerted_at is null
                     and created_at > now() - interval '7 days')
         and not exists (select 1 from support_threads t where t.alerted_at is null and t.last_message_at > now() - interval '7 days'
                         and (t.stage = 'waiting_team'
                              or (t.stage = 'new' and (not coalesce((select support_assistant from platform_settings limit 1), true)
                                                       or t.last_message_at < now() - interval '5 minutes'))))
         and not exists (select 1 from pilot_applications where alerted_at is null
                         and created_at > now() - interval '7 days')
         and not exists (select 1 from owner_emails where claimed_at is null and created_at > now() - interval '7 days')) then
    return null;
  end if;
  return net.http_post(url := v_url || '/functions/v1/plan-alert', body := '{}'::jsonb,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key));
end;
$$;
