-- The bell shows every alert (migration 20261231000243): bookings stay after they ended, each person sees only their own.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001720' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'bell-172-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001720' || p)::uuid,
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
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.g(p text) returns text language sql as $$ select nullif(current_setting('t.' || p, true), '') $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 172","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-172', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001720' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '172') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_role = 'staff' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', 1000) returning id into e;
    perform pg_temp.put(lower(p_name), e::text);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b4', 'staff', 'Tariq'), pg_temp.member('b5', 'accountant', 'Amal');
-- The starter services make way for the ones below; two people work, the owner is not on the staff list here.
update services set status = 'archived' where business_id = pg_temp.s('b');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int, p_pets boolean default false) returns void language sql as $$
  with x as (insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets)
             values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), p_name, p_price, p_min,
                     case when p_pets then 'other_service' else 'hair_service' end, p_pets) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language sql as $$
  with x as (insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id)
  select pg_temp.put(p_key, x.id::text) from x $$;
create function pg_temp.cnt(p text) returns int language plpgsql security definer as $$ declare n int; begin execute 'select count(*)::int from ' || p into n; return n; end $$;
select pg_temp.service('hc', 'Haircut', 5000, 30);
select pg_temp.customer('cr', 'Rania', '+971501720001'), pg_temp.customer('co', 'Omar', '+971501720002');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.ids(variadic p text[]) returns jsonb language sql as $$ select coalesce(jsonb_agg(pg_temp.s(x)), '[]') from unnest(p) x $$;

create function pg_temp.mem(p_role text, p_name text default null) returns uuid language sql security definer as $$
  select id from members where business_id = pg_temp.s('b') and role = p_role::member_role and (p_name is null or display_name = p_name) limit 1 $$;
create function pg_temp.book(p_key text, p_days int, p_staff text) returns void language plpgsql security definer as $$
declare v uuid;
begin
  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min, employee_id)
  values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'Rania', 'app', 'booked', pg_temp.at(p_days, '15:00'), pg_temp.today() + p_days, 30, pg_temp.s(p_staff)) returning id into v;
  insert into appointment_services (appointment_id, service_id, name_snapshot, duration_min, price_minor) values (v, pg_temp.s('hc'), 'Haircut', 30, 5000);
  perform pg_temp.put(p_key, v::text);
end $$;
-- What a login's bell says about one booking: "type service status", newest first.
create function pg_temp.bell(p_user text, p_member uuid, p_key text) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.as_user(p_user);
  select string_agg(concat_ws(' ', type, service, state), ', ' order by type) into r from my_alerts(p_member) where entity_id = pg_temp.s(p_key);
  perform pg_temp.as_admin();
  return coalesce(r, 'nothing');
end $$;
-- Alerts about one booking still to be sent to phones, by login type. Each new statement is a new change for the owner.
create function pg_temp.told(p_key text, p_type text default null) returns text language sql security definer as $$
  select coalesce(string_agg(x.role || ' ' || x.n, ', ' order by x.role), 'nobody') from (
    select m.role::text, count(*) n from notifications n join members m on m.id = n.member_id
    where n.entity_id = pg_temp.s(p_key) and n.pushed_at is null and (p_type is null or n.type = p_type) group by 1) x $$;
create function pg_temp.unread(p_user text, p_member uuid) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.as_user(p_user); r := my_unread_alerts(p_member)::text; perform pg_temp.as_admin(); return r;
end $$;
select pg_temp.as_admin();
select pg_temp.put('mo', pg_temp.mem('owner')::text), pg_temp.put('mm', pg_temp.mem('manager')::text), pg_temp.put('mc', pg_temp.mem('cashier')::text),
       pg_temp.put('ms', pg_temp.mem('staff', 'Sami')::text), pg_temp.put('mt', pg_temp.mem('staff', 'Tariq')::text);
delete from notifications where business_id = pg_temp.s('b');

