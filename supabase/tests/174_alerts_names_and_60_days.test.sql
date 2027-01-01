-- Alerts (migration 20261231000243): a stylist's services in a group, no name of a deleted customer anywhere, and gone for good after 60 days.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001740' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'bell-174-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001740' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 174","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Bride Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'bride-174', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001740' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '174') returning id into v;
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
select pg_temp.customer('cr', 'Rania', '+971501740001'), pg_temp.customer('co', 'Omar', '+971501740002');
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

-- ── A booking for several people: the bell and the phone alert name the same services ──
select pg_temp.service('bt', 'Beard Trim', 3000, 20);
insert into push_tokens (token, member_id, platform)
select 'ExponentPushToken[t174-' || k || ']', pg_temp.s(k), 'android' from unnest(array['mo', 'mm', 'mc', 'ms', 'mt']) k;
with g as (insert into booking_groups (business_id, branch_id, customer_id, how) values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('cr'), 'together') returning id)
select pg_temp.put('grp', id::text) from g;
create function pg_temp.guest(p_key text, p_name text, p_staff text, p_service text, p_label text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date, duration_min, employee_id, group_id)
  values (pg_temp.s('b'), pg_temp.s('br'), case when p_name = 'Rania' then pg_temp.s('cr') end, p_name, 'app', 'booked', pg_temp.at(3, '15:00'), pg_temp.today() + 3, 30, pg_temp.s(p_staff), pg_temp.s('grp')) returning id into v;
  insert into appointment_services (appointment_id, service_id, name_snapshot, duration_min, price_minor) values (v, pg_temp.s(p_service), p_label, 30, 5000);
  perform pg_temp.put(p_key, v::text);
end $$;
select pg_temp.guest('g1', 'Rania', 'sami', 'hc', 'Haircut'), pg_temp.guest('g2', 'Lulu', 'tariq', 'bt', 'Beard Trim');
create temp table phone as select t.member_id, t.entity_id, t.data ->> 'service' as service from take_alerts(300) t where t.entity_id in (pg_temp.s('g1'), pg_temp.s('g2'));
grant select on phone to authenticated;
select is((select string_agg(service, ', ') from phone where member_id = pg_temp.s('ms')), 'Haircut', 'on the phone the first stylist reads only their own service');
select is((select string_agg(service, ', ') from phone where member_id = pg_temp.s('mt')), 'Beard Trim', 'and the second only theirs');
select is((select string_agg(distinct service, ', ') from phone where member_id = pg_temp.s('mo')), 'Beard Trim + Haircut', 'the owner reads all of the group');
select is((select string_agg(distinct service, ', ') from phone where member_id = pg_temp.s('mm')), 'Beard Trim + Haircut', 'the manager too');
select is((select string_agg(distinct service, ', ') from phone where member_id = pg_temp.s('mc')), 'Beard Trim + Haircut', 'and the front desk');
create function pg_temp.same(p_user text, p_member uuid) returns boolean language plpgsql as $$
declare r boolean;
begin
  perform pg_temp.as_user(p_user);
  select count(*) > 0 and bool_and(p.service is not distinct from a.service) into r from my_alerts(p_member) a join phone p on p.member_id = p_member and p.entity_id = a.entity_id;
  perform pg_temp.as_admin();
  return r;
end $$;
select ok(pg_temp.same('a0', pg_temp.s('mo')) and pg_temp.same('b1', pg_temp.s('mm')) and pg_temp.same('b2', pg_temp.s('mc'))
          and pg_temp.same('b3', pg_temp.s('ms')) and pg_temp.same('b4', pg_temp.s('mt')), 'for all five the bell says the same as the phone');
-- A visit of the group nobody has yet: not a stylist's service.
update appointments set employee_id = null where id = pg_temp.s('g2');
select is(alert_service(pg_temp.s('g1'), pg_temp.s('ms')), 'Haircut', 'nor a service that nobody has yet');

