-- Help A to Z, part 4 (2) (migration 20261221000179): the chat gives each answer's layer and article; the help
-- counts a saved answer's uses, and nobody signed in can.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(6);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001260' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'help4c-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'c0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001260' || p)::uuid $$;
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
select set_config('t.b', (create_business('{"business_name":"Help Chat Salon","owner_name":"Huda","mode":"ladies","vat_mode":"off"}') ->> 'business_id'), false);
select support_send(jsonb_build_object('body', 'How do I sell a package?', 'context', jsonb_build_object('language', 'en')));
select pg_temp.as_admin();
select set_config('t.th', (select id::text from support_threads where business_id = current_setting('t.b')::uuid), false);
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('c0'));
update platform_settings set support_assistant = true;

-- The help answers with an article; the chat shows it.
select pg_temp.as_service();
select ok(support_assistant_reply(current_setting('t.th')::uuid, 'Sell a package: 1. …', false, 'article', 'sell-package'),
          'the help answers with an article');
select pg_temp.as_user('a0');
select results_eq($$ select m->>'author', m->>'layer', m->>'article_id' from jsonb_array_elements(support_mine() -> 'messages') m
                     order by m->>'created_at' $$,
                  $$ values ('user'::text, null::text, null::text), ('assistant', 'article', 'sell-package') $$,
                  'the chat gives each message its layer and article');

-- Saved answers: the help counts a use; a signed-in person cannot.
select pg_temp.as_user('c0');
select set_config('t.r', admin_save_reply('Refunds', 'Refund policy', null, 'en', null, array['refund policy'])::text, false);
select pg_temp.as_service();
select lives_ok($$ select help_saved_used(current_setting('t.r')::uuid) $$, 'the help counts a saved answer');
select pg_temp.as_admin();
select is((select uses from support_saved_replies where id = current_setting('t.r')::uuid), 1, 'used once');
select pg_temp.as_user('a0');
select throws_ok($$ select help_saved_used(current_setting('t.r')::uuid) $$, '42501', null, 'a salon cannot count it');
select pg_temp.as_admin();
select is((select uses from support_saved_replies where id = current_setting('t.r')::uuid), 1, 'still once');

select * from finish();
rollback;
