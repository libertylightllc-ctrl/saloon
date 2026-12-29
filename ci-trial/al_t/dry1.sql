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
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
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
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create temp table _sim (w text, v jsonb);
create function pg_temp.clean(j jsonb) returns jsonb language sql as $$
  select jsonb_strip_nulls(regexp_replace((j - array['id','entry_id','booking_token','receipt_token','for_pets','bather_any','groomer_any','tip_bather_minor'])::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '#', 'g')::jsonb) $$;
create function pg_temp.sim() returns jsonb language plpgsql as $sim$
declare
  v_br uuid := '@BR@'; v_biz uuid := '@BIZ@';
  v_a uuid; v_c uuid; v_s1 uuid; v_s2 uuid; r jsonb; v_out jsonb; v_msg text; v_lines jsonb; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    perform set_config('request.jwt.claims', '{"sub":"@USER@","role":"authenticated"}', true);
    select id into v_c from customers where business_id = v_biz and merged_into is null and deleted_at is null order by created_at, id limit 1;
    v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'deposit_minor', 1000, 'deposit_method', 'cash',
      'scheduled_at', ((branch_today(v_br) + 1)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai', 'service_ids', jsonb_build_array('@SV1@', '@SV2@')));
    v_out := jsonb_build_object('booking', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'booking services', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by name_snapshot) from appointment_services x where appointment_id = v_a));
    v_lines := '[{"kind":"service","service_id":"@SV1@","qty":1},{"kind":"service","service_id":"@SV2@","qty":1}]';
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-1', 'lines', v_lines, 'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb));
    v_s1 := (r ->> 'sale_id')::uuid;
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-2', 'appointment_id', v_a, 'lines', v_lines, 'payments', '[{"method":"card","amount_minor":5000}]'::jsonb));
    v_s2 := (r ->> 'sale_id')::uuid;
    v_out := v_out || jsonb_build_object(
      'sales', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by number) from sales x where id in (v_s1, v_s2)),
      'lines', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) || jsonb_build_object('of', s.client_ref) order by s.number, x.name_snapshot) from sale_lines x join sales s on s.id = x.sale_id where s.id in (v_s1, v_s2)),
      'payments', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by amount_minor) from sale_payments x where sale_id in (v_s1, v_s2)),
      'books', (select jsonb_agg(jsonb_build_object('type', e.source_type, 'memo', e.memo, 'account', c.name, 'debit', l.debit_minor, 'credit', l.credit_minor) order by e.source_type, e.memo, c.name, l.debit_minor, l.credit_minor)
                from journal_entries e join journal_lines l on l.entry_id = e.id join accounts c on c.id = l.account_id where e.source_id in (v_a, v_s1, v_s2)),
      'booking after', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'activity', (select jsonb_agg(x.action || ' ' || x.summary order by x.summary) from audit_log x where x.entity_id in (v_a, v_s1, v_s2)),
      'receipts', (select jsonb_agg(pg_temp.rc(public.public_receipt(x.receipt_token)) order by number) from sales x where id in (v_s1, v_s2)));
    raise exception 'undo the test';
  exception when others then
    v_msg := sqlerrm;
  end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the test booking or sale failed: %', v_msg; end if;
  return v_out;
end $sim$;
insert into _sim values ('before', pg_temp.sim());
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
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

