begin;
set local transaction_timeout = '70s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create function pg_temp.srt(j jsonb) returns jsonb language sql as $p$ select coalesce(jsonb_agg(e order by e), '[]') from jsonb_array_elements(j) e $p$;
create function pg_temp.hm(h jsonb) returns jsonb language sql as $p$ select case when h ? 'stock' then jsonb_set(jsonb_set(h, '{stock,low_items}', pg_temp.srt(h #> '{stock,low_items}')), '{stock,out_items}', pg_temp.srt(h #> '{stock,out_items}')) else h end $p$;
create function pg_temp.what(a jsonb, b jsonb) returns text language sql as $p$ select string_agg(x.key||case when x.key='stock' then ' ('||(select string_agg(y.key, ', ') from jsonb_each(x.value) y where y.value is distinct from b->'stock'->y.key)||')' else '' end, ', ') from jsonb_each(a) x where x.value is distinct from b->x.key $p$;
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
      begin o := o || (select jsonb_build_object('home '||r.id, pg_temp.hm(h)::text, 'rawhome '||r.id, h::text) from (select public.dashboard_today(r.id) h) z);
      o := o || jsonb_build_object('stock '||r.id, coalesce((select string_agg(t::text, ';' order by t.item_id) from public.inventory_levels(r.id) t), 'none')); exception when others then o := o || jsonb_build_object('home '||r.id, sqlerrm); end;
      foreach mo in array array['2026-10','2026-11','2026-12'] loop
        begin select string_agg(t::text, ';' order by t::text) into x from public.report_staff(r.id, mo) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('team %s %s', r.id, mo), coalesce(x,'none'));
        begin x := replace(public.report_monthly(r.id, mo)::text, '"no_bill": 0, ', ''); exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('month %s %s', r.id, mo), x);
      end loop;
      foreach mo in array array['2026-10','2026-11','2026-12'] loop
        begin select string_agg(t::text, ';' order by t::text) into x from public.report_customers((select br.business_id from branches br where br.id=r.id), mo) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('customers %s %s', r.id, mo), coalesce(x,'none'));
      end loop;
      begin select string_agg(t::text, ';' order by t::text) into x from public.report_home_visits(r.id, '2026-10-01', '2026-12-31') t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('home visits '||r.id, coalesce(x,'none'));
      begin select string_agg(c.id||public.client_card(r.id, c.id)::text, ';' order by c.id) into x from (select cu.id from customers cu join branches br on br.business_id=cu.business_id where br.id=r.id and cu.merged_into is null and cu.deleted_at is null order by cu.id limit 25) c; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('client pages '||r.id, regexp_replace(coalesce(x,'none'), '("no_bill_visits": \[\], |, "no_bill_visits": \[\])', '', 'g'));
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000241' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
set local statement_timeout = '500ms';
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

create temp table _clock2 as select clock_timestamp() as t1;
set local statement_timeout = '7300ms';
do $dry$
declare d text; n int;
begin
  if clock_timestamp() - (select t0 from _clock) > interval '0.6 seconds' then raise exception 'TOO SLOW, CANCELLED'; end if;
  create temp table _w2 as select clock_timestamp() w2; create temp table _l2 as select * from pg_temp.look(); create temp table _w3 as select clock_timestamp() w3;
  select count(*), left(string_agg(coalesce(a.k,b.k)||': '||left(coalesce(a.v,'-'),200)||' => '||left(coalesce(b.v,'-'),200), ' ## ' order by coalesce(a.k,b.k)), 700) into n, d from _l a full join _l2 b on a.k=b.k where a.v is distinct from b.v and coalesce(a.k,b.k) not like 'rawhome%';
  if n > 0 then raise exception '% ANSWERS DIFFER: %', n, d; end if;
  if exists (select * from _x except select * from public.export_files()) or (select count(*) from public.export_files()) <> (select count(*)+0 from _x) then raise exception 'the files of the backup differ'; end if;
  raise exception 'DRY RUN 2, PART 2 OK, ROLLING BACK [HELD % s; answers took % s before, % s after; the same answers: %; Home before sorting the stock names, parts that differ: %]', round(extract(epoch from clock_timestamp()-(select t0 from _clock))::numeric,1), (select round(extract(epoch from w1-w0)::numeric,2) from _w, _w1), (select round(extract(epoch from w3-w2)::numeric,2) from _w2, _w3), (select string_agg(kind||' '||c, ', ' order by kind) from (select regexp_replace(k,' [0-9a-f-]{36}.*','') kind, count(*) c from _l where k not like 'rawhome%' group by 1) z), coalesce((select string_agg(right(a.k,36)||' '||pg_temp.what(a.v::jsonb, b.v::jsonb), ' ## ') from _l a join _l2 b on a.k=b.k where a.k like 'rawhome%' and a.v is distinct from b.v), 'none');
end $dry$;
rollback;