select pg_temp.book('v1', 3, 'sami');
select is(pg_temp.bell('b1', pg_temp.s('mm'), 'v1'), 'online_booking Haircut booked', 'the manager: the new online booking with its service');
select is(pg_temp.bell('b2', pg_temp.s('mc'), 'v1'), 'online_booking Haircut booked', 'the front desk too');
select is(pg_temp.bell('b3', pg_temp.s('ms'), 'v1'), 'online_booking Haircut booked', 'the booked stylist too');
select is(pg_temp.bell('b4', pg_temp.s('mt'), 'v1'), 'nothing', 'another stylist: nothing');
select is(pg_temp.bell('b5', pg_temp.mem('accountant'), 'v1'), 'nothing', 'the accountant: nothing');
select is(pg_temp.bell('a0', pg_temp.s('mo'), 'v1'), 'online_booking Haircut booked', 'the owner sees it in the bell');
select is(pg_temp.told('v1'), 'cashier 1, manager 1, owner 1, staff 1', 'one alert each, all four waiting to go to the phones');

-- Cancelled by the customer: both alerts stay, and say what became of the booking.
update appointments set status = 'cancelled' where id = pg_temp.s('v1');
select is(pg_temp.bell('b1', pg_temp.s('mm'), 'v1'), 'online_booking Haircut cancelled, online_cancelled Haircut cancelled', 'after cancelling, both stay in the bell, marked cancelled');
select is(pg_temp.told('v1', 'online_cancelled'), 'cashier 1, manager 1, owner 1, staff 1', 'the owner hears of the cancellation too');
select is(pg_temp.unread('b1', pg_temp.s('mm')), '{"other": 0, "bookings": 2}', 'and both count as unread');
select is(pg_temp.bell('b4', pg_temp.s('ms'), 'v1'), 'nothing', 'nobody reads another login''s bell by asking for it');
select is(pg_temp.unread('b4', pg_temp.s('ms')), '{"other": 0, "bookings": 0}', 'nor its number');
select is(pg_temp.bell('c0', pg_temp.s('mm'), 'v1'), 'nothing', 'nor another salon');

-- The booking goes to another stylist: the first keeps the alert, without details of a booking they may no longer see.
select pg_temp.book('v2', 4, 'sami');
update appointments set employee_id = pg_temp.s('tariq') where id = pg_temp.s('v2');
select is(pg_temp.told('v2', 'booking_moved') || ' / ' || pg_temp.told('v2', 'online_moved'), 'staff 1 / cashier 1, manager 1, owner 1, staff 1', 'given to someone else: the owner hears it once');
select is(pg_temp.bell('b3', pg_temp.s('ms'), 'v2'), 'booking_moved moved, online_booking moved', 'the first stylist: moved, and no service of a booking they may no longer see');
select is(pg_temp.bell('b4', pg_temp.s('mt'), 'v2'), 'online_moved Haircut moved', 'the new stylist: with the service');
select is(pg_temp.bell('a0', pg_temp.s('mo'), 'v2'), 'online_booking Haircut moved, online_moved Haircut moved', 'the owner: both, marked moved');

-- What the first stylist holds of it: the name they knew and "someone else". Not who has it now, nor a new time.
select is((select data::text from notifications where entity_id = pg_temp.s('v2') and member_id = pg_temp.s('ms') and type = 'booking_moved'),
          '{"source": "app", "customer": "Rania", "reassigned": true}', 'the alert itself: no new time and no new stylist');
select pg_temp.as_user('b3');
select is((select count(*)::int from appointments where id = pg_temp.s('v2')), 0, 'a tap finds no booking to open');
select pg_temp.as_admin();
update appointments set scheduled_at = scheduled_at + interval '2 hours' where id = pg_temp.s('v2');
update appointments set status = 'cancelled' where id = pg_temp.s('v2');
select is(pg_temp.bell('b3', pg_temp.s('ms'), 'v2'), 'booking_moved moved, online_booking moved', 'what happens to it later does not reach them');