create temp table _clock2 as select clock_timestamp() as t1;
create function pg_temp.err(q text) returns text language plpgsql as $p$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $p$;
create function pg_temp.want(what text, got text, want text) returns void language plpgsql as $p$ begin if got is distinct from want then raise exception '%: got %, wanted %', what, got, want; end if; end $p$;
create function pg_temp.sima1() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a2'; a9 uuid := 'd2700000-0000-4000-8000-0000000000a3'; b uuid; br uuid; e1 uuid; e2 uuid; sv uuid; d date; at timestamptz; o jsonb := '{}'; v text; v_msg text; l0 text; l1 text; tk text; tk2 text; ap uuid; s1 uuid; op jsonb; n int; t text; v_old text := current_setting('request.jwt.claims', true); ow text; anon text := '{"role":"anon"}'; hc jsonb;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,a9]) x;
    perform set_config('request.jwt.claims', json_build_object('sub', a9, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run Other","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run A1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4; at := (d::text||' 10:00')::timestamp at time zone branch_tz(br);
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a1', settings=settings||'{"online_booking":true}' where id=br;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into sv;
    hc := jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'employee_id',e1,'starts_at',at,'name','Dry Guest','phone','+971501580003','language','en');
    -- 1. a request nobody answers
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('no rules, nothing new on the page', (public_booking_page('dry-run-a1')->'salon' ? 'days_ahead')::text, 'false');
    select string_agg(slot,' ' order by starts_at) into l0 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('10:00 is free first', (l0 like '%10:00%')::text, 'true');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12,"waitlist_on":true}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc)->>'token';
    perform pg_temp.want('the customer sees that it waits', public_booking(tk)->>'approval','waiting');
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('its time is held', (l1 like '%10:00%')::text, 'false');
    begin perform public_book(hc||'{"phone":"+971501580004"}'); raise exception 'taken twice'; exception when others then perform pg_temp.want('nobody else gets it', sqlerrm, 'slot_taken'); end;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('nothing ends early', end_late_requests()::text,'0');
    update appointments set approval_until=now()-interval '1 minute' where id=ap;
    perform pg_temp.want('one request ends', end_late_requests()::text,'1');
    perform pg_temp.want('it ended', (select approval||'/'||status from appointments where id=ap),'timed_out/cancelled');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('the free times are as before', l1, l0);
    tk2 := public_book(hc||'{"phone":"+971501580004"}')->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk2; perform answer_booking(ap,true);
    perform pg_temp.want('booked again and confirmed', (select approval||'/'||status from appointments where id=ap),'approved/booked');
    o := o || '{"request":"held, freed, booked again"}';
    -- 2. add-ons, booked and sold
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":false,"waitlist_on":true}');
    perform save_service_options(sv,'[{"name":"Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},{"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10}]}]');
    select jsonb_agg(id) into op from service_options where business_id=b and name in ('Long','Wash');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc||jsonb_build_object('option_ids',op,'starts_at',at+interval '3 hours','phone','+971501580005'))->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('minutes with add-ons', (select duration_min::text from appointments where id=ap),'55');
    s1 := (create_sale(jsonb_build_object('branch_id',br,'client_ref','dry-a1','appointment_id',ap,'lines',jsonb_build_array(jsonb_build_object('kind','service','service_id',sv,'booked',true,'employee_id',e1,'option_ids',op)),'payments','[{"method":"cash","amount_minor":8000}]'::jsonb))->>'sale_id')::uuid;
    perform pg_temp.want('the sale', (select total_minor||'/'||(select count(*) from sale_lines where sale_id=s1)||'/'||(select sum(commission_minor) from sale_lines where sale_id=s1) from sales where id=s1),'8000/3/800');
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || '{"add-ons":"55 min, 80.00, books balance"}';
    -- 3. a price by person
    perform save_staff_prices(sv,jsonb_build_array(jsonb_build_object('employee_id',e2,'price_minor',6000,'duration_min',45)));
    perform pg_temp.want('price by person', (select string_agg(q.price_minor||'/'||q.minutes,' ' order by x.i) from (values (1,e1),(2,e2),(3,null::uuid)) x(i,e), lateral service_quote(sv,x.e) q),'5000/30 6000/45 5000/30');
    -- 4. the waitlist
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_waitlist_join(jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'option_ids',op,'day',d+1,'name','Dry Wait','phone','+971501580006'))->>'token';
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('the owner sees one waiting', jsonb_array_length(waitlist_open(br))::text,'1');
    -- 5. who may read and change
    foreach t in array array['booking_rules','service_option_groups','service_options','appointment_options','service_staff_prices','waitlist'] loop
      execute format('select count(*) from public.%I%s', t, '') into n; if t<>'waitlist' and n=0 then raise exception 'the owner cannot read %',t; end if;
    end loop;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the A-1 test failed: % %', v_msg, left(v,500); end if;
  return o || '{"price by person":"ok","waitlist":"ok"}';
end $sim$;
create function pg_temp.on_day(p uuid, dd date, t text) returns timestamptz language sql security definer as $p$ select (dd::text||' '||t)::timestamp at time zone public.branch_tz(p) $p$;
create function pg_temp.al_new(p uuid) returns void language plpgsql security definer as $p$ begin
  update notifications set pushed_at=now(), dedupe_key='done:'||gen_random_uuid() where entity_id=p; perform set_config('saloqo.owner_told','',true); end $p$;
