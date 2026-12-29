begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'notifications'::text t, array['read_at'] c;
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
create temp table _n0 as select id, member_id, read_at, coalesce(read_at is null and expires_at<=now(), false) as ended from notifications;
create temp table _b0 as select member_id, count(*) n from notifications where read_at is null and type<>'push_test' and (expires_at is null or expires_at>now()) group by 1;
create function pg_temp.al_live() returns jsonb language plpgsql as $p$ declare n int; k int; d text; t timestamptz; begin
  if exists (select 1 from notifications where read_at is null and expires_at<=now()) then raise exception 'NOTHING SAVED, an ended alert is still unread'; end if;
  select count(*) filter (where z.ended), count(*) filter (where not z.ended or x.read_at is distinct from now()) into n, k from _n0 z left join notifications x using (id) where x.id is null or x.read_at is distinct from z.read_at;
  if k>0 or n<>(select count(*) from _n0 where ended) then raise exception 'NOTHING SAVED, read marks not as planned: % %', n, k; end if;
  if exists (select 1 from (select distinct member_id from _n0) m left join _b0 b using (member_id) cross join lateral (select (j->>'bookings')::int+(j->>'other')::int c from (select public.my_unread_alerts(m.member_id) j) q) q where q.c>coalesce(b.n,0)) then raise exception 'NOTHING SAVED, a bell would show more unread alerts than before'; end if;
  select string_agg(schedule||'|'||command||'|'||active, ';') into d from cron.job where jobname='booking-alerts-60-days';
  if d is distinct from '45 3 * * *|delete from public.notifications where public.is_booking_alert(type) and created_at < now() - interval ''60 days''|true' or (select count(*) from cron.job)<>(select count(*)+1 from _j) then raise exception 'NOTHING SAVED, the nightly job: %', d; end if;
  if not exists (select 1 from pg_index i where i.indexrelid='public.notifications_member_entity_idx'::regclass and i.indisvalid) then raise exception 'NOTHING SAVED, the index'; end if;
  t := (date_trunc('day', now() at time zone 'UTC')+interval '3 hours 45 minutes') at time zone 'UTC'; if t<=now() then t := t+interval '1 day'; end if;
  return jsonb_build_object('old alerts marked read', n, 'bells with more unread than before', 0, 'first nightly run (Dubai)', to_char(t at time zone 'Asia/Dubai','DD Mon HH24:MI'), 'it deletes', (select count(*) from notifications where public.is_booking_alert(type) and created_at<t-interval '60 days'), 'alerts now', (select count(*) from notifications));
end $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns();
create temp table _n as select (select count(*) from supabase_migrations.schema_migrations) n, (select count(*) from pg_policies) po;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create temp table _p as select * from pg_temp.pols();
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create temp table _t as select * from pg_temp.trgs(); create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000242' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- The bell shows every alert, and the owner gets every booking alert (owner's decision, 29 Dec 2026; it replaces the rule of
-- 16 Dec). Until now an alert left the list when it ended: "New online booking" ended at the booking's time, or at once when
-- the booking was moved or cancelled.
-- 1. An alert stays in the bell for 30 days after it was made, also when it has ended. Each person still reads only their own,
--    and a login that is switched off reads none.
-- 2. The bell's list and number come from functions that run with the person's own rights: the booking's details show only
--    when that login may see the booking. Only the newest "Good morning" of a branch is listed and counted. The list comes in
--    steps of 50 ("Show More"), so all of it can be reached.
-- 3. The phone alert names the service, except to the person the booking was taken from. In a booking for several people a
--    stylist gets only their own services, in the bell and on the phone.
-- 4. The owner gets every alert about a booking, in the bell and on their phones, whoever else works at the branch. One change
--    gives the owner one alert. Managers, the front desk and stylists get what they got.
-- 5. Going live: alerts that ended before today come back into the list as read, so no bell shows old ones as new. No old
--    alert goes to a phone: the sender takes only alerts made in the last 15 minutes that were not sent.
-- 6. Deleting a customer's details also takes the name out of saved alerts and of the texts sent to phones.
-- 7. Booking alerts are deleted for good 60 days after they were made, with the texts sent to phones.

