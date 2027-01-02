-- The nightly locked copy (owner, 2 Jan 2027). Nothing runs until the owner makes the job's password (night.new_password).
--   1. A closed place, "night": not part of the public address; the app, every salon login and the service key cannot
--      open it. The parts lie here until they are locked and saved, never longer than one try.
--   2. At 5:15 AM Dubai time all tables are put aside in ONE statement, so everything is from the same moment, with a
--      count and a fingerprint for each table; then cut into parts of at most 5 MB.
--   3. The function night-copy takes one part after the other, locks it and saves it in the private store. It signs in as
--      saloqo_night, which may only ask for the next step and say what became of it. It can read no table.
--   4. Good only when every part was read back and is the same. Else: a try again an hour later, three in all, and a warning.
--   5. A copy is deleted on day 29, only when a newer good one is there. The parts go after every try, also a failed one.
--   6. Never between 7:20 and 8:00 AM; not while it is paused (an update goes live).
-- No salon's row is read or changed by this file.

create schema night;
revoke all on schema night from public, anon, authenticated, service_role;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'saloqo_night') then
    create role saloqo_night nologin connection limit 2;
  end if;
end $$;
alter role saloqo_night set statement_timeout = '60s';
alter role saloqo_night set lock_timeout = '5s';
alter role saloqo_night set idle_in_transaction_session_timeout = '30s';

create table night.settings (
  id boolean primary key default true check (id),
  on_since timestamptz,
  paused_until timestamptz,
  -- The store's key: its last day, and for which last day the warning was sent.
  key_ends_on date,
  key_told_for date,
  missed_told_at timestamptz,
  space_told_at timestamptz
);
insert into night.settings default values;

create table night.copies (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  tag text not null unique,
  by_hand boolean not null default false,
  state text not null default 'working' check (state in ('working', 'good', 'failed')),
  step text not null default 'open' check (step in ('open', 'parts', 'seal', 'check', 'ping', 'clean', 'end')),
  pass uuid not null default gen_random_uuid(),
  started_at timestamptz not null default clock_timestamp(),
  step_at timestamptz not null default clock_timestamp(),
  done_at timestamptz,
  tries int not null default 0,
  why text,
  tables int, rows bigint, parts int, bytes bigint,
  store_id bigint,
  outside text check (outside in ('told', 'not_told')),
  deleted_at timestamptz
);
create unique index copies_one_at_work on night.copies (state) where state = 'working';

-- What waits to be locked. Unlogged: never in the database's own log, and emptied with truncate, which gives the space
-- back at once.
create unlogged table night.raw (t text not null, n bigint, m text, x text);
create unlogged table night.parts (n int primary key, kind text not null check (kind in ('rows', 'pictures')), body text not null, print text not null,
  rows int not null, asset bigint, size bigint, locked text);
create unlogged table night.counts (t text primary key, n bigint not null, print text not null);
create unlogged table night.sequences (s text primary key, v bigint);
alter table night.settings enable row level security;
alter table night.copies enable row level security;
alter table night.raw enable row level security;
alter table night.parts enable row level security;
alter table night.counts enable row level security;
alter table night.sequences enable row level security;

create function night.dubai() returns timestamp language sql stable as $$ select now() at time zone 'Asia/Dubai' $$;
create function night.quiet() returns boolean language sql stable as $$ select night.dubai()::time >= '07:20' and night.dubai()::time < '08:00' $$;
create function night.empty() returns void language sql security definer set search_path = night as $$
  truncate night.raw, night.parts, night.counts, night.sequences
$$;
-- A database file without its comments and spaces: the same for the file in the code store.
create function night.file_print(p text[]) returns text language sql immutable as $$
  select encode(sha256(convert_to(regexp_replace(regexp_replace(regexp_replace(array_to_string(p, E'\n'), '/\*.*?\*/', '', 'g'), '--[^\n]*', '', 'g'), '[ \t\n\r;]', '', 'g'), 'UTF8')), 'hex')
$$;

-- All tables in one statement: one moment for everything. Each table is also counted there on its own.
create function night.take(p_copy uuid) returns void
language plpgsql security definer set search_path = night set timezone = 'UTC' set lock_timeout = '5s' as $$
declare
  v_sql text;
  v_bad text;
  v_parts int;
