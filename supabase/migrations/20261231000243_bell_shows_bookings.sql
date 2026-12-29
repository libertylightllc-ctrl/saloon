-- The bell shows every alert (owner, 29 Dec 2026). Until now an alert left the list when it ended: "New online booking"
-- ended at the booking's time, or at once when the booking was moved or cancelled. No old row is changed or deleted.
-- 1. An alert stays in the bell for 30 days after it was made, also when it has ended. Each person still reads only their own.
-- 2. The bell's list and number come from two functions; they run with the person's own rights, so the booking's details show
--    only when that login may see the booking. Only the newest "Good morning" of a branch is listed and counted.
-- 3. The phone alert names the service. 4. The owner sees online bookings in the bell also when managers or the front desk
--    get the phone alert; the owner's phone stays quiet then, as before. 5. A device can ask whether it is still signed up.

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

-- The newest 60 booking alerts and the newest 60 others, so neither pushes the other out.
create function public.my_alerts(p_member uuid)
returns table (id uuid, type text, title text, body text, data jsonb, entity_type text, entity_id uuid, read_at timestamptz,
               created_at timestamptz, booking boolean, service text, booking_status text, booking_at timestamptz)
language sql stable set search_path = public as $$
  select n.id, n.type, n.title, n.body, n.data, n.entity_type, n.entity_id, n.read_at, n.created_at, n.booking,
         case when a.id is not null then public.alert_service(a.id) end, a.status::text, a.scheduled_at
  from (select b.*, public.is_booking_alert(b.type) as booking,
               row_number() over (partition by public.is_booking_alert(b.type) order by b.created_at desc, b.id) as place
        from public.bell_alerts(p_member) b) n
  left join appointments a on n.entity_type = 'appointment' and a.id = n.entity_id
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

-- ── 4. The owner's bell ──────────────────────────────────────────────────────────────────────────────────────
-- The people of online_booking_recipients() get the alert on the phone and in the bell, as before. An owner who is not
-- one of them gets it in the bell only: it is written as already sent, so no phone rings.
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
  where m.id in (select public.online_booking_recipients(p_branch, p_stylist))
    and m.business_id = p_business and m.user_id is distinct from auth.uid()
  on conflict (member_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key,
                             expires_at, pushed_at)
  select p_business, p_branch, m.id, p_type, p_title, p_body, coalesce(p_data, '{}'), 'appointment', p_entity_id,
         p_dedupe, p_expires, now()
  from members m
  where m.business_id = p_business and m.role = 'owner' and m.active and m.user_id is distinct from auth.uid()
    and m.id not in (select public.online_booking_recipients(p_branch, p_stylist))
  on conflict (member_id, dedupe_key) do nothing;
  return v_count;
end;
$$;

-- ── 5. Is this device still signed up? ───────────────────────────────────────────────────────────────────────
-- Only for the person's own sign-up: true or false, nothing else.
create function public.web_push_on(p_endpoint text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from web_push_subscriptions w where w.endpoint = p_endpoint and w.user_id = auth.uid())
$$;

revoke execute on function public.is_booking_alert(text), public.alert_service(uuid), public.bell_alerts(uuid),
  public.my_alerts(uuid), public.my_unread_alerts(uuid), public.web_push_on(text) from public, anon;
grant execute on function public.is_booking_alert(text), public.alert_service(uuid), public.bell_alerts(uuid),
  public.my_alerts(uuid), public.my_unread_alerts(uuid), public.web_push_on(text) to authenticated;
