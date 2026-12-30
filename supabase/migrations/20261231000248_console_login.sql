-- The Console gets its own login (owner's plan, approved 30 Dec 2026).
-- 1. Who may use the Console: the one check every Console function asks. A login marked "second_step" passes only with the
--    code of its authenticator app, in a sign-in of the last 30 days that was not ended.
-- 2. Ten backup codes, kept so that nobody can read them back.
-- 3. The password, the email address and the authenticator app of such a login change only after its code was typed again.
--    The database refuses it, whatever page or tool asks. Each change is written down and emailed to the login's own inbox.
--    Codes are counted: five wrong ones in an hour, then an hour of waiting, and an email. Supabase itself does not count.
-- 4. The way back, for the owner in Supabase: select public.console_login_reset('the email');
-- No login is marked by this file: one that is added in the Console (Accounts) is. Only a login without a salon can be added
-- there. The owner's salon login opens the Console as before until it is taken off; then only Supabase can put it back:
--    insert into platform_admins (user_id) select id from auth.users where email = 'the salon email';
-- No salon's data is touched.

create or replace function pg_temp.patch(p_fn text, variadic p_edits text[]) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int;
begin
  for i in 1 .. array_length(p_edits, 1) by 2 loop
    v_times := (length(v_def) - length(replace(v_def, p_edits[i], ''))) / length(p_edits[i]);
    if v_times <> 1 then
      raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_edits[i], 80);
    end if;
    v_def := replace(v_def, p_edits[i], p_edits[i + 1]);
  end loop;
  execute v_def;
end;
$patch$;

-- ── 1. Who may use the Console ───────────────────────────────────────────────────────────
alter table public.platform_admins add column second_step boolean not null default false,
  add column connected_at timestamptz;
comment on column public.platform_admins.second_step is
  'A login only for the Console: no salon, and the code of an authenticator app at each sign-in.';
comment on column public.platform_admins.connected_at is
  'When its first authenticator app was connected. Until then the login opens nothing and may connect one with its password.';

-- This sign-in: the code was typed, not older than 30 days, not ended, and the authenticator app is still connected.
create function public.console_sign_in_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) x where x ->> 'method' = 'totp')
     and exists (select 1 from auth.sessions s
                 where s.id::text = auth.jwt() ->> 'session_id' and s.user_id = auth.uid() and s.created_at > now() - interval '30 days')
     and exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid() and (not second_step or public.console_sign_in_ok()))
$$;

-- Two small functions asked the list itself: they ask the check now.
create or replace function public.admin_console_news() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from console_alerts a join platform_admins pa on pa.user_id = auth.uid()
  where public.is_platform_admin() and a.created_at > pa.alerts_seen_at and a.kind <> 'pilot'
$$;

create or replace function public.admin_console_seen() returns void
language sql security definer set search_path = public as $$
  update platform_admins set alerts_seen_at = clock_timestamp() where user_id = auth.uid() and public.is_platform_admin()
$$;

-- A login that is added in the Console needs the code from its first minute, and has no salon: a salon login is refused.
select pg_temp.patch('public.admin_set_platform_owner(text,boolean)',
  $o$insert into platform_admins (user_id) values (v_user) on conflict do nothing;$o$,
  $n$if exists (select 1 from members where user_id = v_user) then
      raise exception 'login_has_salon' using errcode = '22023';
    end if;
    insert into platform_admins (user_id, second_step) values (v_user, true) on conflict do nothing;$n$);

-- "Delete My Account" asks only for a sign-in, so it is not for these logins: one is removed in the Console, by another one.
select pg_temp.patch('public.delete_account_data(uuid)',
  $o$  v_closed boolean := false;
begin
$o$, $n$  v_closed boolean := false;
begin
  if exists (select 1 from platform_admins where user_id = p_user and second_step) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
$n$);

-- A Console login has no salon, and a salon login is never marked.
create function public.keep_console_login_apart() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'members' then
    if new.user_id is not null and exists (select 1 from platform_admins where user_id = new.user_id and second_step) then
      raise exception 'console_login' using errcode = '42501';
    end if;
  elsif new.second_step and exists (select 1 from members where user_id = new.user_id) then
    raise exception 'login_has_salon' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger console_login_has_no_salon before insert or update of user_id on public.members
  for each row execute function public.keep_console_login_apart();
