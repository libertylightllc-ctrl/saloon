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
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '20s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20270102000253' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
  if (select count(*) from test_salons where test) = 0 then raise exception 'no test salon'; end if;
end $busy$;
set local transaction_timeout = '8s';
create temp table _t0 as select clock_timestamp() as t0;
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

create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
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
do $after254$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'after254: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'cancel_appointment,cancel_group,cancel_series,create_branch,create_business,nothing_to_avoid,public_booking_cancel,wps_status' then raise exception 'after254: functions that differ: %', d; end if;
  if exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) g on g.n=f.n where f.r is distinct from g.r) then raise exception 'after254: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'after254: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'nothing_to_avoid' then raise exception 'after254: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after254: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after254: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'after254: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'after254: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'after254: triggers: %', d; end if;
  perform pg_temp.job_live();
end $after254$;
create temp table _tr (j jsonb);
do $tries$
declare b uuid; br uuid; own uuid; desk uuid; c uuid; v uuid; got text; n_ok int := 0; bells int; z record; w int := 0;  cut int;
begin
  select m.business_id, m.user_id, o.user_id, (select id from branches where business_id=m.business_id order by created_at limit 1) into b, desk, own, br
    from members m join businesses y on y.id=m.business_id join subscriptions s on s.business_id=y.id join members o on o.business_id=y.id and o.role='owner' and o.active and o.user_id is not null
    where m.role in ('manager','cashier') and m.active and m.user_id is not null and y.closed_at is null and coalesce(greatest(s.free_until, s.paid_until) >= current_date, s.access_type='comp')
      and exists (select 1 from member_branches mb where mb.member_id=m.id and mb.branch_id=(select id from branches where business_id=m.business_id order by created_at limit 1)) and exists (select 1 from test_salons ts where ts.test and ts.business_id=y.id) and not exists (select 1 from members q where q.business_id=y.id and q.active and q.user_id in (select user_id from members p where p.active and p.user_id is not null and not exists (select 1 from test_salons ts where ts.test and ts.business_id=p.business_id))) order by y.created_at limit 1;
  if b is null then raise exception 'no TEST salon to try it on'; end if;
  select (settings ->> 'cancel_cutoff_hours')::int into cut from branches where id=br;
  insert into customers (business_id, name) values (b, 'Dry Run One') returning id into c;
  for z in select * from (values ('salon', 'held', 'refund', 1, 'refunded'), ('customer', 'held', 'forfeit', 0, 'forfeited'), (null, 'held', 'forfeit', 0, 'forfeited'), ('salon', 'none', 'none', 0, 'none'), ('salon', 'refunded', 'none', 0, 'refunded')) t(who, st, want, bell, after) loop
    insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min, deposit_minor, deposit_method, deposit_status)
      values (b, br, c, 'Dry Run One', 'app', 'booked', now() + interval '2 hours', public.branch_today(br), 30, case when z.st='none' then 0 else 2000 end, case when z.st='none' then null else 'card' end::payment_method, z.st::deposit_status) returning id into v;
    perform set_config('request.jwt.claims', json_build_object('sub', desk, 'role', 'authenticated')::text, true); perform set_config('role','authenticated',true);
    if z.who is null then got := public.cancel_appointment(p_id => v, p_reason => 'Dry run', p_refund_deposit => false, p_approval => null); else got := public.cancel_appointment(v, 'Dry run', p_by => z.who); end if;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select count(*) into bells from notifications n join members m on m.id=n.member_id where n.type='advance_returned' and n.entity_id=v and m.role='owner' and m.user_id=own;
    if got <> z.want or bells <> z.bell or not exists (select 1 from appointments a where a.id=v and a.status='cancelled' and a.deposit_status::text=z.after and a.cancelled_by is not distinct from z.who) then raise exception 'try % %: % bells %', z.who, z.st, got, bells; end if;
    if (select count(*) from audit_log where entity_id=v and summary like '%gave back%') <> z.bell then raise exception 'history of % %', z.who, z.st; end if;
    n_ok := n_ok + 1;
  end loop;
  if exists (select 1 from customers where id=c and (no_show_count<>0 or risk_flags<>'{}')) or exists (select 1 from customer_flags where customer_id=c) then raise exception 'a mark on the customer'; end if; n_ok := n_ok + 1;
  -- Nothing To Avoid
  perform set_config('saloqo.keep_customer','1',true); update customers set risk_flags='{allergy}' where id=c; perform set_config('saloqo.keep_customer','',true);
  perform set_config('request.jwt.claims', json_build_object('sub', own, 'role', 'authenticated')::text, true); perform set_config('role','authenticated',true);
  perform public.nothing_to_avoid(br, c); perform set_config('role','postgres',true);
  if (select risk_flags from customers where id=c) <> '{}' then raise exception 'nothing to avoid'; end if; n_ok := n_ok + 1;
  raise exception 'UNDO THE TRIES %', jsonb_build_object('tries right', n_ok, 'salon is a test', exists (select 1 from test_salons ts where ts.test and ts.business_id=b));
