begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select null::text t, null::text[] c where false;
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
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns();
create temp table _n as select (select count(*) from supabase_migrations.schema_migrations) n, (select count(*) from cron.job) cj, (select count(*) from pg_policies) po;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create temp table _t as select * from pg_temp.trgs(); create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000238' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- A visit started by mistake (the owner's plan of 27 Dec 2026, all 7 choices agreed). Until now a started visit could only be
-- finished with a bill. Two ways out, for the owner and managers only, in every plan:
--   put_back_visit         as if Start was never tapped
--   cancel_started_visit   it should not be here at all; needs a reason
-- Neither writes money, stock, a package, points or commission: all of that happens when the bill is made. So a visit with a bill
-- is refused, also when the bill was refunded. A held deposit is money: such a visit is put back first, then cancelled the usual
-- way. No new table, no new column, and no old row is changed by this file.

-- What both check first. Holds the visit, so a bill made at the same moment comes before or after, never in between.
create function public.started_visit(p_id uuid) returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
begin
  if m.role not in ('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.sale_id is not null or exists (select 1 from sales s where s.appointment_id = a.id) then
    raise exception 'visit_has_bill' using errcode = '22023';
  end if;
  if a.status <> 'in_progress' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if a.ready_at is not null or a.picked_up_at is not null then
    raise exception 'visit_is_ready' using errcode = '22023';
  end if;
  if exists (select 1 from home_visits h where h.appointment_id = a.id and h.done_at is not null) then
    raise exception 'visit_is_done' using errcode = '22023';
  end if;
  return a;
end;
$$;

-- Put Back. A booking that was started without Check In is "booked" again; everyone else is waiting again. Start writes the
-- check-in time itself when there was none, so the two times are then the same. The deposit and the people stay.
create function public.put_back_visit(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.started_visit(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_booked boolean := a.source <> 'walk_in' and (a.checked_in_at is null or a.checked_in_at = a.started_at);
begin
  update appointments set
    status = case when v_booked then 'booked' else 'waiting' end::appointment_status,
    checked_in_at = case when v_booked then null else checked_in_at end,
    started_at = null, bath_started_at = null, bath_ended_at = null, groom_started_at = null,
    -- A walk-in nobody had, taken by a stylist with this same Start: nobody's again. Its lines never got a name.
    employee_id = case when a.source = 'walk_in' and a.pet_id is null
                         and exists (select 1 from appointment_services l where l.appointment_id = a.id)
                         and not exists (select 1 from appointment_services l where l.appointment_id = a.id and l.employee_id is not null)
                       then null else employee_id end,
    -- A visit of an earlier day has not "waited too long" now.
    wait_notified_at = case when a.business_date < public.branch_today(a.branch_id) then coalesce(wait_notified_at, now()) else wait_notified_at end,
    updated_at = now()
  where id = a.id;
  update home_visits set arrived_at = null where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Put back ' || coalesce(a.customer_name, 'guest') || ', started '
    || to_char(coalesce(a.started_at, a.updated_at) at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI'));
end;
$$;

-- Cancel Visit. The start time stays on the visit: that is how the list knows it was cancelled after it was started. The stylist
-- and the front desk get the alert of any cancelled booking; the customer gets nothing by itself.
create function public.cancel_started_visit(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.started_visit(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
begin
  if a.deposit_status = 'held' then
    raise exception 'visit_has_deposit' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Cancelled the started visit of ' || coalesce(a.customer_name, 'guest') || ' ('
    || to_char(coalesce(a.started_at, a.updated_at) at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): ' || btrim(p_reason));
end;
$$;

revoke all on function public.started_visit(uuid), public.put_back_visit(uuid), public.cancel_started_visit(uuid, text) from public, anon, authenticated;
grant execute on function public.put_back_visit(uuid), public.cancel_started_visit(uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000239', 'started_by_mistake', array[$hist$-- A visit started by mistake (the owner's plan of 27 Dec 2026, all 7 choices agreed). Until now a started visit could only be
-- finished with a bill. Two ways out, for the owner and managers only, in every plan:
--   put_back_visit         as if Start was never tapped
--   cancel_started_visit   it should not be here at all; needs a reason
-- Neither writes money, stock, a package, points or commission: all of that happens when the bill is made. So a visit with a bill
-- is refused, also when the bill was refunded. A held deposit is money: such a visit is put back first, then cancelled the usual
-- way. No new table, no new column, and no old row is changed by this file.

-- What both check first. Holds the visit, so a bill made at the same moment comes before or after, never in between.
create function public.started_visit(p_id uuid) returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
begin
  if m.role not in ('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.sale_id is not null or exists (select 1 from sales s where s.appointment_id = a.id) then
    raise exception 'visit_has_bill' using errcode = '22023';
  end if;
  if a.status <> 'in_progress' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if a.ready_at is not null or a.picked_up_at is not null then
    raise exception 'visit_is_ready' using errcode = '22023';
  end if;
  if exists (select 1 from home_visits h where h.appointment_id = a.id and h.done_at is not null) then
    raise exception 'visit_is_done' using errcode = '22023';
  end if;
  return a;
end;
$$;

-- Put Back. A booking that was started without Check In is "booked" again; everyone else is waiting again. Start writes the
-- check-in time itself when there was none, so the two times are then the same. The deposit and the people stay.
create function public.put_back_visit(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.started_visit(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_booked boolean := a.source <> 'walk_in' and (a.checked_in_at is null or a.checked_in_at = a.started_at);
begin
  update appointments set
    status = case when v_booked then 'booked' else 'waiting' end::appointment_status,
    checked_in_at = case when v_booked then null else checked_in_at end,
    started_at = null, bath_started_at = null, bath_ended_at = null, groom_started_at = null,
    -- A walk-in nobody had, taken by a stylist with this same Start: nobody's again. Its lines never got a name.
    employee_id = case when a.source = 'walk_in' and a.pet_id is null
                         and exists (select 1 from appointment_services l where l.appointment_id = a.id)
                         and not exists (select 1 from appointment_services l where l.appointment_id = a.id and l.employee_id is not null)
                       then null else employee_id end,
    -- A visit of an earlier day has not "waited too long" now.
    wait_notified_at = case when a.business_date < public.branch_today(a.branch_id) then coalesce(wait_notified_at, now()) else wait_notified_at end,
    updated_at = now()
  where id = a.id;
  update home_visits set arrived_at = null where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Put back ' || coalesce(a.customer_name, 'guest') || ', started '
    || to_char(coalesce(a.started_at, a.updated_at) at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI'));
end;
$$;

-- Cancel Visit. The start time stays on the visit: that is how the list knows it was cancelled after it was started. The stylist
-- and the front desk get the alert of any cancelled booking; the customer gets nothing by itself.
create function public.cancel_started_visit(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.started_visit(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
begin
  if a.deposit_status = 'held' then
    raise exception 'visit_has_deposit' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Cancelled the started visit of ' || coalesce(a.customer_name, 'guest') || ' ('
    || to_char(coalesce(a.started_at, a.updated_at) at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): ' || btrim(p_reason));
end;
$$;

revoke all on function public.started_visit(uuid), public.put_back_visit(uuid), public.cancel_started_visit(uuid, text) from public, anon, authenticated;
grant execute on function public.put_back_visit(uuid), public.cancel_started_visit(uuid, text) to authenticated;
$hist$]);
do $chk$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('') and b.h='0:' and a.h is null);
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  if (select count(*) from advanced_features) <> (select split_part(h,':',1)::int + 0 from _a where tbl='advanced_features') then raise exception 'NOTHING SAVED, plan features'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('','');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  
  if (select count(*) from pg_temp.pic()) <> (select count(*)+0 from _a) or (select count(*) from pg_temp.fns()) <> (select count(*)+3 from _f) or (select count(*) from cron.job) <> (select cj from _n)
     or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po + 0 from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('cancel_started_visit','put_back_visit','started_visit');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
select (select s from _held) as held_seconds, (select count(*) from supabase_migrations.schema_migrations) as files;
rollback;
