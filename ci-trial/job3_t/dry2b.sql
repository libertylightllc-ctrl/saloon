begin;
set local transaction_timeout = '70s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create function pg_temp.look() returns table(k text, v text) language plpgsql as $look$
declare b record; e uuid; d int; s int; svs uuid[]; o jsonb := '{}'; x text; r record; old text := current_setting('request.jwt.claims', true); msg text; pp jsonb; mo text;
begin
  for b in select br.*, bu.name bn from branches br join businesses bu on bu.id=br.business_id where br.booking_slug is not null and (br.settings->>'online_booking')::boolean and false order by br.id loop
    o := o || jsonb_build_object('page '||b.id, public.public_booking_page(b.booking_slug)::text);
    if b.mode::text <> 'pets' then
      for s in 1..3 loop
        select case s when 1 then array_agg(id) filter (where n=1) when 2 then array_agg(id) filter (where m=1) else array_agg(id) filter (where n in (1,2)) end into svs from (select id, row_number() over (order by duration_min, id) n, row_number() over (order by duration_min desc, id) m from services where business_id=b.business_id and status='active' and not for_pets and place in ('both','salon')) q;
        foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
          continue when s = 3 and e is not null;
          for d in 0..32 loop
            continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
            select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_booking_slots(b.booking_slug, public.branch_today(b.id)+d, svs, e, false) t;
            o := o || jsonb_build_object(format('times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
          end loop;
        end loop;
      end loop;
    else
      select jsonb_agg(jsonb_build_object('service_ids', jsonb_build_array(id), 'size', 'small') order by n) into pp from (select id, row_number() over (order by duration_min desc, id) n from services where business_id=b.business_id and status='active' and for_pets limit 2) q;
      foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
        for s in 1..2 loop for d in 0..32 loop
          continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
          select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_pet_slots(jsonb_build_object('slug', b.booking_slug, 'date', public.branch_today(b.id)+d, 'employee_id', e, 'how', case s when 1 then 'after' else 'together' end, 'pets', case s when 1 then jsonb_build_array(pp->0) else pp end)) t;
          o := o || jsonb_build_object(format('pet times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
        end loop; end loop;
      end loop;
    end if;
  end loop;
  o := o || coalesce((select jsonb_object_agg('days '||br.id, public.open_dates(br.id)::text) from branches br),'{}') || coalesce((select jsonb_object_agg('features '||bu.id, public.plan_features_used(bu.id)::text) from businesses bu),'{}')
    || coalesce((select jsonb_object_agg('customer page '||a.id, public.public_booking(a.booking_token)::text) from appointments a where a.booking_token is not null),'{}')
    || coalesce((select jsonb_object_agg('receipt '||sa.id, pg_temp.rc(public.public_receipt(sa.receipt_token))) from sales sa where sa.receipt_token is not null),'{}');
  for r in select id, booking_token from appointments where status='booked' and scheduled_at > now() and booking_token is not null loop
    for d in 0..14 loop
      select string_agg(t.slot, ' ' order by t.starts_at) into x from public.public_booking_move_slots(r.booking_token, (now()+make_interval(days=>d))::date) t; o := o || jsonb_build_object(format('move %s %s', r.id, d), coalesce(x,'none'));
    end loop;
  end loop;
  begin
    for r in select br.id, (select m.user_id from members m where m.business_id=br.business_id and m.role='owner' limit 1) u from branches br loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.u, 'role','authenticated')::text, true);
      begin o := o || jsonb_build_object('home '||r.id, public.dashboard_today(r.id)::text); exception when others then o := o || jsonb_build_object('home '||r.id, sqlerrm); end;
      foreach mo in array array['2026-10','2026-11','2026-12'] loop
        begin select string_agg(t::text, ';' order by t::text) into x from public.report_staff(r.id, mo) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('team %s %s', r.id, mo), coalesce(x,'none'));
        begin x := public.report_monthly(r.id, mo)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('month %s %s', r.id, mo), x);
      end loop;
      begin select string_agg(t::text, ';' order by t.id) into x from public.tomorrow_bookings(r.id) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('tomorrow '||r.id, coalesce(x,'none'));
      begin x := public.home_visits_on(r.id)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('visits '||r.id, coalesce(x,'none'));
      for b in select id from appointments where branch_id=r.id loop
        begin x := (public.booking_message(b.id) - array['approval','booking_link'])::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('message '||b.id, coalesce(x,'none'));
      end loop;
    end loop;
    raise exception 'undo the look';
  exception when others then msg := sqlerrm; end;
  perform set_config('request.jwt.claims', coalesce(old,''), true);
  if msg <> 'undo the look' then raise exception 'look: %', msg; end if;
  return query select e.key, e.value from jsonb_each_text(o) e;
end $look$;
create temp table _w as select clock_timestamp() w0; create temp table _l as select * from pg_temp.look(); create temp table _w1 as select clock_timestamp() w1;
create temp table _x as select * from public.export_files();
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

create temp table _clock2 as select clock_timestamp() as t1;
set local statement_timeout = '12s';
do $dry$
declare d text; n int;
begin
  create temp table _w2 as select clock_timestamp() w2; create temp table _l2 as select * from pg_temp.look(); create temp table _w3 as select clock_timestamp() w3;
  select count(*), left(string_agg(coalesce(a.k,b.k)||': '||left(coalesce(a.v,'-'),200)||' => '||left(coalesce(b.v,'-'),200), ' ## ' order by coalesce(a.k,b.k)), 700) into n, d from _l a full join _l2 b on a.k=b.k where a.v is distinct from b.v;
  if n > 0 then raise exception '% ANSWERS DIFFER: %', n, d; end if;
  if exists (select * from _x except select * from public.export_files()) or (select count(*) from public.export_files()) <> (select count(*)+0 from _x) then raise exception 'the files of the backup differ'; end if;
  raise exception 'DRY RUN 2, PART 2 OK, ROLLING BACK [HELD % s; answers took % s before, % s after; the same answers: %]', round(extract(epoch from clock_timestamp()-(select t0 from _clock))::numeric,1), (select round(extract(epoch from w1-w0)::numeric,2) from _w, _w1), (select round(extract(epoch from w3-w2)::numeric,2) from _w2, _w3), (select string_agg(kind||' '||c, ', ' order by kind) from (select regexp_replace(k,' [0-9a-f-]{36}.*','') kind, count(*) c from _l group by 1) z);
end $dry$;
rollback;