exception when raise_exception then
  if sqlerrm not like 'UNDO THE TRIES %' then raise; end if; insert into _tr values (substr(sqlerrm, 16)::jsonb);
end $tries$;
do $wps$ declare z record; n int := 0; j jsonb; begin
  for z in select distinct on (m.business_id) m.business_id bb, m.user_id uu from members m where m.role='owner' and m.active and m.user_id is not null and exists (select 1 from test_salons ts where ts.test and ts.business_id=m.business_id) order by m.business_id, m.created_at loop
    perform set_config('request.jwt.claims', json_build_object('sub', z.uu, 'role', 'authenticated')::text, true); perform set_config('role','authenticated',true);
    j := public.wps_status(z.bb); perform set_config('role','postgres',true);
    if (j ->> 'required')::int > (j ->> 'salaries')::int or (j ->> 'period') not in (to_char(now() at time zone 'Asia/Dubai','YYYY-MM'), to_char((now() at time zone 'Asia/Dubai') - interval '1 month','YYYY-MM')) then raise exception 'wps %', j; end if; n := n + 1;
  end loop; perform set_config('request.jwt.claims','',true); update _tr set j = _tr.j || jsonb_build_object('wps for owners', n) where true;
end $wps$;
do $aftertries$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'aftertries: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'cancel_appointment,cancel_group,cancel_series,create_branch,create_business,nothing_to_avoid,public_booking_cancel,wps_status' then raise exception 'aftertries: functions that differ: %', d; end if;
  if exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) g on g.n=f.n where f.r is distinct from g.r) then raise exception 'aftertries: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'aftertries: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'nothing_to_avoid' then raise exception 'aftertries: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'aftertries: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'aftertries: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'aftertries: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'aftertries: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'aftertries: triggers: %', d; end if;
  perform pg_temp.job_live();
end $aftertries$;
-- The new column stays, so nothing a salon wrote is lost. The app before it does not read it.
drop function public.cancel_appointment(uuid, text, boolean, uuid, text);
drop function public.cancel_group(uuid, text, boolean, uuid, text);
drop function public.cancel_series(uuid, text, text);
drop function public.nothing_to_avoid(uuid, uuid);
CREATE OR REPLACE FUNCTION public.cancel_appointment(p_id uuid, p_reason text, p_refund_deposit boolean DEFAULT false, p_approval uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_cutoff int := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  v_outcome text := 'none';
begin
  if a.status not in ('booked', 'waiting') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = p_id;
  if a.deposit_status = 'held' then
    v_outcome := case when now() < a.scheduled_at - make_interval(hours => v_cutoff) or public.salon_changed_hours(a) then 'refund' else 'forfeit' end;
    if v_outcome = 'forfeit' and coalesce(p_refund_deposit, false) then
      perform public.give_deposit_back(a, m, p_reason, p_approval);
      v_outcome := 'refund';
    end if;
    perform public.settle_deposit(a, m.id, v_outcome);
  end if;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
    'Cancelled ' || coalesce(a.customer_name, 'guest') || ': ' || btrim(p_reason));
  return v_outcome;
