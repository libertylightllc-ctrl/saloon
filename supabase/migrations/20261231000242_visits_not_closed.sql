-- Old visits nobody closed (the owner's answers, 28 Dec 2026). Every plan. Nothing is closed or counted by itself.
--   1. Completed, No Bill: the owner or a manager, with a reason, only for a visit from an earlier day and never with a deposit.
--   2. A walk-in from an earlier day is never a no-show. ("Left" needs nothing new: it is a cancelled visit with that reason.)
--   3. Undo No-show on a later day: the owner or a manager, with a reason. The front desk as now, on the same day only.
--   4. The bill of an old visit is dated today, as now, and also keeps the day of the visit.
--   5. Pets Due: a visit left open on an earlier day no longer hides the pet.
--   6. Closing an old visit sends no "Booking cancelled" alert.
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
  update appointments set status = 'completed', completed_at = now(), updated_at = now() where id = a.id;
  update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id;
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

revoke all on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) from public, anon, authenticated;
grant execute on function public.complete_without_bill(uuid, text), public.undo_no_show(uuid, text) to authenticated;
