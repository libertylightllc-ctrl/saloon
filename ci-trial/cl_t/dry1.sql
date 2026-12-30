begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'platform_admins'::text t, array['connected_at','second_step'] c;
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$
declare r record; n int := 0; v_old text := current_setting('request.jwt.claims', true);
begin
  if (select count(*) from platform_admins where second_step or connected_at is not null) <> 0 then raise exception 'NOTHING SAVED, a login is marked'; end if;
  if (select count(*) from console_backup_codes)+(select count(*) from console_login_permits)+(select count(*) from console_login_tries)+(select count(*) from console_login_events) <> 0 then raise exception 'NOTHING SAVED, the new lists are not empty'; end if;
  if (select count(*) from pg_class where oid in ('public.console_backup_codes'::regclass,'public.console_login_permits'::regclass,'public.console_login_tries'::regclass,'public.console_login_events'::regclass) and relrowsecurity) <> 4
     or exists (select 1 from unnest(array['console_backup_codes','console_login_permits','console_login_tries','console_login_events']) t, unnest(array['anon','authenticated']) w where has_table_privilege(w, 'public.'||t, 'select')) then raise exception 'NOTHING SAVED, a new list is not closed'; end if;
  if (select string_agg(tgrelid::regclass||' '||tgname, ', ' order by tgname) from pg_trigger where tgname in ('auth_users_console_login','auth_factors_console_login','auth_challenges_console_login') and tgenabled='O') is distinct from 'auth.mfa_challenges auth_challenges_console_login, auth.mfa_factors auth_factors_console_login, auth.users auth_users_console_login' then raise exception 'NOTHING SAVED, a guard is missing'; end if;
  -- Who opens the Console today opens it as before.
  for r in select user_id from platform_admins loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.user_id, 'role', 'authenticated')::text, true);
    if not is_platform_admin() then raise exception 'NOTHING SAVED, the login of today would be shut out'; end if; n := n + 1;
  end loop;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if n = 0 then raise exception 'NOTHING SAVED, nobody could open the Console'; end if;
  return jsonb_build_object('new lists', 'four, empty and closed', 'logins marked', 0, 'logins that open the Console as before', n, 'guards', 3);
end $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create temp table _sim (w text, v jsonb);
create function pg_temp.clean(j jsonb) returns jsonb language sql as $$
  select jsonb_strip_nulls(regexp_replace((j - array['id','entry_id','booking_token','receipt_token','for_pets','bather_any','groomer_any','tip_bather_minor'])::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '#', 'g')::jsonb) $$;
create function pg_temp.sim() returns jsonb language plpgsql as $sim$
declare
  v_br uuid := '@BR@'; v_biz uuid := '@BIZ@';
  v_a uuid; v_c uuid; v_s1 uuid; v_s2 uuid; r jsonb; v_out jsonb; v_msg text; v_lines jsonb; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    perform set_config('request.jwt.claims', '{"sub":"@USER@","role":"authenticated"}', true);
    select id into v_c from customers where business_id = v_biz and merged_into is null and deleted_at is null order by created_at, id limit 1;
    v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'deposit_minor', 1000, 'deposit_method', 'cash',
      'scheduled_at', ((branch_today(v_br) + 1)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai', 'service_ids', jsonb_build_array('@SV1@', '@SV2@')));
    v_out := jsonb_build_object('booking', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'booking services', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by name_snapshot) from appointment_services x where appointment_id = v_a));
    v_lines := '[{"kind":"service","service_id":"@SV1@","qty":1},{"kind":"service","service_id":"@SV2@","qty":1}]';
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-1', 'lines', v_lines, 'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb));
    v_s1 := (r ->> 'sale_id')::uuid;
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-2', 'appointment_id', v_a, 'lines', v_lines, 'payments', '[{"method":"card","amount_minor":5000}]'::jsonb));
    v_s2 := (r ->> 'sale_id')::uuid;
    v_out := v_out || jsonb_build_object(
      'sales', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by number) from sales x where id in (v_s1, v_s2)),
      'lines', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) || jsonb_build_object('of', s.client_ref) order by s.number, x.name_snapshot) from sale_lines x join sales s on s.id = x.sale_id where s.id in (v_s1, v_s2)),
      'payments', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by amount_minor) from sale_payments x where sale_id in (v_s1, v_s2)),
      'books', (select jsonb_agg(jsonb_build_object('type', e.source_type, 'memo', e.memo, 'account', c.name, 'debit', l.debit_minor, 'credit', l.credit_minor) order by e.source_type, e.memo, c.name, l.debit_minor, l.credit_minor)
                from journal_entries e join journal_lines l on l.entry_id = e.id join accounts c on c.id = l.account_id where e.source_id in (v_a, v_s1, v_s2)),
      'booking after', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'activity', (select jsonb_agg(x.action || ' ' || x.summary order by x.summary) from audit_log x where x.entity_id in (v_a, v_s1, v_s2)),
      'receipts', (select jsonb_agg(pg_temp.rc(public.public_receipt(x.receipt_token)) order by number) from sales x where id in (v_s1, v_s2)));
    raise exception 'undo the test';
  exception when others then
    v_msg := sqlerrm;
  end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the test booking or sale failed: %', v_msg; end if;
  return v_out;
