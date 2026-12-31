-- Website notifications (the owner's Web Push brief, 16 Dec 2026; migration 20261216000160): a browser signs up for the
-- signed-in person's alerts at one salon; each person reads only their own browsers; signing out removes it; the push
-- sender gets each person's browsers with their alerts; "Send Me A Test" goes to that browser only; the Home card is
-- for the people who get "New online booking" alerts (who they are changed on 16 Dec 2026, migration 161; test 117).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(31);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-0000000102a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'wp-owner@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-0000000102a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'wp-cashier@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-0000000102a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'wp-staff@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-0000000102a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'wp-other@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}');

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
-- A browser's keys, as browsers give them (65-byte and 16-byte values in base64url).
create function pg_temp.k() returns text language sql as $$ select 'B' || repeat('A', 86) $$;
create function pg_temp.a() returns text language sql as $$ select repeat('x', 22) $$;
create function pg_temp.fcm(p text) returns text language sql as $$ select 'https://fcm.googleapis.com/fcm/send/' || p $$;

-- One salon, its owner; another salon's owner.
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select set_config('t.b', (create_business('{"business_name":"Push Web Salon","owner_name":"Owner","mode":"ladies"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a4');
select set_config('t.other', (create_business('{"business_name":"Other Salon","owner_name":"Other","mode":"gents"}') ->> 'business_id'), false);

-- ── The Home card: the people who get "New online booking" alerts ──────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), true, 'the owner gets them while the branch has no manager or front desk login');
select pg_temp.as_service();
select register_staff_member(jsonb_build_object('business_id', current_setting('t.b'), 'branch_id', current_setting('t.br'),
  'user_id', '00000000-0000-0000-0000-0000000102a2', 'username', 'wpcash', 'display_name', 'Faisal', 'role', 'cashier'));
select register_staff_member(jsonb_build_object('business_id', current_setting('t.b'), 'branch_id', current_setting('t.br'),
  'user_id', '00000000-0000-0000-0000-0000000102a3', 'username', 'wpstaff', 'display_name', 'Aisha', 'role', 'staff'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), true, 'also once a front desk login works there');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a2');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), true, 'the front desk gets them');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a3');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), true, 'a stylist the booking page can book gets them (their own)');
select pg_temp.as_admin();
update employees set active = false
where member_id = (select id from members where user_id = '00000000-0000-0000-0000-0000000102a3');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a3');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), false, 'not once their stylist record is switched off');
select pg_temp.as_admin();
update employees set active = true
where member_id = (select id from members where user_id = '00000000-0000-0000-0000-0000000102a3');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a4');
select is(gets_online_booking_alerts(current_setting('t.br')::uuid), false, 'nor anyone from another salon');

-- ── Turning notifications on ──────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select lives_ok(format($$ select register_web_push('%s', '%s', '%s', '%s', '%s', 'ar', 'Chrome on Android') $$,
  current_setting('t.b'), current_setting('t.br'), pg_temp.fcm('owner-phone'), pg_temp.k(), pg_temp.a()), 'the owner turns them on');
select is((select language || ' · ' || device_label || ' · ' || (branch_id = current_setting('t.br')::uuid)::text
           from web_push_subscriptions where endpoint = pg_temp.fcm('owner-phone')),
  'ar · Chrome on Android · true', 'with the language, the device and the branch');
select throws_ok(format($$ select register_web_push('%s', null, 'https://evil.example/push/1', '%s', '%s') $$,
  current_setting('t.b'), pg_temp.k(), pg_temp.a()), '22023', 'invalid_token', 'only the browsers'' own push services');
-- The test stand-in (push-sink) only where the tests switch it on; on live its table stays empty.
select pg_temp.as_admin();
delete from web_push_test_sink;
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select throws_ok(format($$ select register_web_push('%s', null, 'http://kong:8000/functions/v1/push-sink/web/1', '%s', '%s') $$,
  current_setting('t.b'), pg_temp.k(), pg_temp.a()), '22023', 'invalid_token', 'not the test stand-in while it is off, as on live');
select throws_ok($$ select prefix from web_push_test_sink $$, '42501', null, 'nobody signed in can see the test switch');
select throws_ok($$ select web_push_endpoint_ok('https://fcm.googleapis.com/fcm/send/x') $$, '42501', null,
  'nor call the address check on its own');
select pg_temp.as_admin();
select throws_ok($$ insert into web_push_test_sink values ('https://evil.example/') $$, '23514', null,
  'the test switch holds nothing but the stand-in''s own address');
insert into web_push_test_sink values ('http://kong:8000/functions/v1/push-sink/');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select lives_ok(format($$ select register_web_push('%s', null, 'http://kong:8000/functions/v1/push-sink/web/1', '%s', '%s') $$,
  current_setting('t.b'), pg_temp.k(), pg_temp.a()), 'the stand-in once the tests switch it on');
select unregister_web_push('http://kong:8000/functions/v1/push-sink/web/1');
select throws_ok(format($$ select register_web_push('%s', null, 'http://kong:8000/elsewhere/1', '%s', '%s') $$,
  current_setting('t.b'), pg_temp.k(), pg_temp.a()), '22023', 'invalid_token', 'and only at its own address');
select throws_ok(format($$ select register_web_push('%s', null, '%s', 'not-a-key', '%s') $$,
  current_setting('t.b'), pg_temp.fcm('bad-key'), pg_temp.a()), '22023', 'invalid_token', 'a browser''s keys only');
