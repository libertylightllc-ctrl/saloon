-- Help A to Z, part 1 (migration 20261221000176): the help answers a new message unless a person on the team answered
-- within the last hour; a chat the AI handed over goes back to the help 1 hour after the handover; the chat stays the
-- team's; Reply And Close; every AI call saved, only by the server; the Console's latest-question times and the test
-- salons' waiting count.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(23);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001240' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'help1-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b0', 'c0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001240' || p)::uuid $$;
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
create function pg_temp.writes(p text, p_body text) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(p);
  perform support_send(jsonb_build_object('body', p_body, 'context', jsonb_build_object('language', 'en', 'screen', '/sale')));
end $$;
-- Whether the help would pick the chat up now (then it is let go again, so the next check starts clean).
create function pg_temp.helps() returns boolean language plpgsql as $$
declare n int;
begin
  perform pg_temp.as_service();
  select count(*) into n from claim_support_assistant() where salon = 'Help One Salon';
  perform pg_temp.as_admin();
  update support_threads set assistant_claimed_at = null where id = current_setting('t.th')::uuid;
  return n = 1;
end $$;
create function pg_temp.hours_ago(p_col text, p_minutes int) returns void language plpgsql as $$
begin
  perform pg_temp.as_admin();
  execute format('update support_threads set %I = now() - make_interval(mins => %s) where id = %L', p_col, p_minutes,
                 current_setting('t.th'));
end $$;

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Help One Salon","owner_name":"Huda","mode":"ladies","vat_mode":"off"}') ->> 'business_id'), false);
select pg_temp.as_admin();
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('c0'));
update platform_settings set support_assistant = true where true;

