-- Who hears about online bookings (Arafath, 16 Dec 2026; migration 20261216000161). "New online booking", "Moved by
-- the customer online" and "Online booking cancelled" go to the branch's managers and front desk, the stylist the
-- booking is with (their own bookings, when they have a login) and the owner only when the branch has no manager and no
-- front desk login; each person once. Bookings made in the app stay as before. The Home card follows the same rule.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(43);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001170' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'online-alerts-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(),
       '{}', '{}'
from unnest(array['a0', 'b0', 'c1', 'd1', 'd2', 'e1', 'e2', 'e3', 'e4', 'f1']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001170' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- The owner (a0) and three branches: A with a manager and a front desk, B with only a manager, C with neither.
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Online Alerts Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.bra', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_config('t.svc', (select id::text from services where business_id = current_setting('t.b')::uuid
                            and status = 'active' order by price_minor desc limit 1), false);
select pg_temp.as_user('b0');
select create_business('{"business_name":"Another Salon","owner_name":"Other","mode":"gents","vat_mode":"off"}');
select pg_temp.as_admin();
select set_config('t.ma0', (select id::text from members where business_id = current_setting('t.b')::uuid
                            and role = 'owner'), false);
with b as (insert into branches (business_id, name, mode, created_at)
           values (current_setting('t.b')::uuid, 'Branch B', 'gents', clock_timestamp()) returning id)
select set_config('t.brb', id::text, false) from b;
with b as (insert into branches (business_id, name, mode, created_at)
           values (current_setting('t.b')::uuid, 'Branch C', 'gents', clock_timestamp()) returning id)
select set_config('t.brc', id::text, false) from b;

-- A login with its staff record (none for the accountant), as a salon's team screen makes them.
create function pg_temp.member(p_user text, p_role text, p_name text, p_branch text default 't.bra') returns void
language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001170' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'oneseventeen') returning id into v;
  perform set_config('t.m' || p_user, v::text, false);
  if p_role <> 'accountant' then
    insert into member_branches (member_id, branch_id) values (v, current_setting(p_branch)::uuid);
    insert into employees (business_id, branch_id, member_id, full_name, role_title)
    values (current_setting('t.b')::uuid, current_setting(p_branch)::uuid, v, p_name,
            case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end)
    returning id into v;
    perform set_config('t.e' || p_user, v::text, false);
  end if;
end $$;
-- Branch A: manager Mona (d1, who also serves clients), front desk Dina (c1), stylists Sami (e1) and Rami (e2), Karim
-- (no login) and the owner, who also takes clients there. Branch B: manager Maya (d2), stylist Zed (e3). Branch C:
-- stylist Lina (e4). The accountant (f1).
select pg_temp.member('d1', 'manager', 'Mona'), pg_temp.member('c1', 'cashier', 'Dina'),
       pg_temp.member('e1', 'staff', 'Sami'), pg_temp.member('e2', 'staff', 'Rami'),
       pg_temp.member('d2', 'manager', 'Maya', 't.brb'), pg_temp.member('e3', 'staff', 'Zed', 't.brb'),
       pg_temp.member('e4', 'staff', 'Lina', 't.brc'), pg_temp.member('f1', 'accountant', 'Books');
with e as (insert into employees (business_id, branch_id, full_name, role_title)
           values (current_setting('t.b')::uuid, current_setting('t.bra')::uuid, 'Karim', 'staff') returning id)
select set_config('t.ekarim', id::text, false) from e;
with e as (insert into employees (business_id, branch_id, member_id, full_name, role_title)
           values (current_setting('t.b')::uuid, current_setting('t.bra')::uuid, current_setting('t.ma0')::uuid,
                   'Owner', 'staff') returning id)
select set_config('t.ea0', id::text, false) from e;

-- Phone alerts someone has now, of one type, about one booking; and everyone's about one booking. (The owner's bell-only
-- alerts of migration 243 are written as already sent; test 172 checks them.)
create function pg_temp.n(p_user text, p_type text, p_entity text) returns int language sql as $$
  select count(*)::int from notifications
  where member_id = current_setting('t.m' || p_user)::uuid and type = p_type
    and entity_id = current_setting(p_entity)::uuid and (expires_at is null or expires_at > now()) and pushed_at is null
$$;
create function pg_temp.all_about(p_entity text) returns int language sql as $$
  select count(*)::int from notifications
  where entity_id = current_setting(p_entity)::uuid and (expires_at is null or expires_at > now()) and pushed_at is null
