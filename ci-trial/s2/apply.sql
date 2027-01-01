begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'appointments'::text t, array['cancelled_by'] c;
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
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ declare f text; begin
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='appointments' and column_name='cancelled_by' and is_nullable='YES') <> 1 then raise exception 'NOTHING SAVED, the column'; end if;
  if exists (select 1 from appointments where cancelled_by is not null) then raise exception 'NOTHING SAVED, an old visit got an answer'; end if;
  foreach f in array array['public.cancel_appointment(uuid,text,boolean,uuid,text)','public.cancel_group(uuid,text,boolean,uuid,text)','public.cancel_series(uuid,text,text)','public.nothing_to_avoid(uuid,uuid)'] loop
    if has_function_privilege('anon',f,'execute') or not has_function_privilege('authenticated',f,'execute') then raise exception 'NOTHING SAVED, rights of %', f; end if;
  end loop;
  if (select prosrc from pg_proc where oid='public.create_branch(jsonb)'::regprocedure) not like '%{"cancel_cutoff_hours": 24}%' or (select prosrc from pg_proc where oid='public.create_business(jsonb)'::regprocedure) not like '%''cancel_cutoff_hours'', 24%' then raise exception 'NOTHING SAVED, 24 hours'; end if;
  if exists (select 1 from branches where settings ->> 'cancel_cutoff_hours' = '24') then raise exception 'NOTHING SAVED, a branch got another number'; end if;
  return jsonb_build_object('ok', true);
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20270102000253' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- Small update (owner, 1 January 2027): one file, before the new app. Today's app keeps working with it.
--   1. "Who cancels?" When the salon cancels, the advance payment always goes back in full, at any time. Could the salon have
--      kept it, the owner gets a bell alert and the history says so.
--   2. New salons and new branches start with 24 hours for a free cancellation (our suggestion). Branches that are here keep
--      their own number.
--   3. "Nothing To Avoid": takes the old alert "Allergy" off a customer, only when there is no old allergy text.
--   4. WPS in Compliance shows last month (or this one), not the newest old payroll.
-- Nothing that is saved is changed or deleted.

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

-- ── 1. Who cancels ──────────────────────────────────────────────────────────────────────────────────────────────────
-- Empty for visits cancelled before today, and by an app that is still open from before.
alter table public.appointments add column cancelled_by text
  constraint appointments_cancelled_by_check check (cancelled_by in ('customer', 'salon'));

-- As before, with p_by. The rule of the salon counts only when the customer cancels.
drop function public.cancel_appointment(uuid, text, boolean, uuid);
create function public.cancel_appointment(p_id uuid, p_reason text, p_refund_deposit boolean default false,
                                          p_approval uuid default null, p_by text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_cutoff int := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  v_outcome text := 'none';
  v_late boolean := false;   -- too late for a free cancellation: the salon could keep the money
  v_who text;
  v_money text;
begin
  if a.status not in ('booked', 'waiting') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_by is not null and p_by not in ('customer', 'salon') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), cancelled_by = p_by, updated_at = now() where id = p_id;
  if a.deposit_status = 'held' then
    v_late := now() >= a.scheduled_at - make_interval(hours => v_cutoff) and not public.salon_changed_hours(a);
    v_outcome := case when p_by = 'salon' or not v_late then 'refund' else 'forfeit' end;
    if v_outcome = 'forfeit' and coalesce(p_refund_deposit, false) then
      perform public.give_deposit_back(a, m, p_reason, p_approval);
      v_outcome := 'refund';
    end if;
    perform public.settle_deposit(a, m.id, v_outcome);
  end if;
  if p_by = 'salon' and v_late and a.deposit_minor > 0 then
    -- No approval is asked. The owner is told who cancelled, which customer and how much (not when they did it themselves).
    v_who := coalesce(public.group_label(a.group_id), a.customer_name);
    v_money := public.fmt_money(a.deposit_minor, (select currency from businesses where id = a.business_id));
    perform public.notify(a.business_id, a.branch_id, array['owner']::member_role[], 'advance_returned', 'Advance payment given back: ' || v_money,
      coalesce(v_who, 'Guest') || ' · cancelled for the salon by ' || m.display_name, 'appointment', a.id,
      jsonb_strip_nulls(jsonb_build_object('customer', v_who, 'by', m.display_name, 'amount_minor', a.deposit_minor)), 'advance_returned:' || a.id);
    perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
      'The salon cancelled ' || coalesce(v_who, 'guest') || ' and gave back ' || v_money || ' it could have kept: ' || btrim(p_reason));
  else
    perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
      case when p_by = 'salon' then 'The salon cancelled ' else 'Cancelled ' end || coalesce(a.customer_name, 'guest') || ': ' || btrim(p_reason));
  end if;
  return v_outcome;
