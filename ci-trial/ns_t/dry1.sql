begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'platform_admins'::text t, array['alerts_seen_at'] c;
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
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ begin
  if (select count(*) from console_alerts)+(select count(*) from console_phones)<>0 then raise exception 'NOTHING SAVED, the new lists are not empty'; end if;
  if console_push_waiting() or console_email_ready() then raise exception 'NOTHING SAVED, something would be sent at once'; end if;
  if (select count(*) from pg_class where oid in ('public.console_alerts'::regclass,'public.console_phones'::regclass) and relrowsecurity)<>2 then raise exception 'NOTHING SAVED, a new list is not closed'; end if;
  return jsonb_build_object('new lists','empty and closed','sent at once','nothing','unfinished payments of the last day', (select count(*) from card_payments where status='pending' and created_at>now()-interval '1 day'), 'platform owners', (select count(*) from platform_admins));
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
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000243' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;

-- New salon alert (the owner's job of 29 Dec 2026): one alert in the Console and on the phone, and one email to
-- hello@saloqo.com, for a new salon, a chosen plan, a card payment, a payment that was started but not finished, a disputed
-- payment and a pilot application. One for each event, never twice. Only the salon's name, country, type, plan and the time.
-- Nothing here may stop or slow a sign-up, a payment or an application: they leave one short line, and if even that fails
-- they go on without it. The sending happens later, on its own.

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

-- ── 1. The two lists ─────────────────────────────────────────────────────────────────────
create table public.console_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('new_salon', 'plan_chosen', 'card_paid', 'card_review', 'card_unfinished', 'card_disputed', 'pilot')),
  -- What it is about: the salon, the plan request, the payment or the application. The same event can be written only once.
  ref uuid not null,
  -- The name, country and type are read from here when they are shown, never copied: a deleted salon takes its alerts along.
  business_id uuid references public.businesses (id) on delete cascade,
  pilot_id uuid references public.pilot_applications (id) on delete cascade,
  plan text,
  months int,
  test boolean not null default false,
  happened_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  -- Phones: which ones have it, and when to try the others again.
  sent_to uuid[] not null default '{}',
  push_tries smallint not null default 0,
  next_push_at timestamptz,
  -- Email: the lines of one email share its number, which the email service also uses to never send it twice.
  email_id uuid,
  emailed_at timestamptz,
  email_tries smallint not null default 0,
  unique (kind, ref)
);
create index console_alerts_created on public.console_alerts (created_at desc);
create index console_alerts_business on public.console_alerts (business_id);
create index console_alerts_pilot on public.console_alerts (pilot_id);

-- A phone or computer signed up in the Console. It belongs to the Console login, not to a salon, so signing out or signing in
-- to a salon changes nothing. It gets alerts only while that login is a platform owner.
create table public.console_phones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (length(endpoint) between 20 and 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,24}={0,2}$'),
  language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  label text check (length(label) <= 80),
  -- A first alert, to see that it works; also Send Me A Test.
  test_at timestamptz default now(),
  created_at timestamptz not null default clock_timestamp()
);
create index console_phones_user on public.console_phones (user_id);

-- No rules at all: nobody reads or changes them directly. Only the functions below do.
alter table public.console_alerts enable row level security;
alter table public.console_phones enable row level security;
revoke all on public.console_alerts, public.console_phones from anon, authenticated;

-- Until when a platform owner has looked at the list.
alter table public.platform_admins add column alerts_seen_at timestamptz not null default now();

-- The unfinished payments are looked for every minute.
create index card_payments_pending on public.card_payments (created_at) where status = 'pending';