-- ── 1. Reading ───────────────────────────────────────────────────────────────────────────────────────────────
alter policy "people read their own current notifications" on public.notifications using (
  member_id in (select m.id from members m where m.user_id = (select auth.uid()) and m.active)
  and (expires_at is null or expires_at > now()
       or (type <> 'push_test' and created_at > now() - interval '30 days')));

-- For "what became of this booking", also with thousands of alerts.
create index notifications_member_entity_idx on public.notifications (member_id, entity_id);

-- ── 2. The list and the number ───────────────────────────────────────────────────────────────────────────────
create function public.is_booking_alert(p_type text) returns boolean
language sql immutable set search_path = public as $$
  select p_type in ('new_booking', 'online_booking', 'booking_request', 'request_ended', 'booking_moved', 'online_moved',
                    'booking_cancelled', 'online_cancelled', 'client_arrived', 'no_show', 'long_wait', 'waitlist_free')
$$;

-- The services of a booking, and of the whole group when it is one: "Haircut + Beard Trim". A stylist gets only their own
-- (as stylist, groomer or bather); the owner, managers and the front desk get all.
create function public.alert_service(p_appointment uuid, p_member uuid) returns text
language sql stable set search_path = public as $$
  select string_agg(x.name, ' + ' order by x.name) from (
    select distinct s.name_snapshot as name
    from appointments a
    join appointments g on g.id = a.id or (a.group_id is not null and g.group_id = a.group_id)
    join appointment_services s on s.appointment_id = g.id
    where a.id = p_appointment
      and ((select m.role from members m where m.id = p_member) <> 'staff'
           or exists (select 1 from employees e where e.member_id = p_member and e.id in (g.employee_id, g.bather_id)))) x
$$;

-- One step of the bell: 50 alerts, the newest first, before the last one already shown. p_kind: 'bookings', 'other' or 'all'.
-- Not the tests, and only the newest "Good morning" of each branch. `state` is what became of the booking since that alert:
-- cancelled, moved, or the booking's own state now.
create function public.my_alerts(p_member uuid, p_kind text default 'all', p_before timestamptz default null, p_before_id uuid default null)
returns table (id uuid, type text, title text, body text, data jsonb, entity_type text, entity_id uuid, read_at timestamptz,
               created_at timestamptz, booking boolean, service text, state text)
language sql stable set search_path = public as $$
  select n.id, n.type, n.title, n.body, n.data, n.entity_type, n.entity_id, n.read_at, n.created_at, public.is_booking_alert(n.type),
         case when a.id is not null then public.alert_service(a.id, p_member) end,
         case when a.status = 'cancelled' or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_cancelled', 'online_cancelled', 'request_ended')) then 'cancelled'
              when a.scheduled_at <> (n.data ->> 'at')::timestamptz or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_moved', 'online_moved')) then 'moved'
              else a.status::text end
  from (select x.* from notifications x
        where x.member_id = p_member and x.type <> 'push_test'
          and (p_kind = 'all' or public.is_booking_alert(x.type) = (p_kind = 'bookings'))
          and (p_before is null or (x.created_at, x.id) < (p_before, p_before_id))
          and (x.type <> 'daily_digest' or not exists (
                select 1 from notifications d where d.member_id = x.member_id and d.type = 'daily_digest'
                  and d.branch_id is not distinct from x.branch_id and d.created_at > x.created_at))
        order by x.created_at desc, x.id desc limit 50) n
  left join appointments a on n.entity_type = 'appointment' and public.is_booking_alert(n.type) and a.id = n.entity_id
  order by n.created_at desc, n.id desc
$$;

