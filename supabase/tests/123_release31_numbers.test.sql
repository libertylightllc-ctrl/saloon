-- Release 3.1, part H item 27 (migration 20261220000175): customer numbers on stylists' queue and calendar rows. Who
-- may see customers gets the number of each customer on screen, and nothing else; the accountant and signed-out
-- visitors get nothing; another salon's customers never show.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(11);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001230' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'numbers-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001230' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Numbers Salon","owner_name":"Owner","mode":"ladies"}')
  ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Other Numbers Salon","owner_name":"Other","mode":"ladies"}')
  ->> 'business_id'), false);

select pg_temp.as_admin();
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001230' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'onetwentythree') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sara'), pg_temp.member('b4', 'accountant', 'Aisha');
create function pg_temp.customer(p_key text, p_business text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (current_setting(p_business)::uuid, p_name, null)
  returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.customer('c1', 't.b', 'Mariam');
select pg_temp.customer('c2', 't.b', 'Huda');
select pg_temp.customer('c3', 't.b', 'Reem');
select pg_temp.customer('x1', 't.b2', 'Other salon customer');

create function pg_temp.numbers(p_user text, p_keys text[]) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return customer_numbers(current_setting('t.br')::uuid,
                          array(select current_setting('t.' || k)::uuid from unnest(p_keys) k));
end $$;
create function pg_temp.expected(p_keys text[]) returns jsonb language sql security definer as $$
  select jsonb_agg(jsonb_build_object('customer_id', c.id, 'number', c.number) order by c.number)
  from customers c where c.id in (select current_setting('t.' || k)::uuid from unnest(p_keys) k)
$$;

-- 1. A stylist gets the number of each customer on screen, and only what was asked for.
select is(pg_temp.numbers('b3', array['c1', 'c3']), pg_temp.expected(array['c1', 'c3']),
          'a stylist gets the numbers of the customers on their rows');
select pg_temp.as_admin();
select is((select array_agg(number order by number) from customers where business_id = current_setting('t.b')::uuid),
          array[1, 2, 3], 'the salon''s customers are C-0001 to C-0003, in the order added');
select is((select array_agg(distinct k order by k) from jsonb_array_elements(pg_temp.numbers('b3', array['c2'])) e,
           jsonb_object_keys(e) k), array['customer_id', 'number'], 'only the id and the number, no name or phone');

-- 2. Everyone else who may see customers gets the same; the accountant does not.
select is(pg_temp.numbers('b2', array['c1', 'c2', 'c3']), pg_temp.expected(array['c1', 'c2', 'c3']),
          'the front desk gets them');
select is(pg_temp.numbers('b1', array['c2']), pg_temp.expected(array['c2']), 'a manager gets them');
select is(pg_temp.numbers('a0', array['c2']), pg_temp.expected(array['c2']), 'the owner gets them');
select throws_ok($$ select pg_temp.numbers('b4', array['c1']) $$, '42501', 'not_allowed',
                 'the accountant may not see customers, so gets no numbers');

-- 3. Never another salon's customers: not by mixing in their ids, not as the other salon's owner on this branch.
select is(pg_temp.numbers('b3', array['c1', 'x1']), pg_temp.expected(array['c1']),
          'another salon''s customer on the list is left out');
select throws_ok($$ select pg_temp.numbers('c0', array['c1']) $$, '42501', 'not_allowed',
                 'the owner of another salon can''t ask about this branch');
select is(pg_temp.numbers('b3', array[]::text[]), '[]'::jsonb, 'nobody on screen: an empty list');

-- 4. Never signed out.
select pg_temp.as_anon();
select throws_ok($$ select public.customer_numbers(current_setting('t.br')::uuid, array[current_setting('t.c1')::uuid]) $$,
                 '42501', null, 'signed out: not allowed');

select * from finish();
rollback;