$$;
-- A booking from the online booking page (nobody signed in).
create function pg_temp.online(p_branch text, p_employee text, p_at timestamptz, p_token text default null) returns uuid
language sql as $$
  insert into appointments (business_id, branch_id, source, status, scheduled_at, business_date, customer_name,
                            employee_id, booking_token)
  values (current_setting('t.b')::uuid, current_setting(p_branch)::uuid, 'app', 'booked', p_at,
          (p_at at time zone 'Asia/Dubai')::date, 'Noor Online', current_setting(p_employee)::uuid, p_token)
  returning id
$$;

-- 1. Branch A, booked online with Sami.
select set_config('t.ap1', pg_temp.online('t.bra', 't.ee1', now() + interval '2 days')::text, false);
select is(pg_temp.n('c1', 'online_booking', 't.ap1'), 1, 'booked online: the front desk is told');
select is(pg_temp.n('d1', 'online_booking', 't.ap1'), 1, 'and the manager');
select is(pg_temp.n('e1', 'online_booking', 't.ap1'), 1, 'and Sami, whose booking it is');
select is(pg_temp.all_about('t.ap1'), 3,
  'nobody else and nobody twice: not the owner (the branch has a manager and a front desk), the accountant or Rami');

-- 2. Booked with Mona, the manager who also serves clients.
select set_config('t.ap2', pg_temp.online('t.bra', 't.ed1', now() + interval '2 days')::text, false);
select is((select count(*)::int from notifications where entity_id = current_setting('t.ap2')::uuid
           and member_id = current_setting('t.md1')::uuid), 1, 'a manager who is also the booked stylist gets one alert');
select is(pg_temp.all_about('t.ap2'), 2, 'she and the front desk');

-- 3. Booked with the owner, who takes clients at branch A.
select set_config('t.ap3', pg_temp.online('t.bra', 't.ea0', now() + interval '2 days')::text, false);
select is(pg_temp.n('a0', 'online_booking', 't.ap3'), 1, 'the owner hears about their own online booking');
select is(pg_temp.all_about('t.ap3'), 3, 'with the manager and the front desk');

-- 4. Booked with Karim, who has no login.
select set_config('t.ap4', pg_temp.online('t.bra', 't.ekarim', now() + interval '2 days')::text, false);
select is(pg_temp.all_about('t.ap4'), 2, 'a stylist without a login: the manager and the front desk only');

-- 5. Branch B: a manager, no front desk.
select set_config('t.ap5', pg_temp.online('t.brb', 't.ee3', now() + interval '2 days')::text, false);
select is(pg_temp.n('d2', 'online_booking', 't.ap5'), 1, 'branch B: Maya, its manager, is told');
select is(pg_temp.n('e3', 'online_booking', 't.ap5'), 1, 'and Zed, whose booking it is');
select is(pg_temp.n('a0', 'online_booking', 't.ap5'), 0, 'not the owner: the branch has a manager');
select is(pg_temp.all_about('t.ap5'), 2, 'nobody from branch A');

-- 6. Branch C: no manager and no front desk.
select set_config('t.ap6', pg_temp.online('t.brc', 't.ee4', now() + interval '2 days')::text, false);
select is(pg_temp.n('a0', 'online_booking', 't.ap6'), 1, 'branch C, with no manager or front desk: the owner is told');
select is(pg_temp.n('e4', 'online_booking', 't.ap6'), 1, 'and Lina, whose booking it is');
select is(pg_temp.all_about('t.ap6'), 2, 'nobody else');

-- 7. A manager whose login is switched off does not count.
update members set active = false where id = current_setting('t.md2')::uuid;
select set_config('t.ap7', pg_temp.online('t.brb', 't.ee3', now() + interval '3 days')::text, false);
select is(pg_temp.n('a0', 'online_booking', 't.ap7'), 1, 'Maya''s login off: the owner gets branch B''s online bookings');
select is(pg_temp.all_about('t.ap7'), 2, 'with Zed');
update members set active = true where id = current_setting('t.md2')::uuid;

-- 8. The customer moves Sami's booking on their link (nobody signed in).
update appointments set scheduled_at = scheduled_at + interval '1 hour' where id = current_setting('t.ap1')::uuid;
select is(pg_temp.n('c1', 'online_moved', 't.ap1') + pg_temp.n('d1', 'online_moved', 't.ap1')
          + pg_temp.n('e1', 'online_moved', 't.ap1'), 3, 'moved online: the front desk, the manager and Sami are told');
