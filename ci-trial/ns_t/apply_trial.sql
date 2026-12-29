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
do $who$ begin if current_user <> 'postgres' then raise exception 'not the user expected'; end if; end $who$;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ begin
  if (select count(*) from console_alerts)+(select count(*) from console_phones)<>0 then raise exception 'NOTHING SAVED, the new lists are not empty'; end if;
  if console_push_waiting() or console_email_ready() then raise exception 'NOTHING SAVED, something would be sent at once'; end if;
  if (select count(*) from pg_class where oid in ('public.console_alerts'::regclass,'public.console_phones'::regclass) and relrowsecurity)<>2 then raise exception 'NOTHING SAVED, a new list is not closed'; end if;
  return jsonb_build_object('new lists','empty and closed','sent at once','nothing','unfinished payments of the last day', (select count(*) from card_payments where status='pending' and created_at>now()-interval '1 day'), 'platform owners', (select count(*) from platform_admins));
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

insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261231000244', 'console_alerts', array[$hist$-- New salon alert (the owner's job of 29 Dec 2026): one alert in the Console and on the phone, and one email to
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
$hist$]);
create temp table _said (j jsonb);
do $chk$
declare d text;
begin
  insert into _said select pg_temp.job_live();
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('console_alerts','console_phones') and b.h='0:' and a.h is null);
  if d is not null then raise exception 'NOTHING SAVED, a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, sales, tips or cash differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('console_alerts','console_phones');
  if d is not null then raise exception 'NOTHING SAVED, who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('console_note_card','console_note_card_new','console_note_pilot','console_note_plan','console_note_salon');
  if d is not null then raise exception 'NOTHING SAVED, triggers differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v;
  if d is not null then raise exception 'NOTHING SAVED, rules: %', d; end if;
  if exists (select * from _j except select jobid, jobname, schedule, command, active from cron.job) then raise exception 'NOTHING SAVED, timed jobs differ'; end if;
  if (select count(*) from pg_temp.trgs())<>(select count(*)+5 from _t) or (select count(*) from pg_temp.pic())<>(select count(*)+2 from _a) then raise exception 'NOTHING SAVED, triggers or tables not as planned'; end if;
  if (select count(*) from pg_temp.fns()) <> (select count(*)+17 from _f) or (select count(*) from supabase_migrations.schema_migrations) <> (select n + 1 from _n) or (select count(*) from pg_policies) <> (select po from _n)
     or exists (select 1 from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f left join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r is distinct from h.r) then raise exception 'NOTHING SAVED, the totals or the rights are not as planned'; end if;
  select string_agg(coalesce(f.k,h.k), ', ') into d from _f f full join pg_temp.fns() h on h.k=f.k where row(f.src,f.rights) is distinct from row(h.src,h.rights) and coalesce(h.n,f.n) not in ('admin_console_alerts','admin_console_news','admin_console_phone_off','admin_console_phone_on','admin_console_phone_test','admin_console_seen','claim_console_emails','console_alert_facts','console_email_ready','console_emails_sent','console_push_due','console_push_waiting','dispatch_plan_alerts','dispatch_push','note_for_console','note_unfinished_payments','record_console_alerts','take_console_alerts','unclaim_console_email');
  if d is not null then raise exception 'NOTHING SAVED, another function differs: %', d; end if;
end $chk$;
create temp table _held as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s;
do $slow$ begin if (select s from _held) > 7.5 then raise exception 'NOTHING SAVED, too slow'; end if; end $slow$;
do $end$ begin raise exception 'SAVE TRIAL OK, ROLLING BACK [HELD % s; files %; %]', (select s from _held), (select count(*) from supabase_migrations.schema_migrations), (select j from _said); end $end$;
rollback;
