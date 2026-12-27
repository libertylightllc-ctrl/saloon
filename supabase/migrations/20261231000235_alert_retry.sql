-- Alerts that are not lost (owner's job of 27 Dec 2026). Until now an alert was marked as sent BEFORE it went to the
-- phone or browser. If the sending then failed, it was never tried again. From now on:
--   1. The database waits 20 seconds for the alert sender, not 5. A slow start is no longer written down as a fault.
--   2. An alert is marked as sent (pushed_at) only after it has gone. While one run is sending it, no other run takes it.
--   3. A device that did not get it is tried again: after about 1, 2 and 3 minutes, so at most 4 tries. A device that
--      did get it is never sent to again. Each try carries the alert's own ID, so a phone can replace, not repeat.
--   4. Nothing is sent once an alert is 15 minutes old.
--   5. An alert that could not be sent is written down for Console -> System Health, without names or addresses.
-- The old step (claim_pending_push) stays, so the sender that is live now keeps working until the new one replaces it.
-- No old alert is changed: the three new columns are empty (tries: 0) on every row.

-- Changes the text of an existing function in place, and stops if the old text is not there exactly once.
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

-- ── The new columns ─────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.notifications
  add column push_tries smallint not null default 0,  -- how often it was tried
  add column next_push_at timestamptz,                -- not before this time (also while a run is sending it)
  add column push_failed_at timestamptz;              -- given up: too many tries, or too old
create index if not exists push_deliveries_notification_idx on public.push_deliveries (notification_id);

-- ── Which devices still need it ─────────────────────────────────────────────────────────────────────────────────────
-- The person's phones and browsers that did not get this alert yet. A test goes only to its own browser.
create function public.alert_devices(p_alert public.notifications) returns table (tokens text[], web jsonb)
language sql stable security definer set search_path = public as $$
  select
    case when p_alert.type = 'push_test' then '{}'::text[]
         else coalesce((select array_agg(p.token order by p.token) from push_tokens p
                        where p.member_id = p_alert.member_id
                          and not exists (select 1 from push_deliveries d
                                          where d.notification_id = p_alert.id and d.token = p.token and d.status = 'ok')), '{}') end,
    coalesce((select jsonb_agg(jsonb_build_object('endpoint', w.endpoint, 'p256dh', w.p256dh, 'auth', w.auth) order by w.created_at)
              from web_push_subscriptions w
              where w.member_id = p_alert.member_id
                and (p_alert.type <> 'push_test' or w.endpoint = p_alert.data ->> 'endpoint')
                and not exists (select 1 from push_deliveries d
                                where d.notification_id = p_alert.id and d.token = w.endpoint and d.status = 'ok')), '[]'::jsonb)
$$;

-- ── Take the alerts to send now ─────────────────────────────────────────────────────────────────────────────────────
-- Oldest first. Each is kept for this run for 2 minutes; the sender stops long before that. If the sender dies, the
-- alert is free again after those 2 minutes. A person without a device gets nothing sent: theirs is done at once.
create function public.take_alerts(p_limit int default 300)
returns table (id uuid, member_id uuid, type text, title text, body text, entity_type text, entity_id uuid, tokens text[],
               data jsonb, language text, currency text, timezone text, web jsonb)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select x.id, x as alert from notifications x
    where x.pushed_at is null and x.push_failed_at is null and x.push_tries < 4
      and x.created_at > now() - interval '15 minutes'
      and (x.next_push_at is null or x.next_push_at <= now())
    order by x.created_at limit greatest(p_limit, 1) for update skip locked
  ), aimed as materialized (
    select p.id, d.tokens, d.web, cardinality(d.tokens) > 0 or jsonb_array_length(d.web) > 0 as to_send
    from picked p cross join lateral public.alert_devices(p.alert) d
  ), taken as (
    update notifications n
    set push_tries = n.push_tries + case when a.to_send then 1 else 0 end,
        next_push_at = case when a.to_send then now() + interval '2 minutes' end,
        pushed_at = case when a.to_send then null else now() end
    from aimed a where n.id = a.id
    returning n.id, n.member_id, n.type, n.title, n.body, n.entity_type, n.entity_id, n.created_at, n.data, n.branch_id,
              a.tokens, a.web, a.to_send
  )
  select t.id, t.member_id, t.type, t.title, t.body, t.entity_type, t.entity_id, t.tokens, coalesce(t.data, '{}'::jsonb),
         coalesce(
           (select ms.language from member_seen ms where ms.member_id = t.member_id
              and ms.language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           (select u.raw_user_meta_data ->> 'language' from members mm join auth.users u on u.id = mm.user_id
            where mm.id = t.member_id and u.raw_user_meta_data ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           'en'),
         b.currency, coalesce(public.branch_tz(t.branch_id), b.timezone), t.web
  from taken t
  left join members m on m.id = t.member_id
  left join businesses b on b.id = m.business_id
  where t.to_send
  order by t.created_at
$$;

-- ── Write down what happened ────────────────────────────────────────────────────────────────────────────────────────
-- One line per device and try, as before. A phone or browser that is gone is forgotten.
create function public.record_alert_sends(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into push_deliveries (notification_id, token, status, ticket, detail, title, body)
  select r.notification_id, r.token, r.status, r.ticket, left(r.detail, 300), r.title, r.body
  from jsonb_to_recordset(p_results) as r(notification_id uuid, token text, status text, ticket text, detail text, title text, body text)
  join notifications n on n.id = r.notification_id;
  delete from push_tokens where token in (select r ->> 'token' from jsonb_array_elements(p_results) r where (r ->> 'gone')::boolean);
  delete from web_push_subscriptions where endpoint in (select r ->> 'token' from jsonb_array_elements(p_results) r where (r ->> 'gone')::boolean);
  update web_push_subscriptions set last_used_at = now()
  where endpoint in (select r ->> 'token' from jsonb_array_elements(p_results) r where r ->> 'status' = 'ok');
end;
$$;

-- The end of a run. p_tried: alerts it tried; those that reached every device are marked as sent now, the others wait
-- for their next try. p_not_started: no time was left for these; they go in the next run and it is no try.
create function public.finish_alerts(p_tried uuid[], p_not_started uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sent int;
  v_again int;
begin
  update notifications n set push_tries = greatest(n.push_tries - 1, 0), next_push_at = null
  where n.id = any(p_not_started) and n.pushed_at is null and n.push_failed_at is null;
  with aimed as materialized (
    select n.id, cardinality(d.tokens) > 0 or jsonb_array_length(d.web) > 0 as to_send
    from notifications n cross join lateral public.alert_devices(n) d
    where n.id = any(p_tried) and n.pushed_at is null and n.push_failed_at is null
  ), done as (
    update notifications n
    set pushed_at = case when a.to_send then null else now() end,
        -- 15 seconds less than 1, 2 or 3 minutes: the job runs once a minute and must not just miss it.
        -- After the fourth try there is no next one: the job gives it up.
        next_push_at = case when not a.to_send then null when n.push_tries >= 4 then now()
                            else now() + n.push_tries * interval '1 minute' - interval '15 seconds' end
    from aimed a where n.id = a.id
    returning a.to_send
  )
  select count(*) filter (where not to_send), count(*) filter (where to_send) into v_sent, v_again from done;
  if v_sent > 0 then
    perform public.log_health('push', true, v_sent || ' sent');
  end if;
  return jsonb_build_object('sent', v_sent, 'not_yet', v_again);
end;
$$;

-- ── Give up, and say so ─────────────────────────────────────────────────────────────────────────────────────────────
-- Four tries, or 15 minutes old: it is not sent any more. It stays in the person's list in the app. One line a minute
-- for System Health: how many, what kind, and why. No name, no salon and no device address.
create function public.give_up_alerts() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
  v_kinds text;
  v_why text;
begin
  with picked as materialized (
    select x.id, x as alert from notifications x
    where x.pushed_at is null and x.push_failed_at is null and x.created_at > now() - interval '1 day'
      and (x.push_tries >= 4 or x.created_at <= now() - interval '15 minutes')
      and (x.next_push_at is null or x.next_push_at <= now())  -- not while a run is still sending it
    order by x.created_at limit 1000 for update skip locked
  ), aimed as materialized (
    select p.id, cardinality(d.tokens) > 0 or jsonb_array_length(d.web) > 0 as to_send
    from picked p cross join lateral public.alert_devices(p.alert) d
  ), closed as (
    update notifications n
    set push_failed_at = case when a.to_send then now() end, pushed_at = case when a.to_send then null else now() end, next_push_at = null
    from aimed a where n.id = a.id
    returning n.id, n.type, a.to_send
  )
  select array_agg(c.id), string_agg(distinct c.type, ', ') into v_ids, v_kinds from closed c where c.to_send;
  if v_ids is null then
    return 0;
  end if;
  select regexp_replace(coalesce(d.detail, d.status), 'https?://[^\s)]+', 'address', 'g') into v_why
  from push_deliveries d where d.notification_id = any(v_ids) and d.status <> 'ok' order by d.created_at desc limit 1;
  perform public.log_health('push', false, left(cardinality(v_ids) || ' not sent (' || v_kinds || '): '
    || coalesce(v_why, 'the alert sender did not answer'), 500));
  return cardinality(v_ids);
end;
$$;

-- ── The job that runs every minute ──────────────────────────────────────────────────────────────────────────────────
create or replace function public.dispatch_push() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
begin
  perform public.give_up_alerts();
  if v_url is null or v_key is null
     or not exists (select 1 from notifications where pushed_at is null and push_failed_at is null and push_tries < 4
                      and created_at > now() - interval '15 minutes' and (next_push_at is null or next_push_at <= now())) then
    return null;
  end if;
  return net.http_post(url := v_url || '/functions/v1/send-push', body := '{}'::jsonb,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
                       timeout_milliseconds := 20000);
end;
$$;

-- The old step never sends an alert that was given up.
select pg_temp.patch('public.claim_pending_push(integer)',
  $o$where x.pushed_at is null and x.created_at$o$, $n$where x.pushed_at is null and x.push_failed_at is null and x.created_at$n$);

-- ── Console: System Health and Activity ─────────────────────────────────────────────────────────────────────────────
alter table public.health_log drop constraint health_log_kind_check;
alter table public.health_log add constraint health_log_kind_check
  check (kind in ('email', 'card_webhook', 'rates', 'app_error', 'backup', 'push'));
select pg_temp.patch('public.admin_health()', $o$'rates', 'backup']$o$, $n$'rates', 'backup', 'push']$n$);
select pg_temp.patch('public.admin_activity(uuid,int,text)',
  $o$when 'rates' then 'exchange rates'$o$, $n$when 'rates' then 'exchange rates' when 'push' then 'alerts'$n$);

-- ── Only the service itself ─────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.alert_devices(public.notifications), public.take_alerts(int), public.record_alert_sends(jsonb),
  public.finish_alerts(uuid[], uuid[]), public.give_up_alerts() from public, anon, authenticated;
grant execute on function public.take_alerts(int), public.record_alert_sends(jsonb), public.finish_alerts(uuid[], uuid[]),
  public.give_up_alerts() to service_role;
