-- An email to the owner before a plan ends (owner, 1 and 2 Jan 2027): 14 days and 3 days before the last day, for free time
-- and for a paid plan. SWITCHED OFF by this file: nothing is written or sent until the owner says yes, with
-- plan_emails_on. No salon's row is read or changed by this file.
--   Who: every active owner login with a confirmed address. Not a salon that is closed, a demo, free for good, in the days
--   after a disputed payment, or already paid for the time after (the later last day counts).
--   When: on that day, from 9 in the morning in the salon's own time. The days are counted again when the email is taken:
--   one that is no longer true (paid meanwhile, another day, switched off) is never sent. Each step once per last day.

alter table public.platform_settings add column plan_emails_on boolean not null default false;
comment on column public.platform_settings.plan_emails_on is 'Emails before a plan ends. Off until the owner says yes.';

alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning',
                  'payment_failed', 'billing_notice', 'salon_delete', 'salon_retention', 'free_ending', 'plan_ending'));
-- Never twice: one email per salon, owner, last day and step.
create unique index owner_emails_plan_end_once on public.owner_emails (business_id, user_id, kind, (data ->> 'until'), (data ->> 'days'))
  where kind in ('free_ending', 'plan_ending');

-- Who gets one at that moment. Also read for a later day, to show the owner the list before anything is switched on.
create function public.plan_end_emails_due(p_now timestamptz default now())
returns table (business_id uuid, user_id uuid, kind text, until date, days int, language text)
language sql stable security definer set search_path = public as $$
  select b.id, m.user_id, case when coalesce(s.paid_until >= s.free_until, s.paid_until is not null) then 'plan_ending' else 'free_ending' end,
         e.last_day, d.days,
         coalesce((select x.language from member_seen x where x.member_id = m.id), public.account_language(m.user_id), 'en')
  from subscriptions s
  join businesses b on b.id = s.business_id and b.closed_at is null and not b.is_demo
  cross join lateral (select greatest(s.free_until, s.paid_until) as last_day, p_now at time zone b.timezone as here) e
  cross join lateral (select e.last_day - e.here::date as days) d
  join members m on m.business_id = b.id and m.role = 'owner' and m.active
  join auth.users u on u.id = m.user_id and u.deleted_at is null and u.email_confirmed_at is not null
    and u.email not like '%.staff.internal'
  where (select billing_enabled from platform_settings) and s.access_type <> 'comp' and s.grace_until is null
    and d.days in (14, 3) and e.here::time >= '09:00'
$$;
revoke all on function public.plan_end_emails_due(timestamptz) from public, anon, authenticated;

create function public.queue_plan_end_emails(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if not (select plan_emails_on from platform_settings) then
    return 0;
  end if;
  insert into owner_emails (business_id, user_id, kind, data, language)
  select d.business_id, d.user_id, d.kind, jsonb_build_object('until', d.until, 'days', d.days), d.language
  from plan_end_emails_due(p_now) d
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.queue_plan_end_emails(timestamptz) from public, anon, authenticated;
select cron.schedule('plan-end-emails', '27 * * * *', $$select public.queue_plan_end_emails()$$);

-- plan-alert takes the waiting emails here. First, those that are no longer true are put aside, unsent.
create or replace function public.claim_owner_emails()
returns table (id uuid, kind text, data jsonb, language text, salon text, owner_name text, email text)
language plpgsql security definer set search_path = public as $$
begin
  update owner_emails o set claimed_at = clock_timestamp(), data = o.data || '{"not_sent":true}'
  where o.claimed_at is null and o.kind in ('free_ending', 'plan_ending')
    and (not (select plan_emails_on from platform_settings)
         or not exists (select 1 from plan_end_emails_due() d
                        where d.business_id = o.business_id and d.user_id = o.user_id and d.kind = o.kind
                          and d.until::text = o.data ->> 'until' and d.days::text = o.data ->> 'days'));
  return query
    with claimed as (
      update owner_emails o set claimed_at = clock_timestamp()
      where o.claimed_at is null and o.created_at > now() - interval '7 days'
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
revoke execute on function public.claim_owner_emails() from public, anon, authenticated;
grant execute on function public.claim_owner_emails() to service_role;
