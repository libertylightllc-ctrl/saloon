begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select * from (values ('platform_settings'::text, array['terms_updated','privacy_updated','plan_emails_on']), ('consents'::text, array['terms_page','privacy_page']), ('owner_emails'::text, array['sent_at','tries','why','unclear_on','next_try_at','answer_due','stopped'])) v(t, c);
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
do $who$ begin if current_user <> 'postgres' then raise exception 'not the user expected'; end if; end $who$;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ declare f text; s platform_settings; begin
  select * into s from platform_settings where id;
  if s.terms_version <> '2026-12-29' then raise exception 'NOTHING SAVED, accept again since: %', s.terms_version; end if;
  if s.terms_updated <> '2026-12-30' or s.privacy_updated <> (now() at time zone 'Asia/Dubai')::date then raise exception 'NOTHING SAVED, the dates % %', s.terms_updated, s.privacy_updated; end if;
  if s.plan_emails_on then raise exception 'NOTHING SAVED, the emails are on'; end if;
  if (select count(*) from platform_audit) <> (select split_part(h,':',1)::bigint + 2 from _a where tbl='platform_audit') then raise exception 'NOTHING SAVED, the history'; end if;
  if (select count(*) from cron.job) <> (select count(*) + 1 from _j) or not exists (select 1 from cron.job where jobname='plan-end-emails' and schedule='27 * * * *' and active) then raise exception 'NOTHING SAVED, timed jobs'; end if;
  if exists (select 1 from owner_emails where tries is not null or sent_at is not null or answer_due or stopped is not null or unclear_on is not null or next_try_at is not null) then raise exception 'NOTHING SAVED, an old email got an answer'; end if;
  if exists (select 1 from consents where terms_page is not null or privacy_page is not null) then raise exception 'NOTHING SAVED, an old acceptance got a date'; end if;
  foreach f in array array['public.admin_change_legal_page(text,date,boolean,text)','public.admin_owner_emails()'] loop
    if has_function_privilege('anon',f,'execute') or not has_function_privilege('authenticated',f,'execute') then raise exception 'NOTHING SAVED, rights of %', f; end if;
  end loop;
  foreach f in array array['public.consent_pages()','public.owner_email_day(uuid,timestamptz)','public.owner_email_wait(int)','public.plan_end_emails_due(timestamptz,boolean)','public.queue_plan_end_emails(timestamptz)','public.owner_email_result(uuid,text,text)','public.claim_owner_emails(boolean)','public.claim_account_deletions()'] loop
    if has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute') then raise exception 'NOTHING SAVED, rights of %', f; end if;
  end loop;
  return jsonb_build_object('terms', s.terms_updated, 'privacy', s.privacy_updated, 'accept again since', s.terms_version, 'emails on', s.plan_emails_on);
end $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns();
create temp table _n as select (select count(*) from supabase_migrations.schema_migrations) n, (select count(*) from pg_policies) po;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create temp table _p as select * from pg_temp.pols();
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create temp table _t as select * from pg_temp.trgs(); create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20270103000254' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- The dates of the terms and the privacy page, apart from "accept again" (owner, 30 Dec 2026).
--
-- Until now one date did three jobs: "Last updated" on both pages, and who must accept again. Now each page has its own
-- "Last updated", and platform_settings.terms_version is only "accept again since". In Console → Settings → Terms a change is
-- small (that page's date; nobody is asked) or important (that page's date, and every owner accepts again at the next sign-in).
-- Each acceptance also keeps the dates of both pages as they were. Records already there stay as they are.

-- ── 1. The two new dates ─────────────────────────────────────────────────────────────────
alter table public.platform_settings add column terms_updated date, add column privacy_updated date;
-- Both start at the date in force. On live that is 29 December 2026, and on 30 December both pages changed a little (a sentence
-- about reminders, and where two menu points are): they get that true date (owner, 31 Dec 2026). "Accept again since" is not
-- touched, so nobody is asked. The privacy page changes again with this update (safety copies; owner, 2 Jan 2027): its date is
-- the day this runs on live.
update public.platform_settings set
  terms_updated = case when terms_version = '2026-12-29' then '2026-12-30' else terms_version end,
  privacy_updated = case when terms_version = '2026-12-29' then (now() at time zone 'Asia/Dubai')::date else terms_version end;