end $sim$;
insert into _sim values ('before', pg_temp.sim());
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000247' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;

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

create temp table _clock2 as select clock_timestamp() as t1;
create function pg_temp.err(q text) returns text language plpgsql as $p$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $p$;
create function pg_temp.want(what text, got text, want text) returns void language plpgsql as $p$ begin if got is distinct from want then raise exception '%: got %, wanted %', what, got, want; end if; end $p$;
create function pg_temp.sima1() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a2'; a9 uuid := 'd2700000-0000-4000-8000-0000000000a3'; b uuid; br uuid; e1 uuid; e2 uuid; sv uuid; d date; at timestamptz; o jsonb := '{}'; v text; v_msg text; l0 text; l1 text; tk text; tk2 text; ap uuid; s1 uuid; op jsonb; n int; t text; v_old text := current_setting('request.jwt.claims', true); ow text; anon text := '{"role":"anon"}'; hc jsonb;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,a9]) x;
    perform set_config('request.jwt.claims', json_build_object('sub', a9, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run Other","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run A1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4; at := (d::text||' 10:00')::timestamp at time zone branch_tz(br);
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a1', settings=settings||'{"online_booking":true}' where id=br;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into sv;
    hc := jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'employee_id',e1,'starts_at',at,'name','Dry Guest','phone','+971501580003','language','en');
    -- 1. a request nobody answers
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('no rules, nothing new on the page', (public_booking_page('dry-run-a1')->'salon' ? 'days_ahead')::text, 'false');
    select string_agg(slot,' ' order by starts_at) into l0 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('10:00 is free first', (l0 like '%10:00%')::text, 'true');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12,"waitlist_on":true}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc)->>'token';
    perform pg_temp.want('the customer sees that it waits', public_booking(tk)->>'approval','waiting');
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('its time is held', (l1 like '%10:00%')::text, 'false');
    begin perform public_book(hc||'{"phone":"+971501580004"}'); raise exception 'taken twice'; exception when others then perform pg_temp.want('nobody else gets it', sqlerrm, 'slot_taken'); end;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('nothing ends early', end_late_requests()::text,'0');
    update appointments set approval_until=now()-interval '1 minute' where id=ap;
    perform pg_temp.want('one request ends', end_late_requests()::text,'1');
    perform pg_temp.want('it ended', (select approval||'/'||status from appointments where id=ap),'timed_out/cancelled');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('the free times are as before', l1, l0);
    tk2 := public_book(hc||'{"phone":"+971501580004"}')->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk2; perform answer_booking(ap,true);
    perform pg_temp.want('booked again and confirmed', (select approval||'/'||status from appointments where id=ap),'approved/booked');
    o := o || '{"request":"held, freed, booked again"}';
    -- 2. add-ons, booked and sold
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":false,"waitlist_on":true}');
    perform save_service_options(sv,'[{"name":"Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},{"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10}]}]');
    select jsonb_agg(id) into op from service_options where business_id=b and name in ('Long','Wash');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc||jsonb_build_object('option_ids',op,'starts_at',at+interval '3 hours','phone','+971501580005'))->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('minutes with add-ons', (select duration_min::text from appointments where id=ap),'55');
    s1 := (create_sale(jsonb_build_object('branch_id',br,'client_ref','dry-a1','appointment_id',ap,'lines',jsonb_build_array(jsonb_build_object('kind','service','service_id',sv,'booked',true,'employee_id',e1,'option_ids',op)),'payments','[{"method":"cash","amount_minor":8000}]'::jsonb))->>'sale_id')::uuid;
    perform pg_temp.want('the sale', (select total_minor||'/'||(select count(*) from sale_lines where sale_id=s1)||'/'||(select sum(commission_minor) from sale_lines where sale_id=s1) from sales where id=s1),'8000/3/800');
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || '{"add-ons":"55 min, 80.00, books balance"}';
    -- 3. a price by person
    perform save_staff_prices(sv,jsonb_build_array(jsonb_build_object('employee_id',e2,'price_minor',6000,'duration_min',45)));
    perform pg_temp.want('price by person', (select string_agg(q.price_minor||'/'||q.minutes,' ' order by x.i) from (values (1,e1),(2,e2),(3,null::uuid)) x(i,e), lateral service_quote(sv,x.e) q),'5000/30 6000/45 5000/30');
    -- 4. the waitlist
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_waitlist_join(jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'option_ids',op,'day',d+1,'name','Dry Wait','phone','+971501580006'))->>'token';
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('the owner sees one waiting', jsonb_array_length(waitlist_open(br))::text,'1');
    -- 5. who may read and change
    foreach t in array array['booking_rules','service_option_groups','service_options','appointment_options','service_staff_prices','waitlist'] loop
      execute format('select count(*) from public.%I%s', t, '') into n; if t<>'waitlist' and n=0 then raise exception 'the owner cannot read %',t; end if;
    end loop;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the A-1 test failed: % %', v_msg, left(v,500); end if;
  return o || '{"price by person":"ok","waitlist":"ok"}';
