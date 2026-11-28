-- Platform console, Part C (owner's brief, 24 Nov 2026; migration 125): what the Salons list shows beyond migration
-- 122's — revenue counted as the Overview counts it (C1), the salon's own currency (C2), how to reach the owner (C3:
-- WhatsApp only with their OK), a waiting plan request's age and times (C4) — and "Message owner" from any salon,
-- logged in Changes and in the salon's history. Platform owners only.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(24);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000099' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'extras-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000099' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.salon(p_user text, p_name text) returns uuid language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner ' || p_user, 'mode', 'gents', 'vat_mode', 'off')::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  return v;
end $$;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));

-- b1 Palm Salon: WhatsApp OK, uses the app in Arabic, paid AED 50 twice, one of them marked Test. b2 Cedar Cuts: no
-- WhatsApp OK, in Qatar (sells in QAR), asked for a plan twice. b3 Blue Comb: a test salon that paid. b4: its owner
-- deleted their account.
select set_config('t.b1', pg_temp.salon('b1', 'Palm Salon')::text, false);
select set_config('t.b2', pg_temp.salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.b3', pg_temp.salon('b3', 'Blue Comb')::text, false);
select set_config('t.b4', pg_temp.salon('b4', 'Gone Salon 99')::text, false);
insert into owner_contacts (user_id, phone, whatsapp_ok, whatsapp_ok_at)
values (pg_temp.u('b1'), '+971501234567', true, '2026-10-20T08:00:00Z'), (pg_temp.u('b2'), '+97455123456', false, null),
       (pg_temp.u('b4'), '+971509999999', true, now());
insert into member_seen (member_id, business_id, last_seen_at, language)
select id, business_id, now(), 'ar' from members where user_id = pg_temp.u('b1');
update businesses set country_code = 'QA', currency = 'QAR', timezone = 'Asia/Qatar' where id = current_setting('t.b2')::uuid;
insert into plan_events (business_id, kind, months, amount_minor, currency, created_at)
values (current_setting('t.b1')::uuid, 'activate', 1, 5000, 'AED', now() - interval '40 days'),
       (current_setting('t.b1')::uuid, 'activate', 1, 5000, 'AED', now() - interval '10 days'),
       (current_setting('t.b3')::uuid, 'activate', 1, 5000, 'AED', now() - interval '10 days'),
       (current_setting('t.b2')::uuid, 'request', 6, 10188, 'USD', now() - interval '35 days'),
       (current_setting('t.b2')::uuid, 'request', 12, 16980, 'USD', now() - interval '3 days');
insert into payment_marks (event_id, mark, reason)
select id, 'test', 'Paid by us to try it' from plan_events
where business_id = current_setting('t.b1')::uuid and created_at < now() - interval '30 days';
insert into test_salons (business_id, test) values (current_setting('t.b3')::uuid, true);
update auth.users set deleted_at = now() where id = pg_temp.u('b4');

-- Only platform owners.
select pg_temp.as_user('b1');
select throws_ok($$ select * from admin_salon_extras() $$, '42501', 'not_allowed', 'a salon owner cannot read the extras');
select throws_ok($$ select admin_log_contact(current_setting('t.b1')::uuid, 'email', 'general') $$, '42501', 'not_allowed',
                 'nor log a message to an owner');

select pg_temp.as_user('a0');
create temp table x on commit drop as select * from admin_salon_extras();
create function pg_temp.x(p text) returns x language sql as $$ select * from x where business_id = current_setting('t.' || p)::uuid $$;

select is((pg_temp.x('b1')).revenue, '[{"currency": "AED", "minor": 5000}]'::jsonb, 'revenue counts the real payment, not the one marked Test');
select is((pg_temp.x('b3')).revenue, '[]'::jsonb, 'a test salon has no revenue');
select is((pg_temp.x('b1')).local_currency, 'AED', 'a UAE salon sells in AED');
select is((pg_temp.x('b2')).local_currency, 'QAR', 'a Qatar salon sells in QAR');
select is((pg_temp.x('b1')).email, 'extras-b1@test.local', 'the owner''s email');
select is((pg_temp.x('b1')).whatsapp, '+971501234567', 'WhatsApp, as the owner agreed to it');
select is((pg_temp.x('b1')).whatsapp_ok_at, '2026-10-20T08:00:00Z'::timestamptz, 'and since when');
select is((pg_temp.x('b2')).whatsapp, null, 'no WhatsApp number without their OK');
select is((pg_temp.x('b2')).phone, '+97455123456', 'the export has the owner''s phone number (2.1)');
select is(((pg_temp.x('b4')).phone, (pg_temp.x('b4')).owner_last_sign_in_at), (null::text, null::timestamptz),
          'but not a deleted owner''s');
select is((pg_temp.x('b1')).mode, 'gents', 'and the salon''s type');
select is((pg_temp.x('b1')).language, 'ar', 'the language they use the app in');
select is(((pg_temp.x('b4')).email, (pg_temp.x('b4')).whatsapp), (null::text, null::text), 'a deleted owner cannot be reached');
select is(((pg_temp.x('b2')).request_times, (pg_temp.x('b2')).request_first_at::date),
          (2, (now() - interval '35 days')::date), 'a waiting request: asked twice, first 35 days ago');

-- The list carries them, with its own columns.
select is((select s ->> 'whatsapp' from jsonb_array_elements(admin_salon_list()) s where s ->> 'business_id' = current_setting('t.b1')),
          '+971501234567', 'the Salons list has the extras');
select is((select s ->> 'name' from jsonb_array_elements(admin_salon_list()) s where s ->> 'business_id' = current_setting('t.b2')),
          'Cedar Cuts', 'and its own columns');

-- Message owner from any salon (C3): logged in Changes and the salon's history; refused when the owner cannot be
-- reached that way.
select lives_ok($$ select admin_log_contact(current_setting('t.b2')::uuid, 'email', 'general') $$, 'email to a salon with nothing ending');
select pg_temp.as_admin();
select is((select after from platform_audit where action = 'salon:contact' and business_id = current_setting('t.b2')::uuid and actor = pg_temp.u('a0')),
          '{"channel": "email"}'::jsonb, 'Changes: an email to the owner opened');
select is((select count(*)::int from audit_log where business_id = current_setting('t.b2')::uuid and entity_type = 'owner_contact'),
          1, 'and the salon''s history');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_log_contact(current_setting('t.b2')::uuid, 'whatsapp', 'general') $$, '22023', 'invalid_setting',
                 'no WhatsApp without their OK');
select pg_temp.as_admin();
update subscriptions set access_type = 'comp' where business_id = current_setting('t.b3')::uuid;
select pg_temp.as_user('a0');
select throws_ok($$ select admin_log_contact(current_setting('t.b3')::uuid, 'email') $$, '22023', 'invalid_status',
                 'the ending note still needs a free period or pilot (free for good has none)');
select is((select contacted_at is not null from admin_salon_extras() where business_id = current_setting('t.b2')::uuid), true,
          'the list knows when the owner was last messaged');

select * from finish();
rollback;