end;
$$;

-- A group of pets or people: the same answer for all of them.
drop function public.cancel_group(uuid, text, boolean, uuid);
create function public.cancel_group(p_group uuid, p_reason text, p_refund_deposit boolean default false, p_approval uuid default null,
                                    p_by text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_refund_deposit, p_approval, p_by);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_out;
end;
$$;

-- This one and all after it.
drop function public.cancel_series(uuid, text);
create function public.cancel_series(p_id uuid, p_reason text, p_by text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  perform public.require_can(a.branch_id, 'noShowOrCancel');
  if a.series_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  for v_id in select id from appointments where series_id = a.series_id and scheduled_at >= a.scheduled_at and status in ('booked', 'waiting')
              order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_by => p_by);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
    -- The team is told once, about the first one.
    perform set_config('saloqo.quiet_alerts', 'on', true);
  end loop;
  perform set_config('saloqo.quiet_alerts', 'off', true);
  if n = 0 then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  return jsonb_build_object('cancelled', n, 'deposit', v_out);
end;
$$;

-- The customer's own button on the private booking page (only in time, so the money goes back as before).
select pg_temp.patch('public.public_booking_cancel(text)',
  $o$cancel_reason = 'Cancelled online by the customer', updated_at = now()$o$,
  $n$cancel_reason = 'Cancelled online by the customer', cancelled_by = 'customer', updated_at = now()$n$);

-- ── 2. 24 hours for a new salon ─────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_business(jsonb)', $o$'cancel_cutoff_hours', 12$o$, $n$'cancel_cutoff_hours', 24$n$);

-- A new branch takes the settings of the first branch, but not its hours for a free cancellation: 24.
select pg_temp.patch('public.create_branch(jsonb)', $o$- 'opening_cash_set' - 'opening_stock_set'$o$,
  $n$- 'opening_cash_set' - 'opening_stock_set' || '{"cancel_cutoff_hours": 24}'::jsonb$n$);

