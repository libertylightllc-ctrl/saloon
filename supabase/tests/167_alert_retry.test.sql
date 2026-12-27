-- Alerts that are not lost (migration 235): marked as sent only after they went, tried again at most three times, never
-- after 15 minutes, never twice to a device that has it, and written down for System Health when they could not go.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000167a0', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'retry-a0@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000167a0', 'role', 'authenticated')::text, true);
select set_config('role', 'authenticated', true);
select set_config('t.b', (create_business('{"business_name":"Retry Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id'), false);
select throws_ok($$ select * from take_alerts(10) $$, '42501', null, 'a signed-in person cannot take alerts');
select throws_ok($$ select finish_alerts('{}', '{}') $$, '42501', null, 'nor end a run');
select throws_ok($$ select record_alert_sends('[]') $$, '42501', null, 'nor write a result');
select throws_ok($$ select give_up_alerts() $$, '42501', null, 'nor give one up');
select set_config('role', 'postgres', true);
select set_config('request.jwt.claims', '', true);

select set_config('t.m', (select id::text from members where business_id = current_setting('t.b')::uuid), false);
update notifications set pushed_at = now() where pushed_at is null;
delete from health_log;

create function pg_temp.alert(p_body text, p_age interval default '0') returns uuid language sql as $$
  insert into notifications (business_id, member_id, type, title, body, created_at)
  values (current_setting('t.b')::uuid, current_setting('t.m')::uuid, 'online_booking', 'New online booking', p_body, now() - p_age) returning id
$$;
create function pg_temp.result(p_alert uuid, p_token text, p_status text, p_detail text default null, p_gone boolean default false) returns jsonb language sql as $$
  select jsonb_build_object('notification_id', p_alert, 'token', p_token, 'status', p_status, 'detail', p_detail, 'title', 't', 'body', 'b', 'gone', p_gone)
$$;
create function pg_temp.state(p_alert uuid) returns text language sql as $$
  select case when pushed_at is not null then 'sent' when push_failed_at is not null then 'failed' else 'open' end || ' ' || push_tries from notifications where id = p_alert
$$;
create function pg_temp.due() returns void language sql as $$
  update notifications set next_push_at = now() where next_push_at is not null and push_failed_at is null and pushed_at is null
$$;

-- ── A person without a phone or browser ─────────────────────────────────────────────────────────────────────────────
select set_config('t.none', pg_temp.alert('nobody')::text, false);
select is((select count(*)::int from take_alerts(10)), 0, 'nothing to send for a person without a device');
select is(pg_temp.state(current_setting('t.none')::uuid), 'sent 0', 'and it is done, as before');

insert into push_tokens (member_id, token, platform)
values (current_setting('t.m')::uuid, 'ExponentPushToken[retry-a]', 'ios'), (current_setting('t.m')::uuid, 'ExponentPushToken[retry-b]', 'android');

-- ── It goes at once ─────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.ok', pg_temp.alert('good')::text, false);
create temp table t1 as select * from take_alerts(10);
select is((select tokens from t1), array['ExponentPushToken[retry-a]', 'ExponentPushToken[retry-b]'], 'taken with both phones');
select is(pg_temp.state(current_setting('t.ok')::uuid), 'open 1', 'taking it does not mark it as sent');
select is((select count(*)::int from take_alerts(10)), 0, 'a second run at the same time gets nothing');
select is((select next_push_at from notifications where id = current_setting('t.ok')::uuid), now() + interval '2 minutes', 'it is kept for the first run for 2 minutes');
select record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.ok')::uuid, 'ExponentPushToken[retry-a]', 'ok'),
                                            pg_temp.result(current_setting('t.ok')::uuid, 'ExponentPushToken[retry-b]', 'ok')));
select is(finish_alerts(array[current_setting('t.ok')::uuid]), '{"sent": 1, "not_yet": 0}', 'both phones have it');
select is(pg_temp.state(current_setting('t.ok')::uuid), 'sent 1', 'now it is marked as sent');
select is((select ok::text || ' ' || detail from health_log where kind = 'push'), 'true 1 sent', 'System Health has the good line');

-- ── One of two phones fails ─────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.half', pg_temp.alert('half')::text, false);
select is((select count(*)::int from take_alerts(10)), 1, 'taken');
select record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.half')::uuid, 'ExponentPushToken[retry-a]', 'ok'),
                                            pg_temp.result(current_setting('t.half')::uuid, 'ExponentPushToken[retry-b]', 'error', 'HTTP 500')));
