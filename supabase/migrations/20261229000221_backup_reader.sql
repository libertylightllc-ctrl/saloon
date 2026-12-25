-- Daily backups, step 1 (plan of 25 Dec 2026, all four choices approved): the database user the nightly copy signs in
-- with. It reads everything and changes nothing. Until the owner makes its password it cannot sign in at all.
--   1. saloqo_backup: may read every table, sign-ins included, also tables added later. No other right.
--   2. Files: a sign-in of its own that may only read stored files. It has no salon and cannot get one.
--   3. "Tonight's copy is done": the one line the user may write. None for 26 hours: an email to the platform owners.
--      Also when the first one has not come 48 hours after the user was set up (owner, 26 Dec 2026).
--   4. The password: made here, long and random, shown once to whoever runs it in Supabase's SQL editor.
-- No salon's row is read or changed by this file. The saved server secrets (vault) stay locked for this user.

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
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

-- ── 1. The user ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- bypassrls: a copy must hold every salon's rows. Two connections at most, so a copy cannot slow the app down.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'saloqo_backup') then
    create role saloqo_backup nologin bypassrls connection limit 2;
  end if;
end $$;
grant pg_read_all_data to saloqo_backup;
-- A second lock, on top of having no right to write.
alter role saloqo_backup set default_transaction_read_only = on;
alter role saloqo_backup set statement_timeout = '15min';
alter role saloqo_backup set lock_timeout = '30s';
alter role saloqo_backup set idle_in_transaction_session_timeout = '15min';

-- One row: the files' sign-in, when the user was set up (its first password) and its password made, the last copy, and
-- when a missed night was told.
create table public.backup_state (
  id boolean primary key default true check (id),
  files_user uuid references auth.users (id) on delete set null,
  set_up_at timestamptz,
  password_at timestamptz,
  last_copy_at timestamptz,
  told_at timestamptz
);
alter table public.backup_state enable row level security;
revoke all on public.backup_state from public, anon, authenticated;
insert into public.backup_state default values;

-- ── 4. Its password ─────────────────────────────────────────────────────────────────────────────────────────────────
-- The scrambled form Postgres keeps (SCRAM-SHA-256, RFC 5802 and 7677). Worked out here, so the password itself is
-- never part of a command that a log could hold.
create function public.scram_secret(p_password text, p_salt bytea, p_rounds int default 4096) returns text
language plpgsql immutable set search_path = public, extensions as $$
declare
  v_key bytea := convert_to(p_password, 'UTF8');
  u bytea := hmac(p_salt || '\x00000001'::bytea, v_key, 'sha256');
  v_sum bit(256) := ('x' || encode(u, 'hex'))::bit(256);
  v_salted bytea;
begin
  for i in 2 .. p_rounds loop
    u := hmac(u, v_key, 'sha256');
    v_sum := v_sum # ('x' || encode(u, 'hex'))::bit(256);
  end loop;
  select decode(string_agg(lpad(to_hex(substring(v_sum from n * 32 + 1 for 32)::bit(32)::bigint), 8, '0'), '' order by n), 'hex')
    into v_salted from generate_series(0, 7) n;
  return 'SCRAM-SHA-256$' || p_rounds || ':' || encode(p_salt, 'base64')
    || '$' || encode(digest(hmac('Client Key'::bytea, v_salted, 'sha256'), 'sha256'), 'base64')
    || ':' || encode(hmac('Server Key'::bytea, v_salted, 'sha256'), 'base64');
end;
$$;

-- select new_backup_password();  A new password, shown this once. The old one stops working, and whoever is signed in
-- with it is thrown out. Only from Supabase's SQL editor.
create function public.new_backup_password() returns text
language plpgsql set search_path = public, extensions as $$
declare
  v_password text := encode(gen_random_bytes(24), 'hex');
begin
  execute format('alter role saloqo_backup login password %L', public.scram_secret(v_password, gen_random_bytes(16)));
  perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'saloqo_backup';
  -- A new password later does not start the 48 hours for the first copy again.
  update backup_state set password_at = now(), set_up_at = coalesce(set_up_at, now()) where id;
  return v_password;
end;
$$;

-- select stop_backups();  The user can no longer sign in, the files' sign-in reads nothing, and no warning is sent.
create function public.stop_backups() returns void
language plpgsql set search_path = public as $$
begin
  alter role saloqo_backup nologin password null;
  perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'saloqo_backup';
  update backup_state set files_user = null, set_up_at = null, password_at = null, last_copy_at = null, told_at = null where id;
end;
$$;

-- ── 2. The files ────────────────────────────────────────────────────────────────────────────────────────────────────
-- select set_backup_files_login('…');  The email of a sign-in made for this in Supabase: no salon, not a platform owner.
create function public.set_backup_files_login(p_email text) returns text
language plpgsql set search_path = public as $$
declare
  v_user uuid := (select id from auth.users where lower(email) = lower(btrim(p_email)) and deleted_at is null and email_confirmed_at is not null);