end $sim$;
create function pg_temp.simjob() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000d1'; c uuid := 'd2700000-0000-4000-8000-0000000000d2'; s uuid := 'd2700000-0000-4000-8000-0000000000d3'; se uuid := 'd2700000-0000-4000-8000-0000000000d4'; f uuid := 'd2700000-0000-4000-8000-0000000000d5'; f3 uuid := 'd2700000-0000-4000-8000-0000000000d6';
  v text; v_msg text; cd text; wr text; codes text[]; o jsonb; ca text; h text := current_setting('request.headers', true); v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', 'x', now(), now(), now(), '{}', '{}' from unnest(array[a,c,s]) x;
    insert into auth.sessions (id, user_id, created_at, updated_at, aal) values (se, c, now(), now(), 'aal1');
    perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run d3","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    -- a salon login: nothing at the new address, its password and email change as before
    perform pg_temp.want('a salon login at the door', console_door()::text, '{"console": false}');
    perform pg_temp.want('a salon login opens the Console', is_platform_admin()::text, 'false');
    begin perform console_check_code('123456'); raise exception 'open'; exception when others then perform pg_temp.want('a salon login tries a code', sqlerrm, 'not_allowed'); end;
    update auth.users set encrypted_password = 'y', email = 'dryrun-new@test.invalid' where id = s;
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values (f3, s, 'x', 'totp', 'verified', now(), now(), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (gen_random_uuid(), f3, now(), '127.0.0.1'); delete from auth.mfa_factors where id = f3;
    -- a login only for the Console, added by one that opens it today
    insert into platform_admins (user_id) values (a);
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    begin perform admin_set_platform_owner('dryrun-new@test.invalid', true); raise exception 'open'; exception when others then perform pg_temp.want('a salon login is refused', sqlerrm, 'login_has_salon'); end;
    perform admin_set_platform_owner('dryrun-d2@test.invalid', true);
    perform pg_temp.want('marked', (select second_step::text from platform_admins where user_id = c), 'true');
    ca := json_build_object('sub', c, 'role', 'authenticated', 'aal', 'aal1', 'session_id', se)::text;
    perform set_config('request.jwt.claims', ca, true);
    perform pg_temp.want('the password alone', is_platform_admin()::text, 'false');
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret) values (f, c, 'x', 'totp', 'verified', now(), now(), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    begin update auth.users set encrypted_password = 'z' where id = c; raise exception 'open'; exception when others then perform pg_temp.want('a new password without the code', sqlerrm, 'code_needed'); end;
    begin update auth.users set email = 'other@test.invalid' where id = c; raise exception 'open'; exception when others then perform pg_temp.want('another email', sqlerrm, 'console_email_fixed'); end;
    begin delete from auth.mfa_factors where id = f; raise exception 'open'; exception when others then perform pg_temp.want('the app goes without the code', sqlerrm, 'code_needed'); end;
    begin insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (gen_random_uuid(), f, now(), '127.0.0.1'); raise exception 'open'; exception when others then perform pg_temp.want('a guess at Supabase', sqlerrm, 'code_needed'); end;
    select lpad(((('x' || encode(substr(m, (get_byte(m, 19) & 15) + 1, 4), 'hex'))::bit(32)::bigint & 2147483647) % 1000000)::text, 6, '0') into cd
      from (select extensions.hmac(int8send(floor(extract(epoch from clock_timestamp()) / 30)::bigint), '12345678901234567890'::bytea, 'sha1') m) x;
    select x into wr from unnest(array['111111','222222','333333','444444']) x where not app_code_right('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', x) limit 1;
    perform pg_temp.want('a wrong code', console_check_code(wr), 'wrong');
    perform pg_temp.want('the right code', console_check_code(cd), 'ok');
    insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (gen_random_uuid(), f, now(), '127.0.0.1');
    begin insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (gen_random_uuid(), f, now(), '127.0.0.1'); raise exception 'open'; exception when others then perform pg_temp.want('one look for one code', sqlerrm, 'code_needed'); end;
    perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated', 'aal', 'aal2', 'session_id', se, 'amr', json_build_array(json_build_object('method','totp','timestamp',extract(epoch from now())::bigint)))::text, true);
    perform pg_temp.want('password and code', is_platform_admin()::text, 'true');
    codes := console_new_codes(); perform pg_temp.want('backup codes', array_length(codes,1)::text, '10');
    perform console_allow('password'); update auth.users set encrypted_password = 'z' where id = c;
    perform set_config('request.jwt.claims', ca, true);
    perform pg_temp.want('a backup code', console_use_backup_code(codes[1]), 'ok'); perform pg_temp.want('the same one again', console_use_backup_code(codes[1]), 'wrong');
    perform pg_temp.want('the way back', console_login_reset('dryrun-d2@test.invalid'), 'Done. Sign in with the password and connect the authenticator app again.');
    perform pg_temp.want('signed out everywhere', (select count(*) from auth.sessions where user_id = c)::text, '0');
    begin perform delete_account_data(c); raise exception 'open'; exception when others then perform pg_temp.want('deleting it', sqlerrm, 'not_allowed'); end;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true); perform set_config('request.headers', coalesce(h,''), true);
  if v_msg <> 'unreached' then raise exception 'the console login test failed: % %', v_msg, left(v,500); end if;
  return '{"salon login":"hears nothing, password and email as before","console login":"needs the code, five changes refused without it","backup code":"works once","way back":"works"}';
