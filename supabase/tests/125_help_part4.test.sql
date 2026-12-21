-- Help A to Z, part 4 (migration 20261221000178): AI calls only Groq or Cloudflare; Did this help? (once per person,
-- article and answer); questions without an article, masked and limited; Ask For This Feature; saved answers with
-- their language, article and questions; the Console's first-reply average counts only questions of the last 30 days.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(27);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001250' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'help4-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b0', 'c0', 'd0', 'e0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001250' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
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

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Help Four Salon","owner_name":"Huda","mode":"ladies","vat_mode":"off"}') ->> 'business_id'), false);
select pg_temp.as_admin();
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('c0'));

-- AI calls: Groq and Cloudflare only.
select pg_temp.as_service();
select lives_ok($$ select support_ai_call(null, 'cloudflare', '@cf/meta/llama-3.1-8b-instruct', 'answer', 200, null,
                                          10, 5, 15, 300) $$, 'a Cloudflare call is saved');
select throws_ok($$ select support_ai_call(null, 'anthropic', 'claude-haiku-5-5', 'answer', 200, null, 1, 1, 2, 1) $$,
                 '23514', null, 'no other AI service can be saved');

-- Did this help?
select pg_temp.as_user('a0');
select lives_ok($$ select help_rate(current_setting('t.b')::uuid, 'sell-package', true, 'en') $$, 'the owner says Yes');
select lives_ok($$ select help_rate(current_setting('t.b')::uuid, 'sell-package', false, 'ar') $$, 'then taps No');
select pg_temp.as_admin();
select results_eq($$ select count(*)::int, bool_or(helped), min(language), min(role), min(country_code)
                     from help_feedback where business_id = current_setting('t.b')::uuid $$,
                  $$ select 1, false, 'ar', 'owner', country_code from businesses where id = current_setting('t.b')::uuid $$, 'one answer per person and article, the last one kept');
select pg_temp.as_user('b0');
select throws_ok($$ select help_rate(current_setting('t.b')::uuid, 'sell-package', true, 'en') $$, '42501', null,
                 'someone outside the salon cannot rate');
select pg_temp.as_user('a0');
select throws_ok($$ select help_rate(current_setting('t.b')::uuid, 'Sell Package!', true, 'en') $$, '22023', null,
                 'an article id must be a real id');
select throws_ok($$ select help_rate(current_setting('t.b')::uuid, 'sell-package', true, 'de') $$, '22023', null,
                 'only the app''s 7 languages');
select throws_ok($$ select help_rate(current_setting('t.b')::uuid, 'sell-package', true, 'en', gen_random_uuid()) $$,
                 'P0002', null, 'an answer from another chat cannot be rated');

-- Two people who rated the same article (no chat answer) can both delete their accounts; their answers go too.
select pg_temp.as_admin();
insert into help_feedback (business_id, user_id, article_id, helped, language)
values (current_setting('t.b')::uuid, pg_temp.u('d0'), 'sell-package', true, 'en'),
       (current_setting('t.b')::uuid, pg_temp.u('e0'), 'sell-package', false, 'en');
select lives_ok($$ delete from auth.users where id = pg_temp.u('d0') $$, 'the first account is deleted');
select lives_ok($$ delete from auth.users where id = pg_temp.u('e0') $$, 'the second account is deleted too');
select is((select count(*)::int from help_feedback where user_id in (pg_temp.u('d0'), pg_temp.u('e0'))), 0,
          'their answers are gone with them');
select pg_temp.as_user('a0');

-- Questions without an article: masked before they are saved, at most 200 a salon a day.
select is(help_mask('Call +971 50 123 4567 or mail sara@example.com about C-0012'),
          'Call [number] or mail [email] about [customer]', 'phones, emails and customer numbers are masked');
