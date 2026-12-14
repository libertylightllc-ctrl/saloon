-- Pushes in the person's language (Batch 2, item 7; migration 20261214000156): with each waiting push the sender gets
-- the alert's details, the salon's currency and time zone, and the person's language: the one they last used the app
-- in at that salon, else the one they signed up in, else English.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(7);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-0000000101a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'push-lang-1@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{"language":"hi"}'),
  ('00000000-0000-0000-0000-0000000101a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'push-lang-2@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{"language":"fr"}'),
  ('00000000-0000-0000-0000-0000000101a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'push-lang-3@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{"language":"xx"}');

create function pg_temp.salon(p_user uuid, p_name text, p_country text, p_currency text, p_zone text) returns uuid
language plpgsql as $$
declare v uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  v := (create_business(jsonb_build_object('business_name', p_name, 'owner_name', 'Owner', 'mode', 'gents',
        'country_code', p_country, 'currency', p_currency, 'timezone', p_zone)) ->> 'business_id')::uuid;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return v;
end $$;

select set_config('t.b1', pg_temp.salon('00000000-0000-0000-0000-0000000101a1', 'Push Lang One', 'AE', 'AED', 'Asia/Dubai')::text, false);
select set_config('t.b2', pg_temp.salon('00000000-0000-0000-0000-0000000101a2', 'Push Lang Two', 'KW', 'KWD', 'Asia/Kuwait')::text, false);
select set_config('t.b3', pg_temp.salon('00000000-0000-0000-0000-0000000101a3', 'Push Lang Three', 'AE', 'AED', 'Asia/Dubai')::text, false);
select set_config('t.m1', (select id::text from members where business_id = current_setting('t.b1')::uuid), false);
select set_config('t.m2', (select id::text from members where business_id = current_setting('t.b2')::uuid), false);
select set_config('t.m3', (select id::text from members where business_id = current_setting('t.b3')::uuid), false);
-- The first owner last used the app in Arabic at their salon (member_seen); the second never opened it after setup.
insert into member_seen (member_id, business_id, last_seen_at, language)
values (current_setting('t.m1')::uuid, current_setting('t.b1')::uuid, now(), 'ar');

update notifications set pushed_at = now() where pushed_at is null;
insert into notifications (business_id, member_id, type, title, body, data)
values (current_setting('t.b1')::uuid, current_setting('t.m1')::uuid, 'bill_due', 'Bill due', 'English',
        '{"supplier":"Gulf Beauty","due":"2026-12-20","left_minor":14175}'),
       (current_setting('t.b2')::uuid, current_setting('t.m2')::uuid, 'low_stock', 'Low stock', 'English', '{"item":"Gloves"}'),
       (current_setting('t.b3')::uuid, current_setting('t.m3')::uuid, 'no_show', 'No-show', 'English', '{}');

set local role service_role;
create temp table batch as select * from claim_pending_push(10);
select is((select count(*)::int from batch), 3, 'all three are taken');
select is((select language from batch where member_id = current_setting('t.m1')::uuid), 'ar',
  'the language last used at the salon comes first (Arabic, though they signed up in Hindi)');
select is((select language from batch where member_id = current_setting('t.m2')::uuid), 'fr',
  'else the language they signed up in');
select is((select language from batch where member_id = current_setting('t.m3')::uuid), 'en',
  'else English (an unknown language is ignored)');
select is((select data ->> 'supplier' from batch where member_id = current_setting('t.m1')::uuid), 'Gulf Beauty',
  'with the alert''s details');
select is((select currency || ' ' || timezone from batch where member_id = current_setting('t.m2')::uuid), 'KWD Asia/Kuwait',
  'with the salon''s currency and time zone');
select is((select title from batch where member_id = current_setting('t.m3')::uuid), 'No-show',
  'and the stored English, as before');

select * from finish();
rollback;
