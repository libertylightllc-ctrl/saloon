-- The bell shows every alert, and the owner gets every booking alert (owner's decision, 29 Dec 2026; it replaces the rule of
-- 16 Dec). Until now an alert left the list when it ended: "New online booking" ended at the booking's time, or at once when
-- the booking was moved or cancelled. Nothing is deleted.
-- 1. An alert stays in the bell for 30 days after it was made, also when it has ended. Each person still reads only their own.
-- 2. The bell's list and number come from functions that run with the person's own rights: the booking's details show only
--    when that login may see the booking. Only the newest "Good morning" of a branch is listed and counted.
-- 3. The phone alert names the service.
-- 4. The owner gets every alert about a booking, in the bell and on their phones, whoever else works at the branch. One change
--    gives the owner one alert. Managers, the front desk and stylists get what they got.
-- 5. A device can ask whether it is still signed up.
-- 6. Going live: alerts that ended before today come back into the list as read, so no bell shows old ones as new. No old
--    alert goes to a phone: the sender takes only alerts made in the last 15 minutes that were not sent.

-- ── 1. Reading ───────────────────────────────────────────────────────────────────────────────────────────────
alter policy "people read their own current notifications" on public.notifications using (
  exists (select 1 from members m where m.id = notifications.member_id and m.user_id = auth.uid())
  and (expires_at is null or expires_at > now()
       or (type <> 'push_test' and created_at > now() - interval '30 days')));

-- ── 2. The list and the number ───────────────────────────────────────────────────────────────────────────────
create function public.is_booking_alert(p_type text) returns boolean
language sql immutable set search_path = public as $$
  select p_type in ('new_booking', 'online_booking', 'booking_request', 'request_ended', 'booking_moved', 'online_moved',
                    'booking_cancelled', 'online_cancelled', 'client_arrived', 'no_show', 'long_wait', 'waitlist_free')
$$;

-- The services of a booking, and of the whole group when it is one: "Haircut + Beard Trim".
create function public.alert_service(p_appointment uuid) returns text
language sql stable set search_path = public as $$
  select string_agg(x.name, ' + ' order by x.name) from (
    select distinct s.name_snapshot as name
    from appointments a
    join appointments g on g.id = a.id or (a.group_id is not null and g.group_id = a.group_id)
    join appointment_services s on s.appointment_id = g.id
    where a.id = p_appointment) x
$$;

-- What the bell holds for one login: not the tests, and only the newest "Good morning" of each branch.
create function public.bell_alerts(p_member uuid) returns setof public.notifications
language sql stable set search_path = public as $$
  select n.* from notifications n
  where n.member_id = p_member and n.type <> 'push_test'
    and (n.type <> 'daily_digest' or not exists (
          select 1 from notifications d where d.member_id = n.member_id and d.type = 'daily_digest'
            and d.branch_id is not distinct from n.branch_id and d.created_at > n.created_at))
$$;

-- The newest 60 booking alerts and the newest 60 others, so neither pushes the other out. `state` is what became of the
-- booking since that alert: cancelled, moved, or the booking's own state now.
create function public.my_alerts(p_member uuid)
returns table (id uuid, type text, title text, body text, data jsonb, entity_type text, entity_id uuid, read_at timestamptz,
               created_at timestamptz, booking boolean, service text, state text)
language sql stable set search_path = public as $$
  select n.id, n.type, n.title, n.body, n.data, n.entity_type, n.entity_id, n.read_at, n.created_at, n.booking,
         case when a.id is not null then public.alert_service(a.id) end,
         case when a.status = 'cancelled' or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_cancelled', 'online_cancelled', 'request_ended')) then 'cancelled'
              when a.scheduled_at <> (n.data ->> 'at')::timestamptz or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_moved', 'online_moved')) then 'moved'
              else a.status::text end
  from (select b.*, public.is_booking_alert(b.type) as booking,
               row_number() over (partition by public.is_booking_alert(b.type) order by b.created_at desc, b.id) as place
        from public.bell_alerts(p_member) b) n
  left join appointments a on n.entity_type = 'appointment' and n.booking and a.id = n.entity_id
  where n.place <= 60
  order by n.created_at desc, n.id
$$;

