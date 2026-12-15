-- Release 1, bookings (owner's brief, 15 Dec 2026): customer reminders on WhatsApp, moving a booking (staff and the
-- customer's own link), and the calendar. The calendar reads what the queue already reads (visits, busy times,
-- rosters, rooms); this migration adds:
-- * the customer's language, when known: the online booking page's language, kept on the booking and on the
--   customer (the last one used), so later messages to that customer use it;
-- * a private link on every booking: new bookings get one when saved (staff-made ones never had one); an older
--   booking gets its link the first time someone sends it a message (booking_message), so no old row is touched
--   in bulk;
-- * booking_messages: who sent which message on WhatsApp, and when. "Sent" means the button opened WhatsApp with
--   the message: Saloqo cannot see whether the person then pressed send in WhatsApp;
-- * the branch's Reminder Note (owner, Branch Settings), added to every booking message;
-- * moving a booking: move_appointment (owner, manager, front desk any booking; a stylist their own, to another
--   time with themselves), offering free times only by the same rules as a new booking (move_slots); the customer
--   on their link (public_booking_move), under the same rule as cancelling; the salon is told "Moved by the
--   customer online"; both write the audit trail;
-- * tomorrow_bookings: Home's "Tomorrow's Bookings" card.
-- book_slots and free_room gain an optional booking to leave out (the one being moved); their callers are unchanged.
-- Nothing recorded changes: no existing row is updated by this migration.

-- ── The customer's language ──────────────────────────────────────────────────────────────────────────────
alter table public.appointments
  add column language text check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'));
alter table public.customers
  add column language text check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'));

-- ── A private link on every new booking ─────────────────────────────────────────────────────────────────
create function public.new_booking_token() returns text
language sql volatile set search_path = public as $$
  select translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_')
$$;
revoke execute on function public.new_booking_token() from public, anon, authenticated;

create function public.give_booking_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'booked' and new.booking_token is null then
    new.booking_token := public.new_booking_token();
  end if;
  return new;
end;
$$;
revoke execute on function public.give_booking_link() from public, anon, authenticated;
create trigger appointments_booking_link before insert on public.appointments
  for each row execute function public.give_booking_link();

-- ── Messages sent on WhatsApp ───────────────────────────────────────────────────────────────────────────
create table public.booking_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  kind text not null check (kind in ('confirmed', 'reminder', 'changed')),
  language text not null check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  sent_by uuid references public.members (id) on delete set null,
  sent_at timestamptz not null default now()
);
create index booking_messages_appointment_idx on public.booking_messages (appointment_id, sent_at desc);
alter table public.booking_messages enable row level security;
-- Whoever may see the booking (the queue's rule, applied by the subquery) sees its messages.
create policy "queue reads booking messages" on public.booking_messages for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id));
revoke insert, update, delete, truncate, references, trigger on public.booking_messages from anon, authenticated;
revoke select on public.booking_messages from anon;