end $sim$;
create function pg_temp.simpet() returns jsonb language plpgsql as $sim$
declare
  a uuid := 'd2700000-0000-4000-8000-0000000000a0'; b uuid; br uuid; g1 uuid; g2 uuid; cu uuid; sv uuid; p1 uuid; w uuid; s1 uuid; r record; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true); mon date;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a0@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Dry Run Pets', 'owner_name', 'Dry Run', 'mode', 'pets', 'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb,
      'week_hours', (select jsonb_agg(jsonb_build_object('weekday', x, 'hours', '[[540,1260]]'::jsonb)) from generate_series(1, 6) x), 'day_end_min', 0)) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Groomer', 'staff', 2000) returning id into g1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Bather', 'bather', 1000) returning id into g2;
    insert into customers (business_id, name, phone) values (b, 'Dry Run Person', '+971500000078') returning id into cu;
    update services set bath_time_bps = 4000, bath_price_bps = 4000 where business_id = b and name = 'Full Groom' returning id into sv;
    p1 := save_pet(jsonb_build_object('customer_id', cu, 'name', 'Dog One', 'kind', 'dog', 'size', 'small'));
    mon := branch_today(br) + 7 - ((extract(isodow from branch_today(br))::int + 6) % 7);
    w := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', cu, 'scheduled_at', (mon::text || ' 10:00')::timestamp at time zone 'Asia/Dubai',
      'pet_id', p1, 'service_ids', jsonb_build_array(sv), 'employee_id', g1, 'bather_id', g2));
    select string_agg(k.part || ' ' || e.full_name || ' ' || to_char(k.starts_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || k.minutes || ' min', ', ' order by k.starts_at) into v from appointment_blocks k join employees e on e.id = k.employee_id where k.appointment_id = w;
    if v not like 'bath Bather 10:00%groom Groomer%' then raise exception 'the shared booking: %', v; end if;
    o := o || jsonb_build_object('booking', v);
    s1 := (create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'dry-p1', 'appointment_id', w, 'customer_id', cu, 'tip_minor', 1001, 'tip_bather_minor', 500,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', sv, 'booked', true, 'pet_id', p1, 'employee_id', g1, 'bather_id', g2)), 'payments', '[{"method":"cash","amount_minor":16001}]'::jsonb)) ->> 'sale_id')::uuid;
    select string_agg(e.full_name || ' ' || x.net_minor || ' commission ' || x.commission_minor, ', ' order by e.full_name) into v from sale_line_people x join employees e on e.id = x.employee_id where x.sale_id = s1;
    if v is distinct from 'Bather 6000 commission 600, Groomer 9000 commission 1800' then raise exception 'the shares: %', v; end if;
    o := o || jsonb_build_object('shares', v);
    select string_agg(full_name || ' ' || owed_minor, ', ' order by full_name) into v from tips_owed(br) where owed_minor <> 0;
    if v is distinct from 'Bather 500, Groomer 501' then raise exception 'the tip: %', v; end if;
    o := o || jsonb_build_object('tip', v);
    perform refund_sale(jsonb_build_object('sale_id', s1, 'amount_minor', 16001, 'method', 'cash', 'reason', 'Dry run', 'refund_tip', true));
    select string_agg(amount_minor || ' tip ' || tip_minor || ' of it the bather ' || tip_bather_minor, ', ') into v from refunds where sale_id = s1;
    if (select sum(tip_minor)||'/'||sum(tip_bather_minor) from refunds where sale_id = s1) is distinct from '1001/500' then raise exception 'the refund: %', v; end if;
    if exists (select 1 from tips_owed(br) where owed_minor <> 0) then raise exception 'a tip is still owed after the refund'; end if;
    o := o || jsonb_build_object('refund', v, 'sale after', (select status::text from sales where id = s1));
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = b group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || jsonb_build_object('books balance, entries', (select count(*) from journal_entries where business_id = b));
    raise exception 'undo the test';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the pet sale test failed: % %', v_msg, left(v, 500); end if;
  return o;
end $sim$;
set local statement_timeout = '11s';
do $dry$
#variable_conflict use_column
declare d text; pet jsonb; r record; n int; cv text := ''; f1 int; f2 int; f3 int; f4 int;
begin
  insert into _sim values ('after', pg_temp.sim());
  select string_agg(k || ': ' || left(((select v from _sim where w='before') -> k)::text, 250) || ' => ' || left(((select v from _sim where w='after') -> k)::text, 250), ' ## ') into d from (select jsonb_object_keys(v) as k from _sim union select jsonb_object_keys(v) from _sim) x where (select v from _sim where w='before') -> k is distinct from (select v from _sim where w='after') -> k;
  if d is not null then raise exception 'the normal booking or sales differ: %', d; end if;
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.job_live() || pg_temp.simjob();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('console_backup_codes','console_login_events','console_login_permits','console_login_tries') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('admin_console_news','admin_console_seen','admin_set_platform_owner','app_code_right','claim_console_login_events','console_allow','console_check_code','console_code_fresh','console_door','console_login_emailed','console_login_mail_waiting','console_login_reset','console_new_codes','console_sign_in_ok','console_use_backup_code','delete_account_data','dispatch_plan_alerts','guard_console_challenge','guard_console_factor','guard_console_user','is_platform_admin','keep_console_login_apart','note_console_login','note_wrong_code','too_many_wrong_codes','use_console_permit');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['admin_console_news','admin_console_seen','admin_set_platform_owner','delete_account_data','dispatch_plan_alerts','is_platform_admin']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['app_code_right','claim_console_login_events','console_allow','console_check_code','console_code_fresh','console_door','console_login_emailed','console_login_mail_waiting','console_login_reset','console_new_codes','console_sign_in_ok','console_use_backup_code','guard_console_challenge','guard_console_factor','guard_console_user','keep_console_login_apart','note_console_login','note_wrong_code','too_many_wrong_codes','use_console_permit']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('admin_console_news','admin_console_seen','admin_set_platform_owner','delete_account_data','dispatch_plan_alerts','is_platform_admin')) <> (select count(*) from pg_temp.fns() g where g.n in ('admin_console_news','admin_console_seen','admin_set_platform_owner','delete_account_data','dispatch_plan_alerts','is_platform_admin')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> '' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> 'console_allow, console_check_code, console_door, console_new_codes, console_use_backup_code' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active) and coalesce(b.jobname,'') not in (''); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is not null then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('console_backup_codes','console_login_events','console_login_permits','console_login_tries'); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('console_login_has_no_salon'); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('admin_console_news','admin_console_seen','admin_set_platform_owner','delete_account_data','dispatch_plan_alerts','is_platform_admin')), array_length(array['app_code_right','claim_console_login_events','console_allow','console_check_code','console_code_fresh','console_door','console_login_emailed','console_login_mail_waiting','console_login_reset','console_new_codes','console_sign_in_ok','console_use_backup_code','guard_console_challenge','guard_console_factor','guard_console_user','keep_console_login_apart','note_console_login','note_wrong_code','too_many_wrong_codes','use_console_permit'],1), (select count(*) from _f where n not in ('admin_console_news','admin_console_seen','admin_set_platform_owner','delete_account_data','dispatch_plan_alerts','is_platform_admin')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
