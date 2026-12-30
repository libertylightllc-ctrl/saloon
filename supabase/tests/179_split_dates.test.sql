-- The dates of the terms and the privacy page, apart from "accept again" (migration 249; owner, 30 Dec 2026): a small change
-- asks nobody, an important one asks every owner once, staff never; no date goes back or lies in the future; an acceptance
-- keeps the dates of both pages, and an old record stays as it was. Made-up names; undone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001790' || p)::uuid $$;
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
create function pg_temp.asked(p text) returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_user(p);
  v := my_consents() ->> 'needs_terms';
  perform pg_temp.as_admin();
  return v;
end $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;
create function pg_temp.dates() returns text language sql as $$
  select terms_updated || ' ' || privacy_updated || ' ' || terms_version from platform_settings where id $$;
create function pg_temp.person(p text, p_email text) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                          raw_app_meta_data, raw_user_meta_data)
  values (pg_temp.u(p), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{"display_name": "Layla Palm"}') $$;

-- 1. The start: both pages at the date in force; nothing else.
select is(pg_temp.dates(), '2026-11-29 2026-11-29 2026-11-29', 'a new database starts with one date everywhere');
select is((select count(*)::int from platform_audit where action = 'settings:terms'), 0, 'and no line in Changes: no page was behind');
select hasnt_function('public', 'admin_set_terms_version', array['date', 'text'], 'the old button is gone');

select pg_temp.person('a0', 'split-a0@test.local'), pg_temp.person('b1', 'split-b1@test.local'), pg_temp.person('c0', 'noor@palm179.staff.internal');
insert into platform_admins (user_id) values (pg_temp.u('a0'));
select is((select terms_page || ' ' || privacy_page from consents where user_id = pg_temp.u('b1') and kind = 'terms'),
  '2026-11-29 2026-11-29', 'signing up keeps the dates of both pages');
select is((select count(*)::int from consents where user_id = pg_temp.u('c0')), 0, 'a staff login accepts nothing');
-- A record from before the split.
alter table consents disable trigger consents_pages;
insert into consents (user_id, kind, granted, version, source) values (pg_temp.u('b1'), 'terms', true, '2026-11-29', 'sign_in');
alter table consents enable trigger consents_pages;

-- 2. Who may, and what it refuses.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_change_legal_page('privacy', current_date, false, 'A typo') $$, '42501', 'not_allowed', 'an owner cannot');
select pg_temp.as_user('c0');
select throws_ok($$ select admin_change_legal_page('privacy', current_date, false, 'A typo') $$, '42501', 'not_allowed', 'staff cannot');
select pg_temp.as_admin();
set local role anon;
select throws_ok($$ select admin_change_legal_page('privacy', current_date, false, 'A typo') $$, '42501', null, 'a visitor cannot');
select is(legal_dates(), '{"terms": "2026-11-29", "privacy": "2026-11-29"}'::jsonb, 'a visitor reads the two dates, and nothing else');
select throws_ok($$ select privacy_updated from platform_settings $$, '42501', null, 'not the settings');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_change_legal_page('privacy', '2026-11-28', false, 'Older') $$, '22023', 'invalid_setting', 'small: never back');
select throws_ok($$ select admin_change_legal_page('privacy', pg_temp.today() + 1, false, 'Future') $$, '22023', 'invalid_setting', 'small: not in the future');
select throws_ok($$ select admin_change_legal_page('privacy', '2026-11-29', true, 'Same day') $$, '22023', 'invalid_setting', 'important: after "accept again since"');
select throws_ok($$ select admin_change_legal_page('privacy', pg_temp.today() + 1, true, 'Future') $$, '22023', 'invalid_setting', 'important: not in the future');
select throws_ok($$ select admin_change_legal_page('privacy', null, false, 'No day') $$, '22023', 'invalid_setting', 'a day');
select throws_ok($$ select admin_change_legal_page('website', '2026-11-30', false, 'Other') $$, '22023', 'invalid_setting', 'one of the two pages');
select throws_ok($$ select admin_change_legal_page(null, '2026-11-30', false, 'Other') $$, '22023', 'invalid_setting', 'a page');
select throws_ok($$ select admin_change_legal_page('privacy', '2026-11-30', null, 'Kind') $$, '22023', 'invalid_setting', 'small or important');
select throws_ok($$ select admin_change_legal_page('privacy', '2026-11-30', false, ' x ') $$, '22023', 'reason_required', 'a reason');
select pg_temp.as_admin();
select is(pg_temp.dates(), '2026-11-29 2026-11-29 2026-11-29', 'nothing moved');