end;
$function$;
CREATE OR REPLACE FUNCTION public.cancel_group(p_group uuid, p_reason text, p_refund_deposit boolean DEFAULT false, p_approval uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_refund_deposit, p_approval);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_out;
end;
$function$;
CREATE OR REPLACE FUNCTION public.cancel_series(p_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    v_one := public.cancel_appointment(v_id, p_reason);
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
$function$;
CREATE OR REPLACE FUNCTION public.create_branch(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members;
  f branches;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_mode salon_mode;
  v_id uuid;
begin
  select * into m from members where business_id = v_business and user_id = auth.uid() and active and role = 'owner';
  if m.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.require_plan(v_business);
  if char_length(v_name) not between 2 and 60 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if exists (select 1 from branches where business_id = v_business and lower(name) = lower(v_name)) then
    raise exception 'branch_name_taken' using errcode = '23505';
  end if;
  if (select count(*) from branches where business_id = v_business) >= 20 then
    raise exception 'too_many_branches' using errcode = '22023';
  end if;
  select * into f from branches where business_id = v_business order by created_at, id limit 1;
  v_mode := coalesce(nullif(p ->> 'mode', '')::salon_mode, f.mode);
  -- Its own moment (not the transaction's), so the salon's first branch is always the one it started with.
  insert into branches (business_id, name, mode, address, phone, opening_hours, vat_mode, trn, tax_name, tax_rate_bps,
                        tax_inclusive, tax_id_label, legal_name, tax2_name, tax2_rate_bps, logo_path, settings, created_at)
  values (v_business, v_name, v_mode, nullif(btrim(coalesce(p ->> 'address', '')), ''),
          nullif(btrim(coalesce(p ->> 'phone', '')), ''), f.opening_hours, f.vat_mode, f.trn, f.tax_name, f.tax_rate_bps,
          f.tax_inclusive, f.tax_id_label, f.legal_name, f.tax2_name, f.tax2_rate_bps, f.logo_path,
          coalesce(f.settings, '{}'::jsonb) - 'opening_cash_set' - 'opening_stock_set', clock_timestamp())
  returning id into v_id;
  insert into member_branches (member_id, branch_id) values (m.id, v_id);
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_id, m.id, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  elsif exists (select 1 from branch_week_hours w where w.branch_id = f.id) then
    perform public.first_week_hours(v_business, v_id, m.id,
      (select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'hours', w.hours)) from branch_week_hours w where w.branch_id = f.id),
      coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = f.id order by r.from_date desc limit 1), 0));
  end if;
  insert into stock_levels (item_id, branch_id, qty) select i.id, v_id, 0 from inventory_items i where i.business_id = v_business;
  insert into sale_counters (branch_id) values (v_id);
  if v_mode = 'ladies' then
    insert into rooms (business_id, branch_id, name, kind) values
      (v_business, v_id, 'Spa room 1', 'room'), (v_business, v_id, 'Spa room 2', 'room');
  elsif v_mode = 'wellness' then
    insert into rooms (business_id, branch_id, name, kind) values
      (v_business, v_id, 'Treatment room 1', 'room'), (v_business, v_id, 'Treatment room 2', 'room');
  end if;
  perform public.write_audit(v_business, v_id, m.id, 'create', 'branch', v_id, 'Added the branch ' || v_name);
  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.create_business(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_business uuid;
  v_branch uuid;
  v_member uuid;
  v_mode salon_mode := (p ->> 'mode')::salon_mode;
  v_vat vat_mode := coalesce(nullif(p ->> 'vat_mode', ''), 'off')::vat_mode;
  v_cash bigint := coalesce((p ->> 'opening_cash_minor')::bigint, 0);
  v_code text;
  v_country text := upper(coalesce(nullif(btrim(p ->> 'country_code'), ''), 'AE'));
  v_currency text := upper(coalesce(nullif(btrim(p ->> 'currency'), ''), case when v_country = 'AE' then 'AED' end));
  v_timezone text := coalesce(nullif(btrim(p ->> 'timezone'), ''), case when v_country = 'AE' then 'Asia/Dubai' end);
  v_tax_rate numeric := coalesce((p ->> 'tax_rate_bps')::numeric, case when v_country = 'AE' then 500 else 0 end);
  v_tax2_rate numeric := coalesce((p ->> 'tax2_rate_bps')::numeric, 0);
  v_region text := coalesce(btrim(p ->> 'tax_region'), '');
  pr tax_country_profiles;
  rg tax_regions;
  v_us_rate numeric := nullif(p ->> 'us_combined_rate', '')::numeric;
  v_lang text := nullif(btrim(p ->> 'receipt_language'), '');
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  -- One setup at a time per owner: a double tap or a retry after a timeout must not create two
  -- salons (both requests would pass the check below before either had committed).
  perform pg_advisory_xact_lock(hashtextextended('create_business:' || v_user::text, 0));
  if exists (select 1 from members where user_id = v_user) then
    raise exception 'already_has_business' using errcode = '23505';
  end if;
  if v_mode is null then
    raise exception 'mode_required' using errcode = '22023';
  end if;
  if v_cash < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- Any country: its currency, time zone and sales tax (rate, name, included in prices or added on top). The UAE
  -- tax number (TRN) is 15 digits; elsewhere a tax number is optional and free-form.
  if v_country !~ '^[A-Z]{2}$' or coalesce(v_currency, '') !~ '^[A-Z]{3}$'
     or not exists (select 1 from pg_timezone_names where name = v_timezone) then
    raise exception 'invalid_country' using errcode = '22023';
  end if;
  if v_tax_rate not between 0 and 3000 or v_tax_rate <> round(v_tax_rate, 1) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  -- A second tax beside the first (Canada's PST, RST or QST) needs a name; the province picked, a two-letter code.
  if v_tax2_rate not between 0 and 3000 or v_tax2_rate <> round(v_tax2_rate, 1) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if v_tax2_rate > 0 and nullif(btrim(p ->> 'tax2_name'), '') is null then
    raise exception 'tax2_name_required' using errcode = '22023';
  end if;
  if v_region !~ '^([A-Z]{2})?$' then
    raise exception 'unknown_setting: tax_region' using errcode = '22023';
  end if;
  -- Tax by country (brief B8): the province or state where the country needs one; the US combined rate. A tax number
  -- that doesn't match its country's format is a warning in the app, never a refusal (brief B7).
  select * into pr from tax_country_profiles where country_code = v_country;
  select * into rg from tax_regions where country_code = v_country and region_code = nullif(v_region, '');
  if v_region <> '' and rg.region_code is null and pr.needs_region then
    raise exception 'unknown_setting: tax_region' using errcode = '22023';
  end if;
  if v_us_rate is not null and (v_us_rate not between 0 and 20 or v_us_rate <> round(v_us_rate, 3)) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if v_lang is not null and v_lang not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then
    raise exception 'unknown_setting: receipt_language' using errcode = '22023';
  end if;

  -- Two salons signing up at the same moment can draw the same free code; the second draws again.
  for attempt in 1..5 loop
    v_code := public.unique_business_code(p ->> 'business_name');
    begin
      insert into businesses (name, code, created_by, is_demo, country_code, currency, timezone)
      values (btrim(p ->> 'business_name'), v_code, v_user, coalesce((p ->> 'is_demo')::boolean, false) and coalesce(auth.jwt() ->> 'role', '') = 'service_role',
              v_country, v_currency, v_timezone)
      returning id into v_business;
      exit;
    exception when unique_violation then
      if attempt = 5 then
        raise;
      end if;
    end;
  end loop;

  insert into branches (business_id, name, mode, address, phone, opening_hours, vat_mode, trn, tax_name, tax_rate_bps,
                        tax_inclusive, tax_id_label, tax2_name, tax2_rate_bps, settings, tax_region, tax_id_2,
                        us_combined_rate, us_services_taxed, receipt_language, receipt_language_2)
  values (
    v_business,
    coalesce(nullif(btrim(p ->> 'branch_name'), ''), btrim(p ->> 'business_name')),
    v_mode,
    nullif(btrim(p ->> 'address'), ''),
    nullif(btrim(p ->> 'phone'), ''),
    coalesce(p -> 'opening_hours', '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}'::jsonb),
    v_vat,
    case when v_vat = 'on' then nullif(btrim(p ->> 'trn'), '') end,
    coalesce(nullif(btrim(p ->> 'tax_name'), ''), 'VAT'),
    v_tax_rate,
    -- Prices include tax: fixed by the country where the law decides (all but India), else the owner's choice.
    case when pr.prices_include_tax_locked then pr.prices_include_tax_default
         else coalesce((p ->> 'tax_inclusive')::boolean, pr.prices_include_tax_default, true) end,
    coalesce(nullif(btrim(p ->> 'tax_id_label'), ''), case when v_country = 'AE' then 'TRN' else 'Tax ID' end),
    case when v_tax2_rate > 0 then left(btrim(p ->> 'tax2_name'), 20) end,
    v_tax2_rate,
    jsonb_strip_nulls(jsonb_build_object('tax_region', nullif(v_region, ''))) || jsonb_build_object(
      'waiting_target_min', 10, 'cancel_cutoff_hours', 12, 'default_deposit_minor', 0,
      'staff_can_sell', false, 'block_insufficient_stock', false,
      'tax_confirmed', true, 'opening_cash_set', v_cash > 0
    ),
    rg.region_code,
    case when v_vat = 'on' then nullif(upper(btrim(p ->> 'tax_id_2')), '') end,
    coalesce(v_us_rate, rg.default_rate),
    coalesce((p ->> 'us_services_taxed')::boolean, rg.services_taxed_default, false),
    coalesce(v_lang, rg.receipt_language_default, pr.receipt_language_default, 'en'),
    case when v_lang is null then coalesce(rg.receipt_language_2_default, pr.receipt_language_2_default)
         else nullif(btrim(p ->> 'receipt_language_2'), '') end
  )
  returning id into v_branch;

  insert into members (business_id, user_id, role, display_name, default_branch_id)
  values (v_business, v_user, 'owner', coalesce(nullif(btrim(p ->> 'owner_name'), ''), 'Owner'), v_branch)
  returning id into v_member;
  insert into member_branches (member_id, branch_id) values (v_member, v_branch);
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_branch, v_member, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  end if;

  perform public.seed_system_accounts(v_business);
  insert into periods (business_id, month) values (v_business, to_char(public.branch_today(v_branch), 'YYYY-MM'));
  -- The starter list in the owner's language, as setup sends it (Batch 2, item 8); English when it sends none.
  perform public.seed_mode_catalogue(v_business, v_branch, v_mode,
    case when jsonb_typeof(p -> 'starter_names') = 'object' then p -> 'starter_names' else '{}'::jsonb end);
  insert into sale_counters (branch_id) values (v_branch);

  if v_cash > 0 then
    perform public.post_journal(v_business, v_branch, public.branch_today(v_branch), 'opening_cash', v_branch,
      'Opening cash', v_member,
      jsonb_build_array(jsonb_build_object('account', 'cash', 'debit', v_cash),
                        jsonb_build_object('account', 'owner_equity', 'credit', v_cash)));
  end if;

  perform public.write_audit(v_business, v_branch, v_member, 'create', 'business', v_business,
    'Set up ' || btrim(p ->> 'business_name'));

  return jsonb_build_object('business_id', v_business, 'branch_id', v_branch, 'member_id', v_member, 'code', v_code);
end;
$function$;
CREATE OR REPLACE FUNCTION public.public_booking_cancel(p_token text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
  v_cutoff int;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token for update;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if a.status <> 'booked' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  v_cutoff := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  if now() > a.scheduled_at - make_interval(hours => v_cutoff) and not public.salon_changed_hours(a) and a.approval is distinct from 'waiting' then
    raise exception 'too_late_to_cancel' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = 'Cancelled online by the customer', updated_at = now()
  where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, null, 'update', 'appointment', a.id,
    'Cancelled online by ' || coalesce(a.customer_name, 'the customer'));
end;
$function$;
CREATE OR REPLACE FUNCTION public.wps_status(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r payroll_runs;
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into r from payroll_runs where business_id = p_business and status <> 'generated' order by period desc limit 1;
  return jsonb_build_object(
    'period', r.period,
    'required', (select count(*) from payroll_lines where run_id = r.id and wps_status <> 'na'),
    'proven', (select count(*) from payroll_lines where run_id = r.id and wps_status = 'proven'),
    'target_pct', 85);
end;
$function$;
revoke execute on function public.cancel_appointment(uuid, text, boolean, uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid, text, boolean, uuid) to authenticated;
revoke execute on function public.cancel_group(uuid, text, boolean, uuid) from public, anon;
grant execute on function public.cancel_group(uuid, text, boolean, uuid) to authenticated;
revoke execute on function public.cancel_series(uuid, text) from public, anon;
grant execute on function public.cancel_series(uuid, text) to authenticated;
do $back254$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'back254: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from null then raise exception 'back254: functions that differ: %', d; end if;
  if exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) g on g.n=f.n where f.r is distinct from g.r) then raise exception 'back254: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'back254: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from null then raise exception 'back254: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back254: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back254: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back254: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back254: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back254: triggers: %', d; end if;
  
end $back254$;
do $end$ begin
  raise exception 'DRY RUN OK, ROLLING BACK [bookings held % s in all; file 254 in % s; tables % with % rows the same; functions %; %; the way back tried: all functions as before]', (select round(extract(epoch from clock_timestamp()-t0)::numeric,2) from _t0), (select s from _held), (select count(*) from _a), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select j from _tr);
end $end$;
rollback;