-- ── 2. Leaving a line ────────────────────────────────────────────────────────────────────
-- A plan request and a pilot application are marked as told here: the two emails of today do not go too. If the line cannot be
-- left, that mark is undone with it, and the email of today still goes.
create function public.note_for_console() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'businesses' then
    insert into console_alerts (kind, ref, business_id) values ('new_salon', new.id, new.id) on conflict do nothing;
  elsif tg_table_name = 'plan_events' then
    insert into console_alerts (kind, ref, business_id, plan, months)
    values ('plan_chosen', new.id, new.business_id, new.plan, new.months) on conflict do nothing;
    update plan_events set alerted_at = clock_timestamp() where id = new.id;
  elsif tg_table_name = 'pilot_applications' then
    insert into console_alerts (kind, ref, pilot_id) values ('pilot', new.id, new.id) on conflict do nothing;
    update pilot_applications set alerted_at = clock_timestamp() where id = new.id;
  elsif tg_table_name = 'card_payments' then
    insert into console_alerts (kind, ref, business_id, plan, months, test)
    values (case new.status when 'paid' then 'card_paid' when 'review' then 'card_review' else 'card_disputed' end,
            new.id, new.business_id, new.plan, new.months, new.mode = 'test') on conflict do nothing;
  end if;
  return null;
exception when others then
  raise warning 'console alert not written (%): %', tg_table_name, sqlerrm;
  return null;
end;
$$;

create trigger console_note_salon after insert on public.businesses
  for each row when (not new.is_demo) execute function public.note_for_console();
-- "console_…" comes before "plan_events_alert", which asks at once whether there is something to email.
create trigger console_note_plan after insert on public.plan_events
  for each row when (new.kind = 'request') execute function public.note_for_console();
create trigger console_note_pilot after insert on public.pilot_applications
  for each row execute function public.note_for_console();
create trigger console_note_card_new after insert on public.card_payments
  for each row when (new.status in ('paid', 'review', 'disputed')) execute function public.note_for_console();
create trigger console_note_card after update of status on public.card_payments
  for each row when (new.status in ('paid', 'review', 'disputed') and new.status is distinct from old.status)
  execute function public.note_for_console();

-- Started more than an hour ago and not paid. A refused card is not told to us, so this is what we can know. Several tries are
-- one event: the last one counts, and a salon is named once a day at most.
create function public.note_unfinished_payments() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into console_alerts (kind, ref, business_id, plan, months, test, happened_at)
  select 'card_unfinished', c.id, c.business_id, c.plan, c.months, c.mode = 'test', c.created_at
  from card_payments c
  where c.status = 'pending' and c.business_id is not null
    and c.created_at between now() - interval '1 day' and now() - interval '1 hour'
    and not exists (select 1 from card_payments x where x.business_id = c.business_id and x.id <> c.id
                    and (x.created_at, x.id) > (c.created_at, c.id))
    and not exists (select 1 from console_alerts a where a.kind = 'card_unfinished' and a.business_id = c.business_id
                    and a.created_at > now() - interval '1 day')
  on conflict do nothing;
exception when others then
  raise warning 'unfinished payments not looked for: %', sqlerrm;
end;
$$;

-- What an alert says. Never a person's name, number or email.
create function public.console_alert_facts(p_alert public.console_alerts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_alert.id, 'kind', p_alert.kind, 'at', p_alert.happened_at, 'plan', p_alert.plan, 'months', p_alert.months,
    'test', nullif(p_alert.test, false),
    'salon', coalesce(b.name, p.salon_name), 'code', b.code,
    'country', coalesce(b.country_code, case when p.id is not null then 'AE' end),
    'type', coalesce((select br.mode::text from branches br where br.business_id = b.id order by br.created_at limit 1),
                     case p.salon_type when 'barber' then 'gents' when 'spa' then 'wellness' when 'beauty' then 'wellness' else p.salon_type end)))
  from (select 1) one
  left join businesses b on b.id = p_alert.business_id
  left join pilot_applications p on p.id = p_alert.pilot_id
$$;

-- ── 3. The phones ────────────────────────────────────────────────────────────────────────
-- A phone gets what happens after it was signed up, and tries four times at most.
create function public.console_push_due() returns table (alert_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct a.id
  from console_alerts a
  join console_phones ph on ph.created_at <= a.created_at and not (ph.id = any (a.sent_to))
  join platform_admins pa on pa.user_id = ph.user_id
  where a.created_at > now() - interval '1 day' and a.push_tries < 4 and (a.next_push_at is null or a.next_push_at <= now())
$$;

create function public.console_push_waiting() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.console_push_due())
      or exists (select 1 from console_phones ph join platform_admins pa on pa.user_id = ph.user_id
                 where ph.test_at > now() - interval '10 minutes')
$$;

-- send-push takes them. Two runs at the same moment never take the same one.
create function public.take_console_alerts() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_alerts jsonb;
  v_tests jsonb;
