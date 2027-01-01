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