select throws_ok(format($$ insert into web_push_subscriptions (endpoint, p256dh, auth, member_id, user_id, business_id)
  select '%s', '%s', '%s', id, user_id, business_id from members where user_id = auth.uid() $$,
  pg_temp.fcm('direct'), pg_temp.k(), pg_temp.a()), '42501', null, 'never written directly from the app');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a4');
select throws_ok(format($$ select register_web_push('%s', null, '%s', '%s', '%s') $$,
  current_setting('t.b'), pg_temp.fcm('stranger'), pg_temp.k(), pg_temp.a()), '42501', 'not_allowed', 'only for a salon one works at');
select lives_ok(format($$ select register_web_push('%s', '%s', '%s', '%s', '%s') $$,
  current_setting('t.other'), current_setting('t.br'), pg_temp.fcm('other-laptop'), pg_temp.k(), pg_temp.a()),
  'another salon''s owner turns them on');
select is((select branch_id from web_push_subscriptions where endpoint = pg_temp.fcm('other-laptop')), null,
  'a branch they cannot use is not kept');

-- ── Each person sees only their own ───────────────────────────────────────────────────────────────────────────
select is((select array_agg(endpoint) from web_push_subscriptions), array[pg_temp.fcm('other-laptop')], 'the other owner sees only their own browser');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select is((select array_agg(endpoint) from web_push_subscriptions), array[pg_temp.fcm('owner-phone')], 'and the owner only theirs');

-- One browser belongs to one person at a time: the stylist signs in on the owner's phone and turns them on.
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a3');
select register_web_push(current_setting('t.b')::uuid, current_setting('t.br')::uuid, pg_temp.fcm('owner-phone'), pg_temp.k(), pg_temp.a(), 'en');
select pg_temp.as_admin();
select is((select count(*)::int || ' ' || min(m.display_name) from web_push_subscriptions w join members m on m.id = w.member_id
           where w.endpoint = pg_temp.fcm('owner-phone')), '1 Aisha', 'the browser moves to the person now signed in');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select register_web_push(current_setting('t.b')::uuid, null, pg_temp.fcm('owner-phone'), pg_temp.k(), pg_temp.a(), 'en');
select register_web_push(current_setting('t.b')::uuid, null, pg_temp.fcm('owner-laptop'), pg_temp.k(), pg_temp.a(), 'en');

-- ── Signing out (or turning them off) ─────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a4');
select unregister_web_push(pg_temp.fcm('owner-laptop'));
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select is((select count(*)::int from web_push_subscriptions), 2, 'someone else cannot remove the owner''s browser');
select unregister_web_push(pg_temp.fcm('owner-laptop'));
select is((select array_agg(endpoint) from web_push_subscriptions), array[pg_temp.fcm('owner-phone')], 'the owner removes their own');

-- ── The push sender gets each person's browsers with their alerts ─────────────────────────────────────────────
select pg_temp.as_admin();
update notifications set pushed_at = now() where pushed_at is null;
insert into push_tokens (token, member_id, platform)
select 'ExponentPushToken[wp-owner]', id, 'ios' from members where user_id = '00000000-0000-0000-0000-0000000102a1';
insert into notifications (business_id, member_id, type, title, body, data)
select business_id, id, 'online_booking', 'New online booking', 'Omar · Thu 17 Dec 10:00', '{"customer":"Omar"}'
from members where user_id = '00000000-0000-0000-0000-0000000102a1';
select pg_temp.as_service();
create temp table batch as select * from claim_pending_push(10);
select is((select tokens::text || ' ' || (web -> 0 ->> 'endpoint') || ' ' || jsonb_array_length(web) from batch),
  '{ExponentPushToken[wp-owner]} ' || pg_temp.fcm('owner-phone') || ' 1', 'the phone and the browser, with the browser''s keys');
select is((select (web -> 0 ->> 'p256dh') = pg_temp.k() and (web -> 0 ->> 'auth') = pg_temp.a() from batch), true, 'its keys');

-- ── Send Me A Test: that browser only, never the phones, not in the alerts list ──────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select register_web_push(current_setting('t.b')::uuid, null, pg_temp.fcm('owner-laptop'), pg_temp.k(), pg_temp.a(), 'en');
select send_test_push(pg_temp.fcm('owner-laptop'));
select send_test_push(pg_temp.fcm('owner-laptop'));
select pg_temp.as_admin();
select is((select count(*)::int || ' ' || bool_and(read_at is not null)::text || ' ' || bool_and(expires_at <= now() + interval '10 minutes')::text
           from notifications where type = 'push_test'), '1 true true', 'one test (a second within 10 seconds is ignored), already read, gone in 10 minutes');
select pg_temp.as_service();
create temp table test_batch as select * from claim_pending_push(10);
select is((select cardinality(tokens) || ' ' || jsonb_array_length(web) || ' ' || (web -> 0 ->> 'endpoint') from test_batch where type = 'push_test'),
  '0 1 ' || pg_temp.fcm('owner-laptop'), 'the test goes to that browser only');
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a3');
select throws_ok(format($$ select send_test_push('%s') $$, pg_temp.fcm('owner-laptop')), '42501', 'not_allowed',
  'nobody can send a test to someone else''s browser');

-- ── At most 20 browsers a person ──────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-0000-0000-0000000102a1');
select register_web_push(current_setting('t.b')::uuid, null, pg_temp.fcm('many-' || i), pg_temp.k(), pg_temp.a()) from generate_series(1, 25) i;
select is((select count(*)::int from web_push_subscriptions), 20, 'the 20 seen last are kept');

select * from finish();
rollback;