create function pg_temp.al_told(p uuid, p_type text default null) returns text language sql security definer as $p$
  select coalesce(string_agg(x.role||' '||x.n, ', ' order by x.role), 'nobody') from (select m.role::text, count(*) n from notifications n join members m on m.id=n.member_id
    where n.entity_id=p and n.pushed_at is null and (p_type is null or n.type=p_type) group by 1) x $p$;
create function pg_temp.al_bell(u uuid, m uuid, p uuid) returns text language plpgsql as $p$ declare r text; c text := current_setting('request.jwt.claims', true); begin
  perform set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true); perform set_config('role','authenticated',true);
  select string_agg(concat_ws(' ', x.type, x.service, x.state), ', ' order by x.type) into r from public.my_alerts(m) x where x.entity_id=p;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(c,''), true); return coalesce(r,'nothing'); end $p$;
create function pg_temp.simal() returns jsonb language plpgsql as $sim$
declare um uuid := 'd2700000-0000-4000-8000-0000000000c1'; u1 uuid := 'd2700000-0000-4000-8000-0000000000c2'; u2 uuid := 'd2700000-0000-4000-8000-0000000000c3'; mo uuid; mm uuid; m1 uuid; m2 uuid; a uuid := 'd2700000-0000-4000-8000-0000000000b1'; b uuid; br uuid; e1 uuid; e2 uuid; cu uuid; cut uuid; col uuid; d date; o jsonb := '{}'; v text; v_msg text; tk text; ap uuid; g uuid; x1 uuid; x2 uuid; j jsonb; n int; l0 text; l1 text; td date; m0 date; s0 text; ow text; anon text := '{"role":"anon"}'; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-b1@test.invalid', now(), now(), now(), '{}', '{}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run b1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4;
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-b1', settings=settings||'{"online_booking":true}' where id=br;
    update employees set active=false where business_id=b;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into cut;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Colour',20000,90,'hair_service',false) returning id into col;
    insert into customers (business_id, name, phone) values (b, 'Dry Person', '+971501580011') returning id into cu;
    -- Alerts, as they go to the people of a made-up salon. Nothing of it stays, nothing goes to a phone.
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[um,u1,u2]) x;
    select id into mo from members where business_id=b and role='owner';
    insert into members (business_id,user_id,role,display_name,username) values (b,um,'manager','Dry Manager','dryrunc1') returning id into mm;
    insert into members (business_id,user_id,role,display_name,username) values (b,u1,'staff','Person One','dryrunc2') returning id into m1;
    insert into members (business_id,user_id,role,display_name,username) values (b,u2,'staff','Person Two','dryrunc3') returning id into m2;
    insert into member_branches (member_id,branch_id) select x, br from unnest(array[mm,m1,m2]) x;
    update employees set member_id=m1 where id=e1; update employees set member_id=m2 where id=e2;
    insert into push_tokens (token,member_id,platform) select 'ExponentPushToken[dry-run-'||x||']', x, 'android' from unnest(array[mo,mm,m1,m2]) x;
    -- 1. Booked, moved and cancelled online: one alert each, the owner always.
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true); perform set_config('saloqo.owner_told','',true);
    tk := public_book(jsonb_build_object('slug','dry-run-b1','service_ids',jsonb_build_array(cut),'employee_id',e1,'starts_at',pg_temp.on_day(br,d,'10:00'),'name','Dry Guest','phone','+971501580021','language','en'))->>'token';
    if pg_temp.err('select * from public.my_alerts(null)') not like 'permission denied%' then raise exception 'a visitor may read alerts'; end if;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('booked online', pg_temp.al_told(ap), 'manager 1, owner 1, staff 1');
    perform pg_temp.want('the owner''s bell', pg_temp.al_bell(a,mo,ap), 'online_booking Dry Cut booked');
    perform pg_temp.want('the booked stylist''s bell', pg_temp.al_bell(u1,m1,ap), 'online_booking Dry Cut booked');
    perform pg_temp.want('another stylist', pg_temp.al_bell(u2,m2,ap), 'nothing');
    perform pg_temp.want('another login''s bell', pg_temp.al_bell(u2,mo,ap), 'nothing');
    perform pg_temp.al_new(ap); update appointments set scheduled_at=scheduled_at+interval '2 hours' where id=ap;
    perform pg_temp.want('moved online', pg_temp.al_told(ap), 'manager 1, owner 1, staff 1');
    perform pg_temp.want('the owner''s bell says moved', pg_temp.al_bell(a,mo,ap), 'online_booking Dry Cut moved, online_moved Dry Cut moved');
    perform pg_temp.al_new(ap); update appointments set status='cancelled' where id=ap;
    perform pg_temp.want('cancelled online', pg_temp.al_told(ap), 'manager 1, owner 1, staff 1');
    perform pg_temp.want('the owner''s bell says cancelled', pg_temp.al_bell(a,mo,ap), 'online_booking Dry Cut cancelled, online_cancelled Dry Cut cancelled, online_moved Dry Cut cancelled');
    o := o || '{"online: booked, moved, cancelled":"one alert each"}';
    -- 2. At the desk, a guest without a name: booked, given to someone else, moved, cancelled.
    perform set_config('request.jwt.claims', json_build_object('sub',um,'role','authenticated')::text, true); perform set_config('saloqo.owner_told','',true);
    insert into appointments (business_id,branch_id,source,status,scheduled_at,business_date,duration_min,employee_id) values (b,br,'staff','booked',pg_temp.on_day(br,d,'12:00'),d,30,e1) returning id into x1;
    insert into appointment_services (appointment_id,service_id,name_snapshot,duration_min,price_minor) values (x1,cut,'Dry Cut',30,5000);
    perform pg_temp.want('booked at the desk', pg_temp.al_told(x1), 'owner 1, staff 1');
    perform pg_temp.al_new(x1); update appointments set employee_id=e2 where id=x1;
    perform pg_temp.want('given to someone else', pg_temp.al_told(x1), 'owner 1, staff 2');
    select body into v from notifications where entity_id=x1 and member_id=mo and pushed_at is null;
    if v is null or v not like 'A guest · now %' then raise exception 'the owner''s text for a guest without a name: %', coalesce(v,'empty'); end if;
    perform pg_temp.want('the first stylist reads no new time', (select (data ? 'at')::text from notifications where entity_id=x1 and member_id=m1 and pushed_at is null), 'false');
    perform pg_temp.al_new(x1); update appointments set scheduled_at=scheduled_at+interval '1 hour' where id=x1;
    perform pg_temp.want('moved at the desk', pg_temp.al_told(x1), 'owner 1, staff 1');
    perform pg_temp.al_new(x1); update appointments set status='cancelled' where id=x1;
    perform pg_temp.want('cancelled at the desk', pg_temp.al_told(x1,'booking_cancelled'), 'owner 1, staff 1');
    o := o || '{"guest without a name":"moved and cancelled, the owner once each time"}';
    -- 3. A group: a stylist reads only their own service, in the bell and on the phone.
    perform set_config('request.jwt.claims','',true); perform set_config('saloqo.owner_told','',true);
    insert into booking_groups (business_id,branch_id,customer_id,how) values (b,br,cu,'together') returning id into g;
    insert into appointments (business_id,branch_id,customer_id,customer_name,source,status,scheduled_at,business_date,duration_min,employee_id,group_id) values (b,br,cu,'Dry Person','app','booked',pg_temp.on_day(br,d,'15:00'),d,30,e1,g) returning id into x1;
    insert into appointment_services (appointment_id,service_id,name_snapshot,duration_min,price_minor) values (x1,cut,'Dry Cut',30,5000);
    insert into appointments (business_id,branch_id,customer_name,source,status,scheduled_at,business_date,duration_min,employee_id,group_id) values (b,br,'Dry Friend','app','booked',pg_temp.on_day(br,d,'15:00'),d,90,e2,g) returning id into x2;
    insert into appointment_services (appointment_id,service_id,name_snapshot,duration_min,price_minor) values (x2,col,'Dry Colour',90,20000);
    perform pg_temp.want('the group in the first stylist''s bell', pg_temp.al_bell(u1,m1,x1), 'online_booking Dry Cut booked');
    perform pg_temp.want('the group in the second stylist''s bell', pg_temp.al_bell(u2,m2,x2), 'online_booking Dry Colour booked');
    select string_agg(k.x, ' / ' order by k.x) into v from (select distinct case t.member_id when mo then 'owner' when mm then 'manager' when m1 then 'one' when m2 then 'two' end||': '||(t.data->>'service') x from take_alerts(300) t where t.entity_id in (x1,x2)) k;
    perform pg_temp.want('the group on the phones', v, 'manager: Dry Colour + Dry Cut / one: Dry Cut / owner: Dry Colour + Dry Cut / two: Dry Colour');
    o := o || '{"group":"each stylist only their own service, bell and phone"}';
    -- 4. A deleted customer leaves no name, not in a guest's alert and not in a phone text.
    insert into push_deliveries (notification_id,token,status,title,body) select id,'x','ok',title,body from notifications where entity_id in (x1,x2);
    if (select count(*) from notifications where business_id=b and concat(title,body,data) ~ 'Dry (Person|Friend)')=0 then raise exception 'no name to take out'; end if;
    perform set_config('request.jwt.claims',ow,true); perform delete_customer(br,cu,'Dry run'); perform set_config('request.jwt.claims','',true);
    perform pg_temp.want('names left after deleting the customer', (select count(*)::text from notifications n left join push_deliveries p on p.notification_id=n.id where n.business_id=b and concat(n.title,n.body,n.data,p.title,p.body) ~ 'Dry (Person|Friend)'), '0');
    -- 5. After 60 days: gone, with the phone text; a younger one and one that is no booking stay.
    update notifications set created_at=now()-interval '61 days' where entity_id=x1; update notifications set created_at=now()-interval '59 days' where entity_id=x2;
    insert into notifications (business_id,branch_id,member_id,type,title,body,dedupe_key,created_at) values (b,br,mo,'low_stock','Dry','','dry-low',now()-interval '70 days');
    delete from notifications where business_id=b and public.is_booking_alert(type) and created_at < now()-interval '60 days';
    perform pg_temp.want('after 60 days', (select (count(*) filter (where entity_id=x1))||' '||(count(*) filter (where entity_id=x2)>0)||' '||(count(*) filter (where dedupe_key='dry-low')) from notifications where business_id=b), '0 true 1');
    o := o || '{"deleted customer":"no name left","60 days":"old ones gone, others stay"}';
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the simal test failed: % %', v_msg, left(v,500); end if;
  return o;
