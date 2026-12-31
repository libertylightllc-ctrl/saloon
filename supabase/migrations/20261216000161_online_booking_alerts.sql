-- Who hears about online bookings (the owner, 16 Dec 2026). "New online booking", "Moved by the customer online" and
-- "Online booking cancelled" go to:
-- * the managers and the front desk of the booking's branch;
-- * the stylist the booking is with, for their own bookings only (when they have a login);
-- * the owner only when the branch has no manager and no front desk login.
-- Each person gets one alert, whichever of these they are (a manager who is also the booked stylist gets one). The
-- booked stylist gets the online alert in place of the plain "New booking", "Booking moved" or "Booking cancelled" they
-- got before, so they too get one. The Home card "Get Alerts For New Online Bookings" follows the same rule. Bookings
-- made, moved or cancelled in the app, and every other alert, stay as they were. Alerts already sent are not changed.

-- The people who hear about one online booking at a branch, each once: its managers and front desk, the booked
-- stylist, and the owner only when the branch has no manager and no front desk login.
create function public.online_booking_recipients(p_branch uuid, p_stylist uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.id
  from members m join branches b on b.id = p_branch and b.business_id = m.business_id
  where m.active
    and (m.id = p_stylist
         or (m.role in ('manager', 'cashier')
             and exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = b.id))
         or (m.role = 'owner' and not exists (
               select 1 from members c join member_branches cb on cb.member_id = c.id and cb.branch_id = b.id
               where c.business_id = b.business_id and c.active and c.role in ('manager', 'cashier'))))
$$;
revoke execute on function public.online_booking_recipients(uuid, uuid) from public, anon, authenticated;