select is(finish_alerts(array[current_setting('t.half')::uuid]), '{"sent": 0, "not_yet": 1}', 'one phone does not have it yet');
select is((select next_push_at from notifications where id = current_setting('t.half')::uuid), now() + interval '45 seconds', 'next try in the next minute');
select is((select count(*)::int from take_alerts(10)), 0, 'not before that');
select pg_temp.due();
select is((select tokens from take_alerts(10)), array['ExponentPushToken[retry-b]'], 'the second try is only for the phone that does not have it');
select record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.half')::uuid, 'ExponentPushToken[retry-b]', 'ok')));
select finish_alerts(array[current_setting('t.half')::uuid]);
select is(pg_temp.state(current_setting('t.half')::uuid), 'sent 2', 'sent at the second try');

-- ── The sender dies: no answer at all ───────────────────────────────────────────────────────────────────────────────
select set_config('t.dead', pg_temp.alert('dead')::text, false);
create temp table t2 as select * from take_alerts(10);
select record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.dead')::uuid, 'ExponentPushToken[retry-a]', 'ok')));
select is(give_up_alerts(), 0, 'while it is kept for a run it is not given up');
select pg_temp.due(); -- the 2 minutes are over
select is((select tokens from take_alerts(10)), array['ExponentPushToken[retry-b]'], 'free again, and what went before the end is known');

-- ── Four tries, then it is given up ─────────────────────────────────────────────────────────────────────────────────
do $$
begin
  for i in 2 .. 4 loop
    if i > 2 then perform pg_temp.due(); perform * from take_alerts(10); end if;
    perform record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.dead')::uuid, 'ExponentPushToken[retry-b]', 'error',
      'error sending request for url (https://fcm.googleapis.com/fcm/send/secret-part)')));
    perform finish_alerts(array[current_setting('t.dead')::uuid]);
  end loop;
end $$;
select is(pg_temp.state(current_setting('t.dead')::uuid), 'open 4', 'four tries');
select pg_temp.due();
select is((select count(*)::int from take_alerts(10)), 0, 'no fifth try');
select is(give_up_alerts(), 1, 'given up');
select is(pg_temp.state(current_setting('t.dead')::uuid), 'failed 4', 'marked as failed, not as sent');
select is((select detail from health_log where kind = 'push' and not ok), '1 not sent (online_booking): error sending request for url (address)',
  'System Health says what and why, without the address of the device');
select is(give_up_alerts(), 0, 'once');
select is((select count(*)::int from claim_pending_push(10)), 0, 'the old step does not send it either');
select is((select read_at from notifications where id = current_setting('t.dead')::uuid), null, 'it is still in the person''s list');

-- ── 15 minutes ──────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('t.old', pg_temp.alert('old', '15 minutes')::text, false);
select set_config('t.new', pg_temp.alert('new', '14 minutes 50 seconds')::text, false);
select set_config('t.days', pg_temp.alert('days', '2 days')::text, false);
select is((select array_agg(body) from take_alerts(10)), array['new'], 'one of 15 minutes is not sent any more; a younger one is');
delete from health_log;
select is(give_up_alerts(), 1, 'the old one is given up');
select is((select detail from health_log where kind = 'push'), '1 not sent (online_booking): the alert sender did not answer', 'never tried: said so');
select is(pg_temp.state(current_setting('t.days')::uuid), 'open 0', 'an alert from days before this update is left as it is');

-- ── No time left in a run ───────────────────────────────────────────────────────────────────────────────────────────
select finish_alerts('{}', array[current_setting('t.new')::uuid]);
select is(pg_temp.state(current_setting('t.new')::uuid), 'open 0', 'not started is no try');
select is((select count(*)::int from take_alerts(10)), 1, 'and it goes in the next run');

-- ── A phone that is gone ────────────────────────────────────────────────────────────────────────────────────────────
select record_alert_sends(jsonb_build_array(pg_temp.result(current_setting('t.new')::uuid, 'ExponentPushToken[retry-a]', 'ok'),
                                            pg_temp.result(current_setting('t.new')::uuid, 'ExponentPushToken[retry-b]', 'error', 'DeviceNotRegistered', true)));
select is((select count(*)::int from push_tokens where member_id = current_setting('t.m')::uuid), 1, 'it is forgotten');
select is(finish_alerts(array[current_setting('t.new')::uuid]), '{"sent": 1, "not_yet": 0}', 'and needs no second try');
select lives_ok(format('select record_alert_sends(%L)', jsonb_build_array(pg_temp.result(gen_random_uuid(), 'x', 'ok'))), 'an alert deleted meanwhile is no error');

-- ── The job of every minute waits 20 seconds ────────────────────────────────────────────────────────────────────────
delete from vault.secrets where name in ('project_url', 'anon_key');
select vault.create_secret('http://127.0.0.1:9', 'project_url');
select vault.create_secret('anon', 'anon_key');
select is(dispatch_push(), null, 'nothing waiting: the sender is not called');
select pg_temp.alert('go');
select set_config('t.call', dispatch_push()::text, false);
select is((select timeout_milliseconds from net.http_request_queue where id = current_setting('t.call')::bigint), 20000, 'it waits 20 seconds for the answer');

select * from finish();
rollback;
