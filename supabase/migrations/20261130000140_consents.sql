-- Platform console, still-open brief of 29 Nov 2026, Part 3.4: terms and consent records.
--
-- Every acceptance of Saloqo's terms (with the date of the wording accepted) and every yes or no to WhatsApp messages
-- and marketing emails from Saloqo is a row of its own that is never changed or deleted (only with the account, if it
-- is ever deleted for good). Signing up accepts the terms of the day ("By creating an account you agree…"). When the
-- terms change, a platform owner sets the new date in Console → Settings → Data, and each owner is asked to accept at
-- their next sign-in, with the two optional ticks off unless they already said yes. Staff logins accept nothing: their
-- salon's owner did. Owners change their two choices in Profile; the console shows a salon's owners' records.

alter table public.platform_settings add column terms_version date not null default '2026-11-29';

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'whatsapp', 'marketing')),
  granted boolean not null,
  -- Terms only: the date of the wording accepted.
  version date,
  source text not null check (source in ('sign_up', 'sign_in', 'profile', 'setup')),
  created_at timestamptz not null default clock_timestamp(),
  check ((kind = 'terms') = (version is not null))
);
create index consents_user_idx on public.consents (user_id, kind, created_at desc);
alter table public.consents enable row level security;
create policy "people read their own consents" on public.consents for select to authenticated using (user_id = auth.uid());
create policy "platform admins read consents" on public.consents for select to authenticated using (public.is_platform_admin());
revoke all on public.consents from anon;
revoke insert, update, delete, truncate on public.consents from authenticated;

-- Never changed; deleted only with the account itself (the delete then comes from the account's row).
create function public.consents_append_only() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'append_only' using errcode = '42501';
end;
$$;
create trigger consents_append_only before update or delete on public.consents
  for each row execute function public.consents_append_only();
revoke execute on function public.consents_append_only() from public, anon, authenticated;

-- The current terms, for the Terms and Privacy pages (anyone) and the app.
create function public.terms_version() returns date
language sql stable security definer set search_path = public as $$
  select terms_version from platform_settings where id;
$$;
grant execute on function public.terms_version() to anon, authenticated;

-- 1. Signing up accepts the terms of the day; a staff login accepts nothing.
create function public.on_user_terms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.email, '') not like '%.staff.internal' then
    insert into consents (user_id, kind, granted, version, source)
    values (new.id, 'terms', true, public.terms_version(), 'sign_up');
  end if;
  return new;
exception when others then
  -- A sign-up must not fail for this: they are asked at their first sign-in instead.
  return new;
end;
$$;
create trigger auth_users_terms after insert on auth.users for each row execute function public.on_user_terms();
revoke execute on function public.on_user_terms() from public, anon, authenticated;

-- Every yes or no to WhatsApp, wherever it is given (sign-up, setup, Profile, the terms sheet), is recorded.
create function public.owner_contact_consent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and not new.whatsapp_ok) or (tg_op = 'UPDATE' and new.whatsapp_ok is not distinct from old.whatsapp_ok) then
    return new;
  end if;
  insert into consents (user_id, kind, granted, source)
  values (new.user_id, 'whatsapp', new.whatsapp_ok, coalesce(nullif(current_setting('saloqo.consent_source', true), ''), new.source));
  return new;
end;
$$;
create trigger owner_contacts_consent after insert or update of whatsapp_ok on public.owner_contacts
  for each row execute function public.owner_contact_consent();
revoke execute on function public.owner_contact_consent() from public, anon, authenticated;

-- 2. Someone's own records: the terms accepted, whether new terms wait, and the two choices.
create function public.consents_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (
    select c.version, c.created_at from consents c
    where c.user_id = p_user and c.kind = 'terms' and c.granted order by c.created_at desc limit 1
  ), m as (
    select c.granted, c.created_at from consents c
    where c.user_id = p_user and c.kind = 'marketing' order by c.created_at desc limit 1
  )
  select jsonb_build_object(
    'terms_version', public.terms_version(),
    'accepted_version', (select version from t),
    'accepted_at', (select created_at from t),
    'needs_terms', coalesce(u.email, '') not like '%.staff.internal'
                   and (select version from t) is distinct from public.terms_version(),
    'whatsapp_phone', oc.phone,
    'whatsapp_ok', coalesce(oc.whatsapp_ok, false),
    'whatsapp_at', oc.whatsapp_ok_at,
    'marketing_ok', coalesce((select granted from m), false),
    'marketing_at', (select created_at from m where granted))
  from auth.users u left join owner_contacts oc on oc.user_id = u.id
  where u.id = p_user;