create trigger console_login_has_no_salon before insert or update of second_step on public.platform_admins
  for each row execute function public.keep_console_login_apart();

-- ── 2. Backup codes, permits, wrong tries, and what happened ─────────────────────────────
create table public.console_backup_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.platform_admins (user_id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index console_backup_codes_user on public.console_backup_codes (user_id);

-- "This sign-in may change that, until then": given after the code, used up by the change. "code": Supabase may look at the
-- code of this app once.
create table public.console_login_permits (
  user_id uuid not null references public.platform_admins (user_id) on delete cascade,
  what text not null check (what in ('password', 'authenticator', 'code')),
  session_id uuid not null,
  factor_id uuid check ((what = 'code') = (factor_id is not null)),
  until timestamptz not null,
  primary key (user_id, what)
);

create table public.console_login_tries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.platform_admins (user_id) on delete cascade,
  created_at timestamptz not null default now()
);
create index console_login_tries_user on public.console_login_tries (user_id, created_at);

-- What happened to a Console login, and when its inbox was told.
create table public.console_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.platform_admins (user_id) on delete cascade,
  what text not null check (what in ('password_changed', 'authenticator_added', 'authenticator_changed', 'authenticator_removed', 'backup_code_used', 'backup_codes_made', 'codes_wrong')),
  created_at timestamptz not null default now(),
  email_tries int not null default 0,
  claimed_at timestamptz,
  emailed_at timestamptz
);
create index console_login_events_user on public.console_login_events (user_id);
create index console_login_events_waiting on public.console_login_events (created_at) where emailed_at is null;

alter table public.console_backup_codes enable row level security;
alter table public.console_login_permits enable row level security;
alter table public.console_login_tries enable row level security;
alter table public.console_login_events enable row level security;
revoke all on public.console_backup_codes, public.console_login_permits, public.console_login_tries, public.console_login_events from anon, authenticated;

-- ── 3. The guard on the login itself ─────────────────────────────────────────────────────
-- Before the first app is connected there is no code to ask for: the login opens nothing yet.
create function public.use_console_permit(p_user uuid, p_what text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from platform_admins where user_id = p_user and second_step and connected_at is not null) then
    return;
  end if;
  delete from console_login_permits where user_id = p_user and what = p_what and until > now();
  if not found then
    raise exception 'code_needed' using errcode = '42501';
  end if;
end;
$$;

-- Written down, and the email goes at once. A fault in the email never stops the change; it is tried again every 10 minutes.
create function public.note_console_login(p_user uuid, p_what text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into console_login_events (user_id, what) select user_id, p_what from platform_admins where user_id = p_user and second_step;
  if found then
    begin
      perform public.dispatch_plan_alerts();
    exception when others then
      raise warning 'console login email: %', sqlerrm;
    end;
  end if;
end;
$$;

create function public.guard_console_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email and exists (select 1 from platform_admins where user_id = new.id and second_step) then
    raise exception 'console_email_fixed' using errcode = '42501';
  end if;
  if new.encrypted_password is distinct from old.encrypted_password then
    perform public.use_console_permit(new.id, 'password');
    perform public.note_console_login(new.id, 'password_changed');
  end if;
  return new;
end;
$$;
create trigger auth_users_console_login before update of encrypted_password, email on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email)
  execute function public.guard_console_user();

-- An app that was only started (not verified) is nothing yet. When a new app is verified, the old one goes in the same moment,
-- so there is never a time without one.
create function public.guard_console_factor() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int;
begin
  if tg_op = 'DELETE' then
    if old.status = 'verified' and pg_trigger_depth() = 1
       and exists (select 1 from platform_admins where user_id = old.user_id and second_step and connected_at is not null) then
      perform public.use_console_permit(old.user_id, 'authenticator');
      perform public.note_console_login(old.user_id, 'authenticator_removed');
    end if;
    return old;
  end if;
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status is distinct from new.status or old.secret is distinct from new.secret)
     and exists (select 1 from platform_admins where user_id = new.user_id and second_step) then
    perform public.use_console_permit(new.user_id, 'authenticator');
    update platform_admins set connected_at = coalesce(connected_at, now()) where user_id = new.user_id;
    delete from auth.mfa_factors where user_id = new.user_id and id <> new.id and status = 'verified';
    get diagnostics v_old = row_count;
    perform public.note_console_login(new.user_id, case when v_old > 0 then 'authenticator_changed' else 'authenticator_added' end);
  end if;
  return new;