-- The AI hands over; a new message within the hour stays with the team.
select pg_temp.writes('a0', 'How do I sell a package to a customer?');
select pg_temp.as_admin();
select set_config('t.th', (select id::text from support_threads where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_service();
select is(support_assistant_reply(current_setting('t.th')::uuid, 'A person from the Saloqo team will follow up here.', true,
                                  'handover', null), true, 'the help hands over');
select pg_temp.as_admin();
select ok((select handover and handover_at is not null and stage = 'waiting_team' from support_threads
           where id = current_setting('t.th')::uuid), 'handed over: the time is kept and it waits for the team');
select pg_temp.writes('a0', 'Hello?');
select is(pg_temp.helps(), false, 'within the hour of the handover, a new message stays with the team');

-- Nobody on the team answered: 1 hour after the handover, the help answers first.
select pg_temp.hours_ago('handover_at', 61);
select is(pg_temp.helps(), true, 'an hour after the handover with no team answer, the help answers');

-- A person answers; for the next hour new messages stay with the team.
select pg_temp.as_user('c0');
select lives_ok($$ select admin_support_reply(current_setting('t.th')::uuid, 'Sale → Sell Package → the package → Checkout.') $$,
  'a person answers');
select pg_temp.as_admin();
select ok((select team_replied_at > now() - interval '1 minute' from support_threads where id = current_setting('t.th')::uuid),
  'the team''s answer time is kept');
select pg_temp.writes('a0', 'Thanks, and how do I make a package?');
select is(pg_temp.helps(), false, 'a team answer within the hour keeps new messages with the team');
select pg_temp.hours_ago('team_replied_at', 59);
select is(pg_temp.helps(), false, 'still with the team at 59 minutes');
select pg_temp.hours_ago('team_replied_at', 61);
select is(pg_temp.helps(), true, 'an hour after the team''s answer, the help answers first');
select pg_temp.writes('a0', 'Are you there?');
select pg_temp.as_admin();
select is((select stage from support_threads where id = current_setting('t.th')::uuid), 'new',
  'after the hour a new message waits for the help (the team is emailed after 5 minutes if it does not answer)');

-- The help answers it: the chat stays the team's (in their inbox), the answer says what wrote it.
select pg_temp.as_service();
select is(support_assistant_reply(current_setting('t.th')::uuid, 'More → Packages → New Package.', false, 'ai', 'make-package'),
  true, 'the help answers after the hour');
select pg_temp.as_admin();
select ok((select handover from support_threads where id = current_setting('t.th')::uuid),
  'the chat stays the team''s');
select results_eq($$ select layer, article_id from support_messages where thread_id = current_setting('t.th')::uuid
                     and author = 'assistant' order by created_at desc limit 1 $$,
  $$ values ('ai'::text, 'make-package'::text) $$, 'the answer keeps what wrote it and its article');

-- The Console: the question the team answered is timed from its first message since the team's previous answer.
select pg_temp.as_admin();
select set_config('t.asked', (select min(m.created_at)::text from support_messages m where m.thread_id = current_setting('t.th')::uuid
                              and m.author = 'user'), false);
select set_config('t.replied', (select max(m.created_at)::text from support_messages m where m.thread_id = current_setting('t.th')::uuid
                                and m.author = 'support'), false);
select pg_temp.as_user('c0');
select ok((select round_asked_at = current_setting('t.asked')::timestamptz and round_reply_at = current_setting('t.replied')::timestamptz
           from admin_support_threads() t where t.id = current_setting('t.th')::uuid),
  'First reply times the question the team answered: the first message since its previous answer');

-- Reply And Close.
select lives_ok($$ select admin_support_reply_close(current_setting('t.th')::uuid, 'Done: More → Packages → New Package.') $$,
  'Reply And Close');
select pg_temp.as_admin();
select results_eq($$ select stage, last_from from support_threads where id = current_setting('t.th')::uuid $$,
  $$ values ('closed'::text, 'support'::text) $$, 'answered and closed in one step');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_support_reply_close(current_setting('t.th')::uuid, 'x') $$, '42501', null,
  'a salon owner cannot use Reply And Close');

-- AI calls: saved only by the server; read only by platform owners.
select pg_temp.as_service();
select lives_ok($$ select support_ai_call(current_setting('t.th')::uuid, 'groq', 'openai/gpt-oss-120b', 'answer', 200, null,
                                          2100, 300, 2400, 900) $$, 'the server saves an AI call');
select pg_temp.as_user('a0');
select throws_ok($$ select support_ai_call(null, 'groq', 'm', 'answer', 200, null, 1, 1, 2, 1) $$, '42501', null,
  'the app cannot save AI calls');
select throws_ok($$ select admin_ai_use(1) $$, '42501', null, 'a salon owner cannot read AI use');
select pg_temp.as_user('c0');
select results_eq($$ select (e ->> 'calls')::int, (e ->> 'ok')::int, (e ->> 'tokens')::int
                     from jsonb_array_elements(admin_ai_use(1)) e where e ->> 'provider' = 'groq' $$,
  $$ values (1, 1, 2400) $$, 'platform owners see today''s AI use per service');

-- The team takes a chat without answering: the help stays out for the next hour.
select pg_temp.as_admin();
update support_threads set handover = false, team_replied_at = null where id = current_setting('t.th')::uuid;
select pg_temp.as_user('c0');
select admin_support_set_stage(current_setting('t.th')::uuid, 'waiting_team', null);
select pg_temp.writes('a0', 'One more question');
select is(pg_temp.helps(), false, 'a chat the team took without answering stays with the team for the hour');

-- A test salon's waiting chat is counted apart, not hidden.
select pg_temp.as_user('b0');
select set_config('t.b2', (create_business('{"business_name":"Help Test Salon","owner_name":"Sara","mode":"gents","vat_mode":"off"}') ->> 'business_id'), false);
select pg_temp.writes('b0', 'I need a person please');
select pg_temp.as_admin();
update support_threads set stage = 'waiting_team' where business_id = current_setting('t.b2')::uuid;
insert into test_salons (business_id, test) values (current_setting('t.b2')::uuid, true)
on conflict (business_id) do update set test = true;
select pg_temp.as_user('c0');
select ok(((admin_support_stats() ->> 'waiting_test')::int >= 1), 'the Waiting card counts test salons'' chats apart');

select * from finish();
rollback;
