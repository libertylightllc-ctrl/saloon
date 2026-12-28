-- Pets Due, the report card and the pet report (Release 6B-1; migrations 20261230000219 and 220). The salon's own day.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001480' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'pairs148-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001480' || p)::uuid,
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
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, v, false) $$;
create function pg_temp.day(p_days int default 2) returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date + p_days $$;
create function pg_temp.at(p_hour text, p_days int default 2) returns timestamptz language sql as $$
  select (pg_temp.day(p_days)::text || ' ' || p_hour)::timestamp at time zone 'Asia/Dubai' $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 148","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Due","owner_name":"Owner","mode":"pets"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}', booking_slug = 'due-148',
  settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours)
select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d on conflict do nothing;
create function pg_temp.member(p_user text, p_role text, p_name text, p_title text default null, p_rate int default 0) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001480' || p_user)::uuid, p_role::member_role, p_name,
          lower(p_name) || 'p148') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_title is not null then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, p_title, p_rate) returning id into e;
    perform set_config('t.' || lower(p_name), e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sami', 'staff', 2000), pg_temp.member('b4', 'staff', 'Bina', 'bather', 1000),
       pg_temp.member('b6', 'staff', 'Tariq', 'staff', 1500), pg_temp.member('b5', 'accountant', 'Amal');
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('bina'), pg_temp.s('tariq'));
create function pg_temp.service(p_key text, p_name text, p_price bigint, p_min int, p_time int default null, p_share int default null)
returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets, bath_time_bps, bath_price_bps)
  values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1),
          p_name, p_price, p_min, 'other_service', true, p_time, p_share) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (pg_temp.s('b'), p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
create function pg_temp.pet(p_key text, p_customer text, p jsonb) returns void language sql as $$
  select pg_temp.put(p_key, save_pet(p || jsonb_build_object('customer_id', pg_temp.s(p_customer)))::text) $$;
-- "pet:service:groomer:bather", more services with +
create function pg_temp.pets_in(variadic p text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('pet_id', pg_temp.s(split_part(x, ':', 1)),
    'service_ids', (select jsonb_agg(pg_temp.s(y)) from unnest(string_to_array(split_part(x, ':', 2), '+')) y),
    'employee_id', pg_temp.s(nullif(split_part(x, ':', 3), '')), 'bather_id', pg_temp.s(nullif(split_part(x, ':', 4), ''))) order by o)
  from unnest(p) with ordinality u(x, o) $$;
create function pg_temp.book(p_key text, p_customer text, p_pet text, p_at timestamptz, p_more jsonb default '{}') returns void language sql as $$
  select pg_temp.put(p_key, create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', case when p_at is null then 'walk_in' else 'booking' end,
    'customer_id', pg_temp.s(p_customer), 'scheduled_at', p_at) || (pg_temp.pets_in(p_pet) -> 0) || p_more)::text) $$;
create function pg_temp.group_of(p_key text, p jsonb) returns void language plpgsql as $$
declare r jsonb := save_group_booking(p || jsonb_build_object('branch_id', pg_temp.s('br')));
begin
  perform set_config('t.' || p_key, coalesce(r ->> 'group_id', ''), false);
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
-- "bather>groomer 10:00 90/35" of a booking
create function pg_temp.who(p_key text) returns text language sql security definer as $$
  select coalesce((select full_name from employees where id = a.bather_id) || '>', '') || coalesce((select full_name from employees where id = a.employee_id), '-')
         || ' ' || to_char(a.scheduled_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || a.duration_min || coalesce('/' || a.bath_min, '')
  from appointments a where a.id = pg_temp.s(p_key) $$;
create function pg_temp.cash(p bigint) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p)) $$;
select pg_temp.service('groom', 'Whole Groom', 20000, 90, 4000, 4000), pg_temp.service('nail', 'Nails', 3000, 15);
select pg_temp.customer('cr', 'Rania Haddad', '+97150148001'), pg_temp.customer('co', 'Omar', '+97150148002');
select pg_temp.as_user('b2');
select pg_temp.pet('max', 'cr', '{"name":"Max","kind":"dog","size":"large","warnings":["bites"],"notes":"Hates the dryer"}'),
       pg_temp.pet('bella', 'cr', '{"name":"Bella","kind":"dog","size":"small"}'), pg_temp.pet('rex', 'co', '{"name":"Rex","kind":"dog","size":"small"}');

