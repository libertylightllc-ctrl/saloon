begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'customers'::text t, array['avoid_products','offers_yes_on','offers_yes_by','offers_stopped_on'] c union all select 'platform_settings', array['offers_day_on','papers_until'];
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
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ declare u date; begin
  select papers_until into u from platform_settings where id;
  if u is distinct from (now() at time zone 'Asia/Dubai')::date + 30 then raise exception 'NOTHING SAVED, the date: %', u; end if;
  if (select offers_day_on from platform_settings where id) then raise exception 'NOTHING SAVED, offers'; end if;
  if exists (select 1 from pg_policies where schemaname='storage' and policyname='documents by login type: upload') or not exists (select 1 from pg_policies where schemaname='storage' and policyname='documents by login type: read') then raise exception 'NOTHING SAVED, the rules for the store'; end if;
  if (select count(*) from pg_constraint where conname='customer_flags_reason_list' and not convalidated) <> 1 then raise exception 'NOTHING SAVED, the list of reasons'; end if;
  return jsonb_build_object('download until', u);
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20270102000252' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- The Safe Way, file 2 of 2: closes the old ways. Only after the new app is live.
--   No new copy, no number of a paper, no new allergy text for a person, and a mark on a customer only with a reason from the list.
-- What is saved stays as it is: nothing is changed or deleted here. Pets keep their own "Allergies".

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
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

-- ── 1. No new health text about a person, and no old warning lost ────────────────────────────────────────────────────────────────
create function public.customer_no_health() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('saloqo.keep_customer', true), '') = '1' then
    return new;   -- two customers become one: both old texts stay
  end if;
  if (nullif(btrim(new.allergies), '') is not null and (tg_op = 'INSERT' or new.allergies is distinct from old.allergies))
     or ('allergy' = any (new.risk_flags) and (tg_op = 'INSERT' or not 'allergy' = any (old.risk_flags))) then
    raise exception 'allergies_closed' using errcode = '22023';
  end if;
  -- An old note, or its alert alone, goes only when a product to avoid is written: also from an app that was still open, or a
  -- direct change. A customer deleted on request takes everything along. Qatar writes no products, so nothing waits there.
  if tg_op = 'UPDATE' and nullif(btrim(new.avoid_products), '') is null and new.deleted_at is null
     and ((old.allergies is not null and nullif(btrim(new.allergies), '') is null)
          or ('allergy' = any (old.risk_flags) and not coalesce('allergy' = any (new.risk_flags), false)))
     and (select country_code from businesses where id = new.business_id) is distinct from 'QA' then
    raise exception 'avoid_first' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger customers_no_health before insert or update of allergies, risk_flags on public.customers
  for each row execute function public.customer_no_health();
revoke execute on function public.customer_no_health() from public, anon, authenticated;

-- A file from another app: the column stays out.
select pg_temp.patch('public.import_customer(public.imports,uuid,integer,jsonb)',
  $o$  v_allergies text := case when v_country <> 'QA' then nullif(btrim(coalesce(r ->> 'allergies', '')), '') end;$o$,
  $n$  v_allergies text;   -- never from a file any more$n$);

-- Undo of an import leaves an old allergy note, and its alert, where they are.
select pg_temp.patch('public.import_undo(uuid)',
  $o$      risk_flags = case when md5(allergies) = f.filled ->> 'allergies' and f.filled @> '{"flag": true}'
                        then array_remove(risk_flags, 'allergy') else risk_flags end,
      allergies = case when md5(allergies) = f.filled ->> 'allergies' then null else allergies end,
$o$, '');

-- ── 2. Marks on customers: a reason from the list ───────────────────────────────────────────────────────────────────
-- "not valid": a text written before today stays; every new one is checked.
alter table public.customer_flags add constraint customer_flags_reason_list
  check (reason in ('missed_visits', 'late_cancellation', 'other')) not valid;
select pg_temp.patch('public.set_customer_flag(uuid,uuid,text,text)',
  $o$  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
$o$, $n$  if v_reason not in ('missed_visits', 'late_cancellation', 'other') then
    raise exception 'reason_from_list' using errcode = '22023';
  end if;
$n$,
  $o$c.name || ' (' || v_reason || ')',$o$, $n$c.name || ' (' || replace(v_reason, '_', ' ') || ')',$n$);