select is(help_mask('card 4111 1111 1111 1111 please'), 'card [number] please', 'card numbers are masked');
select is(help_mask('how do I sell a package'), 'how do I sell a package', 'an ordinary question is kept as typed');
select lives_ok($$ select help_miss(current_setting('t.b')::uuid, 'where is the pix button for 0501234567', 'pt', 'search') $$,
                'a question without an article is saved');
select pg_temp.as_admin();
select results_eq($$ select question, language, role, source from help_misses where business_id = current_setting('t.b')::uuid $$,
                  $$ values ('where is the pix button for [number]', 'pt', 'owner', 'search') $$,
                  'saved masked, with no person');
insert into help_misses (business_id, question, language, role, source)
select current_setting('t.b')::uuid, 'q' || g, 'en', 'owner', 'chat' from generate_series(1, 199) g;
select pg_temp.as_user('a0');
select help_miss(current_setting('t.b')::uuid, 'one more', 'en', 'chat');
select pg_temp.as_admin();
select is((select count(*)::int from help_misses where business_id = current_setting('t.b')::uuid), 200,
          'no more than 200 a salon a day');
select ok(exists (select 1 from cron.job where jobname = 'help-misses-90-days'), 'they are deleted after 90 days');

-- Ask For This Feature.
select pg_temp.as_user('a0');
select is(help_ask_feature(current_setting('t.b')::uuid, 'sms_reminders'), true, 'the owner asks for a feature');
select is(help_ask_feature(current_setting('t.b')::uuid, 'sms_reminders'), false, 'asking again is counted once');
select pg_temp.as_user('b0');
select throws_ok($$ select help_ask_feature(current_setting('t.b')::uuid, 'sms_reminders') $$, '42501', null,
                 'someone outside the salon cannot ask for it');

-- The salon's people cannot read the new tables.
select pg_temp.as_user('a0');
select throws_ok($$ select count(*) from help_feedback $$, '42501', null, 'the app cannot read the ratings directly');

-- Saved answers: the old call still works; the new one keeps language, article and questions.
select pg_temp.as_user('c0');
select ok(admin_save_reply('Old way', 'Saved the old way.') is not null, 'a saved answer the old way');
select ok(admin_save_reply('Packages', 'Open Sale, then Packages & Memberships.', null, 'ar', 'sell-package',
                           array['Sell Package', 'sell package', '  ', 'باقة']) is not null, 'a saved answer in Arabic');
select results_eq($$ select r->>'language', r->>'article_id', r->'phrases' from jsonb_array_elements(admin_saved_replies()) r
                     where r->>'title' = 'Packages' $$,
                  $$ values ('ar', 'sell-package', '["sell package", "باقة"]'::jsonb) $$,
                  'language, article and questions (each once, in small letters)');

-- First-reply average: a 40-day-old question answered 10 days ago is not counted; one asked 2 days ago is.
select pg_temp.as_user('c0');
select set_config('t.n', (admin_support_stats() ->> 'replied_30d'), false);
select pg_temp.as_user('a0');
select support_send(jsonb_build_object('body', 'Old question', 'context', jsonb_build_object('language', 'en', 'screen', '/sale')));
select pg_temp.as_admin();
select set_config('t.th', (select id::text from support_threads where business_id = current_setting('t.b')::uuid), false);
update support_messages set created_at = now() - interval '40 days' where thread_id = current_setting('t.th')::uuid;
insert into support_messages (thread_id, author, body, created_at, channel)
values (current_setting('t.th')::uuid, 'support', 'Old answer', now() - interval '10 days', 'app'),
       (current_setting('t.th')::uuid, 'user', 'New question', now() - interval '2 days', 'app'),
       (current_setting('t.th')::uuid, 'support', 'New answer', now() - interval '2 days' + interval '1 hour', 'app');
select pg_temp.as_user('c0');
select is((admin_support_stats() ->> 'replied_30d')::int, current_setting('t.n')::int + 1,
          'only the question asked in the last 30 days is counted');

select * from finish();
rollback;