insert into public.platform_audit (action, before, after)
select 'settings:terms',
  jsonb_build_object('page', x.page, 'updated', s.terms_version),
  jsonb_build_object('page', x.page, 'updated', case x.page when 'terms' then s.terms_updated else s.privacy_updated end, 'important', false, 'reason', x.reason)
from public.platform_settings s cross join (values
  ('privacy', 'Safety copies: what we keep, where and for how long. On 30 December: reminders on a phone, and where two menu points are'),
  ('terms', 'Where the menu point Backup & Recovery is')) x (page, reason)
where s.privacy_updated > s.terms_version;
alter table public.platform_settings alter column terms_updated set default '2026-11-29', alter column terms_updated set not null,
  alter column privacy_updated set default '2026-11-29', alter column privacy_updated set not null;
comment on column public.platform_settings.terms_version is 'Accept again since: an owner whose last accepted date is another one is asked.';

-- ── 2. An acceptance keeps the dates of both pages ───────────────────────────────────────
alter table public.consents add column terms_page date, add column privacy_page date,
  add constraint consents_pages check (kind = 'terms' or (terms_page is null and privacy_page is null));

-- The dates of the two pages, for anyone who reads them.
create function public.legal_dates() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('terms', terms_updated, 'privacy', privacy_updated) from platform_settings where id;
$$;
revoke execute on function public.legal_dates() from public;
grant execute on function public.legal_dates() to anon, authenticated;

-- Written by the table itself, so sign-up and sign-in both keep them and neither function changes.
create function public.consent_pages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'terms' then
    select terms_updated, privacy_updated into new.terms_page, new.privacy_page from platform_settings where id;
  end if;
  return new;
end;
$$;
create trigger consents_pages before insert on public.consents for each row execute function public.consent_pages();
revoke execute on function public.consent_pages() from public, anon, authenticated;

-- ── 3. The Console ───────────────────────────────────────────────────────────────────────
-- A salon owner's records, now with the dates of the pages.
create or replace function public.admin_salon_consents(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.consents_of(m.user_id) || jsonb_build_object(
             'name', m.display_name,
             'history', coalesce((select jsonb_agg(jsonb_build_object('kind', h.kind, 'granted', h.granted, 'version', h.version,
                                                                      'terms_page', h.terms_page, 'privacy_page', h.privacy_page,
                                                                      'source', h.source, 'created_at', h.created_at)
                                                   order by h.created_at desc)
                                  from (select * from consents c where c.user_id = m.user_id order by c.created_at desc limit 20) h), '[]'::jsonb))
           order by m.created_at)
    from members m join auth.users u on u.id = m.user_id and u.deleted_at is null
    where m.business_id = p_business and m.role = 'owner'), '[]'::jsonb);
end;
$$;

create or replace function public.terms_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  with people as (
    select u.id from auth.users u
    where u.deleted_at is null and coalesce(u.email, '') not like '%.staff.internal' and coalesce(u.email, '') not like 'erased-%'
  )
  select jsonb_build_object(
    'terms_version', public.terms_version(),
    'terms_updated', (select terms_updated from platform_settings where id),
    'privacy_updated', (select privacy_updated from platform_settings where id),
    'accounts', (select count(*)::int from people),
    'accepted', (select count(*)::int from people p
                 where (select c.version from consents c where c.user_id = p.id and c.kind = 'terms' and c.granted
                        order by c.created_at desc limit 1) = public.terms_version()));
$$;

-- The old button moved the one date for everything: gone, so nothing can ask everyone by a small change.
drop function public.admin_set_terms_version(date, text);