-- The history says "missed visits" in words, so a customer deleted on request loses the words there too.
select pg_temp.patch('public.forget_flags(uuid,uuid)',
  $o$summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),$o$,
  $n$summary = replace(replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'), replace(coalesce(before ->> 'reason', after ->> 'reason'), '_', ' '), '—'),$n$);

-- ── 3. Papers: no copy, no number ───────────────────────────────────────────────────────────────────────────────────
drop policy "documents by login type: upload" on storage.objects;
create or replace function public.attach_document_evidence(p_document uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
create or replace function public.attach_wps_evidence(p_line uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
  $o$  foreach k in array$o$, $n$  if v_path is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  foreach k in array$n$);
select pg_temp.patch('public.save_document(jsonb)',
  $o$  if v_type is null or v_holder not in$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_type is null or v_holder not in$n$);
select pg_temp.patch('public.update_document(jsonb)',
  $o$  if v_expires < v_issued then$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null and btrim(p ->> 'number') is distinct from d.number then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_expires < v_issued then$n$);

-- The kind message to salons with old copies: 30 days from today. After it nothing is deleted by itself.
update public.platform_settings set papers_until = (now() at time zone 'Asia/Dubai')::date + 30 where id;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20270102000253', 'safe_way_close', array[$hist$-- The Safe Way, file 2 of 2: closes the old ways. Only after the new app is live.
--   No new copy, no number of a paper, no new allergy text for a person, and a mark on a customer only with a reason from the list.
-- What is saved stays as it is: nothing is changed or deleted here. Pets keep their own "Allergies".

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
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

-- ── 1. No new health text about a person, and no old warning lost ────────────────────────────────────────────────────────────────
create function public.customer_no_health() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('saloqo.keep_customer', true), '') = '1' then
    return new;   -- two customers become one: both old texts stay
  end if;
  if (nullif(btrim(new.allergies), '') is not null and (tg_op = 'INSERT' or new.allergies is distinct from old.allergies))
     or ('allergy' = any (new.risk_flags) and (tg_op = 'INSERT' or not 'allergy' = any (old.risk_flags))) then
    raise exception 'allergies_closed' using errcode = '22023';
  end if;
  -- An old note, or its alert alone, goes only when a product to avoid is written: also from an app that was still open, or a
  -- direct change. A customer deleted on request takes everything along. Qatar writes no products, so nothing waits there.
  if tg_op = 'UPDATE' and nullif(btrim(new.avoid_products), '') is null and new.deleted_at is null
     and ((old.allergies is not null and nullif(btrim(new.allergies), '') is null)
          or ('allergy' = any (old.risk_flags) and not coalesce('allergy' = any (new.risk_flags), false)))
     and (select country_code from businesses where id = new.business_id) is distinct from 'QA' then
    raise exception 'avoid_first' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger customers_no_health before insert or update of allergies, risk_flags on public.customers
  for each row execute function public.customer_no_health();
revoke execute on function public.customer_no_health() from public, anon, authenticated;

-- A file from another app: the column stays out.
select pg_temp.patch('public.import_customer(public.imports,uuid,integer,jsonb)',
  $o$  v_allergies text := case when v_country <> 'QA' then nullif(btrim(coalesce(r ->> 'allergies', '')), '') end;$o$,
  $n$  v_allergies text;   -- never from a file any more$n$);

-- Undo of an import leaves an old allergy note, and its alert, where they are.
select pg_temp.patch('public.import_undo(uuid)',
  $o$      risk_flags = case when md5(allergies) = f.filled ->> 'allergies' and f.filled @> '{"flag": true}'
                        then array_remove(risk_flags, 'allergy') else risk_flags end,
      allergies = case when md5(allergies) = f.filled ->> 'allergies' then null else allergies end,
$o$, '');

-- ── 2. Marks on customers: a reason from the list ───────────────────────────────────────────────────────────────────
-- "not valid": a text written before today stays; every new one is checked.
alter table public.customer_flags add constraint customer_flags_reason_list
  check (reason in ('missed_visits', 'late_cancellation', 'other')) not valid;
select pg_temp.patch('public.set_customer_flag(uuid,uuid,text,text)',
  $o$  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
$o$, $n$  if v_reason not in ('missed_visits', 'late_cancellation', 'other') then
    raise exception 'reason_from_list' using errcode = '22023';
  end if;
$n$,
  $o$c.name || ' (' || v_reason || ')',$o$, $n$c.name || ' (' || replace(v_reason, '_', ' ') || ')',$n$);
-- The history says "missed visits" in words, so a customer deleted on request loses the words there too.
select pg_temp.patch('public.forget_flags(uuid,uuid)',
  $o$summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),$o$,
  $n$summary = replace(replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'), replace(coalesce(before ->> 'reason', after ->> 'reason'), '_', ' '), '—'),$n$);

-- ── 3. Papers: no copy, no number ───────────────────────────────────────────────────────────────────────────────────
drop policy "documents by login type: upload" on storage.objects;
create or replace function public.attach_document_evidence(p_document uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
create or replace function public.attach_wps_evidence(p_line uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
  $o$  foreach k in array$o$, $n$  if v_path is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  foreach k in array$n$);
select pg_temp.patch('public.save_document(jsonb)',
  $o$  if v_type is null or v_holder not in$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_type is null or v_holder not in$n$);
select pg_temp.patch('public.update_document(jsonb)',
  $o$  if v_expires < v_issued then$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null and btrim(p ->> 'number') is distinct from d.number then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_expires < v_issued then$n$);

-- The kind message to salons with old copies: 30 days from today. After it nothing is deleted by itself.
update public.platform_settings set papers_until = (now() at time zone 'Asia/Dubai')::date + 30 where id;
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
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('customers_no_health');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,a.k) <> 'storage/objects/documents by login type: upload';
  if d is not null then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.trgs())<>(select count(*)+1 from _t) or (select count(*) from pg_temp.pic())<>(select count(*)+0 from _a) then raise exception 'NOTHING SAVED, triggers or tables not as planned'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+1 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po-1 from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('attach_document_evidence','attach_wps_evidence','customer_no_health','forget_flags','import_customer','import_undo','save_document','set_customer_flag','sign_hygiene_log','update_document');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
commit;
select 'APPLIED' as result, (select s from _held) as held_seconds, (select j from _said) as said;
