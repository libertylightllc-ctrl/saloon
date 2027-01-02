-- An email to the owner before a plan ends (owner, 1 and 2 Jan 2027): 14 days and 3 days before the last day, for free time
-- and for a paid plan. SWITCHED OFF by this file: nothing is written or sent until the owner says yes, with
-- plan_emails_on. No salon's row is read or changed by this file.
--   Who: every active owner login with a confirmed address. Not a salon that is closed, a demo, free for good, in the days
--   after a disputed payment, or already paid for the time after (the later last day counts).
--   When: on that day, from 9 in the morning in the salon's own time, or up to 2 days later when it could not be sent, with
--   the days that are really left. Everything is looked at again when the email is taken: one that is no longer true (paid
--   meanwhile, closed, too late, switched off) is never sent. Each step once per last day.
--   Never twice, for every kind of email to an owner: if it is not clear whether the email service took it, it is tried again
--   only on the same day, under the same number (the service then sends it once), and after that no more. Until now, a
--   second try of the older kinds had no number, so it could arrive twice.
--   Tried again after 30 minutes, then 1 hour, then every 3 hours; 3 hours after the daily limit of the email service.
-- An account is deleted only after its warning was really sent.
-- The Console shows what became of each email to an owner ("Emails To Owners"): salon and kind, never the address.

alter table public.platform_settings add column plan_emails_on boolean not null default false;
comment on column public.platform_settings.plan_emails_on is 'Emails before a plan ends. Off until the owner says yes.';

alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning',
                  'payment_failed', 'billing_notice', 'salon_delete', 'salon_retention', 'free_ending', 'plan_ending'));
-- Never twice: one email per salon, owner, last day and step.
create unique index owner_emails_plan_end_once on public.owner_emails (business_id, user_id, kind, (data ->> 'until'), (data ->> 'step'))
  where kind in ('free_ending', 'plan_ending');
alter table public.owner_emails add column sent_at timestamptz, add column tries int, add column why text,
  add column unclear_on date, add column next_try_at timestamptz, add column answer_due boolean not null default false,
  add column stopped text check (stopped in ('changed', 'switched_off', 'too_late', 'unclear', 'no_address'));
-- Emails from before this file stay empty here: what became of them was not written down.
alter table public.owner_emails alter column tries set default 0;
comment on column public.owner_emails.unclear_on is 'The day a try ended without a clear answer: no try on another day.';
comment on column public.owner_emails.answer_due is 'Taken by a sender that says what became of it. Silence then means: not clear.';

-- The day at the salon (an account without a salon: UTC), and how long to wait after that many tries.
create function public.owner_email_day(p_business uuid, p_at timestamptz default now()) returns date
language sql stable security definer set search_path = public as $$
  select (p_at at time zone coalesce((select b.timezone from businesses b where b.id = p_business), 'UTC'))::date
$$;
create function public.owner_email_wait(p_tries int) returns interval
language sql immutable set search_path = public as $$
  select case when p_tries <= 1 then interval '30 minutes' when p_tries = 2 then interval '1 hour' else interval '3 hours' end
$$;
revoke all on function public.owner_email_day(uuid, timestamptz), public.owner_email_wait(int) from public, anon, authenticated;

-- Who gets one at that moment (p_any_time: also before 9 in the morning). Also read for a later day, to show the owner the list before anything is switched on.
create function public.plan_end_emails_due(p_now timestamptz default now(), p_any_time boolean default false)
returns table (business_id uuid, user_id uuid, kind text, until date, step int, days int, language text)
language sql stable security definer set search_path = public as $$
  select b.id, m.user_id, case when coalesce(s.paid_until >= s.free_until, s.paid_until is not null) then 'plan_ending' else 'free_ending' end,
         e.last_day, st.step, d.days,
         coalesce((select x.language from member_seen x where x.member_id = m.id), public.account_language(m.user_id), 'en')
  from subscriptions s
  join businesses b on b.id = s.business_id and b.closed_at is null and not b.is_demo
  cross join lateral (select greatest(s.free_until, s.paid_until) as last_day, p_now at time zone b.timezone as here) e
  cross join lateral (select e.last_day - e.here::date as days) d
  join (values (14), (3)) st(step) on d.days between st.step - 2 and st.step
  join members m on m.business_id = b.id and m.role = 'owner' and m.active
  join auth.users u on u.id = m.user_id and u.deleted_at is null and u.email_confirmed_at is not null
    and u.email not like '%.staff.internal'
  where (select billing_enabled from platform_settings) and s.access_type <> 'comp' and s.grace_until is null
    and (p_any_time or e.here::time >= '09:00')