select pg_temp.as_admin();
create function pg_temp.visit(p_pet text, p_customer text, p_days int, p_status text default 'completed') returns void language sql security definer as $$
  insert into appointments (business_id, branch_id, customer_id, customer_name, employee_id, pet_id, pet_size, status, source, scheduled_at, duration_min, business_date)
  select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s(p_customer), 'Someone', pg_temp.s('sami'), pg_temp.s(p_pet), (select size from pets where id = pg_temp.s(p_pet)),
         p_status::appointment_status, 'phone', pg_temp.at('10:00', p_days), 60, pg_temp.day(p_days) $$;
create function pg_temp.due() returns text language sql as $$
  select coalesce(string_agg((x ->> 'customer_name') || ': ' || (select string_agg((p ->> 'name') || ' ' || (branch_today(pg_temp.s('br')) - (p ->> 'due_on')::date), ', ' order by o)
                                                                 from jsonb_array_elements(x -> 'pets') with ordinality u (p, o)), ' | ' order by n), '-')
  from jsonb_array_elements(pets_due(pg_temp.s('br'))) with ordinality t (x, n) $$;

select pg_temp.as_user('b2');
-- ── Pets Due ────────────────────────────────────────────────────────────────────────────────────────────────────────
select is(pg_temp.due(), '-', 'never been here: not due');
select pg_temp.visit('max', 'cr', -41);
select is(pg_temp.due(), '-', 'due tomorrow: not yet (the salon''s own 42 days)');
select pg_temp.as_admin();
update appointments set business_date = pg_temp.day(-42) where pet_id = pg_temp.s('max');
select pg_temp.as_user('b2');
select is(pg_temp.due(), 'Rania Haddad: Max 0', 'due today');
-- Left open on an earlier day (28 Dec 2026): no longer hides the pet; one that is here today does.
select pg_temp.visit('max', 'cr', -3, 'waiting'), pg_temp.visit('max', 'cr', -2, 'in_progress');
select is(pg_temp.due(), 'Rania Haddad: Max 0', 'an old visit nobody closed: still due');
select pg_temp.visit('max', 'cr', 0, 'waiting');
select is(pg_temp.due(), '-', 'here today: not on the list');
select pg_temp.as_admin();
delete from appointments where pet_id = pg_temp.s('max') and status in ('waiting', 'in_progress');
select pg_temp.as_user('b2');
select pg_temp.visit('bella', 'cr', -43), pg_temp.visit('rex', 'co', -50);
select is(pg_temp.due(), 'Omar: Rex 8 | Rania Haddad: Bella 1, Max 0', 'due yesterday too; one line per pet parent');
select ok((pets_due(pg_temp.s('br')) -> 0 ->> 'phone') is not null or (pets_due(pg_temp.s('br')) -> 0 ->> 'phone_hidden')::boolean, 'the phone, or that it is hidden');
select save_pet(jsonb_build_object('id', pg_temp.s('bella'), 'name', 'Bella', 'kind', 'dog', 'size', 'small', 'rebook_days', 60));
select save_pet(jsonb_build_object('id', pg_temp.s('rex'), 'name', 'Rex', 'kind', 'dog', 'size', 'small', 'rebook_days', 0));
select is(pg_temp.due(), 'Rania Haddad: Max 0', 'a pet''s own time, and "never"');
select save_pet(jsonb_build_object('id', pg_temp.s('bella'), 'name', 'Bella', 'kind', 'dog', 'size', 'small'));
select is((select rebook_days from pets where id = pg_temp.s('bella')), 60, 'a screen that does not know it leaves it');
select save_pet(jsonb_build_object('id', pg_temp.s('bella'), 'name', 'Bella', 'kind', 'dog', 'size', 'small', 'rebook_days', null));
select save_pet(jsonb_build_object('id', pg_temp.s('rex'), 'name', 'Rex', 'kind', 'dog', 'size', 'small', 'rebook_days', 30));
-- After the next Monday, whatever today is: the Monday check below still finds it booked.
select pg_temp.visit('rex', 'co', 8, 'booked');
select is(pg_temp.due(), 'Rania Haddad: Bella 1, Max 0', 'already booked: not on the list');
select is(mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr')), 2, 'Reminded: both pets');
select is(pg_temp.due(), '-', 'and off the list');
select is((select count(*)::int from pet_reminders where reminded_by is not null and reminded_on = pg_temp.day(0)), 2, 'who and when');
select is(mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr'), true), 2, 'a tap by mistake is taken back');
select mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr'));
select pg_temp.as_admin();
update pet_reminders set reminded_on = reminded_on - 13;
select pg_temp.as_user('b2');
select is(pg_temp.due(), '-', 'hidden on the 14th day');
select pg_temp.as_admin();
update pet_reminders set reminded_on = reminded_on - 1;
select pg_temp.as_user('b2');
select is(pg_temp.due(), 'Rania Haddad: Bella 1, Max 0', 'back after two weeks');
select set_no_reminders(pg_temp.s('cr'), true);
select is(pg_temp.due(), '-', 'they said no');
select is(client_card(pg_temp.s('br'), pg_temp.s('cr')) #>> '{customer,no_reminders}', 'true', 'on their card');
select set_no_reminders(pg_temp.s('cr'), false);
select pet_gone(pg_temp.s('bella'), true);
select is(pg_temp.due(), 'Rania Haddad: Max 0', 'a pet no longer with us is never listed');
select pet_gone(pg_temp.s('bella'), false);
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'rebook_days', 43));
select is(pg_temp.due(), 'Rania Haddad: Bella 0', 'the salon''s own number of days');
select throws_ok(format($$ select save_pet_settings('{"business_id":"%s","rebook_days":0}') $$, pg_temp.s('b')), '22023', 'invalid_setting', 'at least one day');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'rebook_days', 42));
select pg_temp.as_user('b3');
select throws_ok(format($$ select pets_due('%s') $$, pg_temp.s('br')), '42501', null, 'not a groomer''s list');
select throws_ok(format($$ select mark_pets_reminded('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('cr')), '42501', null, 'nor their button');
select is((select count(*)::int from pet_reminders), 0, 'nor readable');
select pg_temp.as_user('c0');
select throws_ok(format($$ select set_no_reminders('%s', true) $$, pg_temp.s('cr')), '42501', null, 'not another salon''s');
select pg_temp.as_admin();
create function pg_temp.monday(p_hour text) returns timestamptz language sql as $$
  select ((date_trunc('week', pg_temp.day(0)::timestamp)::date + 7)::text || ' ' || p_hour)::timestamp at time zone 'Asia/Dubai' $$;
select is(notify_pets_due(pg_temp.monday('08:30')), 0, 'not before 9 on Monday');
select is(notify_pets_due(pg_temp.monday('09:14') + interval '1 day'), 0, 'not on Tuesday');
select is(notify_pets_due(pg_temp.monday('09:14')), 1, 'Monday at 9: the manager');
select is(notify_pets_due(pg_temp.monday('09:14')), 0, 'once a week');
-- A second branch: a pet belongs to the branch of its last finished visit.
insert into branches (business_id, name, mode, settings, opening_hours, created_at)
select business_id, 'Marina', mode, settings, opening_hours, now() + interval '1 minute' from branches where id = pg_temp.s('br');
select pg_temp.put('mar', (select id::text from branches where business_id = pg_temp.s('b') and name = 'Marina'));
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000001480b7', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pairs148-b7@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');
insert into members (business_id, user_id, role, display_name, username) values (pg_temp.s('b'), '00000000-0000-0000-0000-0000001480b7', 'manager', 'Noor', 'noorp148');
insert into member_branches (member_id, branch_id) select id, pg_temp.s('mar') from members where username = 'noorp148';
update appointments set branch_id = pg_temp.s('mar') where pet_id = pg_temp.s('max') and status = 'completed';
create function pg_temp.names(p_branch text, p_all boolean default false) returns text language sql as $$
  select coalesce(string_agg((y ->> 'name') || '@' || (y ->> 'branch_name'), ' ' order by y ->> 'name'), '-')
  from jsonb_array_elements(pets_due(pg_temp.s(p_branch), p_all)) x, jsonb_array_elements(x -> 'pets') y $$;
select pg_temp.put('home', (select name from branches where id = pg_temp.s('br')));
select pg_temp.as_user('b1');
select is(pg_temp.names('br'), 'Bella@' || current_setting('t.home'), 'a manager sees their own branch''s pets: one parent, only one of the two pets');
select throws_ok($$ select pg_temp.names('mar') $$, '42501', null, 'not another branch by asking for it');
select throws_ok($$ select pg_temp.names('br', true) $$, '42501', 'not_allowed', 'nor all of them');
select throws_ok(format($$ select mark_pets_reminded('%s', '%s') $$, pg_temp.s('mar'), pg_temp.s('cr')), '42501', null, 'nor tap Reminded there');
select throws_ok(format($$ select mark_pets_reminded('%s', '%s', false, true) $$, pg_temp.s('br'), pg_temp.s('cr')), '42501', 'not_allowed', 'or everywhere');
select pg_temp.as_user('b2');
select is(pg_temp.names('br'), 'Bella@' || current_setting('t.home'), 'the front desk: the same');
select pg_temp.as_user('b7');
select is(pg_temp.names('mar'), 'Max@Marina', 'the other manager: the other pet');
select is(mark_pets_reminded(pg_temp.s('mar'), pg_temp.s('cr')), 1, 'Reminded: only their branch''s pet');
select is(pg_temp.names('mar'), '-', 'and off their list');
select pg_temp.as_user('b1');
select is(pg_temp.names('br'), 'Bella@' || current_setting('t.home'), 'the other branch still has its own');
select is((select count(*)::int from pet_reminders where branch_id = pg_temp.s('mar')), 0, 'and does not read who was reminded elsewhere');
select is(mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr'), true), 0, 'nor takes it back');
select pg_temp.as_user('a0');
select is(mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr'), true, true), 1, 'the owner can, for all branches');
select is(pg_temp.names('br', true), 'Bella@' || current_setting('t.home') || ' Max@Marina', 'the owner sees every branch, with each pet''s branch');
select is(pg_temp.names('mar'), 'Max@Marina', 'or one');
select is(report_pets(pg_temp.s('br'), to_char(pg_temp.day(0), 'YYYY-MM')) ->> 'pets_due', '1', 'the pet report counts the branch''s own');
select pg_temp.as_admin();
delete from notifications where type = 'pets_due';
select is(notify_pets_due(pg_temp.monday('09:14')), 2, 'Monday: each branch''s manager');
select is((select string_agg(m.display_name || ' ' || (n.data ->> 'count'), ', ' order by m.display_name) from notifications n join members m on m.id = n.member_id where n.type = 'pets_due'),
  'Mona 1, Noor 1', 'about their own pets');
select is(notify_pets_due(pg_temp.monday('09:14')), 0, 'once a week each');
-- A later visit moves the pet to that branch.
insert into appointments (business_id, branch_id, customer_id, customer_name, employee_id, pet_id, status, source, scheduled_at, duration_min, business_date)
select business_id, pg_temp.s('br'), customer_id, customer_name, employee_id, pet_id, 'completed', 'phone', scheduled_at + interval '1 minute', 60, business_date from appointments
where pet_id = pg_temp.s('max') and status = 'completed' and branch_id = pg_temp.s('mar');
select pg_temp.as_user('b7');
select is(pg_temp.names('mar'), '-', 'the last finished visit decides');
select pg_temp.as_admin();
delete from appointments where pet_id = pg_temp.s('max') and status = 'completed' and branch_id = pg_temp.s('mar');
select ok(not exists (select 1 from notifications where type = 'pets_due' and (title || body || data::text) ~ 'Max|Bella|Rania'), 'no names in it');

-- ── Report card ─────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.book('w', 'cr', 'max:groom:sami:bina', null);
select is((report_card(pg_temp.s('w')) ->> 'suggested_next_on')::date, pg_temp.day(42), 'Saloqo suggests the salon''s time');
select pg_temp.as_user('b4');
select lives_ok(format($$ select save_report_card('{"id":"%s","note":"A very good bath","next_on":"%s"}') $$, pg_temp.s('w'), pg_temp.day(42)), 'the bather of the visit may write it');
select pg_temp.as_user('b6');
select throws_ok(format($$ select save_report_card('{"id":"%s","note":"x"}') $$, pg_temp.s('w')), '42501', null, 'another groomer may not');
select is((select count(*)::int from report_cards), 0, 'nor read it');
select pg_temp.as_user('b2');
select throws_ok(format($$ select save_report_card('{"id":"%s","next_on":"%s"}') $$, pg_temp.s('w'), pg_temp.day(0)), '22023', 'invalid_date', 'a next date is after today');
select throws_ok(format($$ select save_report_card('{"id":"%s","note":"%s"}') $$, pg_temp.s('w'), repeat('x', 501)), '22023', 'too_long', '500 letters');
select throws_ok($$ select token from report_cards $$, '42501', null, 'the private link is not readable as a list');
select pg_temp.put('tok', booking_message(pg_temp.s('w')) #>> '{report_cards,0,token}');
select is(length(current_setting('t.tok')), 24, 'the ready message has the link');
select pg_temp.as_anon();
select is((select array_agg(k order by k) from jsonb_object_keys(public_report_card(current_setting('t.tok'))) k), array['language', 'next_on', 'note', 'pet_name', 'salon', 'visited_on'], 'only this');
select is(public_report_card(current_setting('t.tok')) ->> 'pet_name', 'Max', 'the pet''s name');
select ok(public_report_card(current_setting('t.tok'))::text !~ 'Haddad|Rania|9715|bites|dryer|20000|Sami|Bina', 'no surname, phone, warning, groomer''s note, price or staff');
select is(public_report_card(current_setting('t.tok')) #>> '{salon,slug}', 'due-148', 'Book Again');
select is(public_report_card('AAAAAAAAAAAAAAAAAAAAAAAA'), null, 'a guessed link shows nothing');
select pg_temp.as_admin();
select is((select count(*)::int from appointments where pet_id = pg_temp.s('max') and status = 'booked'), 0, 'the next date booked nothing');
update report_cards set link_ends_at = now() - interval '1 second';
select pg_temp.as_anon();
select is(public_report_card(current_setting('t.tok')), null, 'closed after 30 days');
select pg_temp.as_user('b2');
select is((save_report_card(jsonb_build_object('id', pg_temp.s('w'), 'note', 'Again', 'next_on', pg_temp.day(30))) ->> 'link_ends_at')::timestamptz, now() + interval '30 days', 'saving opens it for 30 days again');

-- ── The pet report ──────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
select pg_temp.put('month', to_char(pg_temp.day(-42), 'YYYY-MM'));
update appointments set business_date = (current_setting('t.month') || '-10')::date where status = 'completed' and pet_id in (pg_temp.s('max'), pg_temp.s('bella'));
update appointments set business_date = (current_setting('t.month') || '-10')::date - 40 where status = 'completed' and pet_id = pg_temp.s('rex');
select pg_temp.as_user('a0');
select is(report_pets(pg_temp.s('br'), current_setting('t.month')) - array['pets_due', 'vaccinations_ending', 'after_reminder'],
  jsonb_build_object('month', current_setting('t.month'), 'visits', 2, 'pets', 2, 'came_back', 0, 'by_kind', '[{"kind":"dog","visits":2}]'::jsonb,
    'by_size', '[{"size":"small","visits":1},{"size":"large","visits":1}]'::jsonb), 'visits by kind and size');
select pg_temp.as_admin();
select pg_temp.visit('rex', 'co', 0);
update appointments set business_date = (current_setting('t.month') || '-12')::date where pet_id = pg_temp.s('rex') and status = 'completed' and business_date = pg_temp.day(0);
select pg_temp.as_user('a0');
select is(report_pets(pg_temp.s('br'), current_setting('t.month')) ->> 'came_back', '1', 'Rex had been here before');
select throws_ok(format($$ select report_pets('%s', '2026-13') $$, pg_temp.s('br')), '22023', 'invalid_period', 'a real month');
select pg_temp.as_user('b3');
select throws_ok(format($$ select report_pets('%s', '2026-12') $$, pg_temp.s('br')), '42501', null, 'not a groomer''s');
select pg_temp.as_admin();
select set_config('salon.plan_check', 'on', false);
update platform_settings set billing_enabled = true, new_plans_on = true;
update subscriptions set plan = 'starter', access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60 where business_id = pg_temp.s('b');
select pg_temp.as_user('a0');
select throws_ok(format($$ select report_pets('%s', '2026-12') $$, pg_temp.s('br')), 'PT402', 'plan_feature: pet_report', 'Starter has no pet report');
select lives_ok(format($$ select pets_due('%s') $$, pg_temp.s('br')), 'but it has Pets Due');
select lives_ok(format($$ select save_report_card('{"id":"%s","note":"Starter"}') $$, pg_temp.s('w')), 'and the report card');
select pg_temp.as_admin();
update subscriptions set plan = 'advanced' where business_id = pg_temp.s('b');
select pg_temp.as_user('a0');
select lives_ok(format($$ select report_pets('%s', '2026-12') $$, pg_temp.s('br')), 'Advanced has');
select pg_temp.as_admin();
select set_config('salon.plan_check', 'off', false);

-- ── Keeping, copying, erasing ───────────────────────────────────────────────────────────────────────────────────────
select is((select count(*)::int from export_files() where file in ('sale_line_shares', 'pet_reminders', 'report_cards')), 3, 'all three new lists are in the backup');
select ok(not has_column_privilege('authenticated', 'public.report_cards', 'token', 'SELECT'), 'without the private link');
select pg_temp.as_user('b2');
select set_no_reminders(pg_temp.s('co'), true);
select pg_temp.as_user('b1');
select merge_customers(pg_temp.s('br'), pg_temp.s('cr'), pg_temp.s('co'));
select pg_temp.as_admin();
select is((select no_reminders from customers where id = pg_temp.s('cr')), true, 'merging never loses a "no"');
select pg_temp.as_user('b2');
select mark_pets_reminded(pg_temp.s('br'), pg_temp.s('cr'));
select pg_temp.as_user('a0');
select delete_customer(pg_temp.s('br'), pg_temp.s('cr'), 'Asked to be forgotten');
select pg_temp.as_anon();
select is(public_report_card(current_setting('t.tok')), null, 'erasing closes the link at once');
select pg_temp.as_admin();
select is((select count(*)::int from report_cards) + (select count(*)::int from pet_reminders), 0, 'and clears the cards and reminders');
select pg_temp.customer('new', 'Hana', '+971501488009');
select pg_temp.as_user('b2');
select pg_temp.pet('kit', 'new', '{"name":"Kit","kind":"cat"}');
select pg_temp.book('w3', 'new', 'kit:groom:sami', null);
select save_report_card(jsonb_build_object('id', pg_temp.s('w3'), 'note', 'Calm'));
select pg_temp.as_admin();
insert into pet_reminders (business_id, branch_id, pet_id, reminded_on) values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('kit'), pg_temp.day(0));
update businesses set closed_at = now() where id = pg_temp.s('b');
insert into salon_deletions (business_id, code, delete_after) select id, code, now() - interval '1 minute' from businesses where id = pg_temp.s('b');
select is(purge_salon((select id from salon_deletions where business_id = pg_temp.s('b'))) ->> 'deleted', 'true', 'the whole salon can be deleted');
select is((select count(*)::int from pet_reminders where business_id = pg_temp.s('b')) + (select count(*)::int from report_cards where business_id = pg_temp.s('b')), 0, 'with cards and reminders');
select * from finish();
rollback;
