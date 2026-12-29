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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000241' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- Old visits nobody closed (the owner's answers, 28 Dec 2026). Every plan. Nothing is closed or counted by itself.
--   1. Completed, No Bill: the owner or a manager, with a reason, only for a visit from an earlier day and never with a deposit.
--   2. A walk-in from an earlier day is never a no-show. ("Left" needs nothing new: it is a cancelled visit with that reason.)
--   3. Undo No-show on a later day: the owner or a manager, with a reason. The front desk as now, on the same day only.
--   4. The bill of an old visit is dated today, as now, and also keeps the day of the visit.
--   5. Pets Due: a visit left open on an earlier day no longer hides the pet.
--   6. Closing an old visit sends no "Booking cancelled" alert.
--   7. A visit completed without a bill counts on its own day: visits, last visit, the stylist's services and the reports.
-- No row is changed.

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

-- ── 1. Completed, No Bill ───────────────────────────────────────────────────────────────────────────────────────────
-- No sale, no money, no stock, no commission and no visit used from a package. The reason is in the history.
create function public.complete_without_bill(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  -- The day of the visit, never today; who closed it and when is in the history.
  v_end timestamptz := a.scheduled_at + coalesce(a.duration_min, 0) * interval '1 minute';
begin
  if m.role not in ('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.status not in ('booked', 'waiting', 'in_progress') or a.sale_id is not null or a.approval is not distinct from 'waiting'
     or a.business_date >= public.branch_today(a.branch_id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if a.deposit_status = 'held' then
    raise exception 'visit_has_deposit' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update appointments set status = 'completed', completed_at = v_end, updated_at = now() where id = a.id;
  -- One visit more for the customer; several pets or guests of one booking are one visit. "Last visit" never goes back.
  if a.customer_id is not null and (a.group_id is null or not exists (
       select 1 from appointments o where o.group_id = a.group_id and o.id <> a.id and o.status = 'completed')) then
    update customers set visit_count = visit_count + 1, last_visit_at = greatest(last_visit_at, a.scheduled_at) where id = a.customer_id;
  end if;
  update home_visits set done_at = coalesce(done_at, v_end) where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Completed without a bill: ' || coalesce(a.customer_name, 'guest') || ' ('
    || to_char(a.scheduled_at at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): ' || btrim(p_reason));
end;
$$;

-- ── 2. A walk-in from an earlier day is never a no-show ─────────────────────────────────────────────────────────────
-- "All No-show" for several pets or guests goes through the same function.
select pg_temp.patch('public.mark_no_show(uuid, boolean, uuid, text)',
  $o$  if a.status not in ('booked', 'waiting') then
$o$, $n$  if a.status not in ('booked', 'waiting') or (a.source = 'walk_in' and a.business_date < public.branch_today(a.branch_id)) then
$n$);

-- ── 3. Undo No-show ─────────────────────────────────────────────────────────────────────────────────────────────────
-- The same function with a reason that may be left out, so the app that is live now goes on working. The visit is open again:
-- from an earlier day it is back under "Not Closed".
do $do$
declare
  v_def text := pg_get_functiondef('public.undo_no_show(uuid)'::regprocedure);
  v_edits text[] := array[
    $o$undo_no_show(p_id uuid)$o$, $n$undo_no_show(p_id uuid, p_reason text DEFAULT NULL::text)$n$,
    $o$  v_status appointment_status;
$o$, $n$  v_status appointment_status;
  v_later boolean := a.business_date <> public.branch_today(a.branch_id);
$n$,
    $o$  if a.status <> 'no_show' or a.business_date <> public.branch_today(a.branch_id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
$o$, $n$  if a.status <> 'no_show' or (v_later and m.role not in ('owner', 'manager')) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_later and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
$n$,
    $o$    'Undid no-show for ' || coalesce(a.customer_name, 'guest'));$o$, $n$    'Undid no-show for ' || coalesce(a.customer_name, 'guest')
    || case when v_later then ' (' || to_char(a.scheduled_at at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): '
                              || btrim(p_reason) else '' end);$n$];
begin
  for i in 1 .. array_length(v_edits, 1) by 2 loop
    if (length(v_def) - length(replace(v_def, v_edits[i], ''))) <> length(v_edits[i]) then
      raise exception 'undo_no_show is not the version this file was written for: %', left(v_edits[i], 80);
    end if;
    v_def := replace(v_def, v_edits[i], v_edits[i + 1]);
  end loop;
  drop function public.undo_no_show(uuid);
  execute v_def;
end;
$do$;

-- ── 4. The day of the visit on the bill ─────────────────────────────────────────────────────────────────────────────
-- Written with everything else the receipt keeps. The sale, the books, the reports and the commission stay on today's date.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards);
$o$, $n$                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards)
    || case when a.business_date < v_today then jsonb_build_object('visit_date', a.business_date) else '{}'::jsonb end;
$n$);

-- ── 5. Pets Due ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- A pet that is here today is left out, as now; one left open on an earlier day is not here.
select pg_temp.patch('public.pets_due_on(uuid, date)',
  $o$(a.status in ('waiting', 'in_progress') or $o$,
  $n$((a.status in ('waiting', 'in_progress') and a.business_date >= least(p_on, public.branch_today(a.branch_id))) or $n$);

-- ── 6. No alert about a visit whose day is over ─────────────────────────────────────────────────────────────────────
-- "Booking cancelled" and "No-show" as now for today and later.
select pg_temp.patch('public.on_appointment_changed()',
  $o$    elsif new.status = 'cancelled' and current_setting('saloqo.quiet_alerts', true) is not distinct from 'on' then
$o$, $n$    elsif new.status in ('cancelled', 'no_show') and old.business_date < public.branch_today(new.branch_id) then
      null;   -- an old visit, closed now
    elsif new.status = 'cancelled' and current_setting('saloqo.quiet_alerts', true) is not distinct from 'on' then
$n$);
select pg_temp.patch('public.on_bather_changed()',
  $o$  elsif new.status is distinct from old.status and new.status = 'cancelled' then
$o$, $n$  elsif new.status is distinct from old.status and new.status = 'cancelled' and old.business_date >= public.branch_today(new.branch_id) then
$n$);

-- ── 7. Visits without a bill in the numbers, on their own day ───────────────────────────────────────────────────────
-- Completed and no sale: only complete_without_bill makes that. Counts only; no sale, no money, no commission, no tip.
create index appointments_no_bill on public.appointments (customer_id, business_date) where status = 'completed' and sale_id is null;

select pg_temp.patch('public.report_customers(uuid, text)',
  $o$              and public.sale_is_visit(s.id)),
$o$, $n$              and public.sale_is_visit(s.id))
           + (select count(distinct coalesce(a.group_id, a.id))::int from appointments a
              where a.customer_id = c.id and a.status = 'completed' and a.sale_id is null and a.business_date between b.d_from and b.d_to
                and not exists (select 1 from appointments o where o.group_id = a.group_id and o.sale_id is not null)),
$n$);
-- One number per person (nb.n), used for the count and for who is listed: also someone who has left and did only one service
-- inside a colleague's visit. A bather counts as on a bill: one for each service with a bath part.
select pg_temp.patch('public.report_staff(uuid, text)',
  $o$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
$o$, $n$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0) + nb.n,
$n$,
  $o$    from employees e
    where e.branch_id = p_branch and public.takes_clients(e.role_title)
$o$, $n$    from employees e
    cross join lateral (
      select count(*) as n from appointments a join appointment_services x on x.appointment_id = a.id
      where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date between b.d_from and b.d_to
        and (coalesce(x.employee_id, a.employee_id) = e.id
             or (a.bather_id = e.id and exists (select 1 from services v where v.id = x.service_id and v.bath_price_bps is not null)))) nb
    where e.branch_id = p_branch and public.takes_clients(e.role_title)
$n$,
  $o$      and (e.active or exists ($o$, $n$      and (e.active or nb.n > 0 or exists ($n$);
select pg_temp.patch('public.report_monthly(uuid, text)',
  $o$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
$o$, $n$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0)
                    + (select count(*) from appointments a join appointment_services x on x.appointment_id = a.id
                       where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date = d::date),
        -- How many visits were closed without a bill: for the owner to look at. Guests or pets of one booking are one visit.
        'no_bill', (select count(distinct coalesce(a.group_id, a.id)) from appointments a
                    where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date = d::date),
$n$);
select pg_temp.patch('public.report_home_visits(uuid, date, date)',
  $o$    from home_visits h join appointments a on a.id = h.appointment_id join sales s on s.id = a.sale_id
    where h.branch_id = p_branch and s.business_date between p_from and p_to$o$,
  $n$    from home_visits h join appointments a on a.id = h.appointment_id left join sales s on s.id = a.sale_id
    where h.branch_id = p_branch and (s.id is not null or a.status = 'completed')
      and coalesce(s.business_date, a.business_date) between p_from and p_to$n$);
-- A stylist's page of a client: these visits too, in their own list, so the app that is live now goes on working.
select pg_temp.patch('public.client_card(uuid, uuid)',
  $o$    'upcoming', coalesce(($o$, $n$    'no_bill_visits', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'scheduled_at', a.scheduled_at,
        'pet', (select t.name from pets t where t.id = a.pet_id),
        'services', (select jsonb_agg(x.name_snapshot order by x.name_snapshot) from appointment_services x where x.appointment_id = a.id))
        order by a.scheduled_at desc)
      from appointments a
      where a.customer_id = c.id and a.status = 'completed' and a.sale_id is null
        and (v_all or exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id))), '[]'),
    'upcoming', coalesce(($n$);

revoke all on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000242', 'visits_not_closed', array[$hist$-- Old visits nobody closed (the owner's answers, 28 Dec 2026). Every plan. Nothing is closed or counted by itself.
--   1. Completed, No Bill: the owner or a manager, with a reason, only for a visit from an earlier day and never with a deposit.
--   2. A walk-in from an earlier day is never a no-show. ("Left" needs nothing new: it is a cancelled visit with that reason.)
--   3. Undo No-show on a later day: the owner or a manager, with a reason. The front desk as now, on the same day only.
--   4. The bill of an old visit is dated today, as now, and also keeps the day of the visit.
--   5. Pets Due: a visit left open on an earlier day no longer hides the pet.
--   6. Closing an old visit sends no "Booking cancelled" alert.
--   7. A visit completed without a bill counts on its own day: visits, last visit, the stylist's services and the reports.
-- No row is changed.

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

-- ── 1. Completed, No Bill ───────────────────────────────────────────────────────────────────────────────────────────
-- No sale, no money, no stock, no commission and no visit used from a package. The reason is in the history.
create function public.complete_without_bill(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  -- The day of the visit, never today; who closed it and when is in the history.
  v_end timestamptz := a.scheduled_at + coalesce(a.duration_min, 0) * interval '1 minute';
begin
  if m.role not in ('owner', 'manager') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.status not in ('booked', 'waiting', 'in_progress') or a.sale_id is not null or a.approval is not distinct from 'waiting'
     or a.business_date >= public.branch_today(a.branch_id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if a.deposit_status = 'held' then
    raise exception 'visit_has_deposit' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update appointments set status = 'completed', completed_at = v_end, updated_at = now() where id = a.id;
  -- One visit more for the customer; several pets or guests of one booking are one visit. "Last visit" never goes back.
  if a.customer_id is not null and (a.group_id is null or not exists (
       select 1 from appointments o where o.group_id = a.group_id and o.id <> a.id and o.status = 'completed')) then
    update customers set visit_count = visit_count + 1, last_visit_at = greatest(last_visit_at, a.scheduled_at) where id = a.customer_id;
  end if;
  update home_visits set done_at = coalesce(done_at, v_end) where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Completed without a bill: ' || coalesce(a.customer_name, 'guest') || ' ('
    || to_char(a.scheduled_at at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): ' || btrim(p_reason));
end;
$$;

-- ── 2. A walk-in from an earlier day is never a no-show ─────────────────────────────────────────────────────────────
-- "All No-show" for several pets or guests goes through the same function.
select pg_temp.patch('public.mark_no_show(uuid, boolean, uuid, text)',
  $o$  if a.status not in ('booked', 'waiting') then
$o$, $n$  if a.status not in ('booked', 'waiting') or (a.source = 'walk_in' and a.business_date < public.branch_today(a.branch_id)) then
$n$);

-- ── 3. Undo No-show ─────────────────────────────────────────────────────────────────────────────────────────────────
-- The same function with a reason that may be left out, so the app that is live now goes on working. The visit is open again:
-- from an earlier day it is back under "Not Closed".
do $do$
declare
  v_def text := pg_get_functiondef('public.undo_no_show(uuid)'::regprocedure);
  v_edits text[] := array[
    $o$undo_no_show(p_id uuid)$o$, $n$undo_no_show(p_id uuid, p_reason text DEFAULT NULL::text)$n$,
    $o$  v_status appointment_status;
$o$, $n$  v_status appointment_status;
  v_later boolean := a.business_date <> public.branch_today(a.branch_id);
$n$,
    $o$  if a.status <> 'no_show' or a.business_date <> public.branch_today(a.branch_id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
$o$, $n$  if a.status <> 'no_show' or (v_later and m.role not in ('owner', 'manager')) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_later and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
$n$,
    $o$    'Undid no-show for ' || coalesce(a.customer_name, 'guest'));$o$, $n$    'Undid no-show for ' || coalesce(a.customer_name, 'guest')
    || case when v_later then ' (' || to_char(a.scheduled_at at time zone public.branch_tz(a.branch_id), 'Dy FMDD Mon YYYY HH24:MI') || '): '
                              || btrim(p_reason) else '' end);$n$];
begin
  for i in 1 .. array_length(v_edits, 1) by 2 loop
    if (length(v_def) - length(replace(v_def, v_edits[i], ''))) <> length(v_edits[i]) then
      raise exception 'undo_no_show is not the version this file was written for: %', left(v_edits[i], 80);
    end if;
    v_def := replace(v_def, v_edits[i], v_edits[i + 1]);
  end loop;
  drop function public.undo_no_show(uuid);
  execute v_def;
end;
$do$;

-- ── 4. The day of the visit on the bill ─────────────────────────────────────────────────────────────────────────────
-- Written with everything else the receipt keeps. The sale, the books, the reports and the commission stay on today's date.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards);
$o$, $n$                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards)
    || case when a.business_date < v_today then jsonb_build_object('visit_date', a.business_date) else '{}'::jsonb end;
$n$);

-- ── 5. Pets Due ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- A pet that is here today is left out, as now; one left open on an earlier day is not here.
select pg_temp.patch('public.pets_due_on(uuid, date)',
  $o$(a.status in ('waiting', 'in_progress') or $o$,
  $n$((a.status in ('waiting', 'in_progress') and a.business_date >= least(p_on, public.branch_today(a.branch_id))) or $n$);

-- ── 6. No alert about a visit whose day is over ─────────────────────────────────────────────────────────────────────
-- "Booking cancelled" and "No-show" as now for today and later.
select pg_temp.patch('public.on_appointment_changed()',
  $o$    elsif new.status = 'cancelled' and current_setting('saloqo.quiet_alerts', true) is not distinct from 'on' then
$o$, $n$    elsif new.status in ('cancelled', 'no_show') and old.business_date < public.branch_today(new.branch_id) then
      null;   -- an old visit, closed now
    elsif new.status = 'cancelled' and current_setting('saloqo.quiet_alerts', true) is not distinct from 'on' then
$n$);
select pg_temp.patch('public.on_bather_changed()',
  $o$  elsif new.status is distinct from old.status and new.status = 'cancelled' then
$o$, $n$  elsif new.status is distinct from old.status and new.status = 'cancelled' and old.business_date >= public.branch_today(new.branch_id) then
$n$);

-- ── 7. Visits without a bill in the numbers, on their own day ───────────────────────────────────────────────────────
-- Completed and no sale: only complete_without_bill makes that. Counts only; no sale, no money, no commission, no tip.
create index appointments_no_bill on public.appointments (customer_id, business_date) where status = 'completed' and sale_id is null;

select pg_temp.patch('public.report_customers(uuid, text)',
  $o$              and public.sale_is_visit(s.id)),
$o$, $n$              and public.sale_is_visit(s.id))
           + (select count(distinct coalesce(a.group_id, a.id))::int from appointments a
              where a.customer_id = c.id and a.status = 'completed' and a.sale_id is null and a.business_date between b.d_from and b.d_to
                and not exists (select 1 from appointments o where o.group_id = a.group_id and o.sale_id is not null)),
$n$);
-- One number per person (nb.n), used for the count and for who is listed: also someone who has left and did only one service
-- inside a colleague's visit. A bather counts as on a bill: one for each service with a bath part.
select pg_temp.patch('public.report_staff(uuid, text)',
  $o$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
$o$, $n$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0) + nb.n,
$n$,
  $o$    from employees e
    where e.branch_id = p_branch and public.takes_clients(e.role_title)
$o$, $n$    from employees e
    cross join lateral (
      select count(*) as n from appointments a join appointment_services x on x.appointment_id = a.id
      where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date between b.d_from and b.d_to
        and (coalesce(x.employee_id, a.employee_id) = e.id
             or (a.bather_id = e.id and exists (select 1 from services v where v.id = x.service_id and v.bath_price_bps is not null)))) nb
    where e.branch_id = p_branch and public.takes_clients(e.role_title)
$n$,
  $o$      and (e.active or exists ($o$, $n$      and (e.active or nb.n > 0 or exists ($n$);
select pg_temp.patch('public.report_monthly(uuid, text)',
  $o$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
$o$, $n$and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0)
                    + (select count(*) from appointments a join appointment_services x on x.appointment_id = a.id
                       where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date = d::date),
        -- How many visits were closed without a bill: for the owner to look at. Guests or pets of one booking are one visit.
        'no_bill', (select count(distinct coalesce(a.group_id, a.id)) from appointments a
                    where a.branch_id = p_branch and a.status = 'completed' and a.sale_id is null and a.business_date = d::date),
$n$);
select pg_temp.patch('public.report_home_visits(uuid, date, date)',
  $o$    from home_visits h join appointments a on a.id = h.appointment_id join sales s on s.id = a.sale_id
    where h.branch_id = p_branch and s.business_date between p_from and p_to$o$,
  $n$    from home_visits h join appointments a on a.id = h.appointment_id left join sales s on s.id = a.sale_id
    where h.branch_id = p_branch and (s.id is not null or a.status = 'completed')
      and coalesce(s.business_date, a.business_date) between p_from and p_to$n$);
-- A stylist's page of a client: these visits too, in their own list, so the app that is live now goes on working.
select pg_temp.patch('public.client_card(uuid, uuid)',
  $o$    'upcoming', coalesce(($o$, $n$    'no_bill_visits', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'scheduled_at', a.scheduled_at,
        'pet', (select t.name from pets t where t.id = a.pet_id),
        'services', (select jsonb_agg(x.name_snapshot order by x.name_snapshot) from appointment_services x where x.appointment_id = a.id))
        order by a.scheduled_at desc)
      from appointments a
      where a.customer_id = c.id and a.status = 'completed' and a.sale_id is null
        and (v_all or exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id))), '[]'),
    'upcoming', coalesce(($n$);

revoke all on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) to authenticated;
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
  
  if (select count(*) from pg_temp.pic()) <> (select count(*)+0 from _a) or (select count(*) from pg_temp.fns()) <> (select count(*)+1 from _f) or (select count(*) from cron.job) <> (select cj from _n)
     or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po + 0 from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('client_card','complete_without_bill','create_sale','mark_no_show','on_appointment_changed','on_bather_changed','pets_due_on','report_customers','report_home_visits','report_monthly','report_staff','undo_no_show');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
select (select s from _held) as held_seconds, (select count(*) from supabase_migrations.schema_migrations) as files;
rollback;
