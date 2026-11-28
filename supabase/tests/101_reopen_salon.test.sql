-- Platform console, Part C (owner's brief; migration 127): C5 reopen a closed salon, with a reason. Platform owners
-- only. The owner's login comes back on, staff stay off (the owner switches them on), paid time the closing cut short
-- is not given back, and a salon whose owner deleted their account cannot be reopened. Changes and the salon's history
-- say who reopened it and why.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(19);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000101' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'reopen-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'c1']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000101' || p)::uuid $$;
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
create function pg_temp.b(p text) returns uuid language sql as $$ select current_setting('t.' || p)::uuid $$;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));

-- b1 Palm Salon (paid for a month, with a cashier) and b2 Cedar Cuts, both closed from the console.
select set_config('t.b1', pg_temp.salon('b1', 'Palm Salon')::text, false);
select set_config('t.b2', pg_temp.salon('b2', 'Cedar Cuts')::text, false);
insert into members (business_id, user_id, role, display_name, username)
values (pg_temp.b('b1'), pg_temp.u('c1'), 'cashier', 'Rana', 'rana');

select pg_temp.as_user('a0');
select throws_ok($$ select admin_reopen_salon(pg_temp.b('b1'), 'Paid again') $$, '22023', 'invalid_status',
                 'an open salon cannot be reopened');
select admin_activate(pg_temp.b('b1'), 1, 5000, 'Bank transfer');
select admin_close_salon(pg_temp.b('b1'), 'Asked to stop');
select admin_close_salon(pg_temp.b('b2'), 'Asked to stop');
select pg_temp.as_admin();
select set_config('t.cut', (select paid_until::text from subscriptions where business_id = pg_temp.b('b1')), false);

-- Only platform owners, and only with a reason.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_reopen_salon(pg_temp.b('b1'), 'Paid again') $$, '42501', 'not_allowed',
                 'a salon owner cannot reopen a salon');
select is(is_member(pg_temp.b('b1')), false, 'while closed, the owner is not let in');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_reopen_salon(pg_temp.b('b1'), '  ') $$, '22023', 'reason_required', 'a reopening says why');
select throws_ok($$ select admin_reopen_salon('00000000-0000-0000-0000-000000000000', 'Paid again') $$, 'P0002', 'not_found',
                 'an unknown salon is not found');

-- Reopened: open again, the owner back in, the cashier still off, the paid time as the closing left it.
select lives_ok($$ select admin_reopen_salon(pg_temp.b('b1'), '  The owner paid again  ') $$, 'a platform owner reopens it');
select pg_temp.as_admin();
select is((select closed_at from businesses where id = pg_temp.b('b1')), null, 'the salon is open');
select is((select close_note from businesses where id = pg_temp.b('b1')), null, 'the closing note is cleared from the salon');
select is((select active from members where business_id = pg_temp.b('b1') and role = 'owner'), true, 'the owner''s login is on');
select is((select active from members where business_id = pg_temp.b('b1') and role = 'cashier'), false,
          'staff stay off until the owner switches them on');
select is((select paid_until::text from subscriptions where business_id = pg_temp.b('b1')), current_setting('t.cut'),
          'paid time cut by the closing is not given back');
select pg_temp.as_user('b1');
select is(is_member(pg_temp.b('b1')), true, 'the owner is let in again');
select pg_temp.as_admin();

-- Changes (who, before, after) and the salon's history; the closing stays.
select is((select before ->> 'close_note' from platform_audit where action = 'salon:reopen' and business_id = pg_temp.b('b1')),
          'Asked to stop', 'Changes keeps why it was closed');
select is((select after ->> 'reason' from platform_audit where action = 'salon:reopen' and business_id = pg_temp.b('b1')),
          'The owner paid again', 'and why it was reopened');
select is((select actor from platform_audit where action = 'salon:reopen' and business_id = pg_temp.b('b1')), pg_temp.u('a0'),
          'and who reopened it');
select is((select summary from audit_log where action = 'reopen' and business_id = pg_temp.b('b1')),
          'Salon reopened by the platform owner: The owner paid again', 'the salon''s history says so');
select is((select count(*)::int from audit_log where action = 'close' and business_id = pg_temp.b('b1')), 1, 'the closing stays in the history');

-- Reopened once only; a deleted owner's salon stays closed.
select pg_temp.as_user('a0');
select throws_ok($$ select admin_reopen_salon(pg_temp.b('b1'), 'Paid again') $$, '22023', 'invalid_status', 'not twice');
select pg_temp.as_admin();
update auth.users set deleted_at = now() where id = pg_temp.u('b2');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_reopen_salon(pg_temp.b('b2'), 'Asked back') $$, '22023', 'owner_deleted',
                 'a salon whose owner deleted their account stays closed');

select * from finish();
rollback;