-- The bell's number: unread booking alerts, and the other unread ones that have not ended.
create function public.my_unread_alerts(p_member uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'bookings', count(*) filter (where public.is_booking_alert(b.type)),
    'other', count(*) filter (where not public.is_booking_alert(b.type) and (b.expires_at is null or b.expires_at > now())))
  from public.bell_alerts(p_member) b where b.read_at is null
$$;

-- ── 3. The phone alert names the service ─────────────────────────────────────────────────────────────────────
do $$
declare
  v_def text := pg_get_functiondef('public.take_alerts(int)'::regprocedure);
  v_old text := 'coalesce(t.data, ''{}''::jsonb),';
begin
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'take_alerts is not as expected';
  end if;
  execute replace(v_def, v_old, 'coalesce(t.data, ''{}''::jsonb) || case when t.entity_type = ''appointment''
           then jsonb_strip_nulls(jsonb_build_object(''service'', public.alert_service(t.entity_id))) else ''{}'' end,');
end $$;

-- ── 4. The owner gets every booking alert ────────────────────────────────────────────────────────────────────
-- Which alerts: every one about a booking and the waitlist. A walk-in without a booking is no booking: those alerts go to the
-- people they went to before.
create function public.owner_hears(p_type text, p_data jsonb) returns boolean
language sql immutable set search_path = public as $$
  select public.is_booking_alert(p_type) and p_type <> 'long_wait'
    and not (p_type = 'client_arrived' and coalesce(p_data ->> 'source', '') = 'walk_in')
$$;

-- One alert to the owner for one change, however many people it concerns: a visit with a bather and a groomer, a group, or a
-- booking that goes from one stylist to another. As with every alert, not to the person who did it themselves.
create function public.tell_owner(p_business uuid, p_branch uuid, p_type text, p_title text, p_body text, p_entity_type text,
                                  p_entity_id uuid, p_data jsonb, p_dedupe text, p_expires timestamptz,
                                  p_skip_actor boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_now text := statement_timestamp()::text || '|';
  v_told text := coalesce(current_setting('saloqo.owner_told', true), '');
  v_about text := '[' || coalesce((select coalesce(a.group_id, a.series_id, a.id)::text from appointments a
                                   where p_entity_type = 'appointment' and a.id = p_entity_id), p_type || coalesce(p_dedupe, '')) || ']';
  v_data jsonb := coalesce(p_data, '{}');
  v_body text := p_body;
  v_count int;
begin
  if left(v_told, length(v_now)) <> v_now then
    v_told := v_now;
  end if;
  if position(v_about in v_told) > 0 then
    return 0;
  end if;
  perform set_config('saloqo.owner_told', v_told || v_about, true);
  -- "Now with someone else" is for the stylist who had it; the owner reads the booking's time.
  if v_data ? 'reassigned' then
    v_data := v_data - 'reassigned';
    v_body := (v_data ->> 'customer') || ' · now ' || to_char((v_data ->> 'at')::timestamptz at time zone public.branch_tz(p_branch), 'Dy DD Mon HH24:MI');
  end if;
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key, expires_at)
  select p_business, p_branch, m.id, p_type, p_title, v_body, v_data, p_entity_type, p_entity_id, p_dedupe, p_expires
  from members m
  where m.business_id = p_business and m.role = 'owner' and m.active and (not p_skip_actor or m.user_id is distinct from auth.uid())
  on conflict (member_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- By login type: as before, and the owner through tell_owner() for a booking.
CREATE OR REPLACE FUNCTION public.notify(p_business uuid, p_branch uuid, p_roles member_role[], p_type text, p_title text, p_body text, p_entity_type text DEFAULT NULL::text, p_entity_id uuid DEFAULT NULL::uuid, p_data jsonb DEFAULT '{}'::jsonb, p_dedupe text DEFAULT NULL::text, p_expires timestamp with time zone DEFAULT NULL::timestamp with time zone, p_or_owner boolean DEFAULT false, p_skip_actor boolean DEFAULT true)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_roles member_role[] := p_roles;
  v_count int;
  v_owner boolean := public.owner_hears(p_type, p_data);
begin
  if p_expires is not null and p_expires <= now() then
    return 0;
  end if;
  if p_or_owner and not exists (
       select 1 from members m
       where m.business_id = p_business and m.active and m.role = any (p_roles) and m.role <> 'owner'
         and (p_branch is null or m.role = 'accountant'
              or exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = p_branch))) then
    v_roles := v_roles || 'owner'::member_role;
  end if;
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key,
                             expires_at)
  select p_business, p_branch, m.id, p_type, p_title, p_body, p_data, p_entity_type, p_entity_id, p_dedupe, p_expires
  from members m
  where m.business_id = p_business and m.active and m.role = any (v_roles) and not (v_owner and m.role = 'owner')
    and (not p_skip_actor or m.user_id is distinct from auth.uid())
    and (p_branch is null or m.role in ('owner', 'accountant')
         or exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = p_branch))
  on conflict (member_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  if v_owner then
    v_count := v_count + public.tell_owner(p_business, p_branch, p_type, p_title, p_body, p_entity_type, p_entity_id, p_data, p_dedupe,
                                          p_expires, p_skip_actor);
  end if;
  return v_count;
end;
$function$;

-- To one stylist: as before, and the owner of the salon too for a booking (also when the booking has no stylist with a login).
create or replace function public.notify_member(p_member uuid, p_branch uuid, p_type text, p_title text, p_body text,
                                                p_entity_type text, p_entity_id uuid, p_data jsonb, p_dedupe text,
                                                p_expires timestamptz) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_count int := 0;
  v_owner boolean := p_branch is not null and public.owner_hears(p_type, p_data);
begin
  if p_expires is not null and p_expires <= now() then
    return 0;
  end if;
  if p_member is not null then
    insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key,
                               expires_at)
    select m.business_id, p_branch, m.id, p_type, p_title, p_body, coalesce(p_data, '{}'), p_entity_type, p_entity_id,
           p_dedupe, p_expires
    from members m
    where m.id = p_member and m.active and m.user_id is distinct from auth.uid() and not (v_owner and m.role = 'owner')
    on conflict (member_id, dedupe_key) do nothing;
    get diagnostics v_count = row_count;
  end if;
  if v_owner then
    v_count := v_count + public.tell_owner((select b.business_id from branches b where b.id = p_branch), p_branch, p_type, p_title,
                                           p_body, p_entity_type, p_entity_id, p_data, p_dedupe, p_expires);
  end if;
  return v_count;