begin
  with picked as materialized (
    select a.id from console_alerts a
    where a.id in (select d.alert_id from public.console_push_due() d) and a.push_tries < 4 and (a.next_push_at is null or a.next_push_at <= now())
    order by a.created_at limit 30 for update skip locked
  ), taken as (
    update console_alerts a set push_tries = a.push_tries + 1, next_push_at = now() + interval '2 minutes'
    from picked where a.id = picked.id returning a.*
  )
  select jsonb_agg(public.console_alert_facts(t::console_alerts) || jsonb_build_object('phones', (
           select jsonb_agg(jsonb_build_object('id', ph.id, 'endpoint', ph.endpoint, 'p256dh', ph.p256dh, 'auth', ph.auth, 'language', ph.language))
           from console_phones ph join platform_admins pa on pa.user_id = ph.user_id
           where ph.created_at <= t.created_at and not (ph.id = any (t.sent_to)))) order by t.created_at)
    into v_alerts from taken t;
  with tests as (
    update console_phones ph set test_at = null from platform_admins pa
    where pa.user_id = ph.user_id and ph.test_at > now() - interval '10 minutes' returning ph.*
  )
  select jsonb_agg(jsonb_build_object('id', x.id, 'endpoint', x.endpoint, 'p256dh', x.p256dh, 'auth', x.auth, 'language', x.language))
    into v_tests from tests x;
  return jsonb_build_object('alerts', coalesce(v_alerts, '[]'), 'tests', coalesce(v_tests, '[]'));
end;
$$;

-- What became of them: [{alert, phone, ok, gone, detail}]; a test has no alert.
create function public.record_console_alerts(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_lost int;
  v_why text;
begin
  with r as (select x.alert, array_agg(x.phone) filter (where x.ok) as got, bool_or(not coalesce(x.ok, false) and not coalesce(x.gone, false)) as again
             from jsonb_to_recordset(p_results) as x(alert uuid, phone uuid, ok boolean, gone boolean) where x.alert is not null group by x.alert)
  update console_alerts a
  set sent_to = a.sent_to || coalesce(r.got, '{}'),
      next_push_at = case when r.again then now() + a.push_tries * interval '1 minute' - interval '15 seconds' end
  from r where a.id = r.alert;
  delete from console_phones where id in (select (r ->> 'phone')::uuid from jsonb_array_elements(p_results) r where (r ->> 'gone')::boolean);
  select count(*), max(regexp_replace(x.detail, 'https?://[^\s)]+', 'address', 'g')) into v_lost, v_why
  from jsonb_to_recordset(p_results) as x(alert uuid, ok boolean, detail text) left join console_alerts a on a.id = x.alert
  where not coalesce(x.ok, false) and (a.id is null or a.push_tries >= 4);
  if v_lost > 0 then
    perform public.log_health('push', false, left(v_lost || ' not sent (Console alert): ' || coalesce(v_why, 'no answer'), 500));
  end if;
end;
$$;

-- ── 4. The emails ────────────────────────────────────────────────────────────────────────
-- At most 20 a day (Dubai time), so that the 100 emails a day of the free plan stay for the salons. What comes after them on
-- that day goes in one summary after midnight.
create function public.console_emails_sent(p_day date) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct email_id)::int from console_alerts
  where emailed_at >= p_day::timestamp at time zone 'Asia/Dubai' and emailed_at < (p_day + 1)::timestamp at time zone 'Asia/Dubai'
$$;

create function public.console_email_ready() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from console_alerts where emailed_at is null and email_tries < 100 and created_at > now() - interval '7 days')
     and public.console_emails_sent((now() at time zone 'Asia/Dubai')::date) < 20
$$;

create function public.claim_console_emails()
returns table (email_id uuid, summary boolean, day date, alerts jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'Asia/Dubai')::date;
  v_left int;
  v_ids uuid[] := '{}';
  v_id uuid;
  r record;