select is(pg_temp.n('e1', 'booking_moved', 't.ap1'), 0, 'Sami once, with the online alert');
select is((select count(*)::int from notifications where entity_id = current_setting('t.ap1')::uuid
           and type in ('online_moved', 'booking_moved') and pushed_at is null), 3, 'nobody else');
select is(pg_temp.n('c1', 'online_booking', 't.ap1') + pg_temp.n('d1', 'online_booking', 't.ap1')
          + pg_temp.n('e1', 'online_booking', 't.ap1'), 0, 'the alerts with the old time end');

-- 9. The customer cancels Rami's booking on their link.
select set_config('t.ap8', pg_temp.online('t.bra', 't.ee2', now() + interval '4 days', 'tok117tok117tok117tok117')::text, false);
select lives_ok($$ select public_booking_cancel('tok117tok117tok117tok117') $$, 'a customer cancels online');
select is(pg_temp.n('c1', 'online_cancelled', 't.ap8') + pg_temp.n('d1', 'online_cancelled', 't.ap8')
          + pg_temp.n('e2', 'online_cancelled', 't.ap8'), 3, 'cancelled online: the front desk, the manager and Rami are told');
select is(pg_temp.n('e2', 'booking_cancelled', 't.ap8'), 0, 'Rami once, with the online alert');
select is((select count(*)::int from notifications where entity_id = current_setting('t.ap8')::uuid
           and type in ('online_cancelled', 'booking_cancelled') and pushed_at is null), 3, 'nobody else');

-- 10. A booking made and cancelled in the app: as before.
select pg_temp.as_user('c1');
select set_config('t.ap9', create_appointment(jsonb_build_object('branch_id', current_setting('t.bra'), 'kind', 'booking',
  'customer_name', 'Huda', 'employee_id', current_setting('t.ee1'), 'scheduled_at', now() + interval '3 days',
  'service_ids', jsonb_build_array(current_setting('t.svc'))))::text, false);
select pg_temp.as_admin();
select is(pg_temp.n('e1', 'new_booking', 't.ap9'), 1, 'a booking the front desk makes in the app: Sami is told, as before');
select is(pg_temp.all_about('t.ap9'), 1, 'and only Sami, as before');
select pg_temp.as_user('c1');
select lives_ok(format($$ select cancel_appointment('%s', 'Client called') $$, current_setting('t.ap9')),
  'the front desk cancels it in the app');
select pg_temp.as_admin();
select is(pg_temp.n('e1', 'booking_cancelled', 't.ap9'), 1, 'Sami is told, as before');
select is((select count(*)::int from notifications where entity_id = current_setting('t.ap9')::uuid
           and type in ('booking_cancelled', 'online_cancelled')), 1, 'and only Sami, as before (not the manager)');

-- 11. The Home card "Get Alerts For New Online Bookings": the same people.
create function pg_temp.card(p_user text, p_branch text) returns boolean language plpgsql as $$
declare v boolean;
begin
  perform pg_temp.as_user(p_user);
  v := gets_online_booking_alerts(current_setting(p_branch)::uuid);
  perform pg_temp.as_admin();
  return v;
end $$;
select is(pg_temp.card('d1', 't.bra'), true, 'card: the manager');
select is(pg_temp.card('c1', 't.bra'), true, 'card: the front desk');
select is(pg_temp.card('e2', 't.bra'), true, 'card: a stylist (their own online bookings)');
select is(pg_temp.card('a0', 't.bra'), true, 'card: the owner where they take clients themselves');
select is(pg_temp.card('f1', 't.bra'), false, 'not the accountant');
select is(pg_temp.card('e2', 't.brb'), false, 'not a stylist at a branch they do not work in');
select is(pg_temp.card('d2', 't.brb'), true, 'card: branch B''s manager');
select is(pg_temp.card('a0', 't.brb'), false, 'not the owner at branch B, which has a manager');
select is(pg_temp.card('a0', 't.brc'), true, 'card: the owner at branch C, which has no manager or front desk');
select is(pg_temp.card('e4', 't.brc'), true, 'card: branch C''s stylist');
select is(pg_temp.card('b0', 't.bra'), false, 'not anyone from another salon');
update employees set active = false where id = current_setting('t.ea0')::uuid;
select is(pg_temp.card('a0', 't.bra'), false,
  'not the owner at branch A once they no longer take clients there (it has a manager and a front desk)');

select * from finish();
rollback;