-- A page changed on that day. Small: nobody is asked. Important: every owner accepts again, so the day must also be after
-- "accept again since". A page's date never goes back and is never in the future. Each change stands in Changes.
create function public.admin_change_legal_page(p_page text, p_date date, p_important boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v platform_settings;
  v_before date;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 or p_page is null or p_page not in ('terms', 'privacy') or p_important is null then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select * into v from platform_settings where id for update;
  v_before := case p_page when 'terms' then v.terms_updated else v.privacy_updated end;
  if p_date is null or p_date < v_before or p_date > (now() at time zone 'Asia/Dubai')::date
     or (p_important and p_date <= v.terms_version) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update platform_settings set
    terms_updated = case p_page when 'terms' then p_date else terms_updated end,
    privacy_updated = case p_page when 'privacy' then p_date else privacy_updated end,
    terms_version = case when p_important then p_date else terms_version end
  where id;
  perform public.platform_audit_write('settings:terms', null, null,
    jsonb_build_object('page', p_page, 'updated', v_before, 'terms_version', v.terms_version),
    jsonb_build_object('page', p_page, 'updated', p_date, 'important', p_important,
                       'terms_version', case when p_important then p_date else v.terms_version end, 'reason', v_reason));
  return public.terms_settings();
end;
$$;
revoke execute on function public.admin_change_legal_page(text, date, boolean, text) from public, anon;
grant execute on function public.admin_change_legal_page(text, date, boolean, text) to authenticated;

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

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20270104000255', 'split_dates', array[$hist$-- The dates of the terms and the privacy page, apart from "accept again" (owner, 30 Dec 2026).
--
-- Until now one date did three jobs: "Last updated" on both pages, and who must accept again. Now each page has its own
-- "Last updated", and platform_settings.terms_version is only "accept again since". In Console → Settings → Terms a change is
-- small (that page's date; nobody is asked) or important (that page's date, and every owner accepts again at the next sign-in).
-- Each acceptance also keeps the dates of both pages as they were. Records already there stay as they are.

-- ── 1. The two new dates ─────────────────────────────────────────────────────────────────
alter table public.platform_settings add column terms_updated date, add column privacy_updated date;
-- Both start at the date in force. On live that is 29 December 2026, and on 30 December both pages changed a little (a sentence
-- about reminders, and where two menu points are): they get that true date (owner, 31 Dec 2026). "Accept again since" is not
-- touched, so nobody is asked. The privacy page changes again with this update (safety copies; owner, 2 Jan 2027): its date is
-- the day this runs on live.
update public.platform_settings set
  terms_updated = case when terms_version = '2026-12-29' then '2026-12-30' else terms_version end,
  privacy_updated = case when terms_version = '2026-12-29' then (now() at time zone 'Asia/Dubai')::date else terms_version end;
insert into public.platform_audit (action, before, after)
select 'settings:terms',
  jsonb_build_object('page', x.page, 'updated', s.terms_version),
  jsonb_build_object('page', x.page, 'updated', case x.page when 'terms' then s.terms_updated else s.privacy_updated end, 'important', false, 'reason', x.reason)
from public.platform_settings s cross join (values
  ('privacy', 'Safety copies: what we keep, where and for how long. On 30 December: reminders on a phone, and where two menu points are'),
  ('terms', 'Where the menu point Backup & Recovery is')) x (page, reason)
where s.privacy_updated > s.terms_version;
alter table public.platform_settings alter column terms_updated set default '2026-11-29', alter column terms_updated set not null,
  alter column privacy_updated set default '2026-11-29', alter column privacy_updated set not null;
comment on column public.platform_settings.terms_version is 'Accept again since: an owner whose last accepted date is another one is asked.';

-- ── 2. An acceptance keeps the dates of both pages ───────────────────────────────────────
alter table public.consents add column terms_page date, add column privacy_page date,
  add constraint consents_pages check (kind = 'terms' or (terms_page is null and privacy_page is null));

-- The dates of the two pages, for anyone who reads them.
create function public.legal_dates() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('terms', terms_updated, 'privacy', privacy_updated) from platform_settings where id;
$$;
revoke execute on function public.legal_dates() from public;
grant execute on function public.legal_dates() to anon, authenticated;

-- Written by the table itself, so sign-up and sign-in both keep them and neither function changes.
create function public.consent_pages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'terms' then
    select terms_updated, privacy_updated into new.terms_page, new.privacy_page from platform_settings where id;
  end if;
  return new;
end;
$$;
create trigger consents_pages before insert on public.consents for each row execute function public.consent_pages();
revoke execute on function public.consent_pages() from public, anon, authenticated;

-- ── 3. The Console ───────────────────────────────────────────────────────────────────────
-- A salon owner's records, now with the dates of the pages.
create or replace function public.admin_salon_consents(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.consents_of(m.user_id) || jsonb_build_object(
             'name', m.display_name,
             'history', coalesce((select jsonb_agg(jsonb_build_object('kind', h.kind, 'granted', h.granted, 'version', h.version,
                                                                      'terms_page', h.terms_page, 'privacy_page', h.privacy_page,
                                                                      'source', h.source, 'created_at', h.created_at)
                                                   order by h.created_at desc)
                                  from (select * from consents c where c.user_id = m.user_id order by c.created_at desc limit 20) h), '[]'::jsonb))
           order by m.created_at)
    from members m join auth.users u on u.id = m.user_id and u.deleted_at is null
    where m.business_id = p_business and m.role = 'owner'), '[]'::jsonb);