-- A login that is switched off reads none; switched on again, its own come back.
update members set active = false where id = pg_temp.s('ms');
select is(pg_temp.bell('b3', pg_temp.s('ms'), 'v2') || ' ' || pg_temp.unread('b3', pg_temp.s('ms')), 'nothing {"other": 0, "bookings": 0}', 'switched off: no list and no number');
select pg_temp.as_user('b3');
select is((select count(*)::int from notifications), 0, 'nor straight from the table');
select pg_temp.as_admin();
update members set active = true where id = pg_temp.s('ms');
select is(pg_temp.bell('b3', pg_temp.s('ms'), 'v2'), 'booking_moved moved, online_booking moved', 'switched on again: their own');

-- Made, moved, given to someone else, arrived and cancelled at the front desk: the owner hears of each once.
create function pg_temp.desk(p_key text, p_days int, p_staff text) returns void language plpgsql security definer as $$
declare v uuid;
begin
  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min, employee_id)
  values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'Rania', 'staff', 'booked', pg_temp.at(p_days, '11:00'), pg_temp.today() + p_days, 30, pg_temp.s(p_staff)) returning id into v;
  perform pg_temp.put(p_key, v::text);
end $$;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000001720b2', 'role', 'authenticated')::text, false);
select pg_temp.desk('v4', 5, 'sami');
select is(pg_temp.told('v4'), 'owner 1, staff 1', 'booked at the front desk: the stylist and the owner');
update appointments set scheduled_at = scheduled_at + interval '1 hour' where id = pg_temp.s('v4');
select is(pg_temp.told('v4', 'booking_moved'), 'owner 1, staff 1', 'moved: the same two');
-- (Another day: the whole test is one transaction, so the keys of the first change are set aside.)
update notifications set pushed_at = now(), dedupe_key = 'done:' || dedupe_key where entity_id = pg_temp.s('v4');
update appointments set employee_id = pg_temp.s('tariq') where id = pg_temp.s('v4');
select is(pg_temp.told('v4'), 'owner 1, staff 2', 'given to Tariq: both stylists hear it, and the owner once');
update appointments set status = 'waiting', checked_in_at = now() where id = pg_temp.s('v4');
select is(pg_temp.told('v4', 'client_arrived'), 'owner 1, staff 1', 'arrived: once to the owner, though two people are told');
select pg_temp.desk('v5', 6, 'sami');
update appointments set status = 'cancelled' where id = pg_temp.s('v5');
select is(pg_temp.told('v5', 'booking_cancelled'), 'owner 1, staff 1', 'cancelled: once to the owner');
-- The owner does it: no alert to themselves. A walk-in without a booking: not to the owner.
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000001720a0', 'role', 'authenticated')::text, false);
select pg_temp.desk('v6', 7, 'sami');
select is(pg_temp.told('v6'), 'staff 1', 'what the owner does themselves gives the owner no alert');
select set_config('request.jwt.claims', '', false);
select ok(owner_hears('no_show', '{}') and owner_hears('waitlist_free', '{}') and owner_hears('client_arrived', '{"source": "app"}')
          and not owner_hears('client_arrived', '{"source": "walk_in"}') and not owner_hears('long_wait', '{}') and not owner_hears('low_stock', '{}'),
          'every alert about a booking, and no other');
-- One browser has one sign-up: with a second login on the same phone, only the last one gets the phone alerts.
select ok(exists (select 1 from pg_constraint where conrelid = 'public.web_push_subscriptions'::regclass and pg_get_constraintdef(oid) = 'UNIQUE (endpoint)'),
          'a browser is signed up for one login at a time');

