-- Way back for files 255 and 256. ONLY after the owner's yes, and AFTER the app and plan-alert went back.
begin;
set local lock_timeout='1s';
-- Emails before a plan ends that still wait: put aside, unsent.
update public.owner_emails set claimed_at = clock_timestamp(), stopped = 'switched_off' where claimed_at is null and (kind in ('free_ending','plan_ending') or tries > 0);
select cron.unschedule('plan-end-emails');
drop trigger consents_pages on public.consents;
drop function public.consent_pages(), public.legal_dates(), public.admin_change_legal_page(text, date, boolean, text), public.admin_owner_emails(), public.owner_email_result(uuid, text, text), public.queue_plan_end_emails(timestamptz), public.claim_owner_emails(boolean), public.plan_end_emails_due(timestamptz, boolean), public.owner_email_day(uuid, timestamptz), public.owner_email_wait(int);
CREATE OR REPLACE FUNCTION public.admin_salon_consents(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.consents_of(m.user_id) || jsonb_build_object(
             'name', m.display_name,
             'history', coalesce((select jsonb_agg(jsonb_build_object('kind', h.kind, 'granted', h.granted, 'version', h.version,
                                                                      'source', h.source, 'created_at', h.created_at)
                                                   order by h.created_at desc)
                                  from (select * from consents c where c.user_id = m.user_id order by c.created_at desc limit 20) h), '[]'::jsonb))
           order by m.created_at)
    from members m join auth.users u on u.id = m.user_id and u.deleted_at is null
    where m.business_id = p_business and m.role = 'owner'), '[]'::jsonb);
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_set_terms_version(p_version date, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before date;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select terms_version into v_before from platform_settings where id for update;
  if p_version is null or p_version <= v_before or p_version > (now() at time zone 'Asia/Dubai')::date then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update platform_settings set terms_version = p_version where id;
  perform public.platform_audit_write('settings:terms', null, null, jsonb_build_object('terms_version', v_before),
    jsonb_build_object('terms_version', p_version, 'reason', v_reason));
  return public.terms_settings();
end;
$function$;
CREATE OR REPLACE FUNCTION public.claim_account_deletions()
 RETURNS TABLE(user_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.claim_owner_emails()
 RETURNS TABLE(id uuid, kind text, data jsonb, language text, salon text, owner_name text, email text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
                       c.claimed_at + interval '30 days') at time zone 'UTC')::date) else '{}'::jsonb end,
           c.language, b.name,
           coalesce((select mm.display_name from members mm where mm.user_id = c.user_id and mm.business_id = c.business_id
                     order by mm.created_at limit 1), public.account_name(c.user_id)),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end
    from claimed c
    left join businesses b on b.id = c.business_id
    join auth.users u on u.id = c.user_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.terms_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with people as (
    select u.id from auth.users u
    where u.deleted_at is null and coalesce(u.email, '') not like '%.staff.internal' and coalesce(u.email, '') not like 'erased-%'
  )
  select jsonb_build_object(
    'terms_version', public.terms_version(),
    'accounts', (select count(*)::int from people),
    'accepted', (select count(*)::int from people p
                 where (select c.version from consents c where c.user_id = p.id and c.kind = 'terms' and c.granted
                        order by c.created_at desc limit 1) = public.terms_version()));
$function$;
revoke execute on function public.admin_set_terms_version(date, text) from public, anon;
grant execute on function public.admin_set_terms_version(date, text) to authenticated;
revoke execute on function public.claim_owner_emails() from public, anon, authenticated;
grant execute on function public.claim_owner_emails() to service_role;
commit;