end;
$$;
create trigger auth_factors_console_login before insert or update or delete on auth.mfa_factors
  for each row execute function public.guard_console_factor();

-- Wrong codes. Supabase looks at a code only through a "challenge", and never counts wrong ones for a login. So a Console
-- login gets a challenge only after console_check_code found the code right, and that function counts.
create function public.guard_console_challenge() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := (select f.user_id from auth.mfa_factors f where f.id = new.factor_id);
begin
  if exists (select 1 from platform_admins where user_id = v_user and second_step) then
    delete from console_login_permits where user_id = v_user and what = 'code' and factor_id = new.factor_id and until > now();
    if not found then
      raise exception 'code_needed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger auth_challenges_console_login before insert on auth.mfa_challenges
  for each row execute function public.guard_console_challenge();

create function public.too_many_wrong_codes(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 5 from console_login_tries where user_id = p_user and created_at > now() - interval '1 hour'
$$;

create function public.note_wrong_code(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from console_login_tries where created_at < now() - interval '1 day';
  insert into console_login_tries (user_id) values (p_user);
  if public.too_many_wrong_codes(p_user) then
    perform public.note_console_login(p_user, 'codes_wrong');
  end if;
end;
$$;

-- The six numbers an authenticator app shows (RFC 6238: SHA-1, 30 seconds), also those just before and just after, as
-- Supabase does. Null when the app's key cannot be read.
create function public.app_code_right(p_secret text, p_code text, p_at timestamptz default clock_timestamp()) returns boolean
language plpgsql immutable set search_path = public, extensions as $$
declare
  v_bits text := '';
  v_key bytea := ''::bytea;
  v_mac bytea;
  v_from int;
  v_step bigint := floor(extract(epoch from p_at) / 30);
begin
  if coalesce(p_secret, '') !~ '^[A-Z2-7]{16,}=*$' then
    return null;
  end if;
  for i in 1 .. length(rtrim(p_secret, '=')) loop
    v_bits := v_bits || (strpos('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', substr(p_secret, i, 1)) - 1)::bit(5)::text;
  end loop;
  for i in 0 .. length(v_bits) / 8 - 1 loop
    v_key := v_key || set_byte('\x00'::bytea, 0, substr(v_bits, i * 8 + 1, 8)::bit(8)::int);
  end loop;
  for n in v_step - 1 .. v_step + 1 loop
    v_mac := hmac(int8send(n), v_key, 'sha1');
    v_from := get_byte(v_mac, 19) & 15;
    if lpad((((get_byte(v_mac, v_from) & 127) * 16777216 + get_byte(v_mac, v_from + 1) * 65536 + get_byte(v_mac, v_from + 2) * 256
              + get_byte(v_mac, v_from + 3)) % 1000000)::text, 6, '0') = p_code then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- ── 4. What the Console's own pages ask ──────────────────────────────────────────────────
-- For the login itself, before the code: which page comes next. A salon login only hears "no".
create function public.console_door() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'console', true,
      'salon', exists (select 1 from members m where m.user_id = pa.user_id),
      'must', pa.second_step,
      'factor', exists (select 1 from auth.mfa_factors f where f.user_id = pa.user_id and f.status = 'verified'),
      'may_connect', pa.connected_at is null or exists (select 1 from console_login_permits p where p.user_id = pa.user_id and p.what = 'authenticator'
                       and p.until > now() and p.session_id::text = auth.jwt() ->> 'session_id'),
      'ended', not exists (select 1 from auth.sessions s where s.id::text = auth.jwt() ->> 'session_id' and s.user_id = pa.user_id
                       and s.created_at > now() - interval '30 days'),
      'codes_left', (select count(*) from console_backup_codes c where c.user_id = pa.user_id and c.used_at is null))
    from platform_admins pa where pa.user_id = auth.uid()), '{"console": false}')
$$;