-- The bell's number: unread booking alerts, and the other unread ones that have not ended. Each one is in the list.
create function public.my_unread_alerts(p_member uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'bookings', count(*) filter (where public.is_booking_alert(n.type)),
    'other', count(*) filter (where not public.is_booking_alert(n.type) and (n.expires_at is null or n.expires_at > now())))
  from notifications n
  where n.member_id = p_member and n.read_at is null and n.type <> 'push_test'
    and (n.type <> 'daily_digest' or not exists (
          select 1 from notifications d where d.member_id = n.member_id and d.type = 'daily_digest'
            and d.branch_id is not distinct from n.branch_id and d.created_at > n.created_at))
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
  execute replace(v_def, v_old, 'coalesce(t.data, ''{}''::jsonb) || case when t.entity_type = ''appointment'' and not coalesce(t.data ? ''reassigned'', false)
           then jsonb_strip_nulls(jsonb_build_object(''service'', public.alert_service(t.entity_id, t.member_id))) else ''{}'' end,');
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
    select m.business_id, p_branch, m.id, p_type, p_title, p_body,
           -- Now with someone else: the stylist who had it is not given the new time.
           case when p_data ? 'reassigned' then p_data - 'at' else coalesce(p_data, '{}') end, p_entity_type, p_entity_id, p_dedupe, p_expires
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

-- ── 5. Going live ────────────────────────────────────────────────────────────────────────────────────────────
-- Ended alerts were hidden until now; they come back into the list as read.
update public.notifications set read_at = now() where read_at is null and expires_at <= now();

-- ── 6. A deleted customer's name ─────────────────────────────────────────────────────────────────────────────
-- Out of the alerts, and out of the texts kept of what went to phones:
-- a. alerts about their own bookings, about their guests who have no record of their own, and about refunds and discounts on
--    their sales: the name and the typed reason go (the reason stays with the sale). Never by the name alone;
-- b. any other alert with a text someone typed (a cash difference, a leave answer, a support message): their phone, their
--    email and their full name are taken out of that text. Each of the three stays when it is also another customer's or
--    someone's of the staff, and a name of one word stays, like a pet's name: nobody can tell who is meant.
-- No title holds a name of a customer, and no other alert does: the waitlist, vaccinations and visits due hold only numbers.
create function public.forget_alerts(p_customer uuid, p_name text default null, p_phone text default null, p_email text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (select business_id from customers where id = p_customer);
  v_gone text := 'Deleted customer';
  v_typed text[] := array['reason', 'note', 'preview', 'message', 'answer'];
  v_name text := btrim(p_name);
  v_email text := lower(btrim(p_email));
  v_digits text := regexp_replace(p_phone, '\D', '', 'g');
  v_last text := right(v_digits, 8);
  v_find text;
  v_ids uuid[];
begin
  v_ids := array(
    select n.id from notifications n
    where n.business_id = v_business
      and ((n.entity_type = 'sale' and n.entity_id in (select s.id from sales s where s.customer_id = p_customer))
           or (n.entity_type = 'appointment' and exists (
                 select 1 from appointments a left join booking_groups g on g.id = a.group_id
                 where a.id = n.entity_id and coalesce(a.customer_id, g.customer_id) = p_customer))));
  update notifications n
  set body = case when n.data ? 'customer' then v_gone
                  when n.data ->> 'reason' <> '' and right(n.body, length(n.data ->> 'reason')) = n.data ->> 'reason'
                    then left(n.body, -length(n.data ->> 'reason')) || '—'
                  when n.data ->> 'reason' <> '' then v_gone else n.body end,
      data = n.data || case when n.data ? 'customer' then jsonb_build_object('customer', v_gone) else '{}' end
                    || case when n.data ->> 'reason' <> '' then '{"reason": "—"}' else '{}'::jsonb end
  where n.id = any (v_ids);
  update push_deliveries set body = v_gone where notification_id = any (v_ids);

  -- The full name, two words or more, as whole words: "Ali Omar" is not taken out of "Ali Omari".
  if v_name ~ '[[:alnum:]]\S*\s+\S*[[:alnum:]]' and v_name <> v_gone then
    v_find := '(?<![[:alnum:]])' || regexp_replace(regexp_replace(v_name, '([^[:alnum:][:space:]])', '\\\1', 'g'), '\s+', '\\s+', 'g') || '(?![[:alnum:]])';
    if exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and x.name ~* v_find)
       or exists (select 1 from employees x where x.business_id = v_business and x.full_name ~* v_find)
       or exists (select 1 from members x where x.business_id = v_business and x.display_name ~* v_find) then
      v_find := null;
    end if;
  end if;
  if v_email <> ''
     and not exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and lower(btrim(x.email)) = v_email)
     and not exists (select 1 from members x join auth.users u on u.id = x.user_id where x.business_id = v_business and lower(u.email) = v_email) then
    v_find := concat_ws('|', v_find, '(?<![[:alnum:]._%+-])' || regexp_replace(v_email, '([^[:alnum:]])', '\\\1', 'g') || '(?![[:alnum:]-]|\.[[:alnum:]])');
  end if;
  -- The phone however it was typed: +971501234567, 050 123 4567, 050-1234567. In front of its last 8 digits only its own
  -- other digits, a 0, or a country code after + or 00: the amount in "500 050 123 4567" stays.
  if length(v_last) = 8
     and not exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last)
     and not exists (select 1 from employees x where x.business_id = v_business and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last)
     and not exists (select 1 from members x where x.business_id = v_business and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last) then
    v_find := concat_ws('|', v_find, '(?<![[:alnum:]])(?:[(]?(?:\+|00)[ (]?(?:[0-9][ ()./-]{0,2}){0,7}|[(]?(?:0[ ()./-]{0,2})?(?:'
      || (select string_agg(regexp_replace(right(p.d, i), '(\d)', '\1[ ()./-]{0,2}', 'g'), '|' order by i desc)
          from (select left(v_digits, -8) d) p, generate_series(0, length(p.d)) i)
      || '))' || regexp_replace(v_last, '(\d)(?=\d)', '\1[ ()./-]{0,2}', 'g') || '(?![[:alnum:]])');
  end if;
  if v_find is null then
    return;
  end if;
  -- Only alerts where it stands in the typed text itself, of this salon only.
  v_ids := array(
    select n.id from notifications n
    where n.data ?| v_typed
      and (n.business_id = v_business
           -- What the salon wrote to Saloqo also waits in the alerts of the Saloqo team.
           or (n.type = 'support_waiting' and n.entity_id in (select t.id from support_threads t where t.business_id = v_business)))
      and exists (select 1 from jsonb_each_text(n.data) k where k.key = any (v_typed) and k.value ~* v_find));
  update notifications n
  set body = regexp_replace(n.body, v_find, v_gone, 'gi'),
      data = n.data || (select jsonb_object_agg(k.key, regexp_replace(k.value, v_find, v_gone, 'gi'))
                        from jsonb_each_text(n.data) k where k.key = any (v_typed) and k.value is not null)
  where n.id = any (v_ids);
  update push_deliveries set body = regexp_replace(body, v_find, v_gone, 'gi') where notification_id = any (v_ids) and body ~* v_find;