begin
  perform night.empty();
  select string_agg(case when c.oid = 'supabase_migrations.schema_migrations'::regclass then
      -- The text of our own database files stays out: the code store has them. Number, name and fingerprint stay.
      format($q$select %1$L, null::bigint, md5(j::text), j::text from (select jsonb_build_object('version', version, 'name', name, 'print', night.file_print(statements)) j from %1$s) f
        union all select %1$L, count(*), null, null from %1$s$q$, c.oid::regclass::text)
    else
      format($q$select %1$L, null::bigint, md5(to_jsonb(r)::text), translate(to_json(r)::text, E'\n\r', '  ') from %2$s r
        union all select %1$L, count(*), null, null from %2$s$q$, format('%I.%I', s.nspname, c.relname), format('%I.%I', s.nspname, c.relname)) end, ' union all ')
    into v_sql
  from pg_class c join pg_namespace s on s.oid = c.relnamespace
  where c.relkind = 'r' and s.nspname in ('public', 'auth', 'storage', 'supabase_migrations');
  execute 'insert into night.raw (t, n, m, x) ' || v_sql;
  insert into sequences select format('%I.%I', schemaname, sequencename), last_value from pg_sequences where schemaname in ('public', 'auth', 'storage');
  insert into counts
  select r.t, max(r.n), md5(coalesce(string_agg(r.m, '' order by r.m) filter (where r.n is null), '')) from raw r group by r.t;
  select string_agg(c.t, ', ') into v_bad from counts c where c.n is null or c.n <> (select count(*) from raw r where r.t = c.t and r.n is null);
  if v_bad is not null then
    raise exception 'a table is not complete';
  end if;
  insert into parts (n, kind, body, print, rows)
  select dense_rank() over (order by y.g), 'rows', y.body, encode(sha256(convert_to(y.body, 'UTF8')), 'hex'), y.k
  from (select x.g, string_agg(x.t || E'\t' || x.x, E'\n' order by x.i) as body, count(*)::int as k
        from (select r.t, r.x, r.i, floor(sum(octet_length(r.x) + octet_length(r.t) + 2) over (order by r.i) / 5000000.0)::int as g
              from (select t, x, row_number() over (order by t, m) as i from raw where n is null) r) x
        group by x.g) y;
  get diagnostics v_parts = row_count;
  truncate raw;
  -- The salons' logos: the function fetches them from their public address. The other stored files stay out, as before.
  insert into parts (n, kind, body, print, rows)
  select v_parts + dense_rank() over (order by y.g), 'pictures', y.body, encode(sha256(convert_to(y.body, 'UTF8')), 'hex'), y.k
  from (select x.g, jsonb_agg(jsonb_build_object('bucket', x.bucket_id, 'name', x.name, 'type', x.metadata ->> 'mimetype', 'bytes', (x.metadata ->> 'size')::bigint) order by x.name)::text as body, count(*)::int as k
        from (select o.bucket_id, o.name, o.metadata, floor(sum((o.metadata ->> 'size')::bigint) over (order by o.name) / 3000000.0)::int as g
              from storage.objects o where o.bucket_id = 'logos') x
        group by x.g) y;
  update copies c set tables = (select count(*) from counts), rows = (select sum(k.n) from counts k), parts = (select count(*) from parts) where c.id = p_copy;
end;
$$;

-- Wakes the function. Without the right pass for this copy it does nothing, so a stranger's call is empty.
create function night.call(p_copy uuid) returns void
language plpgsql security definer set search_path = night as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
begin
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(url := v_url || '/functions/v1/night-copy', body := (select jsonb_build_object('copy', c.id, 'pass', c.pass) from copies c where c.id = p_copy),
                        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key), timeout_milliseconds := 5000);
end;
$$;

-- This try is over and not good. The parts go at once; what was saved of it goes with the next good copy.
create function night.give_up(p_copy uuid, p_why text) returns void
language plpgsql security definer set search_path = night as $$
declare
  c copies;