begin
  perform pg_advisory_xact_lock(hashtext('console_emails'));
  v_left := 20 - public.console_emails_sent(v_today);
  -- First the ones that failed before, with their old number.
  for r in select a.email_id as id from console_alerts a
           where a.email_id is not null and a.emailed_at is null and a.email_tries < 100 and a.created_at > v_now - interval '7 days'
           group by a.email_id order by min(a.created_at) limit greatest(v_left, 0) loop
    v_ids := v_ids || r.id;
  end loop;
  -- Then one summary for each earlier day that was full.
  for r in select (a.created_at at time zone 'Asia/Dubai')::date as d, array_agg(a.id) as lines from console_alerts a
           where a.email_id is null and a.created_at > v_now - interval '7 days' and (a.created_at at time zone 'Asia/Dubai')::date < v_today
           group by 1 having count(*) > 1 and public.console_emails_sent((min(a.created_at) at time zone 'Asia/Dubai')::date) >= 20 order by 1 loop
    exit when cardinality(v_ids) >= v_left;
    v_id := gen_random_uuid();
    update console_alerts a set email_id = v_id where a.id = any (r.lines);
    v_ids := v_ids || v_id;
  end loop;
  -- Then one email for each new event.
  for r in select a.id from console_alerts a where a.email_id is null and a.created_at > v_now - interval '7 days'
           order by a.created_at limit greatest(v_left - cardinality(v_ids), 0) loop
    v_id := gen_random_uuid();
    update console_alerts a set email_id = v_id where a.id = r.id;
    v_ids := v_ids || v_id;
  end loop;
  update console_alerts a set emailed_at = v_now, email_tries = a.email_tries + 1 where a.email_id = any (v_ids);
  return query
    select a.email_id, count(*) > 1, (min(a.created_at) at time zone 'Asia/Dubai')::date,
           jsonb_agg(public.console_alert_facts(a) order by a.created_at)
    from console_alerts a where a.email_id = any (v_ids) group by a.email_id order by min(a.created_at);
end;
$$;

create function public.unclaim_console_email(p_email uuid) returns void
language sql security definer set search_path = public as $$
  update console_alerts set emailed_at = null where email_id = p_email
$$;

-- ── 5. The two jobs that already run learn of them ───────────────────────────────────────
-- Every minute: look for unfinished payments, and call the phone alert sender when a Console alert waits.
select pg_temp.patch('public.dispatch_push()',
  $o$  perform public.give_up_alerts();$o$, $n$  perform public.give_up_alerts();
  perform public.note_unfinished_payments();$n$,
  $o$     or not exists (select 1 from public.booking_reminders_due()) and$o$,
  $n$     or not public.console_push_waiting() and not exists (select 1 from public.booking_reminders_due()) and$n$);
-- Every 10 minutes, and at once after a plan request or an application: call the email sender.
select pg_temp.patch('public.dispatch_plan_alerts()',
  $o$         and not public.backup_missed()
$o$, $n$         and not public.backup_missed()
         and not public.console_email_ready()
$n$);

-- ── 6. The Console ───────────────────────────────────────────────────────────────────────
-- The last 100, and this login's own phones.
create function public.admin_console_alerts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_seen timestamptz := (select alerts_seen_at from platform_admins where user_id = auth.uid());
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'alerts', coalesce((select jsonb_agg(public.console_alert_facts(a) || jsonb_build_object('new', a.created_at > v_seen) order by a.created_at desc)
                        from (select * from console_alerts order by created_at desc limit 100) x join console_alerts a on a.id = x.id), '[]'),
    'phones', coalesce((select jsonb_agg(jsonb_build_object('endpoint', ph.endpoint, 'label', ph.label, 'since', ph.created_at) order by ph.created_at)
                        from console_phones ph where ph.user_id = auth.uid()), '[]'));
end;
$$;

-- The number on the bell. An application is counted by the Pilot page, so it is left out here.
create function public.admin_console_news() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from console_alerts a join platform_admins pa on pa.user_id = auth.uid()
  where a.created_at > pa.alerts_seen_at and a.kind <> 'pilot'
$$;

create function public.admin_console_seen() returns void
language sql security definer set search_path = public as $$
  update platform_admins set alerts_seen_at = clock_timestamp() where user_id = auth.uid()
$$;