$$;
revoke all on function public.plan_end_emails_due(timestamptz, boolean) from public, anon, authenticated;

create function public.queue_plan_end_emails(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if not (select plan_emails_on from platform_settings) then
    return 0;
  end if;
  insert into owner_emails (business_id, user_id, kind, data, language)
  select d.business_id, d.user_id, d.kind, jsonb_build_object('until', d.until, 'step', d.step, 'days', d.days), d.language
  from plan_end_emails_due(p_now) d
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.queue_plan_end_emails(timestamptz) from public, anon, authenticated;
select cron.schedule('plan-end-emails', '27 * * * *', $$select public.queue_plan_end_emails()$$);

-- plan-alert takes the waiting emails here. First, those that are no longer true are put aside, unsent.
-- p_tells: this sender says afterwards what became of each one (owner_email_result). The one from before this file does not.
drop function public.claim_owner_emails();
create function public.claim_owner_emails(p_tells boolean default false)
returns table (id uuid, kind text, data jsonb, language text, salon text, owner_name text, email text)
language plpgsql security definer set search_path = public as $$
begin
  -- Taken, and no answer came back (the sender was cut off): not clear whether it was sent.
  update owner_emails o set claimed_at = null, tries = coalesce(o.tries, 0) + 1, why = 'no answer',
         next_try_at = o.claimed_at + public.owner_email_wait(coalesce(o.tries, 0) + 1),
         unclear_on = coalesce(o.unclear_on, public.owner_email_day(o.business_id, o.claimed_at))
  where o.answer_due and o.sent_at is null and o.stopped is null
    and o.claimed_at < clock_timestamp() - interval '15 minutes';

  -- Not clear on an earlier day: never again, whatever kind it is.
  update owner_emails o set claimed_at = clock_timestamp(), stopped = 'unclear'
  where o.claimed_at is null and o.unclear_on < public.owner_email_day(o.business_id);

  update owner_emails o set claimed_at = clock_timestamp(), stopped = case
      when not (select plan_emails_on from platform_settings) then 'switched_off'
      when (o.data ->> 'until')::date - public.owner_email_day(o.business_id) < (o.data ->> 'step')::int - 2 then 'too_late'
      else 'changed' end
  where o.claimed_at is null and o.kind in ('free_ending', 'plan_ending')
    and (not (select plan_emails_on from platform_settings)
         or not exists (select 1 from plan_end_emails_due(now(), true) d
                        where d.business_id = o.business_id and d.user_id = o.user_id and d.kind = o.kind
                          and d.until::text = o.data ->> 'until' and d.step::text = o.data ->> 'step'));
  -- On a later day: the days that are left now.
  update owner_emails o set data = o.data || jsonb_build_object('days', d.days)
  from plan_end_emails_due() d
  where o.claimed_at is null and d.business_id = o.business_id and d.user_id = o.user_id and d.kind = o.kind
    and d.until::text = o.data ->> 'until' and d.step::text = o.data ->> 'step' and o.data ->> 'days' <> d.days::text;
  return query
    with claimed as (
      update owner_emails o set claimed_at = clock_timestamp(), answer_due = p_tells
      where o.claimed_at is null and o.created_at > now() - interval '7 days'
        and (o.next_try_at is null or o.next_try_at <= clock_timestamp())
        -- Not at night: from 9 in the morning in the salon's time.
        and (o.kind not in ('free_ending', 'plan_ending')
             or exists (select 1 from plan_end_emails_due() d
                        where d.business_id = o.business_id and d.user_id = o.user_id and d.step::text = o.data ->> 'step'))
      returning o.*
    )
    select c.id, c.kind,
           c.data || case when c.kind = 'account_delete_warning' then jsonb_build_object('delete_on',
             (greatest((select d.delete_after from account_deletions d where d.warning_email = c.id),
                       c.claimed_at + interval '30 days') at time zone 'UTC')::date) else '{}'::jsonb end,
           c.language, b.name,
           coalesce((select mm.display_name from members mm where mm.user_id = c.user_id and mm.business_id = c.business_id
                     order by mm.created_at limit 1), public.account_name(c.user_id)),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end
    from claimed c
    left join businesses b on b.id = c.business_id
    join auth.users u on u.id = c.user_id;
end;
$$;
revoke execute on function public.claim_owner_emails(boolean) from public, anon, authenticated;
grant execute on function public.claim_owner_emails(boolean) to service_role;

-- What became of a try: sent; failed (not taken by the email service) or unclear, which wait for the next try; limit (the
-- daily limit of the email service: not tried, so not counted); no address.
create function public.owner_email_result(p_email uuid, p_result text, p_why text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_result not in ('sent', 'failed', 'unclear', 'limit', 'no_address') then
    raise exception 'invalid_result' using errcode = '22023';
  end if;
  update owner_emails o set
    tries = coalesce(o.tries, 0) + (p_result <> 'limit')::int,
    sent_at = case when p_result = 'sent' then clock_timestamp() end,
    stopped = case when p_result = 'no_address' then 'no_address' end,
    claimed_at = case when p_result in ('sent', 'no_address') then o.claimed_at end,
    next_try_at = case when p_result = 'limit' then clock_timestamp() + interval '3 hours'
                       when p_result in ('failed', 'unclear') then clock_timestamp() + public.owner_email_wait(coalesce(o.tries, 0) + 1) end,
    unclear_on = case when p_result = 'unclear' then coalesce(o.unclear_on, public.owner_email_day(o.business_id, coalesce(o.claimed_at, now()))) else o.unclear_on end,
    why = case when p_result <> 'sent' then left(p_why, 200) end
  where o.id = p_email and o.sent_at is null;
end;
$$;
revoke execute on function public.owner_email_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.owner_email_result(uuid, text, text) to service_role;

-- Console → Accounts: an account is deleted 30 days after its warning. Not when the warning was never sent (or nobody
-- knows); emails from before this file count as before.
do $$
declare
  was text := pg_get_functiondef('public.claim_account_deletions()'::regprocedure);
  old text := 'where x.ended_at is null and now() >= public.deletion_due_at(x)';
begin
  if (length(was) - length(replace(was, old, ''))) / length(old) <> 1 then
    raise exception 'claim_account_deletions is not as expected';
  end if;
  execute replace(was, old, old || '
        and exists (select 1 from owner_emails o where o.id = x.warning_email and o.claimed_at is not null and (o.sent_at is not null or o.tries is null))');
end $$;

-- Console → Service → "Emails To Owners": the last 30 days, at most 100, those with a problem first. Never an address.
create function public.admin_owner_emails() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(r) - 'rank' order by r.rank, r.created_at desc) from (
    select q.*, case q.status when 'not_sent' then 0 when 'trying' then 1 else 2 end as rank from (
      select o.id, o.kind, b.name as salon, b.code, (o.data ->> 'days')::int as days, o.data ->> 'until' as until,
             o.created_at, o.sent_at, o.tries, o.why,
             case when o.stopped is not null then o.stopped when o.claimed_at is null and o.created_at <= now() - interval '7 days' then 'too_late'
                  when o.sent_at is null and o.claimed_at < now() - interval '1 hour' then 'unclear' end as reason,
             case when o.sent_at is not null then 'sent'
                  -- Paid, closed or switched off meanwhile: there was nothing to send, so it is not a problem.
                  when o.stopped in ('changed', 'switched_off') then 'not_needed'
                  when o.stopped is not null or o.claimed_at is null and o.created_at <= now() - interval '7 days'
                       or o.claimed_at < now() - interval '1 hour' then 'not_sent'
                  when o.tries = 0 then 'waiting' else 'trying' end as status
      from owner_emails o left join businesses b on b.id = o.business_id
      where o.tries is not null and o.created_at > now() - interval '30 days'
        and (o.answer_due or o.claimed_at is null or o.stopped is not null)) q
    order by rank, q.created_at desc limit 100) r), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_owner_emails() from public, anon;
grant execute on function public.admin_owner_emails() to authenticated;