begin
  -- The outside warning only when no other try comes this morning.
  update copies set state = 'failed', step = case when by_hand or night.dubai()::time >= '07:10' then 'ping' else 'end' end, tries = 0, why = left(p_why, 200), done_at = clock_timestamp(), step_at = clock_timestamp(), pass = gen_random_uuid()
  where id = p_copy and state = 'working' returning * into c;
  if c.id is null then
    return;
  end if;
  perform night.empty();
  insert into public.health_log (kind, ok, detail) values ('backup', false, 'Nightly copy: ' || left(p_why, 200));
  if c.step = 'ping' then
    perform night.call(c.id);
  end if;
end;
$$;

-- The timed job, and "Make A Copy Now" in the Console. Says what it did.
create function night.begin(p_by_hand boolean default false) returns text
language plpgsql security definer set search_path = night as $$
declare
  s settings := (select x from settings x);
  v_id uuid := gen_random_uuid();
begin
  perform pg_advisory_xact_lock(hashtext('night_copy'));
  if s.on_since is null then return 'off'; end if;
  if s.paused_until > now() then return 'paused'; end if;
  if night.quiet() then return 'quiet'; end if;
  if exists (select 1 from copies where state = 'working') then return 'working'; end if;
  if not p_by_hand and exists (select 1 from copies where state = 'good' and day = night.dubai()::date) then return 'done'; end if;
  -- By hand: at most 5 a day.
  if p_by_hand and (select count(*) from copies where by_hand and started_at > now() - interval '24 hours') >= 5 then return 'too_many'; end if;
  insert into copies (id, day, tag, by_hand) values (v_id, night.dubai()::date, to_char(night.dubai(), 'YYYY-MM-DD') || '-' || left(v_id::text, 6), p_by_hand);
  begin
    perform night.take(v_id);
  exception when others then
    perform night.give_up(v_id, 'the tables could not be put aside (' || sqlstate || ')');
    return 'failed';
  end;
  perform night.call(v_id);
  return 'started';
end;
$$;

-- Every 5 minutes: a step without an answer is asked for again; after 10 minutes the try is over.
create function night.watch() returns void
language plpgsql security definer set search_path = night as $$
declare
  c copies;
begin
  for c in select * from copies where step <> 'end' loop
    if c.state = 'working' and c.started_at < clock_timestamp() - interval '10 minutes' then
      perform night.give_up(c.id, 'not finished after 10 minutes');
    elsif c.step_at < clock_timestamp() - interval '3 minutes' then
      if c.tries >= 3 then
        if c.state = 'working' then
          perform night.give_up(c.id, 'no answer at the step "' || c.step || '"');
        else
          update copies set step = 'end', outside = coalesce(outside, 'not_told') where id = c.id;
        end if;
      else
        update copies set tries = tries + 1, step_at = clock_timestamp() where id = c.id;
        perform night.call(c.id);
      end if;
    end if;
  end loop;
end;
$$;

-- ── For the function (saloqo_night) ─────────────────────────────────────────────────────────────────────────────────
-- The next step of this copy, or nothing.
create function night.next(p_copy uuid, p_pass uuid) returns jsonb
language plpgsql security definer set search_path = night as $$
declare
  c copies;
  p parts;
  o copies;