begin
  if v_user is null then
    raise exception 'No confirmed sign-in has this email.' using errcode = 'P0002';
  end if;
  if exists (select 1 from members where user_id = v_user) or exists (select 1 from platform_admins where user_id = v_user) then
    raise exception 'This sign-in belongs to a salon or to a platform owner. Make a new one for the files.' using errcode = '22023';
  end if;
  update backup_state set files_user = v_user where id;
  return 'This sign-in may now read stored files, and nothing else.';
end;
$$;
revoke all on function public.scram_secret(text, bytea, int), public.new_backup_password(), public.stop_backups(),
  public.set_backup_files_login(text) from public, anon, authenticated, service_role;

create function public.is_backup_files_login() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from backup_state where files_user = auth.uid())
$$;
revoke all on function public.is_backup_files_login() from public, anon;
grant execute on function public.is_backup_files_login() to authenticated;
create policy "the backup reads files" on storage.objects for select to authenticated
  using ((select public.is_backup_files_login()));

-- It never becomes part of a salon: not by setting one up, not by being added.
create function public.no_salon_for_backup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from backup_state where files_user = new.user_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.no_salon_for_backup() from public, anon, authenticated;
create trigger members_no_backup before insert or update of user_id on public.members
  for each row when (new.user_id is not null) execute function public.no_salon_for_backup();

-- Console → Accounts → No salon neither lists it nor lets it be deleted there by mistake.
select pg_temp.patch('public.admin_no_salon_accounts()',
  $o$      and not exists (select 1 from members m where m.user_id = u.id)$o$,
  $n$      and not exists (select 1 from members m where m.user_id = u.id)
      and not exists (select 1 from backup_state k where k.files_user = u.id)$n$);
select pg_temp.patch('public.no_salon_account(uuid)',
  $o$or exists (select 1 from members m where m.user_id = u.id) then$o$,
  $n$or exists (select 1 from members m where m.user_id = u.id)
     or exists (select 1 from backup_state k where k.files_user = u.id) then$n$);

-- ── 3. "Tonight's copy is done" ─────────────────────────────────────────────────────────────────────────────────────
alter table public.health_log drop constraint health_log_kind_check;
alter table public.health_log add constraint health_log_kind_check check (kind in ('email', 'card_webhook', 'rates', 'app_error', 'backup'));

-- The only thing the user may write: when, how big, how many rows and files. At most 20 lines a day.
create function public.backup_done(p_bytes bigint, p_rows bigint, p_files int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_bytes is null or p_rows is null or p_files is null or p_bytes <= 0 or p_rows <= 0 or p_files < 0 then
    raise exception 'invalid_copy' using errcode = '22023';
  end if;
  if (select count(*) from health_log where kind = 'backup' and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'too_many' using errcode = '22023';
  end if;
  insert into health_log (kind, ok, detail)
  values ('backup', true, round(p_bytes / 1048576.0, 1) || ' MB, ' || p_rows || ' rows, ' || p_files || ' files');
  update backup_state set last_copy_at = now(), told_at = null where id;
end;
$$;
revoke all on function public.backup_done(bigint, bigint, int) from public, anon, authenticated, service_role;
grant execute on function public.backup_done(bigint, bigint, int) to saloqo_backup;

-- A night was missed: 26 hours without a copy, or 48 hours after the user was set up and still no first one. Told once a
-- day until one comes. Nothing before the user is set up.
create function public.backup_missed() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from backup_state where coalesce(last_copy_at + interval '26 hours', set_up_at + interval '48 hours') < now()
                 and (told_at is null or told_at < now() - interval '24 hours'))
$$;
revoke all on function public.backup_missed() from public, anon, authenticated;

-- For plan-alert (service key), as the licence reminder: taken here, given back when the email could not be sent.
create function public.claim_backup_alert() returns table (last_copy_at timestamptz, set_up_at timestamptz, admin_emails text[])
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    update backup_state k set told_at = now() where k.id and public.backup_missed() returning k.last_copy_at, k.set_up_at
  )
  select d.last_copy_at, d.set_up_at, (select array_agg(au.email::text order by au.email) from platform_admins pa join auth.users au on au.id = pa.user_id
                          where au.email is not null)
  from due d;
end;
$$;
create function public.unclaim_backup_alert() returns void
language sql security definer set search_path = public as $$
  update backup_state set told_at = null where id;
$$;
revoke all on function public.claim_backup_alert(), public.unclaim_backup_alert() from public, anon, authenticated;
grant execute on function public.claim_backup_alert(), public.unclaim_backup_alert() to service_role;

-- plan-alert is also called when a night was missed.
select pg_temp.patch('public.dispatch_plan_alerts()',
  $o$         and not exists (select 1 from file_deletions where bucket = 'imports' and done_at is null)
$o$, $n$         and not exists (select 1 from file_deletions where bucket = 'imports' and done_at is null)
         and not public.backup_missed()
$n$);
-- Console → System health can show the last copy with the others.
select pg_temp.patch('public.admin_health()', $o$array['email', 'card_webhook', 'rates']$o$, $n$array['email', 'card_webhook', 'rates', 'backup']$n$);
