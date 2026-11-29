-- Platform console, still-open brief of 29 Nov 2026, Part 1: the company behind Saloqo. Its details are typed into
-- Console → Settings → Company by a platform owner (never written into the code or the seed data), and shown where
-- the brief says: the website footer, the terms and the privacy policy, the app's emails, More and Help & support,
-- later the invoices. Each line stays hidden while its field is empty. Nothing existing is changed or removed.
--   1.1 The fields, saved by platform owners only; each save goes to Changes (only what changed, old → new, why).
--   1.3 From 30 days before the licence expires: the Overview says so, and platform owners get one email.

-- 1. The fields. Empty until a platform owner types them; the licence date stays private (not on the website).
alter table public.platform_settings
  add column company_name text not null default '' check (char_length(company_name) <= 120),
  add column company_name_ar text not null default '' check (char_length(company_name_ar) <= 120),
  add column company_type text not null default '' check (char_length(company_type) <= 120),
  add column company_authority text not null default '' check (char_length(company_authority) <= 120),
  add column licence_number text not null default '' check (char_length(licence_number) <= 40),
  add column licence_expires_on date,
  add column company_address text not null default '' check (char_length(company_address) <= 300),
  add column company_address_ar text not null default '' check (char_length(company_address_ar) <= 300),
  add column company_trn text not null default '' check (company_trn = '' or company_trn ~ '^[0-9]{15}$'),
  add column support_email text not null default ''
    check (support_email = '' or (char_length(support_email) <= 200 and support_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  add column support_phone text not null default '' check (support_phone = '' or support_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column support_hours text not null default '' check (char_length(support_hours) <= 120),
  -- The licence date the reminder email was sent for: a new date gets its own reminder.
  add column licence_reminded_for date;

-- 2. All of it, for Console → Settings → Company and the Overview's licence card.
create function public.company_details() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'company_name', ps.company_name, 'company_name_ar', ps.company_name_ar, 'company_type', ps.company_type,
    'company_authority', ps.company_authority, 'licence_number', ps.licence_number,
    'licence_expires_on', ps.licence_expires_on, 'company_address', ps.company_address,
    'company_address_ar', ps.company_address_ar, 'company_trn', ps.company_trn, 'support_email', ps.support_email,
    'support_phone', ps.support_phone, 'support_hours', ps.support_hours)
  from platform_settings ps
$$;

create function public.admin_company() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return public.company_details();
end;
$$;

-- 3. Saving (platform owners). Every field is sent; text is trimmed, an empty box empties the field. The phone as
--    typed ("+971 4 123 4567", "00971…") is kept as +97141234567; the TRN without spaces. Changes gets only what
--    changed, before and after, with the reason when one is given.
create function public.admin_set_company(p jsonb, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k text;
  v_text constant text[] := array['company_name', 'company_name_ar', 'company_type', 'company_authority',
    'licence_number', 'company_address', 'company_address_ar', 'support_hours'];
  v_phone text := regexp_replace(btrim(coalesce(p->>'support_phone', '')), '[[:space:]().-]', '', 'g');
  v_trn text := regexp_replace(coalesce(p->>'company_trn', ''), '[[:space:]-]', '', 'g');
  v_email text := lower(btrim(coalesce(p->>'support_email', '')));
  v_date date;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_changed_before jsonb := '{}';
  v_changed_after jsonb := '{}';
  v_max int;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if v_phone like '00%' then
    v_phone := '+' || substr(v_phone, 3);
  end if;
  if v_phone <> '' and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if v_email <> '' and (char_length(v_email) > 200 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if v_trn <> '' and v_trn !~ '^[0-9]{15}$' then
    raise exception 'invalid_trn' using errcode = '22023';
  end if;
  begin
    v_date := nullif(btrim(coalesce(p->>'licence_expires_on', '')), '')::date;
  exception when others then
    raise exception 'invalid_setting' using errcode = '22023';
  end;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  foreach k in array v_text loop
    v_max := case when k like 'company_address%' then 300 when k = 'licence_number' then 40 else 120 end;
    if char_length(btrim(coalesce(p->>k, ''))) > v_max then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
  end loop;

  v_before := public.company_details();
  update platform_settings set
    company_name = btrim(coalesce(p->>'company_name', '')),
    company_name_ar = btrim(coalesce(p->>'company_name_ar', '')),
    company_type = btrim(coalesce(p->>'company_type', '')),
    company_authority = btrim(coalesce(p->>'company_authority', '')),
    licence_number = btrim(coalesce(p->>'licence_number', '')),
    licence_expires_on = v_date,
    company_address = btrim(coalesce(p->>'company_address', '')),
    company_address_ar = btrim(coalesce(p->>'company_address_ar', '')),
    company_trn = v_trn,
    support_email = v_email,
    support_phone = v_phone,
    support_hours = btrim(coalesce(p->>'support_hours', ''))
  where id;
  v_after := public.company_details();

  for k in select jsonb_object_keys(v_after) loop
    if v_after->k is distinct from v_before->k then
      v_changed_before := v_changed_before || jsonb_build_object(k, v_before->k);
      v_changed_after := v_changed_after || jsonb_build_object(k, v_after->k);
    end if;
  end loop;
  if v_changed_after <> '{}' then
    perform public.platform_audit_write('settings:company', null, null, v_changed_before,
      v_changed_after || jsonb_strip_nulls(jsonb_build_object('reason', v_reason)));
  end if;
  return v_after;
end;
$$;

-- 4. What anyone may read (the website, the terms, signed-out visitors): what a company prints on its website. Not
--    the licence date, the TRN or the reminder.
create function public.site_company() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'company_name', ps.company_name, 'company_name_ar', ps.company_name_ar, 'company_type', ps.company_type,
    'company_authority', ps.company_authority, 'licence_number', ps.licence_number,
    'company_address', ps.company_address, 'company_address_ar', ps.company_address_ar,
    'support_email', ps.support_email, 'support_phone', ps.support_phone, 'support_hours', ps.support_hours)
  from platform_settings ps
$$;

-- 5. 1.3 The licence reminder for plan-alert (service key): once per licence date, from 30 days before it (Dubai's
--    date), to every platform owner. Nothing when no date is set. Unclaimed again when the email could not be sent.
create function public.claim_licence_reminder()
returns table (expires_on date, days_left int, company_name text, licence_number text, admin_emails text[])
language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Asia/Dubai')::date;
begin
  return query
  with due as (
    update platform_settings ps set licence_reminded_for = ps.licence_expires_on
    where ps.id and ps.licence_expires_on is not null
      and ps.licence_expires_on - 30 <= v_today
      and ps.licence_reminded_for is distinct from ps.licence_expires_on
    returning ps.licence_expires_on, ps.company_name, ps.licence_number
  )
  select d.licence_expires_on, (d.licence_expires_on - v_today)::int, d.company_name, d.licence_number,
         (select array_agg(au.email::text order by au.email) from platform_admins pa join auth.users au on au.id = pa.user_id
          where au.email is not null)
  from due d;
end;
$$;

create function public.unclaim_licence_reminder() returns void
language sql security definer set search_path = public as $$
  update platform_settings set licence_reminded_for = null where id;
$$;

revoke execute on function public.company_details(), public.admin_company(), public.admin_set_company(jsonb, text),
  public.site_company(), public.claim_licence_reminder(), public.unclaim_licence_reminder()
  from public, anon, authenticated;
grant execute on function public.admin_company(), public.admin_set_company(jsonb, text) to authenticated;
grant execute on function public.site_company() to anon, authenticated, service_role;
grant execute on function public.claim_licence_reminder(), public.unclaim_licence_reminder() to service_role;
