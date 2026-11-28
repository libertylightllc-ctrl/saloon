-- Console Part C7 (owner's brief, 28 Nov 2026): people who signed up but never set up a salon. Console → Accounts
-- lists them ("No salon"), with two actions, platform owners only and each written to Changes:
--   "Send setup reminder": an email in their language, at most once a day.
--   "Delete account": only 30 days or more after sign-up, with a reason. A warning email goes first; the account is
--   deleted 7 days after the warning was sent, unless they sign in, use the app or set up a salon before then (or a
--   platform owner keeps it). Deleting is as when someone deletes their own account (delete-account): their sign-in
--   and details go. They have no salon, so there are no salon records.
-- plan-alert sends the emails and does the deleting (it holds the service key); nothing is deleted while the warning
-- has not been sent.

-- 1. The language to write in: the one they last used in a salon, the one they signed up in, else English.
create function public.account_language(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select ms.language from member_seen ms join members m on m.id = ms.member_id
     where m.user_id = p_user and ms.language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')
     order by ms.last_seen_at desc limit 1),
    (select u.raw_user_meta_data ->> 'language' from auth.users u
     where u.id = p_user and u.raw_user_meta_data ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
    'en')
$$;
revoke execute on function public.account_language(uuid) from public, anon, authenticated;

-- Their name as they gave it: at sign-up, or from Google.
create function public.account_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
                  nullif(btrim(u.raw_user_meta_data ->> 'name'), ''))
  from auth.users u where u.id = p_user
$$;
revoke execute on function public.account_name(uuid) from public, anon, authenticated;

-- 2. The emails: these two are to a person, not about a salon.
alter table public.owner_emails alter column business_id drop not null;
alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning'));

-- 3. Deletions asked for from the console, and how each ended. One open at a time per account.
create table public.account_deletions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Who it was, for Changes once the account is gone: their name, or their email when they gave none.
  who text not null,
  reason text not null check (char_length(reason) between 3 and 200),
  warning_email uuid references public.owner_emails (id) on delete set null,
  delete_after timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  -- Taken by plan-alert to delete (taken again after an hour if it failed).
  claimed_at timestamptz,
  ended_at timestamptz,
  outcome text check (outcome in ('deleted', 'signed_in', 'salon', 'kept', 'gone'))
);
create unique index account_deletions_open on public.account_deletions (user_id) where ended_at is null;
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;

-- When the account goes: 7 days after the warning was sent, and never before the date asked for.
create function public.deletion_due_at(d public.account_deletions) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(d.delete_after, o.claimed_at + interval '7 days') from owner_emails o where o.id = d.warning_email
$$;
revoke execute on function public.deletion_due_at(public.account_deletions) from public, anon, authenticated;