begin
  select * into c from copies where id = p_copy and pass = p_pass and step <> 'end';
  if c.id is null then
    return null;
  end if;
  if c.step = 'open' then
    return jsonb_build_object('do', 'open', 'tag', c.tag);
  elsif c.step = 'parts' then
    select * into p from parts where asset is null order by n limit 1;
    return jsonb_build_object('do', p.kind, 'store', c.store_id, 'n', p.n, 'body', p.body, 'print', p.print);
  elsif c.step = 'seal' then
    return jsonb_build_object('do', 'seal', 'store', c.store_id, 'n', 0, 'body', jsonb_build_object(
      'copy', c.tag, 'taken_at', c.started_at, 'tables', (select jsonb_agg(jsonb_build_object('t', k.t, 'n', k.n, 'print', k.print) order by k.t) from counts k),
      'sequences', (select jsonb_agg(jsonb_build_array(q.s, q.v) order by q.s) from sequences q),
      'parts', (select jsonb_agg(jsonb_build_object('n', x.n, 'kind', x.kind, 'rows', x.rows, 'print', x.print, 'locked', x.locked, 'size', x.size) order by x.n) from parts x),
      'files_left_out', (select count(*) from storage.objects b where b.bucket_id <> 'logos'))::text);
  elsif c.step = 'check' then
    return jsonb_build_object('do', 'check', 'store', c.store_id, 'files', (select jsonb_agg(jsonb_build_array(x.asset, x.size) order by x.n) from parts x));
  elsif c.step = 'ping' then
    return jsonb_build_object('do', 'ping', 'good', c.state = 'good');
  end if;
  -- Clean: what is 29 days old while a newer good copy is there, and what is left of failed tries. One at a time.
  select * into o from copies x where x.store_id is not null and x.deleted_at is null and x.id <> c.id
    and (x.state = 'failed' or x.state = 'good' and x.day <= night.dubai()::date - 29 and x.started_at < c.started_at)
  order by x.started_at limit 1;
  if o.id is null then
    update copies set step = 'end', step_at = clock_timestamp() where id = c.id;
    return null;
  end if;
  return jsonb_build_object('do', 'remove', 'id', o.id, 'store', o.store_id, 'tag', o.tag);
end;
$$;

-- What became of that step.
create function night.done(p_copy uuid, p_pass uuid, p_did jsonb) returns void
language plpgsql security definer set search_path = night as $$
declare
  c copies;
  v_next text;
begin
  select * into c from copies where id = p_copy and pass = p_pass and step <> 'end' for update;
  if c.id is null then
    return;
  end if;
  v_next := c.step;
  if c.step = 'open' and p_did ->> 'do' = 'open' then
    update copies set store_id = (p_did ->> 'store')::bigint where id = c.id;
    v_next := 'parts';
  elsif c.step = 'parts' and p_did ->> 'do' in ('rows', 'pictures') then
    update parts set asset = (p_did ->> 'asset')::bigint, size = (p_did ->> 'size')::bigint, locked = p_did ->> 'locked', body = '' where n = (p_did ->> 'n')::int;
    if not exists (select 1 from parts where asset is null) then v_next := 'seal'; end if;
  elsif c.step = 'seal' and p_did ->> 'do' = 'seal' then
    insert into parts (n, kind, body, print, rows, asset, size, locked)
    values (0, 'rows', '', '', 0, (p_did ->> 'asset')::bigint, (p_did ->> 'size')::bigint, p_did ->> 'locked')
    on conflict (n) do update set asset = excluded.asset, size = excluded.size, locked = excluded.locked;
    v_next := 'check';
  elsif c.step = 'check' and p_did ->> 'do' = 'check' then
    update copies set state = 'good', done_at = clock_timestamp(), bytes = (select sum(size) from parts) where id = c.id returning * into c;
    perform night.empty();
    insert into public.health_log (kind, ok, detail)
    values ('backup', true, round(c.bytes / 1048576.0, 1) || ' MB, ' || c.rows || ' rows, ' || (c.parts + 1) || ' files');
    update settings set missed_told_at = null where id;
    v_next := 'ping';
  elsif c.step = 'ping' and p_did ->> 'do' = 'ping' then
    update copies set outside = case when (p_did ->> 'told')::boolean then 'told' else 'not_told' end where id = c.id;
    v_next := case when c.state = 'good' then 'clean' else 'end' end;
  elsif c.step = 'clean' and p_did ->> 'do' = 'remove' then
    update copies set deleted_at = clock_timestamp() where id = (p_did ->> 'id')::uuid and id <> c.id;
  else
    return;
  end if;
  update copies set step = v_next, step_at = clock_timestamp(), tries = 0 where id = c.id;
  if c.state = 'working' and c.started_at < clock_timestamp() - interval '10 minutes' then
    perform night.give_up(c.id, 'not finished after 10 minutes');
  elsif v_next <> 'end' then
    perform night.call(c.id);
  end if;
end;
$$;

-- The step did not work: twice more, then this try is over. A good copy stays good.
create function night.failed(p_copy uuid, p_pass uuid, p_why text) returns void
language plpgsql security definer set search_path = night as $$
declare
  c copies;