-- Who may message this booking's customer: the queue's people for any booking, a stylist for their own; and only
-- someone who may see customers' phone numbers (a stylist when the owner's "see phone numbers" control is on).
create function public.booking_messenger(a public.appointments) returns public.members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(a.branch_id, 'viewQueue');
begin
  if public.role_level(m.role, 'viewQueue') <> 'yes'
     and (a.employee_id is null or a.employee_id not in (select e.id from employees e where e.member_id = m.id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return m;
end;
$$;
revoke execute on function public.booking_messenger(public.appointments) from public, anon, authenticated;

-- Everything a booking message needs, in one read, made when the WhatsApp buttons show (so they open WhatsApp at once);
-- an older upcoming booking gets its private link then.
create function public.booking_message(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.booking_messenger(a);
  b branches;
  bu businesses;
  c customers;
  v_phones boolean := public.sees_phones(m, a.branch_id);
  last booking_messages;
begin
  -- An upcoming booking from before links for staff-made bookings gets its link now, for someone who can send it.
  if a.status = 'booked' and a.booking_token is null and a.scheduled_at > now() and v_phones then
    update appointments set booking_token = public.new_booking_token() where id = a.id returning * into a;
  end if;
  select * into b from branches where id = a.branch_id;
  select * into bu from businesses where id = a.business_id;
  select * into c from customers where id = a.customer_id;
  select * into last from booking_messages where appointment_id = a.id order by sent_at desc limit 1;
  return jsonb_build_object(
    'id', a.id, 'status', a.status, 'scheduled_at', a.scheduled_at, 'duration_min', a.duration_min,
    'token', case when a.status = 'booked' then a.booking_token end,
    'customer_name', coalesce(c.name, a.customer_name),
    'phone', case when v_phones then c.phone end,
    'phone_hidden', not v_phones,
    'language', coalesce(a.language, c.language),
    'staff_name', (select e.full_name from employees e where e.id = a.employee_id),
    'services', coalesce((select jsonb_agg(x.name_snapshot order by x.name_snapshot)
                          from appointment_services x where x.appointment_id = a.id), '[]'),
    'business_name', bu.name, 'branch_name', b.name, 'address', b.address,
    'timezone', bu.timezone, 'country_code', bu.country_code,
    'receipt_language', b.receipt_language,
    'reminder_note', nullif(btrim(coalesce(b.settings ->> 'reminder_note', '')), ''),
    'last_sent', case when last.id is not null then jsonb_build_object(
      'kind', last.kind, 'sent_at', last.sent_at,
      'sent_by', (select display_name from members where id = last.sent_by)) end);
end;
$$;
revoke execute on function public.booking_message(uuid) from public, anon;
grant execute on function public.booking_message(uuid) to authenticated;

-- "Send On WhatsApp" / "Send Reminder" pressed: WhatsApp opened with the message. Kept: who, when, which.
create function public.log_booking_message(p_id uuid, p_kind text, p_language text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  m members;
  r booking_messages;
begin
  select * into a from appointments where id = p_id;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.booking_messenger(a);
  if not public.sees_phones(m, a.branch_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.status <> 'booked' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('confirmed', 'reminder', 'changed')
     or p_language is null or p_language not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into booking_messages (business_id, branch_id, appointment_id, kind, language, sent_by)
  values (a.business_id, a.branch_id, a.id, p_kind, p_language, m.id)
  returning * into r;
  return jsonb_build_object('kind', r.kind, 'sent_at', r.sent_at, 'sent_by', m.display_name);
end;
$$;
revoke execute on function public.log_booking_message(uuid, text, text) from public, anon;
grant execute on function public.log_booking_message(uuid, text, text) to authenticated;

-- Branch Settings → Reminder Note (optional): the owner's line at the end of every booking message.
create function public.set_reminder_note(p_branch uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if char_length(coalesce(v_note, '')) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  update branches
  set settings = case when v_note is null then settings - 'reminder_note'
                      else settings || jsonb_build_object('reminder_note', v_note) end
  where id = p_branch;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Updated branch settings');
end;
$$;
revoke execute on function public.set_reminder_note(uuid, text) from public, anon;
grant execute on function public.set_reminder_note(uuid, text) to authenticated;

-- Home: tomorrow's bookings, with the last message sent to each.
create function public.tomorrow_bookings(p_branch uuid)
returns table (id uuid, scheduled_at timestamptz, customer_name text, staff_name text, services text,
               has_phone boolean, sent_at timestamptz, sent_by text)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewQueue');
  v_all boolean := public.role_level(m.role, 'viewQueue') = 'yes';
  v_day date := public.branch_today(p_branch) + 1;
begin
  return query
    select a.id, a.scheduled_at, coalesce(c.name, a.customer_name), e.full_name,
           (select string_agg(x.name_snapshot, ', ' order by x.name_snapshot)
            from appointment_services x where x.appointment_id = a.id),
           nullif(btrim(coalesce(c.phone, '')), '') is not null,
           lm.sent_at, (select mm.display_name from members mm where mm.id = lm.sent_by)
    from appointments a
    left join customers c on c.id = a.customer_id
    left join employees e on e.id = a.employee_id
    left join lateral (select bm.sent_at, bm.sent_by from booking_messages bm where bm.appointment_id = a.id
                       order by bm.sent_at desc limit 1) lm on true
    where a.branch_id = p_branch and a.business_date = v_day and a.status = 'booked'
      and (v_all or a.employee_id in (select x.id from employees x where x.member_id = m.id))
    order by a.scheduled_at, coalesce(c.name, a.customer_name);
end;
$$;
revoke execute on function public.tomorrow_bookings(uuid) from public, anon;
grant execute on function public.tomorrow_bookings(uuid) to authenticated;

-- ── Free times that leave one booking out (the one being moved) ───────────────────────────────────────────
-- As in migration 093, plus p_except; callers with four arguments get the same answers as before.
drop function public.book_slots(uuid, date, int, uuid);
create function public.book_slots(p_branch uuid, p_date date, p_duration int, p_employee uuid default null,
                                  p_except uuid default null)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  tz text := public.branch_tz(p_branch);
  v_min int := 0;
  v_len int := greatest(coalesce(p_duration, 30), 5);
  v_staff int;
  v_busy int;
  v_has_staff boolean;
begin
  select * into b from branches where id = p_branch;
  if not (extract(dow from p_date)::int in (select jsonb_array_elements_text(b.opening_hours -> 'days')::int)) then
    return;
  end if;
  v_has_staff := exists (select 1 from employees e where e.branch_id = p_branch and e.active
                           and public.takes_clients(e.role_title) and (p_employee is null or e.id = p_employee));
  while v_min + v_len <= 1440 loop
    starts_at := (p_date::timestamp + make_interval(mins => v_min)) at time zone tz;
    if starts_at > now() then
      select count(*) into v_staff from employees e
      where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
        and (p_employee is null or e.id = p_employee)
        and public.rostered(e.id, p_date, v_min, v_min + v_len);
      -- A salon with nobody to book yet (only the owner) takes one booking at a time.
      if v_staff > 0 or (p_employee is null and not v_has_staff) then
        select count(*) into v_busy from appointments a
        where a.branch_id = p_branch and a.status in ('booked', 'waiting', 'in_progress')
          and (p_employee is null or a.employee_id = p_employee)
          and (p_except is null or a.id <> p_except)
          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min))
              && tstzrange(starts_at, starts_at + make_interval(mins => v_len));
        slot := to_char(p_date::timestamp + make_interval(mins => v_min), 'HH24:MI');
        available := v_busy < greatest(v_staff, 1);
        return next;
      end if;
    end if;
    v_min := v_min + 30;
  end loop;
end;
$$;
revoke execute on function public.book_slots(uuid, date, int, uuid, uuid) from public, anon, authenticated;

drop function public.free_room(uuid, timestamptz, int);
create function public.free_room(p_branch uuid, p_at timestamptz, p_minutes int, p_except uuid default null) returns uuid
language sql stable security definer set search_path = public as $$
  select r.id from rooms r
  where r.branch_id = p_branch and r.active
    and not exists (select 1 from appointments a
                    where a.room_id = r.id and a.status in ('booked', 'waiting', 'in_progress')
                      and (p_except is null or a.id <> p_except)
                      and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_min))
                          && tstzrange(p_at, p_at + make_interval(mins => p_minutes)))
  order by r.name limit 1
$$;
revoke execute on function public.free_room(uuid, timestamptz, int, uuid) from public, anon, authenticated;

-- ── Moving a booking (staff) ─────────────────────────────────────────────────────────────────────────────
-- Who may move it: "Add, Move And Cancel Bookings" in the logins table (capability book). A stylist moves only
-- their own bookings, and only with themselves (decision 2, 15 Dec 2026), and only while "Stylists can add
-- bookings for themselves" is on, as for adding one.
create function public.booking_mover(a public.appointments, p_employee uuid) returns public.members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(a.branch_id, 'book');
  v_me uuid;
begin
  if m.role = 'staff' then
    v_me := (select id from employees where member_id = m.id and active);
    if v_me is null or not coalesce((public.branch_control(a.branch_id, 'staff_book_self') #>> '{}')::boolean, false)
       or a.employee_id is distinct from v_me or p_employee is distinct from v_me then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  return m;
end;
$$;
revoke execute on function public.booking_mover(public.appointments, uuid) from public, anon, authenticated;

-- The free times to move a booking to: the same as a new booking's (opening days, rosters, other visits), with the
-- booking itself left out.
create function public.move_slots(p_id uuid, p_date date, p_employee uuid default null)
returns table (slot text, starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
begin
  select * into a from appointments where id = p_id;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.booking_mover(a, p_employee);
  return query select * from public.book_slots(a.branch_id, p_date, a.duration_min, p_employee, a.id);
end;
$$;
revoke execute on function public.move_slots(uuid, date, uuid) from public, anon;
grant execute on function public.move_slots(uuid, date, uuid) to authenticated;

create function public.move_appointment(p_id uuid, p_at timestamptz, p_employee uuid default null,
                                        p_room uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.booking_mover(a, p_employee);
  b branches;
  tz text := public.branch_tz(a.branch_id);
  v_date date := (p_at at time zone tz)::date;
begin
  if a.status <> 'booked' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_at is null then
    raise exception 'time_required' using errcode = '22023';
  end if;
  if p_at = a.scheduled_at and p_employee is not distinct from a.employee_id and p_room is not distinct from a.room_id then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;
  select * into b from branches where id = a.branch_id;
  -- One move or booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if p_employee is not null and not exists (select 1 from employees e where e.id = p_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_room is not null and not exists (select 1 from rooms r where r.id = p_room and r.branch_id = b.id and r.active) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if public.mode_uses_rooms(b.mode) and p_room is null and exists (
       select 1 from appointment_services x join services s on s.id = x.service_id
       where x.appointment_id = a.id and s.requires_room) then
    raise exception 'room_required' using errcode = '22023';
  end if;
  -- Only a free time (the same rules as a new booking's free times; the booking itself does not count), and a free
  -- room.
  if p_at <= now() or not exists (
       select 1 from public.book_slots(b.id, v_date, a.duration_min, p_employee, a.id) s
       where s.starts_at = p_at and s.available)
     or (p_room is not null and exists (
       select 1 from appointments x
       where x.room_id = p_room and x.id <> a.id and x.status in ('booked', 'waiting', 'in_progress')
         and tstzrange(x.scheduled_at, x.scheduled_at + make_interval(mins => x.duration_min))
             && tstzrange(p_at, p_at + make_interval(mins => a.duration_min)))) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;

  -- The deposit stays with the booking.
  update appointments
  set scheduled_at = p_at, business_date = v_date, employee_id = p_employee, room_id = p_room, updated_at = now()
  where id = a.id;
  update appointment_services set employee_id = p_employee where appointment_id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Moved ' || coalesce(a.customer_name, 'guest')
    || ' from ' || to_char(a.scheduled_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI')
    || ' (' || coalesce((select full_name from employees where id = a.employee_id), 'Anyone') || ')'
    || ' to ' || to_char(p_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI')
    || ' (' || coalesce((select full_name from employees where id = p_employee), 'Anyone') || ')'
    || ' by ' || m.display_name);
end;
$$;
revoke execute on function public.move_appointment(uuid, timestamptz, uuid, uuid) from public, anon;
grant execute on function public.move_appointment(uuid, timestamptz, uuid, uuid) to authenticated;

-- ── Moving a booking (the customer, on their own link) ─────────────────────────────────────────────────────
-- The same rule as cancelling: up to the branch's "Free Cancel (hours before)". Same services and the same person
-- as booked (anyone free when booked with Anyone; decision 3), free times only, as the booking page offers them.
create function public.customer_may_change(a public.appointments) returns boolean
language sql stable security definer set search_path = public as $$
  select a.status = 'booked'
     and now() <= a.scheduled_at
                  - make_interval(hours => coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12))
$$;
revoke execute on function public.customer_may_change(public.appointments) from public, anon, authenticated;

create function public.public_booking_move_slots(p_token text, p_date date)
returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  b branches;
  v_room boolean;
  v_rostered boolean;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null or not public.customer_may_change(a) or p_date is null then
    return;
  end if;
  select * into b from branches where id = a.branch_id;
  if p_date < public.branch_today(b.id) or p_date > public.branch_today(b.id) + 30 then
    return;
  end if;
  v_room := public.mode_uses_rooms(b.mode) and exists (
    select 1 from appointment_services x join services s on s.id = x.service_id
    where x.appointment_id = a.id and s.requires_room);
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  return query
    select s.slot, s.starts_at from public.book_slots(b.id, p_date, a.duration_min, a.employee_id, a.id) s
    where s.available and s.starts_at >= now() + interval '30 minutes' and s.starts_at <> a.scheduled_at
      and (v_rostered or s.slot between '09:00' and '23:30')
      and (not v_room or public.free_room(b.id, s.starts_at, a.duration_min, a.id) is not null)
    order by s.starts_at;
end;
$$;

create function public.public_booking_move(p_token text, p_at timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  b branches;
  tz text;
  v_room uuid;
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
  if not public.customer_may_change(a) then
    raise exception 'too_late_to_change' using errcode = '22023';
  end if;
  select * into b from branches where id = a.branch_id;
  tz := public.branch_tz(b.id);
  -- One booking or move at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if p_at is null or not exists (
       select 1 from public.public_booking_move_slots(p_token, (p_at at time zone tz)::date) s where s.starts_at = p_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  v_room := a.room_id;
  if public.mode_uses_rooms(b.mode) and exists (
       select 1 from appointment_services x join services s on s.id = x.service_id
       where x.appointment_id = a.id and s.requires_room) then
    -- The same room when it is free at the new time, otherwise another free one.
    if v_room is null or exists (
         select 1 from appointments x
         where x.room_id = v_room and x.id <> a.id and x.status in ('booked', 'waiting', 'in_progress')
           and tstzrange(x.scheduled_at, x.scheduled_at + make_interval(mins => x.duration_min))
               && tstzrange(p_at, p_at + make_interval(mins => a.duration_min))) then
      v_room := public.free_room(b.id, p_at, a.duration_min, a.id);
    end if;
  end if;

  update appointments
  set scheduled_at = p_at, business_date = (p_at at time zone tz)::date, room_id = v_room, updated_at = now()
  where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, null, 'update', 'appointment', a.id,
    'Moved online by ' || coalesce(a.customer_name, 'the customer')
    || ' from ' || to_char(a.scheduled_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI')
    || ' to ' || to_char(p_at at time zone tz, 'Dy FMDD Mon YYYY HH24:MI'));
  return jsonb_build_object('scheduled_at', p_at);
end;
$$;

-- The customer's booking: as in migration 055, plus whether they may still change the time.
create or replace function public.public_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  b branches;
  bu businesses;
  v_cutoff int;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null then
    return null;
  end if;
  select * into b from branches where id = a.branch_id;
  select * into bu from businesses where id = a.business_id;
  v_cutoff := coalesce((b.settings ->> 'cancel_cutoff_hours')::int, 12);
  return jsonb_build_object(
    'status', a.status, 'scheduled_at', a.scheduled_at, 'duration_min', a.duration_min, 'customer_name', a.customer_name,
    'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = a.employee_id),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor))
                          from appointment_services x where x.appointment_id = a.id), '[]'),
    'can_cancel', a.status = 'booked' and now() <= a.scheduled_at - make_interval(hours => v_cutoff),
    'can_change', public.customer_may_change(a),
    'salon', jsonb_build_object(
      'business_name', bu.name, 'branch_name', b.name, 'mode', b.mode, 'address', b.address, 'phone', b.phone,
      'logo_path', b.logo_path, 'currency', bu.currency, 'timezone', bu.timezone, 'country_code', bu.country_code,
      'slug', case when coalesce((b.settings ->> 'online_booking')::boolean, false) then b.booking_slug end,
      'cancel_cutoff_hours', v_cutoff,
      -- For Change Time: the salon's open days and today, as on the booking page.
      'open_days', coalesce(b.opening_hours -> 'days', '[0,1,2,3,4,5,6]'::jsonb),
      'today', public.branch_today(b.id)));
end;
$$;

-- Online booking: as in migration 106, plus the page's language, kept on the booking and on the customer.
create or replace function public.public_book(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_services uuid[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'service_ids', '[]'))::uuid), '{}');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_at timestamptz := nullif(p ->> 'starts_at', '')::timestamptz;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text := btrim(coalesce(p ->> 'phone', ''));
  v_digits text := regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g');
  v_notes text := nullif(btrim(coalesce(p ->> 'notes', '')), '');
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_len int;
  v_room boolean;
  v_room_id uuid;
  c customers;
  v_id uuid;
  v_token text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
begin
  if b.id is null then
    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  -- One booking at a time per branch, so two people cannot take the last free time together.
  perform 1 from branches where id = b.id for update;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  -- The same check as everywhere (F1): a number for the salon's country, or one with its own country code; matched
  -- and saved with the country code.
  v_phone := public.phone_or_null(v_phone, (select country_code from businesses where id = b.business_id));
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_digits := regexp_replace(v_phone, '\D', '', 'g');
  if char_length(coalesce(v_notes, '')) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  select l.minutes, l.needs_room into v_len, v_room from public.booking_length(b.business_id, v_services) l;
  if cardinality(v_services) = 0 then
    raise exception 'services_required' using errcode = '22023';
  end if;
  if v_len is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  if v_at is null or not exists (
    select 1 from public.public_booking_slots(p ->> 'slug', (v_at at time zone public.branch_tz(b.id))::date, v_services, v_employee) s
    where s.starts_at = v_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  -- Against floods: a few upcoming online bookings per phone number, and a cap per hour per branch.
  if (select count(*) from appointments a join customers cu on cu.id = a.customer_id
      where a.business_id = b.business_id and a.source = 'app' and a.status = 'booked' and a.scheduled_at > now()
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = right(v_digits, 9)) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from appointments a where a.branch_id = b.id and a.source = 'app'
      and a.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  if v_room and public.mode_uses_rooms(b.mode) then
    v_room_id := public.free_room(b.id, v_at, v_len);
  end if;

  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = right(v_digits, 9)
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language)
    returning * into c;
  elsif v_language is not null and c.language is distinct from v_language then
    update customers set language = v_language where id = c.id;
  end if;

  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at,
                            business_date, duration_min, employee_id, room_id, notes, booking_token, language)
  values (b.business_id, b.id, c.id, c.name, 'app', 'booked', v_at, (v_at at time zone public.branch_tz(b.id))::date,
          v_len, v_employee, v_room_id, v_notes, v_token, v_language)
  returning id into v_id;
  insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
  select v_id, s.id, s.name, v_employee, coalesce(s.duration_min, 0), s.price_minor
  from services s where s.id = any (v_services);
  perform public.write_audit(b.business_id, b.id, null, 'create', 'appointment', v_id, 'Booked online: ' || c.name);
  return jsonb_build_object('token', v_token, 'scheduled_at', v_at);
end;
$function$;

revoke execute on function public.public_booking_move_slots(text, date), public.public_booking_move(text, timestamptz)
  from public;
grant execute on function public.public_booking_move_slots(text, date), public.public_booking_move(text, timestamptz)
  to anon, authenticated;

-- ── Alerts: a move by the customer online tells the salon ────────────────────────────────────────────────
-- As in migration 096, plus "Moved by the customer online" to the front desk (the owner when there is none).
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
      perform public.notify(new.business_id, new.branch_id, array['cashier']::member_role[], 'online_moved',
        'Moved by the customer online', v_who || ' · now ' || v_when, 'appointment', new.id,
        v_data || jsonb_build_object('was', old.scheduled_at), 'moved-online:' || new.id || ':' || now(),
        new.scheduled_at, true);
    end if;
    if v_old_stylist is distinct from v_stylist then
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
      perform public.notify(new.business_id, new.branch_id, array['cashier']::member_role[],
        case when v_online then 'online_cancelled' else 'booking_cancelled' end,
        case when v_online then 'Online booking cancelled' else 'Booking cancelled' end,
        v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
        'appointment', new.id, v_data, 'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'), true);
      perform public.notify_member(v_stylist, new.branch_id, 'booking_cancelled', 'Booking cancelled',
        v_who || ' · ' || to_char(old.scheduled_at at time zone tz, 'Dy DD Mon HH24:MI'),
        'appointment', new.id, v_data, 'cancelled:' || new.id, greatest(old.scheduled_at, now() + interval '2 hours'));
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