create function public.admin_console_phone_on(p_endpoint text, p_p256dh text, p_auth text, p_language text default 'en', p_label text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not public.web_push_endpoint_ok(p_endpoint) or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{86,88}={0,2}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{20,24}={0,2}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  insert into console_phones (user_id, endpoint, p256dh, auth, language, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth,
          case when p_language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p_language else 'en' end,
          nullif(left(btrim(coalesce(p_label, '')), 80), ''))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    language = excluded.language, label = excluded.label;
  -- At most 10 for each login: the oldest goes first.
  delete from console_phones ph where ph.user_id = auth.uid()
    and ph.id not in (select x.id from console_phones x where x.user_id = auth.uid() order by x.created_at desc limit 10);
end;
$$;

create function public.admin_console_phone_off(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from console_phones where endpoint = p_endpoint;
end;
$$;

create function public.admin_console_phone_test(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update console_phones set test_at = now() where endpoint = p_endpoint and user_id = auth.uid();
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.dispatch_push();
end;
$$;

revoke execute on function public.note_for_console(), public.note_unfinished_payments(), public.console_alert_facts(public.console_alerts),
  public.console_push_due(), public.console_push_waiting(), public.take_console_alerts(), public.record_console_alerts(jsonb),
  public.console_emails_sent(date), public.console_email_ready(), public.claim_console_emails(), public.unclaim_console_email(uuid)
  from public, anon, authenticated;
grant execute on function public.take_console_alerts(), public.record_console_alerts(jsonb), public.claim_console_emails(),
  public.unclaim_console_email(uuid) to service_role;
revoke execute on function public.admin_console_alerts(), public.admin_console_news(), public.admin_console_seen(),
  public.admin_console_phone_on(text, text, text, text, text), public.admin_console_phone_off(text), public.admin_console_phone_test(text)
  from public, anon;
grant execute on function public.admin_console_alerts(), public.admin_console_news(), public.admin_console_seen(),
  public.admin_console_phone_on(text, text, text, text, text), public.admin_console_phone_off(text), public.admin_console_phone_test(text)
  to authenticated;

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
create function pg_temp.simjob() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000b1'; p uuid := 'd2700000-0000-4000-8000-0000000000b2'; b uuid; o jsonb := '{}'; v text; v_msg text; j jsonb; n int; h text := current_setting('request.headers', true); v_old text := current_setting('request.jwt.claims', true); ow text; pa text;
begin
  begin
    perform pg_temp.want('the list starts empty', (select count(*) from console_alerts)::text, '0');
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,p]) x;
    insert into platform_admins (user_id) values (p);
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; pa := json_build_object('sub', p, 'role', 'authenticated')::text;
    perform set_config('request.jwt.claims', ow, true); perform set_config('role','authenticated',true);
    b := (create_business('{"business_name":"Dry Run b1","owner_name":"Private Person","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    insert into plan_events (business_id, kind, months, amount_minor, currency, plan) values (b, 'request', 3, 5700, 'USD', 'starter');
    insert into card_payments (business_id, mode, months, amount_minor, plan, checkout_id, created_at) values (b, 'test', 1, 1900, 'team', 'dry-run-1', now()-interval '2 hours');
    update card_payments set status='paid', order_id='dry-run-1' where checkout_id='dry-run-1';
    update card_payments set note='again', status='paid' where checkout_id='dry-run-1';
    insert into card_payments (business_id, mode, months, amount_minor, plan, checkout_id, created_at) values (b, 'test', 1, 1900, 'team', 'dry-run-2', now()-interval '61 minutes');
    perform note_unfinished_payments(); perform note_unfinished_payments();
    insert into pilot_applications (name, salon_name, emirate, salon_type, staff_count, whatsapp, language) values ('Private Person','Dry Pilot','dubai','barber',4,'+971501580007','en');
    select string_agg(kind, ' ' order by kind) into v from console_alerts where business_id=b or pilot_id is not null;
    perform pg_temp.want('one line for each event', v, 'card_paid card_unfinished new_salon pilot plan_chosen');
    if (select count(*) from console_alerts x where (x.business_id=b or x.pilot_id is not null) and console_alert_facts(x)::text ~* 'private|9715|test\.invalid')>0 then raise exception 'a person can be read'; end if;
    perform pg_temp.want('the plan email of before does not go too', (select (alerted_at is not null)::text from plan_events where business_id=b and kind='request'), 'true');
    o := o || jsonb_build_object('lines', v);
    -- who may
    perform set_config('request.jwt.claims', ow, true); perform set_config('role','authenticated',true);
    begin perform admin_console_alerts(); raise exception 'open'; exception when others then perform pg_temp.want('a salon owner', sqlerrm, 'not_allowed'); end;
    begin select count(*) into n from console_alerts; raise exception 'open'; exception when insufficient_privilege then null; end;
    begin select count(*) into n from console_phones; raise exception 'open'; exception when insufficient_privilege then null; end;
    perform set_config('role','anon',true); perform set_config('request.jwt.claims','{"role":"anon"}',true);
    begin perform admin_console_alerts(); raise exception 'open'; exception when insufficient_privilege then null; end;
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', pa, true);
    j := admin_console_alerts(); perform pg_temp.want('the Console shows them', (jsonb_array_length(j->'alerts')>=5)::text, 'true');
    perform admin_console_phone_on('https://fcm.googleapis.com/fcm/send/dry-run', 'B'||repeat('A',86), repeat('x',22), 'en', 'Dry Phone');
    perform pg_temp.want('a phone signs up', jsonb_array_length(admin_console_alerts()->'phones')::text, '1');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    perform pg_temp.want('its first alert waits', console_push_waiting()::text, 'true');
    perform pg_temp.want('and is taken once', jsonb_array_length(take_console_alerts()->'tests')||'/'||jsonb_array_length(take_console_alerts()->'tests'), '1/0');
    select count(*) into n from claim_console_emails(); perform pg_temp.want('one email each, never more than 20', (n between 5 and 20)::text, 'true');
    perform pg_temp.want('not claimed twice', (select count(*) from claim_console_emails())::text, '0');
    -- a broken list stops nobody
    alter table console_alerts add constraint dry_broken check (false) not valid;
    insert into plan_events (business_id, kind, months, amount_minor, currency, plan) values (b, 'request', 1, 1900, 'USD', 'starter');
    perform pg_temp.want('the list is broken: a plan is still asked for', (select count(*) from plan_events where business_id=b and kind='request')::text, '2');
    o := o || jsonb_build_object('emails', n, 'phones and Console','ok','broken list','stops nobody','others','not allowed');
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the new salon alert test failed: % %', v_msg, left(v,500); end if;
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
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.job_live() || pg_temp.simjob();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('console_alerts','console_phones') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('admin_console_alerts','admin_console_news','admin_console_phone_off','admin_console_phone_on','admin_console_phone_test','admin_console_seen','claim_console_emails','console_alert_facts','console_email_ready','console_emails_sent','console_push_due','console_push_waiting','dispatch_plan_alerts','dispatch_push','note_for_console','note_unfinished_payments','record_console_alerts','take_console_alerts','unclaim_console_email');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['dispatch_plan_alerts','dispatch_push']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['admin_console_alerts','admin_console_news','admin_console_phone_off','admin_console_phone_on','admin_console_phone_test','admin_console_seen','claim_console_emails','console_alert_facts','console_email_ready','console_emails_sent','console_push_due','console_push_waiting','note_for_console','note_unfinished_payments','record_console_alerts','take_console_alerts','unclaim_console_email']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('dispatch_plan_alerts','dispatch_push')) <> (select count(*) from pg_temp.fns() g where g.n in ('dispatch_plan_alerts','dispatch_push')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> '' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> 'admin_console_alerts, admin_console_news, admin_console_phone_off, admin_console_phone_on, admin_console_phone_test, admin_console_seen' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active) and coalesce(b.jobname,'') not in (''); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is not null then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('console_alerts','console_phones'); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('console_note_card','console_note_card_new','console_note_pilot','console_note_plan','console_note_salon'); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('dispatch_plan_alerts','dispatch_push')), array_length(array['admin_console_alerts','admin_console_news','admin_console_phone_off','admin_console_phone_on','admin_console_phone_test','admin_console_seen','claim_console_emails','console_alert_facts','console_email_ready','console_emails_sent','console_push_due','console_push_waiting','note_for_console','note_unfinished_payments','record_console_alerts','take_console_alerts','unclaim_console_email'],1), (select count(*) from _f where n not in ('dispatch_plan_alerts','dispatch_push')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
