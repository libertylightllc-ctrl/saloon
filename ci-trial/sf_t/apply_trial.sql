begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select ''::text t, array['x'] c;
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
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ begin
  if (select string_agg(column_name, ' ') from (select unnest(proargnames[2:]) column_name from pg_proc where oid='public.take_booking_reminders(int)'::regprocedure) x) not like '%salon' then raise exception 'NOTHING SAVED, the reminder has no salon name'; end if;
  return jsonb_build_object('reminders waiting now', (select count(*) from public.booking_reminders_due()));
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000244' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- Short small fixes (owner, 29 Dec 2026). No table, no column and no saved record changes: only three functions.
-- 1. Home's low and out-of-stock names stand in a fixed order: the quantity, then the name.
-- 2. The reminder a customer asked for has the salon's name as its title.
-- 3. "Wrong Address?": an address put right by the correct-email function is not counted as confirmed.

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

-- ── 1. Stock names on Home ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.dashboard_today(uuid)',
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'low')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'low')$n$,
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'out')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'out')$n$);

-- ── 2. The reminder's title ─────────────────────────────────────────────────────────────────────────────────────────
-- As in file 241, with the salon's name beside each reminder. An older sender does not read it and works as before.
drop function public.take_booking_reminders(int);
create function public.take_booking_reminders(p_limit int default 100)
returns table (id uuid, kind text, start_at timestamptz, timezone text, token text, language text, web jsonb, ttl int, salon text)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select p.id from booking_push p where p.id in (select d.id from public.booking_reminders_due() d)
    order by p.next_try_at nulls first, p.created_at limit greatest(p_limit, 1) for update skip locked
  ), due as materialized (
    select d.* from public.booking_reminders_due() d join picked on picked.id = d.id
  ), taken as (
    update booking_push p
    set tries = case when p.tries >= 4 then 1 else p.tries + 1 end, next_try_at = now() + interval '2 minutes'
    from due d where p.id = d.id
    returning p.id, d.kind, d.start_at, d.tz, d.token, p.language, p.endpoint, p.p256dh, p.auth, p.business_id
  )
  select t.id, t.kind, t.start_at, t.tz, t.token, t.language, jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth),
         greatest(300, extract(epoch from least(t.start_at, ((now() at time zone t.tz)::date + time '21:00') at time zone t.tz) - now()))::int,
         (select b.name from businesses b where b.id = t.business_id)
  from taken t
$$;
revoke execute on function public.take_booking_reminders(int) from public, anon, authenticated;
grant execute on function public.take_booking_reminders(int) to service_role;

-- ── 3. An address put right is not a confirmed one ──────────────────────────────────────────────────────────────────
-- Changed through the links to both inboxes, the new address was waiting in "email_change" first. Any other change (Wrong
-- Address?, or by hand in Supabase) proves nothing about the inbox: the owner gets the link.
select pg_temp.patch('public.on_user_email_confirmed()',
  $o$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null then$o$,
  $n$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null and lower(old.email_change) = lower(new.email) then$n$);
revoke execute on function public.email_confirmed(uuid) from public, anon, authenticated;
grant execute on function public.email_confirmed(uuid) to service_role;

-- The sign-in service answers a taken address with a general error, so "Wrong Address?" asks first.
create function public.email_taken(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(p_email) or lower(email_change) = lower(p_email));
$$;
revoke execute on function public.email_taken(text) from public, anon, authenticated;
grant execute on function public.email_taken(text) to service_role;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000245', 'short_fixes', array[$hist$-- Short small fixes (owner, 29 Dec 2026). No table, no column and no saved record changes: only three functions.
-- 1. Home's low and out-of-stock names stand in a fixed order: the quantity, then the name.
-- 2. The reminder a customer asked for has the salon's name as its title.
-- 3. "Wrong Address?": an address put right by the correct-email function is not counted as confirmed.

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

-- ── 1. Stock names on Home ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.dashboard_today(uuid)',
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'low')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'low')$n$,
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'out')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'out')$n$);

-- ── 2. The reminder's title ─────────────────────────────────────────────────────────────────────────────────────────
-- As in file 241, with the salon's name beside each reminder. An older sender does not read it and works as before.
drop function public.take_booking_reminders(int);
create function public.take_booking_reminders(p_limit int default 100)
returns table (id uuid, kind text, start_at timestamptz, timezone text, token text, language text, web jsonb, ttl int, salon text)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select p.id from booking_push p where p.id in (select d.id from public.booking_reminders_due() d)
    order by p.next_try_at nulls first, p.created_at limit greatest(p_limit, 1) for update skip locked
  ), due as materialized (
    select d.* from public.booking_reminders_due() d join picked on picked.id = d.id
  ), taken as (
    update booking_push p
    set tries = case when p.tries >= 4 then 1 else p.tries + 1 end, next_try_at = now() + interval '2 minutes'
    from due d where p.id = d.id
    returning p.id, d.kind, d.start_at, d.tz, d.token, p.language, p.endpoint, p.p256dh, p.auth, p.business_id
  )
  select t.id, t.kind, t.start_at, t.tz, t.token, t.language, jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth),
         greatest(300, extract(epoch from least(t.start_at, ((now() at time zone t.tz)::date + time '21:00') at time zone t.tz) - now()))::int,
         (select b.name from businesses b where b.id = t.business_id)
  from taken t
$$;
revoke execute on function public.take_booking_reminders(int) from public, anon, authenticated;
grant execute on function public.take_booking_reminders(int) to service_role;

-- ── 3. An address put right is not a confirmed one ──────────────────────────────────────────────────────────────────
-- Changed through the links to both inboxes, the new address was waiting in "email_change" first. Any other change (Wrong
-- Address?, or by hand in Supabase) proves nothing about the inbox: the owner gets the link.
select pg_temp.patch('public.on_user_email_confirmed()',
  $o$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null then$o$,
  $n$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null and lower(old.email_change) = lower(new.email) then$n$);
revoke execute on function public.email_confirmed(uuid) from public, anon, authenticated;
grant execute on function public.email_confirmed(uuid) to service_role;

-- The sign-in service answers a taken address with a general error, so "Wrong Address?" asks first.
create function public.email_taken(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(p_email) or lower(email_change) = lower(p_email));
$$;
revoke execute on function public.email_taken(text) from public, anon, authenticated;
grant execute on function public.email_taken(text) to service_role;
$hist$]);
create temp table _said (j jsonb);
do $chk$
declare d text;
begin
  insert into _said select pg_temp.job_live();
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('') and b.h='0:' and a.h is null);
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.trgs())<>(select count(*)+0 from _t) or (select count(*) from pg_temp.pic())<>(select count(*)+0 from _a) then raise exception 'NOTHING SAVED, triggers or tables not as planned'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+1 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('dashboard_today','email_taken','on_user_email_confirmed','take_booking_reminders');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
do $end$ begin raise exception 'SAVE TRIAL OK, ROLLING BACK [HELD % s; files %; %]', (select s from _held), (select count(*) from supabase_migrations.schema_migrations), (select j from _said); end $end$;
rollback;