-- 3. Small: that page only, nobody asked.
select pg_temp.as_user('a0');
select is(admin_change_legal_page('privacy', '2026-11-30', false, 'A clearer sentence') ->> 'privacy_updated', '2026-11-30', 'a small change');
select pg_temp.as_admin();
select is(pg_temp.dates(), '2026-11-29 2026-11-30 2026-11-29', 'only the privacy page''s date');
select is(pg_temp.asked('b1'), 'false', 'nobody is asked');
select is(legal_dates() ->> 'privacy', '2026-11-30', 'the page shows it');
select is((select (before ->> 'updated') || ' ' || (after ->> 'updated') || ' ' || (after ->> 'page') || ' ' || (after ->> 'important') || ' ' || (after ->> 'reason')
           from platform_audit where action = 'settings:terms' and actor = pg_temp.u('a0')),
  '2026-11-29 2026-11-30 privacy false A clearer sentence', 'in Changes');
select pg_temp.person('b2', 'split-b2@test.local');
select is((select version || ' ' || terms_page || ' ' || privacy_page from consents where user_id = pg_temp.u('b2')),
  '2026-11-29 2026-11-29 2026-11-30', 'who signs up now keeps the new page date');
select is(pg_temp.asked('b2'), 'false', 'and is not asked');

-- 4. Important: every owner once, staff never; the other page keeps its date.
select pg_temp.as_user('a0');
select is(admin_change_legal_page('terms', pg_temp.today(), true, 'New refunds section') ->> 'terms_version', pg_temp.today()::text, 'an important change');
select pg_temp.as_admin();
select is(pg_temp.dates(), pg_temp.today() || ' 2026-11-30 ' || pg_temp.today(), 'the terms and "accept again since"; the privacy page as it was');
select is(pg_temp.asked('b1') || pg_temp.asked('b2') || pg_temp.asked('c0'), 'truetruefalse', 'both owners are asked, staff not');
select pg_temp.as_user('b1');
select throws_ok($$ select accept_terms('2026-11-29') $$, '22023', 'terms_changed', 'the old date is not enough');
select is(accept_terms(pg_temp.today()) ->> 'needs_terms', 'false', 'accepted');
select pg_temp.as_admin();
select is(pg_temp.asked('b1'), 'false', 'asked once only');
-- A small change after it, even on the same day, asks nobody again.
select pg_temp.as_user('a0');
select is(admin_change_legal_page('terms', pg_temp.today(), false, 'A typo in it') ->> 'terms_updated', pg_temp.today()::text, 'a small change on the same day');
select pg_temp.as_admin();
select is(pg_temp.asked('b1'), 'false', 'nobody again');

-- 5. The records: new ones with the pages, the old one untouched; other answers without them.
select is((select string_agg(coalesce(terms_page || ' ' || privacy_page, 'as it was'), ', ' order by created_at) from consents where user_id = pg_temp.u('b1')),
  '2026-11-29 2026-11-29, as it was, ' || pg_temp.today() || ' 2026-11-30', 'each record as on its day');
select throws_ok($$ update consents set terms_page = current_date $$, '42501', 'append_only', 'and none is changed later');
select pg_temp.as_user('b1');
select set_my_consent('marketing', true);
select pg_temp.as_admin();
select is((select terms_page from consents where user_id = pg_temp.u('b1') and kind = 'marketing'), null, 'marketing emails: no page dates');

select * from finish();
rollback;