end;
$$;

-- An online booking: the managers and front desk of the branch, the booked stylist, and now always the owner. The Home card
-- "Get Alerts For New Online Bookings" reads the same list.
create or replace function public.online_booking_recipients(p_branch uuid, p_stylist uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.id
  from members m join branches b on b.id = p_branch and b.business_id = m.business_id
  where m.active
    and (m.id = p_stylist or m.role = 'owner'
         or (m.role in ('manager', 'cashier')
             and exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = b.id)))
$$;

create or replace function public.notify_online(p_business uuid, p_branch uuid, p_stylist uuid, p_type text, p_title text,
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
  where m.id in (select public.online_booking_recipients(p_branch, p_stylist)) and m.role <> 'owner'
    and m.business_id = p_business and m.user_id is distinct from auth.uid()
  on conflict (member_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count + public.tell_owner(p_business, p_branch, p_type, p_title, p_body, 'appointment', p_entity_id, p_data, p_dedupe, p_expires);
end;
$$;

-- ── 5. Is this device still signed up? ───────────────────────────────────────────────────────────────────────
-- Only for the person's own sign-up: true or false, nothing else.
create function public.web_push_on(p_endpoint text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from web_push_subscriptions w where w.endpoint = p_endpoint and w.user_id = auth.uid())
$$;

-- ── 6. Going live ────────────────────────────────────────────────────────────────────────────────────────────
-- Ended alerts were hidden until now; they come back into the list as read.
update public.notifications set read_at = now() where read_at is null and expires_at <= now();

revoke execute on function public.owner_hears(text, jsonb), public.tell_owner(uuid, uuid, text, text, text, text, uuid, jsonb, text,
  timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.is_booking_alert(text), public.alert_service(uuid), public.bell_alerts(uuid),
  public.my_alerts(uuid), public.my_unread_alerts(uuid), public.web_push_on(text) from public, anon;
grant execute on function public.is_booking_alert(text), public.alert_service(uuid), public.bell_alerts(uuid),
  public.my_alerts(uuid), public.my_unread_alerts(uuid), public.web_push_on(text) to authenticated;