-- One online-booking alert to each of them (never to the person who caused it, as with every alert).
create function public.notify_online(p_business uuid, p_branch uuid, p_stylist uuid, p_type text, p_title text,
                                     p_body text, p_entity_id uuid, p_data jsonb, p_dedupe text,
                                     p_expires timestamptz) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if p_expires is not null and p_expires <= now() then
    return 0;
  end if;
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key,
                             expires_at)
  select p_business, p_branch, m.id, p_type, p_title, p_body, coalesce(p_data, '{}'), 'appointment', p_entity_id,
         p_dedupe, p_expires
  from members m
  where m.id in (select public.online_booking_recipients(p_branch, p_stylist))
    and m.business_id = p_business and m.user_id is distinct from auth.uid()
  on conflict (member_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.notify_online(uuid, uuid, uuid, text, text, text, uuid, jsonb, text, timestamptz)
  from public, anon, authenticated;

-- ── A new booking: as in migration 096, with the online alert going to the people above ────────────────────
create or replace function public.on_booking_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.branch_tz(new.branch_id);
  v_stylist uuid := (select member_id from employees where id = new.employee_id);
  v_who text := coalesce(new.customer_name, (select name from customers where id = new.customer_id), 'A guest');
  v_data jsonb := jsonb_build_object('customer', v_who, 'at', new.scheduled_at, 'source', new.source);
begin
  if new.status = 'booked' then
    if new.source = 'app' then
      perform public.notify_online(new.business_id, new.branch_id, v_stylist, 'online_booking', 'New online booking',
        v_who || ' · ' || to_char(new.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
        new.id, v_data, 'booking:' || new.id, new.scheduled_at);
    else
      perform public.notify_member(v_stylist, new.branch_id, 'new_booking', 'New booking',
        v_who || ' · ' || to_char(new.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
        'appointment', new.id, v_data, 'booking:' || new.id, new.scheduled_at);
    end if;
  elsif new.status = 'waiting' then
    perform public.notify_member(v_stylist, new.branch_id, 'client_arrived', 'Client arrived', v_who || ' is here',
      'appointment', new.id, v_data, 'arrived:' || new.id, public.branch_day_end(new.branch_id));
  end if;
  return new;
end;
$$;

-- ── A booking moved or cancelled: as in migration 158, with the online alerts going to the people above ─────
create or replace function public.on_appointment_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tz text := public.branch_tz(new.branch_id);
  v_stylist uuid := (select member_id from employees where id = new.employee_id);
  v_old_stylist uuid := (select member_id from employees where id = old.employee_id);
  v_who text := coalesce(new.customer_name, (select name from customers where id = new.customer_id), 'A guest');
  v_when text := to_char(new.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI');
  v_data jsonb := jsonb_build_object('customer', v_who, 'at', new.scheduled_at, 'source', new.source);
  v_online boolean := auth.uid() is null;
begin
  -- Moved to another time or stylist.
  if new.status = 'booked' and old.status = 'booked'
     and (new.scheduled_at is distinct from old.scheduled_at or new.employee_id is distinct from old.employee_id) then
    perform public.end_alerts('appointment', new.id, array['new_booking', 'online_booking', 'booking_moved', 'online_moved']);
    if v_online then
      perform public.notify_online(new.business_id, new.branch_id, v_stylist, 'online_moved',
        'Moved by the customer online', v_who || ' · now ' || v_when, new.id,
        v_data || jsonb_build_object('was', old.scheduled_at), 'moved-online:' || new.id || ':' || now(),
        new.scheduled_at);
      -- The customer's link keeps the stylist. Should a change without a login give it to someone else, the stylist
      -- who had it is told too, under the same key, so nobody gets two.
      if v_old_stylist is distinct from v_stylist then
        perform public.notify_member(v_old_stylist, new.branch_id, 'booking_moved', 'Booking moved',
          v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI') || ' · now with someone else',
          'appointment', new.id, v_data || '{"reassigned": true}', 'moved-online:' || new.id || ':' || now(),
          old.scheduled_at);
      end if;
    elsif v_old_stylist is distinct from v_stylist then
      perform public.notify_member(v_old_stylist, new.branch_id, 'booking_moved', 'Booking moved',
        v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI') || ' · now with someone else',
        'appointment', new.id, v_data || '{"reassigned": true}', 'moved:' || new.id || ':' || now(), old.scheduled_at);
      perform public.notify_member(v_stylist, new.branch_id, 'new_booking', 'New booking', v_who || ' · ' || v_when,
        'appointment', new.id, v_data, 'booking:' || new.id || ':' || now(), new.scheduled_at);
    else
      perform public.notify_member(v_stylist, new.branch_id, 'booking_moved', 'Booking moved',
        v_who || ' · now ' || v_when, 'appointment', new.id, v_data || jsonb_build_object('was', old.scheduled_at),
        'moved:' || new.id || ':' || now(), new.scheduled_at);
    end if;
  end if;

  if new.status is distinct from old.status then
    -- Whatever the booking became, its booking alerts are over; leaving the waiting list ends the walk-in alerts.
    if old.status = 'booked' then
      perform public.end_alerts('appointment', new.id, array['new_booking', 'online_booking', 'booking_moved', 'online_moved']);
    end if;
    if old.status = 'waiting' then
      perform public.end_alerts('appointment', new.id, array['long_wait', 'client_arrived']);
    end if;

    if new.status = 'cancelled' then
      if v_online then
        perform public.notify_online(new.business_id, new.branch_id, v_stylist, 'online_cancelled',
          'Online booking cancelled', v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
          new.id, v_data, 'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'));
      else
        perform public.notify(new.business_id, new.branch_id, array['cashier']::member_role[], 'booking_cancelled',
          'Booking cancelled', v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
          'appointment', new.id, v_data, 'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'), true);
        perform public.notify_member(v_stylist, new.branch_id, 'booking_cancelled', 'Booking cancelled',
          v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
          'appointment', new.id, v_data, 'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'));
      end if;
    elsif new.status = 'waiting' and old.status = 'booked' then
      perform public.notify(new.business_id, new.branch_id, array['cashier']::member_role[], 'client_arrived',
        'Client arrived', v_who || ' is here' || coalesce(' for ' || (select full_name from employees where id = new.employee_id), ''),
        'appointment', new.id, v_data, 'arrived:' || new.id, public.branch_day_end(new.branch_id), true);
      perform public.notify_member(v_stylist, new.branch_id, 'client_arrived', 'Client arrived', v_who || ' is here',
        'appointment', new.id, v_data, 'arrived:' || new.id, public.branch_day_end(new.branch_id));
    elsif new.status = 'no_show' then
      perform public.notify(new.business_id, new.branch_id, array['manager']::member_role[], 'no_show', 'No-show',
        v_who || ' · ' || v_when || coalesce(' · ' || (select full_name from employees where id = new.employee_id), ''),
        'appointment', new.id, v_data, 'noshow:' || new.id, public.branch_day_end(new.branch_id, new.scheduled_at)
        + interval '1 day', true);
    end if;
  end if;
  return new;
end;
$$;

-- ── The Home card: the people who get these alerts at this branch ───────────────────────────────────────────
-- Its managers and front desk, the owner while it has neither, and anyone the booking page can book there (an
-- active staff record in a job that serves clients, linked to their login), who hears about their own online bookings.
create or replace function public.gets_online_booking_alerts(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m
    where m.user_id = auth.uid() and m.active
      and (m.id in (select public.online_booking_recipients(p_branch, null))
           or exists (select 1 from employees e
                      where e.member_id = m.id and e.branch_id = p_branch and e.active
                        and public.takes_clients(e.role_title)))
  )
$$;