-- ── A deleted customer: no full name, phone or email in any alert or phone text ──
delete from notifications where business_id = pg_temp.s('b');
update customers set name = 'Huda (VIP) O''Neil', phone = '+971501749999', email = 'huda174@test.local' where id = pg_temp.s('cr');
insert into pets (business_id, customer_id, name, kind) values (pg_temp.s('b'), pg_temp.s('cr'), 'Bellina', 'dog');
with x as (insert into sales (business_id, branch_id, number, business_date, customer_id, customer_name, subtotal_minor, discount_minor, vat_minor, tip_minor, total_minor, vat_mode, created_by)
           values (pg_temp.s('b'), pg_temp.s('br'), 1741, pg_temp.today(), pg_temp.s('cr'), 'Huda', 5000, 0, 0, 0, 5000, (enum_range(null::vat_mode))[1], pg_temp.s('mc')) returning id) select pg_temp.put('sl', id::text) from x;
with x as (insert into sales (business_id, branch_id, number, business_date, customer_id, customer_name, subtotal_minor, discount_minor, vat_minor, tip_minor, total_minor, vat_mode, created_by)
           values (pg_temp.s('b'), pg_temp.s('br'), 1742, pg_temp.today(), pg_temp.s('co'), 'Omar', 5000, 0, 0, 0, 5000, (enum_range(null::vat_mode))[1], pg_temp.s('mc')) returning id) select pg_temp.put('so', id::text) from x;
with x as (insert into support_threads (user_id, business_id, name) values ('00000000-0000-0000-0000-0000001740a0', pg_temp.s('b'), 'Owner') returning id) select pg_temp.put('th', id::text) from x;
create function pg_temp.alert(p_key text, p_type text, p_entity text, p_id uuid, p_body text, p_data jsonb, p_business uuid default pg_temp.s('b'), p_member uuid default pg_temp.s('mo')) returns void language sql as $$
  with n as (insert into notifications (business_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key)
             values (p_business, p_member, p_type, 'Title', p_body, p_data, p_entity, p_id, p_key) returning id, title, body)
  insert into push_deliveries (notification_id, token, status, title, body) select id, 'x', 'ok', title, body from n $$;
select pg_temp.alert('refund', 'refund_requested', 'sale', pg_temp.s('sl'), 'Sale #1741 · Huda was not happy', '{"number": 1741, "reason": "Huda was not happy", "by": "Dina"}');
select pg_temp.alert('discount', 'discount_over_limit', 'sale', pg_temp.s('sl'), 'Dina · for Huda (VIP) O''Neil', '{"by": "Dina", "amount": 3000, "reason": "for Huda (VIP) O''Neil"}');
select pg_temp.alert('deposit', 'refund_made', 'appointment', pg_temp.s('g1'), 'Dina · mother of Huda ill', '{"by": "Dina", "amount": 3000, "reason": "mother of Huda ill"}');
select pg_temp.alert('visit', 'online_booking', 'appointment', pg_temp.s('g1'), 'Huda (VIP) O''Neil · Thu', '{"customer": "Huda (VIP) O''Neil"}');
select pg_temp.alert('given', 'advance_returned', 'appointment', pg_temp.s('g1'), 'Huda (VIP) O''Neil +1 · cancelled for the salon by Dina', '{"customer": "Huda (VIP) O''Neil +1", "by": "Dina", "amount_minor": 2000}');
select pg_temp.alert('guest', 'online_booking', 'appointment', pg_temp.s('g2'), 'Lulu · Thu', '{"customer": "Lulu"}');
select pg_temp.alert('cash', 'cash_difference', 'cash_closing', null, 'Counted by Dina · huda (vip) o''neil paid later, Bellina too', '{"counted_by": "Dina", "variance_minor": -500, "reason": "huda (vip) o''neil paid later, Bellina too"}');
select pg_temp.alert('support', 'support_reply', 'support', pg_temp.s('th'), 'We found +971501749999 twice', '{"preview": "We found +971501749999 twice, and huda174@test.local"}');
select pg_temp.alert('typed', 'cash_difference', 'cash_closing', null, 'Counted by Dina · call 050-174 9999 or +971 50 174 9999, 500 short', '{"counted_by": "Dina", "reason": "call 050-174 9999 or +971 50 174 9999, 500 short"}');
select pg_temp.alert('team', 'support_waiting', 'support_console', pg_temp.s('th'), 'Owner: cannot find Huda (VIP) O''Neil', '{"from": "Owner", "preview": "cannot find Huda (VIP) O''Neil"}', pg_temp.s('b2'), (select id from members where business_id = pg_temp.s('b2') limit 1));
-- These stay as they are: another customer, a longer name that only contains the pet's, staff, and numbers.
select pg_temp.alert('omar', 'refund_requested', 'sale', pg_temp.s('so'), 'Sale #1742 · Omar, wrong colour', '{"number": 1742, "reason": "Omar, wrong colour, +971 50 174 0002", "by": "Dina"}');
select pg_temp.alert('longer', 'cash_difference', 'cash_closing', null, 'Counted by Bellina · Bellinas shop', '{"counted_by": "Bellina", "reason": "Bellinas shop"}');
select pg_temp.alert('empty', 'cash_difference', 'cash_closing', null, 'Counted by Dina', '{"counted_by": "Dina", "reason": null}');
create temp table before174 as select dedupe_key, data from notifications;
create function pg_temp.names() returns int language sql security definer as $$
  select (select count(*)::int from notifications n where concat(n.title, n.body, n.data) ~* '(huda|o''neil|lulu|174 ?9999)')
       + (select count(*)::int from push_deliveries d where concat(d.title, d.body) ~* '(huda|o''neil|lulu|174 ?9999)') $$;