-- Asked before Supabase is: is this the code of the app? Right: Supabase may look at it too, once, within half a minute.
-- Wrong: it is counted. The app that is just being connected (p_factor) keeps no secret from who connects it, so its
-- codes are not counted. It answers in words, so a wrong try is kept.
create function public.console_check_code(p_code text, p_factor uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  f auth.mfa_factors;
  v_right boolean;
begin
  -- One at a time for each login.
  perform 1 from platform_admins where user_id = auth.uid() and second_step for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if public.too_many_wrong_codes(auth.uid()) then
    return 'too_many';
  end if;
  select * into f from auth.mfa_factors x
  where x.user_id = auth.uid() and x.factor_type = 'totp' and case when p_factor is null then x.status = 'verified' else x.id = p_factor end
  order by x.created_at desc limit 1;
  if f.id is null then
    return 'no_app';
  end if;
  v_right := public.app_code_right(f.secret, coalesce(p_code, ''));
  if v_right is null then
    return 'cannot_read';
  end if;
  if not v_right then
    if f.status = 'verified' then
      perform public.note_wrong_code(auth.uid());
    end if;
    return 'wrong';
  end if;
  insert into console_login_permits (user_id, what, session_id, factor_id, until)
  values (auth.uid(), 'code', (auth.jwt() ->> 'session_id')::uuid, f.id, now() + interval '30 seconds')
  on conflict (user_id, what) do update set session_id = excluded.session_id, factor_id = excluded.factor_id, until = excluded.until;
  return 'ok';
end;
$$;

-- The code was typed in the last five minutes, in this sign-in.
create function public.console_code_fresh() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() and public.console_sign_in_ok()
     and exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) x
                 where x ->> 'method' = 'totp' and to_timestamp((x ->> 'timestamp')::bigint) > now() - interval '5 minutes')
$$;