end;
$$;

create or replace function public.terms_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  with people as (
    select u.id from auth.users u
    where u.deleted_at is null and coalesce(u.email, '') not like '%.staff.internal' and coalesce(u.email, '') not like 'erased-%'
  )
  select jsonb_build_object(
    'terms_version', public.terms_version(),
    'terms_updated', (select terms_updated from platform_settings where id),
    'privacy_updated', (select privacy_updated from platform_settings where id),
    'accounts', (select count(*)::int from people),
    'accepted', (select count(*)::int from people p
                 where (select c.version from consents c where c.user_id = p.id and c.kind = 'terms' and c.granted
                        order by c.created_at desc limit 1) = public.terms_version()));
$$;

-- The old button moved the one date for everything: gone, so nothing can ask everyone by a small change.
drop function public.admin_set_terms_version(date, text);

-- A page changed on that day. Small: nobody is asked. Important: every owner accepts again, so the day must also be after
-- "accept again since". A page's date never goes back and is never in the future. Each change stands in Changes.
create function public.admin_change_legal_page(p_page text, p_date date, p_important boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v platform_settings;
  v_before date;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 or p_page is null or p_page not in ('terms', 'privacy') or p_important is null then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select * into v from platform_settings where id for update;
  v_before := case p_page when 'terms' then v.terms_updated else v.privacy_updated end;
  if p_date is null or p_date < v_before or p_date > (now() at time zone 'Asia/Dubai')::date
     or (p_important and p_date <= v.terms_version) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update platform_settings set
    terms_updated = case p_page when 'terms' then p_date else terms_updated end,
    privacy_updated = case p_page when 'privacy' then p_date else privacy_updated end,
    terms_version = case when p_important then p_date else terms_version end
  where id;
  perform public.platform_audit_write('settings:terms', null, null,
    jsonb_build_object('page', p_page, 'updated', v_before, 'terms_version', v.terms_version),
    jsonb_build_object('page', p_page, 'updated', p_date, 'important', p_important,
                       'terms_version', case when p_important then p_date else v.terms_version end, 'reason', v_reason));
  return public.terms_settings();
end;
$$;
revoke execute on function public.admin_change_legal_page(text, date, boolean, text) from public, anon;
grant execute on function public.admin_change_legal_page(text, date, boolean, text) to authenticated;
$hist$]);
insert into supabase_migrations.schema_migrations (version, name, statements) values ('20270104000256', 'plan_end_emails', array[$hist$-- An email to the owner before a plan ends (owner, 1 and 2 Jan 2027): 14 days and 3 days before the last day, for free time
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
$hist$]);
create temp table _said (j jsonb);
do $chk$
declare d text;
begin
  insert into _said select pg_temp.job_live();
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and coalesce(b.tbl,'') <> 'platform_audit';
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') <> 'consents_pages on consents';
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.trgs())<>(select count(*)+1 from _t) or (select count(*) from pg_temp.pic())<>(select count(*)+0 from _a) then raise exception 'NOTHING SAVED, triggers or tables not as planned'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+8 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 2 from _n) or (select count(*) from pg_policies) <> (select po from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r and f.n <> 'admin_set_terms_version') then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('admin_salon_consents','admin_set_terms_version','claim_account_deletions','claim_owner_emails','terms_settings','admin_change_legal_page','admin_owner_emails','consent_pages','legal_dates','owner_email_day','owner_email_result','owner_email_wait','plan_end_emails_due','queue_plan_end_emails');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
commit;
select 'APPLIED' as result, (select s from _held) as held_seconds, (select j from _said) as said;