begin
  select * into c from copies where id = p_copy and pass = p_pass and step <> 'end' for update;
  if c.id is null then
    return;
  end if;
  if c.tries < 2 then
    update copies set tries = tries + 1, step_at = clock_timestamp() where id = c.id;
    perform night.call(c.id);
  elsif c.state = 'working' then
    perform night.give_up(c.id, p_why);
  else
    update copies set step = 'end', why = left(p_why, 200), outside = coalesce(outside, 'not_told') where id = c.id;
  end if;
end;
$$;

revoke all on all tables in schema night from public, anon, authenticated, service_role;
revoke all on all functions in schema night from public, anon, authenticated, service_role;
grant usage on schema night to saloqo_night;
grant execute on function night.next(uuid, uuid), night.done(uuid, uuid, jsonb), night.failed(uuid, uuid, text) to saloqo_night;

-- ── The owner, in Supabase's SQL editor ─────────────────────────────────────────────────────────────────────────────
-- select night.new_password();  Made here, shown this once. From then on the job runs every night.
create function night.new_password() returns text
language plpgsql set search_path = night, public, extensions as $$
declare
  v_password text := encode(gen_random_bytes(24), 'hex');
begin
  execute format('alter role saloqo_night login password %L', public.scram_secret(v_password, gen_random_bytes(16)));
  perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'saloqo_night';
  update night.settings set on_since = coalesce(on_since, now()) where id;
  return v_password;
end;
$$;
-- select night.stop();  No more copies and no more warnings. The copies in the store stay.
create function night.stop() returns void
language plpgsql set search_path = night as $$
begin
  alter role saloqo_night nologin password null;
  perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'saloqo_night';
  update settings set on_since = null, missed_told_at = null where id;
  update copies set state = case when state = 'working' then 'failed' else state end, step = 'end', why = case when state = 'working' then 'stopped' else why end where step <> 'end';
  perform night.empty();
end;
$$;
revoke all on function night.new_password(), night.stop() from public, anon, authenticated, service_role;

-- 5:15, 6:15 and 7:15 AM in Dubai: the second and third only when there is no good copy yet.
select cron.schedule('night-copy', '15 1-3 * * *', $$select night.begin()$$);
select cron.schedule('night-copy-watch', '*/5 * * * *', $$select night.watch()$$);

-- ── Warnings by email (plan-alert) ──────────────────────────────────────────────────────────────────────────────────
-- missed: the last try of the morning failed, or 26 hours without a good copy (48 for the first one); once a day.
-- key: 14 days before the store's key ends, once for each last day. space: the database holds 200 MB or more; once a week.
create function night.warnings() returns setof text
language sql stable security definer set search_path = night as $$
  with s as (select * from settings where on_since is not null),
       g as (select max(done_at) as at from copies where state = 'good' and deleted_at is null),
       l as (select * from copies order by started_at desc limit 1)
  select 'missed' from s, g where (s.missed_told_at is null or s.missed_told_at < now() - interval '24 hours')
    and (coalesce(g.at + interval '26 hours', s.on_since + interval '48 hours') < now()
         or exists (select 1 from l where l.state = 'failed' and l.day = night.dubai()::date and night.dubai()::time > '07:30'
                    and not exists (select 1 from copies x where x.state = 'good' and x.day = l.day)))
  union all
  select 'key' from s where s.key_ends_on - 14 <= night.dubai()::date and s.key_told_for is distinct from s.key_ends_on
  union all
  select 'space' from s where pg_database_size(current_database()) >= 200 * 1048576::bigint and (s.space_told_at is null or s.space_told_at < now() - interval '7 days')
$$;
revoke all on function night.warnings() from public, anon, authenticated, service_role;

create function public.claim_copy_warnings() returns table (kind text, data jsonb, admin_emails text[])
language plpgsql security definer set search_path = public as $$
declare
  w text[] := array(select night.warnings());
begin
  update night.settings set missed_told_at = case when 'missed' = any(w) then now() else missed_told_at end,
    key_told_for = case when 'key' = any(w) then key_ends_on else key_told_for end,
    space_told_at = case when 'space' = any(w) then now() else space_told_at end where id;
  return query
  select k, jsonb_build_object('last_good', (select max(c.done_at) from night.copies c where c.state = 'good'), 'since', (select on_since from night.settings),
      'why', (select c.why from night.copies c where c.state = 'failed' order by c.started_at desc limit 1),
      'key_ends_on', (select key_ends_on from night.settings), 'mb', round(pg_database_size(current_database()) / 1048576.0)),
    (select array_agg(au.email::text order by au.email) from platform_admins pa join auth.users au on au.id = pa.user_id where au.email is not null)
  from unnest(w) k;