-- 4. Console → Accounts → No salon.
create function public.admin_no_salon_accounts()
returns table (user_id uuid, email text, name text, created_at timestamptz, last_sign_in_at timestamptz, language text,
               reminded_at timestamptz, reminders integer, delete_on timestamptz, delete_reason text, platform_owner boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, public.account_name(u.id), u.created_at, u.last_sign_in_at, public.account_language(u.id),
           r.at, coalesce(r.n, 0)::int,
           case when d.id is not null then coalesce(public.deletion_due_at(d), d.delete_after) end, d.reason,
           exists (select 1 from platform_admins p where p.user_id = u.id)
    from auth.users u
    left join account_deletions d on d.user_id = u.id and d.ended_at is null
    left join lateral (select max(o.created_at) as at, count(*) as n from owner_emails o
                       where o.user_id = u.id and o.kind = 'setup_reminder') r on true
    where u.deleted_at is null and u.email is not null and u.email not like '%.staff.internal'
      and not exists (select 1 from members m where m.user_id = u.id)
    order by u.created_at desc;
end;
$$;
revoke execute on function public.admin_no_salon_accounts() from public, anon;
grant execute on function public.admin_no_salon_accounts() to authenticated;

-- The account a console action is about: there, not deleted, with an email, and no salon (not even a staff login).
create function public.no_salon_account(p_user uuid) returns auth.users
language plpgsql stable security definer set search_path = public as $$
declare
  u auth.users;
begin
  select * into u from auth.users where id = p_user;
  if u.id is null or u.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if u.email is null or u.email like '%.staff.internal' or exists (select 1 from members m where m.user_id = u.id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  return u;
end;
$$;
revoke execute on function public.no_salon_account(uuid) from public, anon, authenticated;

-- 5. "Send setup reminder".
create function public.admin_setup_reminder(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  u auth.users;
  v_language text;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('account:' || p_user::text));
  u := public.no_salon_account(p_user);
  if exists (select 1 from owner_emails where user_id = u.id and kind = 'setup_reminder' and created_at > now() - interval '24 hours') then
    raise exception 'already_sent' using errcode = '22023';
  end if;
  v_language := public.account_language(u.id);
  insert into owner_emails (business_id, user_id, kind, data, language, created_by)
  values (null, u.id, 'setup_reminder', jsonb_build_object('joined', (u.created_at at time zone 'UTC')::date), v_language, auth.uid());
  perform public.platform_audit_write('account:setup_reminder', null, coalesce(public.account_name(u.id), u.email::text), null,
    jsonb_build_object('language', v_language));
  perform public.dispatch_plan_alerts();
end;
$$;
revoke execute on function public.admin_setup_reminder(uuid) from public, anon;
grant execute on function public.admin_setup_reminder(uuid) to authenticated;

-- 6. "Delete account": the warning now, the deleting 7 days after it was sent.
create function public.admin_delete_account(p_user uuid, p_reason text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  u auth.users;
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 200);
  v_after timestamptz := now() + interval '7 days';
  v_email uuid;
  v_who text;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('account:' || p_user::text));
  u := public.no_salon_account(p_user);
  if exists (select 1 from platform_admins where user_id = u.id)
     or exists (select 1 from account_deletions where user_id = u.id and ended_at is null) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if u.created_at > now() - interval '30 days' then
    raise exception 'too_new' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  v_who := coalesce(public.account_name(u.id), u.email::text);
  insert into owner_emails (business_id, user_id, kind, data, language, created_by)
  values (null, u.id, 'account_delete_warning', jsonb_build_object('joined', (u.created_at at time zone 'UTC')::date),
          public.account_language(u.id), auth.uid())
  returning id into v_email;
  insert into account_deletions (user_id, who, reason, warning_email, delete_after, created_by)
  values (u.id, v_who, v_reason, v_email, v_after, auth.uid());
  perform public.platform_audit_write('account:delete', null, v_who, null,
    jsonb_build_object('reason', v_reason, 'after', (v_after at time zone 'UTC')::date));
  perform public.dispatch_plan_alerts();
  return v_after;
end;
$$;
revoke execute on function public.admin_delete_account(uuid, text) from public, anon;
grant execute on function public.admin_delete_account(uuid, text) to authenticated;

-- "Keep account": the deleting is called off from the console.
create function public.admin_keep_account(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  d account_deletions;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update account_deletions set ended_at = clock_timestamp(), outcome = 'kept'
  where user_id = p_user and ended_at is null
  returning * into d;
  if d.id is null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform public.platform_audit_write('account:keep', null, d.who, jsonb_build_object('reason', d.reason), null);
end;
$$;
revoke execute on function public.admin_keep_account(uuid) from public, anon;
grant execute on function public.admin_keep_account(uuid) to authenticated;

-- 7. For plan-alert (service role). Deletions they stopped by coming back are ended first; then the ones due.
create function public.claim_account_deletions() returns table (user_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  d record;
begin
  for d in
    select x.id, x.who, x.reason,
           case when u.deleted_at is not null then 'gone'
                when exists (select 1 from members m where m.user_id = x.user_id) then 'salon'
                else 'signed_in' end as outcome
    from account_deletions x join auth.users u on u.id = x.user_id
    where x.ended_at is null
      and (u.deleted_at is not null
           or exists (select 1 from members m where m.user_id = x.user_id)
           or u.last_sign_in_at > x.created_at
           or exists (select 1 from auth.sessions s where s.user_id = x.user_id and s.updated_at > x.created_at))
    for update of x
  loop
    update account_deletions set ended_at = clock_timestamp(), outcome = d.outcome where id = d.id;
    insert into platform_audit (actor, action, business_id, subject, before, after)
    values (null, 'account:kept', null, d.who, jsonb_build_object('reason', d.reason), jsonb_build_object('because', d.outcome));
  end loop;
  return query
    with due as (
      update account_deletions x set claimed_at = clock_timestamp()
      where x.ended_at is null and now() >= public.deletion_due_at(x)
        and (x.claimed_at is null or x.claimed_at < now() - interval '1 hour')
      returning x.user_id
    )
    select due.user_id from due;
end;
$$;
revoke execute on function public.claim_account_deletions() from public, anon, authenticated;
grant execute on function public.claim_account_deletions() to service_role;

-- After plan-alert deleted the sign-in (as delete-account does).
create function public.finish_account_deletion(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  d account_deletions;
begin
  update account_deletions set ended_at = clock_timestamp(), outcome = 'deleted'
  where user_id = p_user and ended_at is null
  returning * into d;
  if d.id is not null then
    insert into platform_audit (actor, action, business_id, subject, before, after)
    values (null, 'account:deleted', null, d.who, jsonb_build_object('reason', d.reason, 'asked_by', d.created_by), null);
  end if;
end;
$$;
revoke execute on function public.finish_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.finish_account_deletion(uuid) to service_role;

-- 8. The emails as plan-alert takes them: a person with no salon too, and the warning's date as it will be.
create or replace function public.claim_owner_emails()
returns table (id uuid, kind text, data jsonb, language text, salon text, owner_name text, email text)
language plpgsql security definer set search_path = public as $$
begin
  return query
    with claimed as (
      update owner_emails o set claimed_at = clock_timestamp()
      where o.claimed_at is null and o.created_at > now() - interval '7 days'
      returning o.*
    )
    select c.id, c.kind,
           c.data || case when c.kind = 'account_delete_warning' then jsonb_build_object('delete_on',
             (greatest((select d.delete_after from account_deletions d where d.warning_email = c.id),
                       c.claimed_at + interval '7 days') at time zone 'UTC')::date) else '{}'::jsonb end,
           c.language, b.name,
           coalesce((select mm.display_name from members mm where mm.user_id = c.user_id and mm.business_id = c.business_id
                     order by mm.created_at limit 1), public.account_name(c.user_id)),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end
    from claimed c
    left join businesses b on b.id = c.business_id
    join auth.users u on u.id = c.user_id;
end;
$$;

-- plan-alert is called when there is something to send, or an account to delete.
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
         and not exists (select 1 from owner_emails where claimed_at is null and created_at > now() - interval '7 days')
         and not exists (select 1 from account_deletions x where x.ended_at is null and now() >= public.deletion_due_at(x)
                         and (x.claimed_at is null or x.claimed_at < now() - interval '1 hour'))) then
    return null;
  end if;
  return net.http_post(url := v_url || '/functions/v1/plan-alert', body := '{}'::jsonb,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key));
end;
$$;