end;
$$;

do $$
declare
  v_fn text;
  v_def text;
  v_old text := 'perform public.forget_booking_push(c.id);';
begin
  foreach v_fn in array array['public.delete_customer(uuid,uuid,text)', 'public.admin_person_erase(uuid,text,uuid,text,text)'] loop
    v_def := pg_get_functiondef(v_fn::regprocedure);
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
      raise exception '% is not as expected', v_fn;
    end if;
    execute replace(v_def, v_old, v_old || ' perform public.forget_alerts(c.id, c.name, c.phone, c.email);');
  end loop;
end $$;

-- Customers deleted before today.
select public.forget_alerts(c.id) from public.customers c where c.deleted_at is not null or c.erased_at is not null;

-- ── 7. Deleted for good after 60 days ────────────────────────────────────────────────────────────────────────
-- 30 days in the list and 30 more for questions. Only alerts about bookings and the waitlist. The texts sent to phones go in
-- the same step (on delete cascade), and nothing else points to an alert. The jobs do not make one again: they go by the
-- visit itself (wait_notified_at, its status), not by the old alert.
select cron.schedule('booking-alerts-60-days', '45 3 * * *',
  $$delete from public.notifications where public.is_booking_alert(type) and created_at < now() - interval '60 days'$$);

revoke execute on function public.forget_alerts(uuid, text, text, text), public.owner_hears(text, jsonb), public.tell_owner(uuid, uuid, text, text, text, text, uuid, jsonb, text,
  timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.is_booking_alert(text), public.alert_service(uuid, uuid),
  public.my_alerts(uuid, text, timestamptz, uuid), public.my_unread_alerts(uuid) from public, anon;
grant execute on function public.is_booking_alert(text), public.alert_service(uuid, uuid),
  public.my_alerts(uuid, text, timestamptz, uuid), public.my_unread_alerts(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000243', 'bell_shows_bookings', array[$hist$-- The bell shows every alert, and the owner gets every booking alert (owner's decision, 29 Dec 2026; it replaces the rule of
-- 16 Dec). Until now an alert left the list when it ended: "New online booking" ended at the booking's time, or at once when
-- the booking was moved or cancelled.
-- 1. An alert stays in the bell for 30 days after it was made, also when it has ended. Each person still reads only their own,
--    and a login that is switched off reads none.
-- 2. The bell's list and number come from functions that run with the person's own rights: the booking's details show only
--    when that login may see the booking. Only the newest "Good morning" of a branch is listed and counted. The list comes in
--    steps of 50 ("Show More"), so all of it can be reached.
-- 3. The phone alert names the service, except to the person the booking was taken from. In a booking for several people a
--    stylist gets only their own services, in the bell and on the phone.
-- 4. The owner gets every alert about a booking, in the bell and on their phones, whoever else works at the branch. One change
--    gives the owner one alert. Managers, the front desk and stylists get what they got.
-- 5. Going live: alerts that ended before today come back into the list as read, so no bell shows old ones as new. No old
--    alert goes to a phone: the sender takes only alerts made in the last 15 minutes that were not sent.
-- 6. Deleting a customer's details also takes the name out of saved alerts and of the texts sent to phones.
-- 7. Booking alerts are deleted for good 60 days after they were made, with the texts sent to phones.

-- ── 1. Reading ───────────────────────────────────────────────────────────────────────────────────────────────
alter policy "people read their own current notifications" on public.notifications using (
  member_id in (select m.id from members m where m.user_id = (select auth.uid()) and m.active)
  and (expires_at is null or expires_at > now()
       or (type <> 'push_test' and created_at > now() - interval '30 days')));

-- For "what became of this booking", also with thousands of alerts.
create index notifications_member_entity_idx on public.notifications (member_id, entity_id);

-- ── 2. The list and the number ───────────────────────────────────────────────────────────────────────────────
create function public.is_booking_alert(p_type text) returns boolean
language sql immutable set search_path = public as $$
  select p_type in ('new_booking', 'online_booking', 'booking_request', 'request_ended', 'booking_moved', 'online_moved',
                    'booking_cancelled', 'online_cancelled', 'client_arrived', 'no_show', 'long_wait', 'waitlist_free')
$$;

-- The services of a booking, and of the whole group when it is one: "Haircut + Beard Trim". A stylist gets only their own
-- (as stylist, groomer or bather); the owner, managers and the front desk get all.
create function public.alert_service(p_appointment uuid, p_member uuid) returns text
language sql stable set search_path = public as $$
  select string_agg(x.name, ' + ' order by x.name) from (
    select distinct s.name_snapshot as name
    from appointments a
    join appointments g on g.id = a.id or (a.group_id is not null and g.group_id = a.group_id)
    join appointment_services s on s.appointment_id = g.id
    where a.id = p_appointment
      and ((select m.role from members m where m.id = p_member) <> 'staff'
           or exists (select 1 from employees e where e.member_id = p_member and e.id in (g.employee_id, g.bather_id)))) x
$$;

-- One step of the bell: 50 alerts, the newest first, before the last one already shown. p_kind: 'bookings', 'other' or 'all'.
-- Not the tests, and only the newest "Good morning" of each branch. `state` is what became of the booking since that alert:
-- cancelled, moved, or the booking's own state now.
create function public.my_alerts(p_member uuid, p_kind text default 'all', p_before timestamptz default null, p_before_id uuid default null)
returns table (id uuid, type text, title text, body text, data jsonb, entity_type text, entity_id uuid, read_at timestamptz,
               created_at timestamptz, booking boolean, service text, state text)
language sql stable set search_path = public as $$
  select n.id, n.type, n.title, n.body, n.data, n.entity_type, n.entity_id, n.read_at, n.created_at, public.is_booking_alert(n.type),
         case when a.id is not null then public.alert_service(a.id, p_member) end,
         case when a.status = 'cancelled' or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_cancelled', 'online_cancelled', 'request_ended')) then 'cancelled'
              when a.scheduled_at <> (n.data ->> 'at')::timestamptz or exists (
                     select 1 from notifications l where l.member_id = p_member and l.entity_id = n.entity_id and l.created_at >= n.created_at
                       and l.type in ('booking_moved', 'online_moved')) then 'moved'
              else a.status::text end
  from (select x.* from notifications x
        where x.member_id = p_member and x.type <> 'push_test'
          and (p_kind = 'all' or public.is_booking_alert(x.type) = (p_kind = 'bookings'))
          and (p_before is null or (x.created_at, x.id) < (p_before, p_before_id))
          and (x.type <> 'daily_digest' or not exists (
                select 1 from notifications d where d.member_id = x.member_id and d.type = 'daily_digest'
                  and d.branch_id is not distinct from x.branch_id and d.created_at > x.created_at))
        order by x.created_at desc, x.id desc limit 50) n
  left join appointments a on n.entity_type = 'appointment' and public.is_booking_alert(n.type) and a.id = n.entity_id
  order by n.created_at desc, n.id desc
$$;

-- The bell's number: unread booking alerts, and the other unread ones that have not ended. Each one is in the list.
create function public.my_unread_alerts(p_member uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'bookings', count(*) filter (where public.is_booking_alert(n.type)),
    'other', count(*) filter (where not public.is_booking_alert(n.type) and (n.expires_at is null or n.expires_at > now())))
  from notifications n
  where n.member_id = p_member and n.read_at is null and n.type <> 'push_test'
    and (n.type <> 'daily_digest' or not exists (
          select 1 from notifications d where d.member_id = n.member_id and d.type = 'daily_digest'
            and d.branch_id is not distinct from n.branch_id and d.created_at > n.created_at))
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
  execute replace(v_def, v_old, 'coalesce(t.data, ''{}''::jsonb) || case when t.entity_type = ''appointment'' and not coalesce(t.data ? ''reassigned'', false)
           then jsonb_strip_nulls(jsonb_build_object(''service'', public.alert_service(t.entity_id, t.member_id))) else ''{}'' end,');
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
    select m.business_id, p_branch, m.id, p_type, p_title, p_body,
           -- Now with someone else: the stylist who had it is not given the new time.
           case when p_data ? 'reassigned' then p_data - 'at' else coalesce(p_data, '{}') end, p_entity_type, p_entity_id, p_dedupe, p_expires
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

-- ── 5. Going live ────────────────────────────────────────────────────────────────────────────────────────────
-- Ended alerts were hidden until now; they come back into the list as read.
update public.notifications set read_at = now() where read_at is null and expires_at <= now();

-- ── 6. A deleted customer's name ─────────────────────────────────────────────────────────────────────────────
-- Out of the alerts, and out of the texts kept of what went to phones:
-- a. alerts about their own bookings, about their guests who have no record of their own, and about refunds and discounts on
--    their sales: the name and the typed reason go (the reason stays with the sale). Never by the name alone;
-- b. any other alert with a text someone typed (a cash difference, a leave answer, a support message): their phone, their
--    email and their full name are taken out of that text. Each of the three stays when it is also another customer's or
--    someone's of the staff, and a name of one word stays, like a pet's name: nobody can tell who is meant.
-- No title holds a name of a customer, and no other alert does: the waitlist, vaccinations and visits due hold only numbers.
create function public.forget_alerts(p_customer uuid, p_name text default null, p_phone text default null, p_email text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (select business_id from customers where id = p_customer);
  v_gone text := 'Deleted customer';
  v_typed text[] := array['reason', 'note', 'preview', 'message', 'answer'];
  v_name text := btrim(p_name);
  v_email text := lower(btrim(p_email));
  v_digits text := regexp_replace(p_phone, '\D', '', 'g');
  v_last text := right(v_digits, 8);
  v_find text;
  v_ids uuid[];
begin
  v_ids := array(
    select n.id from notifications n
    where n.business_id = v_business
      and ((n.entity_type = 'sale' and n.entity_id in (select s.id from sales s where s.customer_id = p_customer))
           or (n.entity_type = 'appointment' and exists (
                 select 1 from appointments a left join booking_groups g on g.id = a.group_id
                 where a.id = n.entity_id and coalesce(a.customer_id, g.customer_id) = p_customer))));
  update notifications n
  set body = case when n.data ? 'customer' then v_gone
                  when n.data ->> 'reason' <> '' and right(n.body, length(n.data ->> 'reason')) = n.data ->> 'reason'
                    then left(n.body, -length(n.data ->> 'reason')) || '—'
                  when n.data ->> 'reason' <> '' then v_gone else n.body end,
      data = n.data || case when n.data ? 'customer' then jsonb_build_object('customer', v_gone) else '{}' end
                    || case when n.data ->> 'reason' <> '' then '{"reason": "—"}' else '{}'::jsonb end
  where n.id = any (v_ids);
  update push_deliveries set body = v_gone where notification_id = any (v_ids);

  -- The full name, two words or more, as whole words: "Ali Omar" is not taken out of "Ali Omari".
  if v_name ~ '[[:alnum:]]\S*\s+\S*[[:alnum:]]' and v_name <> v_gone then
    v_find := '(?<![[:alnum:]])' || regexp_replace(regexp_replace(v_name, '([^[:alnum:][:space:]])', '\\\1', 'g'), '\s+', '\\s+', 'g') || '(?![[:alnum:]])';
    if exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and x.name ~* v_find)
       or exists (select 1 from employees x where x.business_id = v_business and x.full_name ~* v_find)
       or exists (select 1 from members x where x.business_id = v_business and x.display_name ~* v_find) then
      v_find := null;
    end if;
  end if;
  if v_email <> ''
     and not exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and lower(btrim(x.email)) = v_email)
     and not exists (select 1 from members x join auth.users u on u.id = x.user_id where x.business_id = v_business and lower(u.email) = v_email) then
    v_find := concat_ws('|', v_find, '(?<![[:alnum:]._%+-])' || regexp_replace(v_email, '([^[:alnum:]])', '\\\1', 'g') || '(?![[:alnum:]-]|\.[[:alnum:]])');
  end if;
  -- The phone however it was typed: +971501234567, 050 123 4567, 050-1234567. In front of its last 8 digits only its own
  -- other digits, a 0, or a country code after + or 00: the amount in "500 050 123 4567" stays.
  if length(v_last) = 8
     and not exists (select 1 from customers x where x.business_id = v_business and x.id <> p_customer and x.merged_into is null and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last)
     and not exists (select 1 from employees x where x.business_id = v_business and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last)
     and not exists (select 1 from members x where x.business_id = v_business and right(regexp_replace(x.phone, '\D', '', 'g'), 8) = v_last) then
    v_find := concat_ws('|', v_find, '(?<![[:alnum:]])(?:[(]?(?:\+|00)[ (]?(?:[0-9][ ()./-]{0,2}){0,7}|[(]?(?:0[ ()./-]{0,2})?(?:'
      || (select string_agg(regexp_replace(right(p.d, i), '(\d)', '\1[ ()./-]{0,2}', 'g'), '|' order by i desc)
          from (select left(v_digits, -8) d) p, generate_series(0, length(p.d)) i)
      || '))' || regexp_replace(v_last, '(\d)(?=\d)', '\1[ ()./-]{0,2}', 'g') || '(?![[:alnum:]])');
  end if;
  if v_find is null then
    return;
  end if;
  -- Only alerts where it stands in the typed text itself, of this salon only.
  v_ids := array(
    select n.id from notifications n
    where n.data ?| v_typed
      and (n.business_id = v_business
           -- What the salon wrote to Saloqo also waits in the alerts of the Saloqo team.
           or (n.type = 'support_waiting' and n.entity_id in (select t.id from support_threads t where t.business_id = v_business)))
      and exists (select 1 from jsonb_each_text(n.data) k where k.key = any (v_typed) and k.value ~* v_find));
  update notifications n
  set body = regexp_replace(n.body, v_find, v_gone, 'gi'),
      data = n.data || (select jsonb_object_agg(k.key, regexp_replace(k.value, v_find, v_gone, 'gi'))
                        from jsonb_each_text(n.data) k where k.key = any (v_typed) and k.value is not null)
  where n.id = any (v_ids);
  update push_deliveries set body = regexp_replace(body, v_find, v_gone, 'gi') where notification_id = any (v_ids) and body ~* v_find;
end;
$$;

do $$
declare
  v_fn text;
  v_def text;
  v_old text := 'perform public.forget_booking_push(c.id);';
begin
  foreach v_fn in array array['public.delete_customer(uuid,uuid,text)', 'public.admin_person_erase(uuid,text,uuid,text,text)'] loop
    v_def := pg_get_functiondef(v_fn::regprocedure);
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
      raise exception '% is not as expected', v_fn;
    end if;
    execute replace(v_def, v_old, v_old || ' perform public.forget_alerts(c.id, c.name, c.phone, c.email);');
  end loop;
end $$;

-- Customers deleted before today.
select public.forget_alerts(c.id) from public.customers c where c.deleted_at is not null or c.erased_at is not null;

-- ── 7. Deleted for good after 60 days ────────────────────────────────────────────────────────────────────────
-- 30 days in the list and 30 more for questions. Only alerts about bookings and the waitlist. The texts sent to phones go in
-- the same step (on delete cascade), and nothing else points to an alert. The jobs do not make one again: they go by the
-- visit itself (wait_notified_at, its status), not by the old alert.
select cron.schedule('booking-alerts-60-days', '45 3 * * *',
  $$delete from public.notifications where public.is_booking_alert(type) and created_at < now() - interval '60 days'$$);

revoke execute on function public.forget_alerts(uuid, text, text, text), public.owner_hears(text, jsonb), public.tell_owner(uuid, uuid, text, text, text, text, uuid, jsonb, text,
  timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.is_booking_alert(text), public.alert_service(uuid, uuid),
  public.my_alerts(uuid, text, timestamptz, uuid), public.my_unread_alerts(uuid) from public, anon;
grant execute on function public.is_booking_alert(text), public.alert_service(uuid, uuid),
  public.my_alerts(uuid, text, timestamptz, uuid), public.my_unread_alerts(uuid) to authenticated;
$hist$]);
create temp table _said (j jsonb);
do $chk$
declare d text;
begin
  insert into _said select pg_temp.al_live();
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h;
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v;
  if d is distinct from 'public/notifications/people read their own current notifications' then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+7 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('admin_person_erase','alert_service','delete_customer','forget_alerts','is_booking_alert','my_alerts','my_unread_alerts','notify','notify_member','notify_online','online_booking_recipients','owner_hears','take_alerts','tell_owner');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
do $end$ begin raise exception 'SAVE TRIAL OK, ROLLING BACK [HELD % s; files %; %]', (select s from _held), (select count(*) from supabase_migrations.schema_migrations), (select j from _said); end $end$;
rollback;