-- ── 3. Nothing To Avoid ─────────────────────────────────────────────────────────────────────────────────────────────
create function public.nothing_to_avoid(p_branch uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  c customers;
  v_keep text := coalesce(current_setting('saloqo.keep_customer', true), '');
begin
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if nullif(btrim(c.allergies), '') is not null then
    raise exception 'avoid_first' using errcode = '22023';   -- an old text stays until a product is written
  end if;
  if not ('allergy' = any (c.risk_flags)) then
    return;   -- already off (two people tapped it)
  end if;
  perform set_config('saloqo.keep_customer', '1', true);
  update customers set risk_flags = array_remove(risk_flags, 'allergy') where id = c.id;
  perform set_config('saloqo.keep_customer', v_keep, true);
  perform public.write_audit(m.business_id, p_branch, m.id, 'edit', 'customer', c.id, 'Nothing to avoid for ' || c.name);
end;
$$;

revoke execute on function public.cancel_appointment(uuid, text, boolean, uuid, text), public.cancel_group(uuid, text, boolean, uuid, text),
  public.cancel_series(uuid, text, text), public.nothing_to_avoid(uuid, uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid, text, boolean, uuid, text), public.cancel_group(uuid, text, boolean, uuid, text),
  public.cancel_series(uuid, text, text), public.nothing_to_avoid(uuid, uuid) to authenticated;

-- ── 4. WPS: the right month ─────────────────────────────────────────────────────────────────────────────────────────
-- It showed the newest approved payroll, however old. Salaries are paid after the month, so the page is about last month; once
-- this month's payroll is approved, about this one. Without a payroll for it there is nothing to count.
create or replace function public.wps_status(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date;
  v_period text;
  v_run uuid;
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select (now() at time zone timezone)::date into v_today from businesses where id = p_business;
  select period, id into v_period, v_run from payroll_runs
  where business_id = p_business and status <> 'generated'
    and period in (to_char(v_today, 'YYYY-MM'), to_char(v_today - interval '1 month', 'YYYY-MM'))
  order by period desc limit 1;
  return jsonb_build_object(
    'period', coalesce(v_period, to_char(v_today - interval '1 month', 'YYYY-MM')),
    'salaries', (select count(*) from payroll_lines where run_id = v_run),
    'required', (select count(*) from payroll_lines where run_id = v_run and wps_status <> 'na'),
    'proven', (select count(*) from payroll_lines where run_id = v_run and wps_status = 'proven'),
    'target_pct', 85);
end;
$$;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20270103000254', 'salon_cancels', array[$hist$-- Small update (owner, 1 January 2027): one file, before the new app. Today's app keeps working with it.
--   1. "Who cancels?" When the salon cancels, the advance payment always goes back in full, at any time. Could the salon have
--      kept it, the owner gets a bell alert and the history says so.
--   2. New salons and new branches start with 24 hours for a free cancellation (our suggestion). Branches that are here keep
--      their own number.
--   3. "Nothing To Avoid": takes the old alert "Allergy" off a customer, only when there is no old allergy text.
--   4. WPS in Compliance shows last month (or this one), not the newest old payroll.
-- Nothing that is saved is changed or deleted.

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

-- ── 1. Who cancels ──────────────────────────────────────────────────────────────────────────────────────────────────
-- Empty for visits cancelled before today, and by an app that is still open from before.
alter table public.appointments add column cancelled_by text
  constraint appointments_cancelled_by_check check (cancelled_by in ('customer', 'salon'));

-- As before, with p_by. The rule of the salon counts only when the customer cancels.
drop function public.cancel_appointment(uuid, text, boolean, uuid);
create function public.cancel_appointment(p_id uuid, p_reason text, p_refund_deposit boolean default false,
                                          p_approval uuid default null, p_by text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_cutoff int := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  v_outcome text := 'none';
  v_late boolean := false;   -- too late for a free cancellation: the salon could keep the money
  v_who text;
  v_money text;
begin
  if a.status not in ('booked', 'waiting') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_by is not null and p_by not in ('customer', 'salon') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), cancelled_by = p_by, updated_at = now() where id = p_id;
  if a.deposit_status = 'held' then
    v_late := now() >= a.scheduled_at - make_interval(hours => v_cutoff) and not public.salon_changed_hours(a);
    v_outcome := case when p_by = 'salon' or not v_late then 'refund' else 'forfeit' end;
    if v_outcome = 'forfeit' and coalesce(p_refund_deposit, false) then
      perform public.give_deposit_back(a, m, p_reason, p_approval);
      v_outcome := 'refund';
    end if;
    perform public.settle_deposit(a, m.id, v_outcome);
  end if;
  if p_by = 'salon' and v_late and a.deposit_minor > 0 then
    -- No approval is asked. The owner is told who cancelled, which customer and how much (not when they did it themselves).
    v_who := coalesce(public.group_label(a.group_id), a.customer_name);
    v_money := public.fmt_money(a.deposit_minor, (select currency from businesses where id = a.business_id));
    perform public.notify(a.business_id, a.branch_id, array['owner']::member_role[], 'advance_returned', 'Advance payment given back: ' || v_money,
      coalesce(v_who, 'Guest') || ' · cancelled for the salon by ' || m.display_name, 'appointment', a.id,
      jsonb_strip_nulls(jsonb_build_object('customer', v_who, 'by', m.display_name, 'amount_minor', a.deposit_minor)), 'advance_returned:' || a.id);
    perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
      'The salon cancelled ' || coalesce(v_who, 'guest') || ' and gave back ' || v_money || ' it could have kept: ' || btrim(p_reason));
  else
    perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
      case when p_by = 'salon' then 'The salon cancelled ' else 'Cancelled ' end || coalesce(a.customer_name, 'guest') || ': ' || btrim(p_reason));
  end if;
  return v_outcome;
end;
$$;

-- A group of pets or people: the same answer for all of them.
drop function public.cancel_group(uuid, text, boolean, uuid);
create function public.cancel_group(p_group uuid, p_reason text, p_refund_deposit boolean default false, p_approval uuid default null,
                                    p_by text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_refund_deposit, p_approval, p_by);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_out;
end;
$$;

