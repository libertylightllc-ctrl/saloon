-- A reminder before a paid plan ends (owner, 1 Jan 2027). No table, column or saved record changes: one
-- function, and who may read one kind of alert.
-- Until now only the free time and the pilot had an alert before the end. A paid plan does not renew by itself, so its
-- owner now gets one 14 days before its last day, 3 days before and on the day, from 9 in the morning of the salon.
-- A plan that is already inside the 14 (or 3) days gets that alert at the next full run. Time paid ahead is already in
-- paid_until, so a salon that paid for its next period gets none. The part for free time and pilots is as it was.
-- The bell keeps alerts that are over for 30 days. Not this one: once the next period is paid, "your plan ends on" would be
-- wrong, so it leaves the list. Nothing is deleted.
alter policy "people read their own current notifications" on public.notifications using (
  member_id in (select m.id from members m where m.user_id = (select auth.uid()) and m.active)
  and (expires_at is null or expires_at > now()
       or (type not in ('push_test', 'plan_ending') and created_at > now() - interval '30 days')));

create or replace function public.notify_trials_ending(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  if not (select billing_enabled from platform_settings) then
    return 0;
  end if;
  for r in
    select s.business_id, s.free_until, s.free_until - (p_now at time zone b.timezone)::date as days_left
    from subscriptions s join businesses b on b.id = s.business_id
    where s.access_type in ('trial', 'pilot') and not b.is_demo and b.closed_at is null
      and s.free_until - (p_now at time zone b.timezone)::date in (14, 3)
      and (p_now at time zone b.timezone)::time >= '09:00'
      and coalesce(s.paid_until < (p_now at time zone b.timezone)::date, true)
  loop
    n := n + public.notify(r.business_id, null, array['owner']::member_role[], 'trial_ending',
      'Your free time ends in ' || r.days_left || ' days',
      'Choose a plan in More → Plan & Billing to keep saving new work. Nothing is charged unless you choose one; '
        || 'everything saved stays.',
      'plan', null, jsonb_build_object('until', r.free_until, 'days', r.days_left),
      'free:' || r.free_until || ':' || r.days_left);
  end loop;

  -- The owner paid again: the alert about the old last day is over.
  update notifications x set expires_at = least(p_now, now())
  from subscriptions s
  where x.type = 'plan_ending' and s.business_id = x.business_id and x.data ->> 'until' is distinct from s.paid_until::text
    and (x.expires_at is null or x.expires_at > p_now);
  for r in
    select s.business_id, s.paid_until, d.days_left, case when d.days_left = 0 then 0 when d.days_left <= 3 then 3 else 14 end as step
    from subscriptions s join businesses b on b.id = s.business_id
    cross join lateral (select s.paid_until - (p_now at time zone b.timezone)::date as days_left) d
    where s.access_type <> 'comp' and not b.is_demo and b.closed_at is null
      and d.days_left between 0 and 14
      and (p_now at time zone b.timezone)::time >= '09:00'
      and s.grace_until is null                                -- a disputed payment has its own words
      and coalesce(s.free_until < s.paid_until, true)          -- free time that runs longer: nothing ends yet
  loop
    n := n + public.notify(r.business_id, null, array['owner']::member_role[], 'plan_ending',
      case when r.days_left = 0 then 'Your plan ends today' else 'Your plan ends on ' || to_char(r.paid_until, 'FMDD Mon YYYY') end,
      'It does not renew by itself. Everything you have saved stays.',
      'plan', null, jsonb_build_object('until', r.paid_until, 'days', r.days_left),
      'paid:' || r.paid_until || ':' || r.step);
  end loop;
  return n;
end;
$$;