-- "Change Password" and "Change Authenticator App": this sign-in may, for a moment. Every other device is signed out.
create function public.console_allow(p_what text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_session uuid := (auth.jwt() ->> 'session_id')::uuid;
begin
  if p_what not in ('password', 'authenticator') or not public.console_code_fresh() then
    raise exception 'code_needed' using errcode = '42501';
  end if;
  insert into console_login_permits (user_id, what, session_id, until)
  values (auth.uid(), p_what, v_session, now() + case when p_what = 'password' then interval '1 minute' else interval '15 minutes' end)
  on conflict (user_id, what) do update set session_id = excluded.session_id, until = excluded.until;
  delete from auth.sessions where user_id = auth.uid() and id <> v_session;
end;
$$;

-- Ten new codes, shown once. The old ones stop working.
create function public.console_new_codes() returns text[]
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  v_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codes text[] := '{}';
  v_code text;
  v_bytes bytea;
begin
  if not public.console_code_fresh() then
    raise exception 'code_needed' using errcode = '42501';
  end if;
  delete from console_backup_codes where user_id = auth.uid();
  for i in 1 .. 10 loop
    v_bytes := gen_random_bytes(10);
    select string_agg(substr(v_letters, 1 + get_byte(v_bytes, n) % 32, 1), '' order by n) into v_code from generate_series(0, 9) n;
    insert into console_backup_codes (user_id, code_hash) values (auth.uid(), crypt(v_code, gen_salt('bf', 8)));
    v_codes := v_codes || (left(v_code, 5) || '-' || right(v_code, 5));
  end loop;
  perform public.note_console_login(auth.uid(), 'backup_codes_made');
  return v_codes;
end;
$$;

-- A backup code, right after the password (the sign-in is not older than 15 minutes): the lost app may go and a new one
-- may be connected in this sign-in. Wrong ones are counted together with those of the app. It answers in words, so a wrong try is kept.
create function public.console_use_backup_code(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_session uuid := (auth.jwt() ->> 'session_id')::uuid;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_id uuid;
begin
  -- One at a time for each login.
  perform 1 from platform_admins where user_id = auth.uid() for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.sessions where id = v_session and user_id = auth.uid() and created_at > now() - interval '15 minutes') then
    return 'sign_in_again';
  end if;
  if public.too_many_wrong_codes(auth.uid()) then
    return 'too_many';
  end if;
  if length(v_code) = 10 then
    select id into v_id from console_backup_codes where user_id = auth.uid() and used_at is null and code_hash = crypt(v_code, code_hash);
  end if;
  if v_id is null then
    perform public.note_wrong_code(auth.uid());
    return 'wrong';
  end if;
  update console_backup_codes set used_at = now() where id = v_id;
  perform public.note_console_login(auth.uid(), 'backup_code_used');
  insert into console_login_permits (user_id, what, session_id, until)
  values (auth.uid(), 'authenticator', v_session, now() + interval '15 minutes')
  on conflict (user_id, what) do update set session_id = excluded.session_id, until = excluded.until;
  -- The permit pays for removing the lost app; the same one is given again for connecting the new one.
  delete from auth.mfa_factors where user_id = auth.uid();
  insert into console_login_permits (user_id, what, session_id, until)
  values (auth.uid(), 'authenticator', v_session, now() + interval '15 minutes')
  on conflict (user_id, what) do update set session_id = excluded.session_id, until = excluded.until;
  delete from auth.sessions where user_id = auth.uid() and id <> v_session;
  return 'ok';
end;
$$;

-- ── 5. The emails to the login's own inbox ───────────────────────────────────────────────
-- Taken once; one that could not be sent is tried again after five minutes, at most 20 times.
create function public.claim_console_login_events()
returns table (id uuid, what text, at timestamptz, email text)
language sql security definer set search_path = public as $$
  with taken as (
    update console_login_events e set claimed_at = now(), email_tries = e.email_tries + 1
    where e.id in (select x.id from console_login_events x
                   where x.emailed_at is null and x.email_tries < 20
                     and (x.claimed_at is null or x.claimed_at < now() - interval '5 minutes')
                   order by x.created_at limit 20 for update skip locked)
    returning e.id, e.what, e.created_at, e.user_id)
  select t.id, t.what, t.created_at, u.email::text from taken t join auth.users u on u.id = t.user_id order by t.created_at
$$;
create function public.console_login_emailed(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update console_login_events set emailed_at = now() where id = p_id
$$;
create function public.console_login_mail_waiting() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from console_login_events
                 where emailed_at is null and email_tries < 20 and (claimed_at is null or claimed_at < now() - interval '5 minutes'))
$$;
-- The job of every 10 minutes sends what the page could not.
select pg_temp.patch('public.dispatch_plan_alerts()',
  $o$         and not public.console_email_ready()
$o$, $n$         and not public.console_email_ready()
         and not public.console_login_mail_waiting()
$n$);

-- ── 6. The way back ──────────────────────────────────────────────────────────────────────
-- Only for the owner, in Supabase (SQL Editor): the phone and the backup codes are lost, or the password too. The login keeps
-- its place in the Console, is signed out everywhere, and connects an authenticator app again as on its first day. A new
-- password can be set in Supabase (Authentication → Users) right after it.
create function public.console_login_reset(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := (select u.id from auth.users u join platform_admins pa on pa.user_id = u.id where lower(u.email) = lower(btrim(p_email)));
begin
  if v_user is null then
    return 'No Console login has this email. Nothing was changed.';
  end if;
  update platform_admins set connected_at = null where user_id = v_user;
  delete from auth.mfa_factors where user_id = v_user;
  delete from auth.sessions where user_id = v_user;
  delete from console_backup_codes where user_id = v_user;
  delete from console_login_permits where user_id = v_user;
  delete from console_login_tries where user_id = v_user;
  return 'Done. Sign in with the password and connect the authenticator app again.';
end;
$$;

-- ── 7. Who may call what ─────────────────────────────────────────────────────────────────
revoke execute on function public.console_sign_in_ok(), public.keep_console_login_apart(), public.use_console_permit(uuid, text),
  public.note_console_login(uuid, text), public.guard_console_user(), public.guard_console_factor(), public.console_code_fresh(),
  public.guard_console_challenge(), public.too_many_wrong_codes(uuid), public.note_wrong_code(uuid), public.app_code_right(text, text, timestamptz),
  public.claim_console_login_events(), public.console_login_emailed(uuid), public.console_login_mail_waiting(),
  public.console_login_reset(text) from public, anon, authenticated, service_role;
grant execute on function public.claim_console_login_events(), public.console_login_emailed(uuid) to service_role;
revoke execute on function public.console_door(), public.console_check_code(text, uuid), public.console_allow(text), public.console_new_codes(), public.console_use_backup_code(text)
  from public, anon;
grant execute on function public.console_door(), public.console_check_code(text, uuid), public.console_allow(text), public.console_new_codes(), public.console_use_backup_code(text)
  to authenticated;