-- Which ones still have a name, and what they say.
create function pg_temp.left_over() returns text language sql security definer as $$
  select coalesce(string_agg(x, ' / '), 'none') from (
    select 'alert ' || concat_ws(' ', n.dedupe_key, n.type, n.title, n.body, n.data) x from notifications n
    where concat(n.title, n.body, n.data) ~* '(huda|o''neil|lulu|174 ?9999)'
    union all select 'phone ' || concat_ws(' ', d.title, d.body) from push_deliveries d where concat(d.title, d.body) ~* '(huda|o''neil|lulu|174 ?9999)') y $$;
select ok(pg_temp.names() >= 16, 'before: the names are there');
select pg_temp.as_user('a0');
select lives_ok($$ select delete_customer(pg_temp.s('br'), pg_temp.s('cr'), 'Asked for it') $$, 'the owner deletes the customer');
select pg_temp.as_admin();
select is(pg_temp.left_over(), 'none', 'after: no full name, phone or email in a title, a text, a data field or a phone text');
select is((select data ->> 'reason' from notifications where dedupe_key = 'cash'), 'Deleted customer paid later, Bellina too', 'the rest of a typed text stays, a pet''s name too');
select is((select data ->> 'reason' from notifications where dedupe_key = 'typed'), 'call Deleted customer or Deleted customer, 500 short', 'a phone goes however it was typed, other numbers stay');
select is((select data ->> 'reason' from notifications where dedupe_key = 'refund'), '—', 'a reason typed for their refund goes; it stays with the sale');
select is((select count(*)::int from notifications n join before174 b using (dedupe_key) where b.dedupe_key in ('omar', 'longer', 'empty') and n.data = b.data), 3, 'another customer, a longer word and an empty reason stay as they were');
select is((select count(*)::int from notifications n join before174 b using (dedupe_key) where (n.data - '{customer,reason,preview}'::text[]) <> (b.data - '{customer,reason,preview}'::text[])), 0, 'staff names, amounts and numbers stay');
-- Which alerts can hold a name at all: every other kind has no typed text and no customer. A new kind makes this fail.
select is((select string_agg(p.proname, ', ' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname <> 'forget_alerts'
           and pg_get_functiondef(p.oid) ~ '(into (public\.)?notifications|public\.notify)' and pg_get_functiondef(p.oid) ~ '''(reason|note|preview|message|answer|customer)'''),
          'add_leave, admin_close_import, admin_support_reply, answer_booking, cancel_appointment, change_groomer, decide_leave, notify_long_waits, on_appointment_changed, on_approval_used, on_bather_changed, on_booking_created, on_close_submitted, on_plan_answer, on_refund_requested, on_support_waiting_team, request_leave, support_assistant_reply, tell_owner',
          'the makers of alerts that know a customer or a typed text: each kind is covered above, or its text stays out of the alert (leave asked for or added)');

-- ── It must not take out too much ──
delete from notifications where business_id in (pg_temp.s('b'), pg_temp.s('b2'));
create function pg_temp.note(p_key text, p_text text, p_by text default 'Dina', p_business text default 'b') returns void language sql as $$
  select pg_temp.alert(p_key, 'cash_difference', 'cash_closing', null, 'Counted by ' || p_by || ' · ' || p_text, jsonb_build_object('counted_by', p_by, 'reason', p_text),
    pg_temp.s(p_business), (select id from members where business_id = pg_temp.s(p_business) and role = 'owner')) $$;
create function pg_temp.says(p_key text) returns text language sql as $$ select data ->> 'reason' from notifications where dedupe_key = p_key $$;
create function pg_temp.gone(p_key text) returns void language plpgsql as $$
begin
  perform pg_temp.as_user('a0'); perform delete_customer(pg_temp.s('br'), pg_temp.s(p_key), 'Asked for it'); perform pg_temp.as_admin();
end $$;
create temp table was as select n.dedupe_key, n.body, n.data, d.body as phone from notifications n join push_deliveries d on d.notification_id = n.id where false;
create function pg_temp.keep() returns void language sql as $$
  delete from was; insert into was select n.dedupe_key, n.body, n.data, d.body from notifications n join push_deliveries d on d.notification_id = n.id $$;
create function pg_temp.changed() returns text language sql as $$
  select coalesce(string_agg(w.dedupe_key, ', ' order by w.dedupe_key), 'none') from was w join notifications n using (dedupe_key) join push_deliveries d on d.notification_id = n.id
  where (n.body, n.data, d.body) is distinct from (w.body, w.data, w.phone) $$;
-- 1 and 2. No phone, no email, no pets; a name of one word, of two letters; a pet called Max.
select pg_temp.customer('ali', 'Ali', null), pg_temp.customer('al', 'Al', null), pg_temp.customer('maxi', 'Mia', null);
insert into pets (business_id, customer_id, name, kind) values (pg_temp.s('b'), pg_temp.s('maxi'), 'Max', 'dog');
select pg_temp.note('n1', 'Ali counted wrong, Alia and Al too'), pg_temp.note('n2', 'max 500 a day, Maximum 900, Mia'), pg_temp.note('n3', ''), pg_temp.note('n4', 'nothing special', 'Ali');
select pg_temp.keep();
select pg_temp.gone('ali'), pg_temp.gone('al'), pg_temp.gone('maxi');
select is(pg_temp.changed(), 'none', 'no phone, email or pets, and names of one word: no typed text changes');
-- 3. Another Ali: a customer, a guest without a record, a guest with their own record, and staff.
select pg_temp.customer('a1', 'Ali Omar', '+971501748888'), pg_temp.customer('a2', 'Ali Omar Said', '+971501747777'), pg_temp.customer('own', 'Lina Saad', null);
insert into appointments (business_id, branch_id, customer_name, source, status, scheduled_at, business_date, duration_min, employee_id)
select pg_temp.s('b'), pg_temp.s('br'), 'Ali Omar', 'app', 'booked', pg_temp.at(4, '11:00'), pg_temp.today() + 4, 30, pg_temp.s('sami');
select pg_temp.put('walk', (select id::text from appointments where customer_name = 'Ali Omar' and customer_id is null));
update booking_groups set customer_id = pg_temp.s('a1') where id = pg_temp.s('grp');
update appointments set customer_id = pg_temp.s('a1') where id = pg_temp.s('g1');
select pg_temp.guest('g3', 'Lina Saad', 'sami', 'hc', 'Haircut');
update appointments set customer_id = pg_temp.s('own') where id = pg_temp.s('g3');
delete from notifications where business_id = pg_temp.s('b');
select pg_temp.alert('mine', 'online_booking', 'appointment', pg_temp.s('g1'), 'Ali Omar · Thu', '{"customer": "Ali Omar"}'),
       pg_temp.alert('unsaved', 'online_booking', 'appointment', pg_temp.s('g2'), 'Lulu · Thu', '{"customer": "Lulu"}'),
       pg_temp.alert('record', 'online_booking', 'appointment', pg_temp.s('g3'), 'Lina Saad · Thu', '{"customer": "Lina Saad"}'),
       pg_temp.alert('walkin', 'online_booking', 'appointment', pg_temp.s('walk'), 'Ali Omar · Thu', '{"customer": "Ali Omar"}');
select pg_temp.note('longer2', 'Ali Omar Said paid later'), pg_temp.note('money', 'paid 500 050 174 8888 today');
select pg_temp.keep();
select pg_temp.gone('a1');
select is(pg_temp.changed(), 'mine, money, unsaved', 'another customer with a longer name, a walk-in of the same name and a guest with their own record keep their names');
select is(pg_temp.says('money'), 'paid 500 Deleted customer today', 'the amount before a phone stays');
-- The same full name as someone of the staff.
select pg_temp.customer('st', 'Tariq Nabil', '+971501746666');
update employees set full_name = 'Tariq Nabil' where id = pg_temp.s('tariq');
select pg_temp.note('staff1', 'Tariq Nabil counted wrong', 'Tariq Nabil'), pg_temp.note('staff2', 'see 0501746666', 'Tariq Nabil');
select pg_temp.gone('st');
select is(pg_temp.says('staff1'), 'Tariq Nabil counted wrong', 'a name that is also someone''s of the staff stays');
select is((select n.body || ' / ' || (n.data ->> 'counted_by') || ' / ' || d.body from notifications n join push_deliveries d on d.notification_id = n.id where n.dedupe_key = 'staff2'),
          'Counted by Tariq Nabil · see Deleted customer / Tariq Nabil / Counted by Tariq Nabil · see Deleted customer', 'and who counted stays, in the list and in the phone text');
-- A phone or an email shared in the family or with the staff.
select pg_temp.customer('f1', 'Noor Aziz', '+971501745555'), pg_temp.customer('f2', 'Salma', '050 174 5555'), pg_temp.customer('f3', 'Hala Fares', '+971501744444'), pg_temp.customer('f4', 'Rima Zaki', '+971501743333');
update customers set email = 'family174@test.local' where id in (pg_temp.s('f1'), pg_temp.s('f2'));
update customers set email = 'BELL-174-b1@test.local' where id = pg_temp.s('f3');
update employees set phone = '0501744444' where id = pg_temp.s('sami');
update customers set email = 'rima174@test.local' where id = pg_temp.s('f4');
update members set phone = '+971 50 174 3333' where id = pg_temp.s('mm');
select pg_temp.note('fam', 'NOOR  aziz, 0501745555, family174@test.local, Noor Azizi'), pg_temp.note('team2', 'Hala Fares 050 174 4444 bell-174-b1@test.local'),
       pg_temp.note('team3', 'Rima Zaki 0501743333, rima174@test.local, not xrima174@test.local');
select pg_temp.note('there', 'Noor Aziz 0501745555, Hala Fares, Rima Zaki rima174@test.local', 'Dina', 'b2');
select pg_temp.keep();
select pg_temp.gone('f1'), pg_temp.gone('f3'), pg_temp.gone('f4');
select is(pg_temp.says('fam'), 'Deleted customer, 0501745555, family174@test.local, Noor Azizi', 'a phone and an email that another customer also has stay');
select is(pg_temp.says('team2'), 'Deleted customer 050 174 4444 bell-174-b1@test.local', 'and those of the staff');
select is(pg_temp.says('team3'), 'Deleted customer 0501743333, Deleted customer, not xrima174@test.local', 'also a login''s phone; an email that only contains it stays');
-- 4. Only this salon.
select is(pg_temp.changed(), 'fam, team2, team3', 'the alert of another salon stays as it was, with the same name, phone and email in it');
select pg_temp.gone('f2');
select is(pg_temp.says('fam'), 'Deleted customer, Deleted customer, Deleted customer, Noor Azizi', 'when the last of the family is deleted, the phone and the email go');
-- A short reason must not cut into the rest of the line.
select pg_temp.alert('short', 'refund_requested', 'sale', pg_temp.s('so'), 'Sale #1742 · 2', '{"number": 1742, "reason": "2", "by": "Dina"}');
select pg_temp.gone('co');
select is((select body || ' ' || (data ->> 'reason') from notifications where dedupe_key = 'short'), 'Sale #1742 · — —', 'a typed reason goes only where it stands, not out of the sale number');

-- ── Deleted for good after 60 days ──
delete from notifications where business_id in (pg_temp.s('b'), pg_temp.s('b2'));
select pg_temp.book('o1', 5, 'sami'), pg_temp.book('o2', 6, 'sami');
-- Not closed for 70 days: one waiting (its long wait was told then), one still booked; and a request that ended then.
select pg_temp.book('o3', 7, 'sami'), pg_temp.book('o4', 7, 'tariq');
insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('mc'), 'long_wait', 'x', 'x', '{"customer": "Rania", "minutes": 12}', 'appointment', pg_temp.s('o1'), 'wait:' || pg_temp.s('o1');
insert into notifications (business_id, branch_id, member_id, type, title, body, dedupe_key) select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('mo'), t, 'x', 'x', 'k' || t from unnest(array['low_stock', 'waitlist_free']) t;
set local session_replication_role = replica;
update appointments set status = 'waiting', scheduled_at = now() - interval '70 days', business_date = pg_temp.today() - 70, checked_in_at = now() - interval '70 days', wait_notified_at = now() - interval '70 days' where id = pg_temp.s('o1');
update appointments set scheduled_at = now() - interval '70 days', business_date = pg_temp.today() - 70 where id = pg_temp.s('o2');
update appointments set status = 'cancelled', approval = 'timed_out', approval_until = now() - interval '70 days', scheduled_at = now() - interval '69 days', business_date = pg_temp.today() - 69 where id = pg_temp.s('o4');
set local session_replication_role = origin;
update notifications set pushed_at = now(), created_at = now() - interval '61 days', expires_at = now() - interval '61 days' where business_id = pg_temp.s('b');
update notifications set created_at = now() - interval '59 days' where entity_id = pg_temp.s('o3') and member_id = pg_temp.s('mm');
insert into push_deliveries (notification_id, token, status, title, body) select id, 'x174', 'ok', title, body from notifications where business_id = pg_temp.s('b');
select is((select count(*)::int from push_deliveries where token = 'x174'), (select count(*)::int from notifications where business_id = pg_temp.s('b')), 'before: every alert has a text that went to a phone');
select is((select string_agg(conrelid::regclass || ' ' || confdeltype::text, ', ') from pg_constraint where contype = 'f' and confrelid = 'public.notifications'::regclass), 'push_deliveries c',
          'only the phone texts point to an alert, and they go with it: nothing can hold the deletion back');
create function pg_temp.job(p_name text) returns void language plpgsql as $$ begin execute (select command from cron.job where jobname = p_name); end $$;
select is((select schedule from cron.job where jobname = 'booking-alerts-60-days' and active), '45 3 * * *', 'every night');
select lives_ok($$ select pg_temp.job('booking-alerts-60-days') $$, 'the nightly deletion runs');
select is((select string_agg(type || ' ' || (entity_id is not distinct from pg_temp.s('o3')), ', ' order by type) from notifications where business_id = pg_temp.s('b')), 'low_stock false, online_booking true',
          'left: the booking alert of 59 days, and the old stock alert, which is about no booking');
select is((select count(*)::int from push_deliveries where token = 'x174'), 2, 'the texts of the others are gone with them');
-- Every regular job of the live system, one after the other, twice: no booking alert comes back.
do $$ declare j record; begin
  for i in 1 .. 2 loop
    for j in select command from cron.job order by jobid loop execute j.command; end loop;
  end loop;
end $$;
select is((select count(*)::int from notifications where business_id = pg_temp.s('b') and is_booking_alert(type)), 1, 'no job makes an old alert again');
select is((select status || ' ' || (wait_notified_at is not null) from appointments where id = pg_temp.s('o1')), 'waiting true', 'the visit not closed for 70 days is as it was, and still marked as told');
select ok((select count(*) >= 20 from cron.job), 'and these were all the jobs there are');
select * from finish();
rollback;
