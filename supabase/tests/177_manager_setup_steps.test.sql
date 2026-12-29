-- A new salon's Home for a manager (file 247): four setup steps as yes or no and nothing more; the owner's thirteen stay; nobody else.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(8);
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-00000017700' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'steps177-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}' from generate_series(0, 5) x;
create function pg_temp.act(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000017700' || p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
select pg_temp.act(0);
select set_config('t.b', create_business('{"business_name":"Steps Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id', true);
select pg_temp.act(5);
select set_config('t.b2', create_business('{"business_name":"Other Salon","owner_name":"Owner","mode":"gents"}') ->> 'business_id', true);
reset role;
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), true),
       set_config('t.br2', (select id::text from branches where business_id = current_setting('t.b2')::uuid), true);
insert into members (business_id, user_id, role, display_name, default_branch_id)
select current_setting('t.b')::uuid, ('00000000-0000-0000-0000-00000017700' || x.n)::uuid, x.r::member_role, 'Person ' || x.n, current_setting('t.br')::uuid
from (values (1, 'manager'), (2, 'cashier'), (3, 'staff'), (4, 'accountant')) x(n, r);
insert into member_branches (member_id, branch_id)
select id, current_setting('t.br')::uuid from members where business_id = current_setting('t.b')::uuid and role <> 'owner' on conflict do nothing;

select pg_temp.act(0);
select set_config('t.owner', help_getting_started(current_setting('t.br')::uuid)::text, true);
select is((select count(*)::int from jsonb_object_keys(current_setting('t.owner')::jsonb)), 13, 'the owner reads all thirteen, as before');
select pg_temp.act(1);
select is((select array_agg(k order by k) from jsonb_object_keys(help_getting_started(current_setting('t.br')::uuid)) k),
          array['booking', 'first_sale', 'services', 'staff'], 'a manager reads four');
select ok(current_setting('t.owner')::jsonb @> help_getting_started(current_setting('t.br')::uuid), 'with the same answers as the owner');
select throws_ok($$ select help_getting_started(current_setting('t.br2')::uuid) $$, '42501', null, 'never of another salon');
select pg_temp.act(2);
select throws_ok($$ select help_getting_started(current_setting('t.br')::uuid) $$, '42501', null, 'not the front desk');
select pg_temp.act(3);
select throws_ok($$ select help_getting_started(current_setting('t.br')::uuid) $$, '42501', null, 'not a stylist');
select pg_temp.act(4);
select throws_ok($$ select help_getting_started(current_setting('t.br')::uuid) $$, '42501', null, 'not an accountant');
reset role;
select ok(not has_function_privilege('anon', 'public.help_getting_started(uuid)', 'execute'), 'nobody without a login');
select * from finish();
rollback;