$$;
revoke execute on function public.consents_of(uuid) from public, anon, authenticated;

create function public.my_consents() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  return public.consents_of(auth.uid());
end;
$$;
revoke execute on function public.my_consents() from public, anon;
grant execute on function public.my_consents() to authenticated;

-- WhatsApp (only with a number Saloqo can message: given at sign-up or in setup) or marketing emails, yes or no.
create function public.set_my_consent(p_kind text, p_granted boolean, p_source text default 'profile') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_now boolean;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_kind not in ('whatsapp', 'marketing') or p_granted is null or coalesce(p_source, '') not in ('profile', 'sign_in') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_kind = 'whatsapp' then
    if not exists (select 1 from owner_contacts where user_id = auth.uid()) then
      raise exception 'phone_required' using errcode = '22023';
    end if;
    perform set_config('saloqo.consent_source', p_source, true);
    update owner_contacts set whatsapp_ok = p_granted,
                              whatsapp_ok_at = case when p_granted then coalesce(whatsapp_ok_at, now()) end,
                              updated_at = now()
    where user_id = auth.uid() and whatsapp_ok is distinct from p_granted;
    perform set_config('saloqo.consent_source', '', true);
  else
    v_now := coalesce((select granted from consents where user_id = auth.uid() and kind = 'marketing' order by created_at desc limit 1), false);
    if v_now is distinct from p_granted then
      insert into consents (user_id, kind, granted, source) values (auth.uid(), 'marketing', p_granted, p_source);
    end if;
  end if;
  return public.consents_of(auth.uid());
end;
$$;
revoke execute on function public.set_my_consent(text, boolean, text) from public, anon;
grant execute on function public.set_my_consent(text, boolean, text) to authenticated;

-- The terms accepted at sign-in: the date the app showed must be the current one. The ticks: null leaves them as
-- they are.
create function public.accept_terms(p_version date, p_whatsapp boolean default null, p_marketing boolean default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_version is distinct from public.terms_version() then
    raise exception 'terms_changed' using errcode = '22023';
  end if;
  if (select email from auth.users where id = auth.uid()) like '%.staff.internal' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into consents (user_id, kind, granted, version, source) values (auth.uid(), 'terms', true, p_version, 'sign_in');
  if p_whatsapp is not null and exists (select 1 from owner_contacts where user_id = auth.uid()) then
    perform public.set_my_consent('whatsapp', p_whatsapp, 'sign_in');
  end if;
  if p_marketing is not null then
    perform public.set_my_consent('marketing', p_marketing, 'sign_in');
  end if;
  return public.consents_of(auth.uid());
end;
$$;
revoke execute on function public.accept_terms(date, boolean, boolean) from public, anon;
grant execute on function public.accept_terms(date, boolean, boolean) to authenticated;

-- 3. The console: a salon's owners and their records; the terms date, set when the wording changes.
create function public.admin_salon_consents(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
$$;
revoke execute on function public.admin_salon_consents(uuid) from public, anon;
grant execute on function public.admin_salon_consents(uuid) to authenticated;

-- Owners (people who signed up, not staff logins, not deleted) and how many accepted the current terms.
create function public.terms_settings() returns jsonb
language sql stable security definer set search_path = public as $$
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
$$;
revoke execute on function public.terms_settings() from public, anon, authenticated;

create function public.admin_terms() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return public.terms_settings();
end;
$$;
revoke execute on function public.admin_terms() from public, anon;
grant execute on function public.admin_terms() to authenticated;

-- A new date: the day the new wording took effect, after the current one and not in the future. Everyone accepts again.
create function public.admin_set_terms_version(p_version date, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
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
$$;
revoke execute on function public.admin_set_terms_version(date, text) from public, anon;
grant execute on function public.admin_set_terms_version(date, text) to authenticated;