end;
$$;
create function public.unclaim_copy_warning(p_kind text) returns void
language sql security definer set search_path = public as $$
  update night.settings set missed_told_at = case when p_kind = 'missed' then null else missed_told_at end,
    key_told_for = case when p_kind = 'key' then null else key_told_for end, space_told_at = case when p_kind = 'space' then null else space_told_at end where id
$$;
create function public.copy_warning_due() returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from night.warnings()) $$;
revoke all on function public.claim_copy_warnings(), public.unclaim_copy_warning(text), public.copy_warning_due() from public, anon, authenticated;
grant execute on function public.claim_copy_warnings(), public.unclaim_copy_warning(text) to service_role;

-- plan-alert is also called for these.
do $$
declare
  was text := pg_get_functiondef('public.dispatch_plan_alerts()'::regprocedure);
  old text := 'and not public.backup_missed()';
begin
  if (length(was) - length(replace(was, old, ''))) / length(old) <> 1 then
    raise exception 'dispatch_plan_alerts is not as expected';
  end if;
  execute replace(was, old, old || '
         and not public.copy_warning_due()');
end $$;

-- ── Console → Service → "Nightly Copy" ──────────────────────────────────────────────────────────────────────────────
create function public.admin_night_copies() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (select jsonb_build_object('on', s.on_since is not null, 'paused_until', case when s.paused_until > now() then s.paused_until end, 'key_ends_on', s.key_ends_on,
      'used_mb', round(pg_database_size(current_database()) / 1048576.0), 'warn_mb', 200, 'limit_mb', 500,
      'stored', (select count(*) from night.copies c where c.state = 'good' and c.deleted_at is null),
      'oldest', (select min(c.day) from night.copies c where c.state = 'good' and c.deleted_at is null),
      'last', (select jsonb_build_object('at', c.done_at, 'tables', c.tables, 'rows', c.rows, 'parts', c.parts, 'mb', round(c.bytes / 1048576.0, 1), 'outside', c.outside)
               from night.copies c where c.state = 'good' order by c.done_at desc limit 1),
      'nights', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at desc) from
        (select c.id, c.started_at, c.state, c.by_hand, c.why, c.deleted_at from night.copies c order by c.started_at desc limit 31) x), '[]'::jsonb))
    from night.settings s);
end;
$$;
-- For an update that goes live: at most 24 hours, then it goes on by itself. 0 = go on now.
create function public.admin_night_pause(p_hours int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_hours is null or p_hours not between 0 and 24 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update night.settings set paused_until = case when p_hours > 0 then now() + make_interval(hours => p_hours) end where id;
  perform public.platform_audit_write(case when p_hours > 0 then 'night_copy:pause' else 'night_copy:resume' end, null, null, null, jsonb_build_object('hours', p_hours));
end;
$$;
create function public.admin_night_key(p_ends_on date) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_before date := (select key_ends_on from night.settings);
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_ends_on is null or p_ends_on not between night.dubai()::date + 1 and night.dubai()::date + 366 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update night.settings set key_ends_on = p_ends_on where id;
  perform public.platform_audit_write('night_copy:key', null, null, jsonb_build_object('ends_on', v_before), jsonb_build_object('ends_on', p_ends_on));
end;
$$;
create function public.admin_night_now() returns text
language plpgsql security definer set search_path = public as $$
declare
  v text;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v := night.begin(true);
  if v = 'started' then
    perform public.platform_audit_write('night_copy:now', null, null, null, null);
  end if;
  return v;
end;
$$;
revoke all on function public.admin_night_copies(), public.admin_night_pause(int), public.admin_night_key(date), public.admin_night_now() from public, anon;
grant execute on function public.admin_night_copies(), public.admin_night_pause(int), public.admin_night_key(date), public.admin_night_now() to authenticated;
