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