-- 30 days, reading, the tests and the good mornings.
update notifications set created_at = now() - interval '31 days', expires_at = now() - interval '28 days' where entity_id = pg_temp.s('v1');
select is(pg_temp.bell('b1', pg_temp.s('mm'), 'v1'), 'nothing', 'after 30 days an ended alert leaves the bell');
select is((select count(*)::int from notifications where entity_id = pg_temp.s('v1') and member_id = pg_temp.s('mm')), 2, 'but nothing is deleted');
insert into notifications (business_id, branch_id, member_id, type, title, body, dedupe_key, created_at, expires_at)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('mo'), x.t, x.t, '', 'x' || x.n, now() - x.n * interval '1 day', x.e
from (values ('daily_digest', 1, null), ('daily_digest', 2, null), ('daily_digest', 3, null), ('push_test', 4, now() + interval '1 hour'),
             ('low_stock', 5, null), ('payroll_generated', 6, now() - interval '5 days')) x(t, n, e);
select pg_temp.as_user('a0');
select is((select string_agg(type, ', ' order by created_at desc) from my_alerts(pg_temp.s('mo')) where not booking), 'daily_digest, low_stock, payroll_generated',
          'one good morning, no test, and an ended alert stays listed');
select is(my_unread_alerts(pg_temp.s('mo')) ->> 'other', '2', 'the number counts one good morning and the stock, not the ended one');
select lives_ok($$ select mark_notifications_read(null) $$, 'mark all as read');
select is(my_unread_alerts(pg_temp.s('mo'))::text, '{"other": 0, "bookings": 0}', 'then the number is nothing');
select ok(not web_push_on('https://fcm.googleapis.com/x'), 'a device that is not signed up');
select pg_temp.as_admin();
insert into web_push_subscriptions (endpoint, p256dh, auth, member_id, user_id, business_id)
select 'https://fcm.googleapis.com/x', repeat('a', 87), repeat('b', 22), id, user_id, business_id from members where id = pg_temp.s('mm');
select pg_temp.as_user('b1');
select ok(web_push_on('https://fcm.googleapis.com/x'), 'a device signed up for me');
select pg_temp.as_user('b2');
select ok(not web_push_on('https://fcm.googleapis.com/x'), 'someone else''s device is not mine');
select pg_temp.as_anon();
select throws_ok($$ select * from my_alerts(null) $$, '42501', null, 'not without a login');
select pg_temp.as_admin();
-- The phone alert names the service.
delete from notifications where business_id = pg_temp.s('b');
select pg_temp.book('v3', 5, 'sami');
insert into push_tokens (token, member_id, platform) values ('ExponentPushToken[bell-172]', pg_temp.s('mm'), 'android');
select is((select data ->> 'service' from take_alerts(300) t where t.entity_id = pg_temp.s('v3') and t.member_id = pg_temp.s('mm')), 'Haircut', 'the phone alert has the service');
-- A customer is deleted on request: the name leaves the alerts and the texts kept of what went to phones.
insert into push_deliveries (notification_id, token, status, title, body)
select id, 'x', 'ok', title, body from notifications where entity_id = pg_temp.s('v3') limit 1;
insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min)
values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('co'), 'Omar', 'app', 'booked', pg_temp.at(8, '09:00'), pg_temp.today() + 8, 30);
select ok((select count(*) > 0 from notifications where body like 'Rania%' and data ->> 'customer' = 'Rania'), 'before: the name is there');
select pg_temp.as_user('a0');
select lives_ok($$ select delete_customer(pg_temp.s('br'), pg_temp.s('cr'), 'Asked for it') $$, 'the owner deletes the customer');
select pg_temp.as_admin();
select is((select count(*)::int from notifications where (title || body || data::text) like '%Rania%'), 0, 'after: in no alert');
select is((select count(*)::int from push_deliveries where title || body like '%Rania%'), 0, 'nor in what is kept of the phone alerts');
select ok((select count(*) > 0 from notifications where data ->> 'customer' = 'Omar'), 'other customers'' alerts stay as they are');
select * from finish();
rollback;