-- This one and all after it.
drop function public.cancel_series(uuid, text);
create function public.cancel_series(p_id uuid, p_reason text, p_by text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  perform public.require_can(a.branch_id, 'noShowOrCancel');
  if a.series_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  for v_id in select id from appointments where series_id = a.series_id and scheduled_at >= a.scheduled_at and status in ('booked', 'waiting')
              order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_by => p_by);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
    -- The team is told once, about the first one.
    perform set_config('saloqo.quiet_alerts', 'on', true);
  end loop;
  perform set_config('saloqo.quiet_alerts', 'off', true);
  if n = 0 then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  return jsonb_build_object('cancelled', n, 'deposit', v_out);
end;
$$;

-- The customer's own button on the private booking page (only in time, so the money goes back as before).
select pg_temp.patch('public.public_booking_cancel(text)',
  $o$cancel_reason = 'Cancelled online by the customer', updated_at = now()$o$,
  $n$cancel_reason = 'Cancelled online by the customer', cancelled_by = 'customer', updated_at = now()$n$);

-- ── 2. 24 hours for a new salon ─────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_business(jsonb)', $o$'cancel_cutoff_hours', 12$o$, $n$'cancel_cutoff_hours', 24$n$);

-- A new branch takes the settings of the first branch, but not its hours for a free cancellation: 24.
select pg_temp.patch('public.create_branch(jsonb)', $o$- 'opening_cash_set' - 'opening_stock_set'$o$,
  $n$- 'opening_cash_set' - 'opening_stock_set' || '{"cancel_cutoff_hours": 24}'::jsonb$n$);

-- ── 3. Nothing To Avoid ─────────────────────────────────────────────────────────────────────────────────────────────
create function public.nothing_to_avoid(p_branch uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  c customers;
  v_keep text := coalesce(current_setting('saloqo.keep_customer', true), '');
begin
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if nullif(btrim(c.allergies), '') is not null then
    raise exception 'avoid_first' using errcode = '22023';   -- an old text stays until a product is written
  end if;
  if not ('allergy' = any (c.risk_flags)) then
    return;   -- already off (two people tapped it)
  end if;
  perform set_config('saloqo.keep_customer', '1', true);
  update customers set risk_flags = array_remove(risk_flags, 'allergy') where id = c.id;
  perform set_config('saloqo.keep_customer', v_keep, true);
  perform public.write_audit(m.business_id, p_branch, m.id, 'edit', 'customer', c.id, 'Nothing to avoid for ' || c.name);
end;
$$;

revoke execute on function public.cancel_appointment(uuid, text, boolean, uuid, text), public.cancel_group(uuid, text, boolean, uuid, text),
  public.cancel_series(uuid, text, text), public.nothing_to_avoid(uuid, uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid, text, boolean, uuid, text), public.cancel_group(uuid, text, boolean, uuid, text),
  public.cancel_series(uuid, text, text), public.nothing_to_avoid(uuid, uuid) to authenticated;

-- ── 4. WPS: the right month ─────────────────────────────────────────────────────────────────────────────────────────
-- It showed the newest approved payroll, however old. Salaries are paid after the month, so the page is about last month; once
-- this month's payroll is approved, about this one. Without a payroll for it there is nothing to count.
create or replace function public.wps_status(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date;
  v_period text;
  v_run uuid;
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select (now() at time zone timezone)::date into v_today from businesses where id = p_business;
  select period, id into v_period, v_run from payroll_runs
  where business_id = p_business and status <> 'generated'
    and period in (to_char(v_today, 'YYYY-MM'), to_char(v_today - interval '1 month', 'YYYY-MM'))
  order by period desc limit 1;
  return jsonb_build_object(
    'period', coalesce(v_period, to_char(v_today - interval '1 month', 'YYYY-MM')),
    'salaries', (select count(*) from payroll_lines where run_id = v_run),
    'required', (select count(*) from payroll_lines where run_id = v_run and wps_status <> 'na'),
    'proven', (select count(*) from payroll_lines where run_id = v_run and wps_status = 'proven'),
    'target_pct', 85);
end;
$$;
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
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') <> '';
  if d is not null then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.trgs())<>(select count(*)+0 from _t) or (select count(*) from pg_temp.pic())<>(select count(*)+0 from _a) then raise exception 'NOTHING SAVED, triggers or tables not as planned'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+1 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('cancel_appointment','cancel_group','cancel_series','create_branch','create_business','public_booking_cancel','wps_status','nothing_to_avoid');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
commit;
select 'APPLIED' as result, (select s from _held) as held_seconds, (select j from _said) as said;