end $sim$;
create function pg_temp.simpet() returns jsonb language plpgsql as $sim$
declare
  a uuid := 'd2700000-0000-4000-8000-0000000000a0'; b uuid; br uuid; g1 uuid; g2 uuid; cu uuid; sv uuid; p1 uuid; w uuid; s1 uuid; r record; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true); mon date;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a0@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Dry Run Pets', 'owner_name', 'Dry Run', 'mode', 'pets', 'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb,
      'week_hours', (select jsonb_agg(jsonb_build_object('weekday', x, 'hours', '[[540,1260]]'::jsonb)) from generate_series(1, 6) x), 'day_end_min', 0)) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Groomer', 'staff', 2000) returning id into g1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Bather', 'bather', 1000) returning id into g2;
    insert into customers (business_id, name, phone) values (b, 'Dry Run Person', '+971500000078') returning id into cu;
    update services set bath_time_bps = 4000, bath_price_bps = 4000 where business_id = b and name = 'Full Groom' returning id into sv;
    p1 := save_pet(jsonb_build_object('customer_id', cu, 'name', 'Dog One', 'kind', 'dog', 'size', 'small'));
    mon := branch_today(br) + 7 - ((extract(isodow from branch_today(br))::int + 6) % 7);
    w := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', cu, 'scheduled_at', (mon::text || ' 10:00')::timestamp at time zone 'Asia/Dubai',
      'pet_id', p1, 'service_ids', jsonb_build_array(sv), 'employee_id', g1, 'bather_id', g2));
    select string_agg(k.part || ' ' || e.full_name || ' ' || to_char(k.starts_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || k.minutes || ' min', ', ' order by k.starts_at) into v from appointment_blocks k join employees e on e.id = k.employee_id where k.appointment_id = w;
    if v not like 'bath Bather 10:00%groom Groomer%' then raise exception 'the shared booking: %', v; end if;
    o := o || jsonb_build_object('booking', v);
    s1 := (create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'dry-p1', 'appointment_id', w, 'customer_id', cu, 'tip_minor', 1001, 'tip_bather_minor', 500,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', sv, 'booked', true, 'pet_id', p1, 'employee_id', g1, 'bather_id', g2)), 'payments', '[{"method":"cash","amount_minor":16001}]'::jsonb)) ->> 'sale_id')::uuid;
    select string_agg(e.full_name || ' ' || x.net_minor || ' commission ' || x.commission_minor, ', ' order by e.full_name) into v from sale_line_people x join employees e on e.id = x.employee_id where x.sale_id = s1;
    if v is distinct from 'Bather 6000 commission 600, Groomer 9000 commission 1800' then raise exception 'the shares: %', v; end if;
    o := o || jsonb_build_object('shares', v);
    select string_agg(full_name || ' ' || owed_minor, ', ' order by full_name) into v from tips_owed(br) where owed_minor <> 0;
    if v is distinct from 'Bather 500, Groomer 501' then raise exception 'the tip: %', v; end if;
    o := o || jsonb_build_object('tip', v);
    perform refund_sale(jsonb_build_object('sale_id', s1, 'amount_minor', 16001, 'method', 'cash', 'reason', 'Dry run', 'refund_tip', true));
    select string_agg(amount_minor || ' tip ' || tip_minor || ' of it the bather ' || tip_bather_minor, ', ') into v from refunds where sale_id = s1;
    if (select sum(tip_minor)||'/'||sum(tip_bather_minor) from refunds where sale_id = s1) is distinct from '1001/500' then raise exception 'the refund: %', v; end if;
    if exists (select 1 from tips_owed(br) where owed_minor <> 0) then raise exception 'a tip is still owed after the refund'; end if;
    o := o || jsonb_build_object('refund', v, 'sale after', (select status::text from sales where id = s1));
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = b group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || jsonb_build_object('books balance, entries', (select count(*) from journal_entries where business_id = b));
    raise exception 'undo the test';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the pet sale test failed: % %', v_msg, left(v, 500); end if;
  return o;
end $sim$;
set local statement_timeout = '11s';
do $dry$
#variable_conflict use_column
declare d text; pet jsonb; r record; n int; cv text := ''; f1 int; f2 int; f3 int; f4 int;
begin
  insert into _sim values ('after', pg_temp.sim());
  select string_agg(k || ': ' || left(((select v from _sim where w='before') -> k)::text, 250) || ' => ' || left(((select v from _sim where w='after') -> k)::text, 250), ' ## ') into d from (select jsonb_object_keys(v) as k from _sim union select jsonb_object_keys(v) from _sim) x where (select v from _sim where w='before') -> k is distinct from (select v from _sim where w='after') -> k;
  if d is not null then raise exception 'the normal booking or sales differ: %', d; end if;
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.simal() || pg_temp.al_live();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('admin_person_erase','alert_service','delete_customer','forget_alerts','is_booking_alert','my_alerts','my_unread_alerts','notify','notify_member','notify_online','online_booking_recipients','owner_hears','take_alerts','tell_owner');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['admin_person_erase','delete_customer','notify','notify_member','notify_online','online_booking_recipients','take_alerts']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['alert_service','forget_alerts','is_booking_alert','my_alerts','my_unread_alerts','owner_hears','tell_owner']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('admin_person_erase','delete_customer','notify','notify_member','notify_online','online_booking_recipients','take_alerts')) <> (select count(*) from pg_temp.fns() g where g.n in ('admin_person_erase','delete_customer','notify','notify_member','notify_online','online_booking_recipients','take_alerts')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> '' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> 'alert_service, is_booking_alert, my_alerts, my_unread_alerts' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active) and coalesce(b.jobname,'') not in ('booking-alerts-60-days'); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is distinct from 'public/notifications/people read their own current notifications' then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in (''); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in (''); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('admin_person_erase','delete_customer','notify','notify_member','notify_online','online_booking_recipients','take_alerts')), array_length(array['alert_service','forget_alerts','is_booking_alert','my_alerts','my_unread_alerts','owner_hears','tell_owner'],1), (select count(*) from _f where n not in ('admin_person_erase','delete_customer','notify','notify_member','notify_online','online_booking_recipients','take_alerts')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
