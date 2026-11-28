-- Console Part C5 (owner's brief, 28 Nov 2026): reopen a salon that was closed, with a reason. Platform owners only.
-- The owner's login is switched back on; the owner switches their staff back on themselves. The plan is as it was
-- before the closing (the brief of 28 Nov, 2.5): paid time the closing ended comes back to the same end date (the days
-- it was closed are not added), unless that date has passed meanwhile. A free period or pilot was not touched by the
-- closing, so it is as it was already. Not possible when the owner deleted their account: there is no one to give the
-- salon back to. Nothing is deleted; the closing stays in Changes and in the salon's history, and the reopening is
-- written to both, with the paid time given back.
create function public.admin_reopen_salon(p_business uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 200);
  v_owners integer;
  v_cut plan_events;
  v_before plan_events;
  v_restore date;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from businesses where id = p_business for update;
  if b.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.closed_at is null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  -- The owners whose accounts are still there (a deleted account's login is gone, or marked deleted).
  update members m set active = true
  from auth.users u
  where m.business_id = b.id and m.role = 'owner' and u.id = m.user_id and u.deleted_at is null;
  get diagnostics v_owners = row_count;
  if v_owners = 0 then
    raise exception 'owner_deleted' using errcode = '22023';
  end if;
  update businesses set closed_at = null, closed_by = null, close_note = null where id = b.id;
  -- The ending the closing wrote (only when paid time was running then), and the plan's last change before it: a
  -- payment says until when it was paid; an ending before the closing means there was no paid time to give back.
  select * into v_cut from plan_events e
  where e.business_id = b.id and e.kind = 'end' and e.note like 'Salon closed: %' and e.created_at >= b.closed_at
  order by e.created_at desc limit 1;
  if v_cut.id is not null then
    select * into v_before from plan_events e
    where e.business_id = b.id and e.kind in ('activate', 'end') and e.created_at < v_cut.created_at
    order by e.created_at desc limit 1;
    if v_before.kind = 'activate' and v_before.paid_until >= public.business_today(b.id) then
      update subscriptions s set paid_until = v_before.paid_until, updated_at = now()
      where s.business_id = b.id and (s.paid_until is null or s.paid_until < v_before.paid_until)
      returning s.paid_until into v_restore;
    end if;
  end if;
  perform public.platform_audit_write('salon:reopen', b.id, null,
    jsonb_strip_nulls(jsonb_build_object('closed_at', b.closed_at, 'close_note', b.close_note)),
    jsonb_strip_nulls(jsonb_build_object('reason', v_reason, 'paid_until', v_restore)));
  perform public.write_audit(b.id, null, null, 'reopen', 'business', b.id, 'Salon reopened by the platform owner: ' || v_reason);
end;
$$;
revoke execute on function public.admin_reopen_salon(uuid, text) from public, anon;
grant execute on function public.admin_reopen_salon(uuid, text) to authenticated;
