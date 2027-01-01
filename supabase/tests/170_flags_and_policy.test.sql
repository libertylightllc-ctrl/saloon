-- Release 7 C-1: Customer Flags and the Cancellation Policy (migration 20261231000240).
-- 1. Who may set, see and take off a flag. 2. Blocked: one visit, a group, the waitlist; one answer for blocked and too many.
-- 3. The policy: words, versions, the tick, the private link. 4. The team's bookings. 5. Merging, deleting, exporting. 6. As before.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001700' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'r7c1-170-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001700' || p)::uuid,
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
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 170","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Flag Salon","owner_name":"Owner","mode":"gents","vat_mode":"on","trn":"100000000000003"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = 'flags-170', settings = settings || '{"online_booking":true,"staff_can_sell":true}'
where id = pg_temp.s('br');
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.at(p_days int, p_time text) returns timestamptz language sql as $$
  select (pg_temp.today() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001700' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '170') returning id into v;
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
select pg_temp.service('cut', 'Cut', 5000, 30);
select pg_temp.customer('co', 'Omar', '+971501700001'), pg_temp.customer('cs', 'Sara', '+971501700002'), pg_temp.customer('ct', 'Omar Two', '+971501700003');
update employees set role_title = 'staff' where id in (pg_temp.s('sami'), pg_temp.s('tariq'));
create function pg_temp.flag(p_user text, p_customer text, p_kind text, p_reason text) returns void language plpgsql as $$ begin
  perform pg_temp.as_user(p_user); perform set_customer_flag(pg_temp.s('br'), pg_temp.s(p_customer), p_kind, p_reason); end $$;
create function pg_temp.unflag(p_user text, p_customer text, p_kind text) returns void language plpgsql as $$ begin
  perform pg_temp.as_user(p_user); perform drop_customer_flag(pg_temp.s('br'), pg_temp.s(p_customer), p_kind); end $$;
-- "deposit:reason, blocked:reason" as this login is told.
create function pg_temp.flags(p_user text, p_customer text) returns text language plpgsql as $$ begin
  perform pg_temp.as_user(p_user);
  return (select coalesce(string_agg((x ->> 'kind') || ':' || coalesce(x ->> 'reason', '-'), ', ' order by x ->> 'kind'), '')
          from jsonb_array_elements(customer_flags_of(pg_temp.s('br'), array[pg_temp.s(p_customer)])) x); end $$;
create function pg_temp.online(p_phone text, p_day int, p_time text, p_more jsonb default '{}') returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return public_book(jsonb_build_object('page', 240, 'slug', 'flags-170', 'service_ids', jsonb_build_array(pg_temp.s('cut')), 'starts_at', pg_temp.at(p_day, p_time),
    'name', 'Guest', 'phone', p_phone, 'language', 'en') - case when p_more ? 'old' then 'page' else '' end || p_more) ->> 'token'; end $$;
create function pg_temp.online_two(p_phone text, p_day int, p_time text, p_more jsonb default '{}') returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return public_book_guests(jsonb_build_object('page', 240, 'slug', 'flags-170', 'how', 'after', 'starts_at', pg_temp.at(p_day, p_time), 'name', 'Guest', 'phone', p_phone,
    'guests', jsonb_build_array(jsonb_build_object('name', 'A', 'service_ids', jsonb_build_array(pg_temp.s('cut'))),
                                jsonb_build_object('name', 'B', 'service_ids', jsonb_build_array(pg_temp.s('cut'))))) - case when p_more ? 'old' then 'page' else '' end || p_more) ->> 'token'; end $$;
create function pg_temp.wait(p_phone text, p_day int, p_old boolean default false) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return public_waitlist_join(jsonb_build_object('page', 240, 'slug', 'flags-170', 'service_ids', jsonb_build_array(pg_temp.s('cut')), 'day', pg_temp.today() + p_day,
    'name', 'Guest', 'phone', p_phone) - case when p_old then 'page' else '' end) ->> 'token'; end $$;
create function pg_temp.rules(p jsonb) returns void language plpgsql as $$ begin
  perform pg_temp.as_user('a0'); perform save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":60,"groups_on":true,"waitlist_on":true}'::jsonb || p); end $$;
create function pg_temp.policy(p_language text default 'en') returns text language sql as $$
  select x ->> 'id' from jsonb_array_elements(public_booking_page('flags-170') #> '{salon,policy}') x where x ->> 'language' = p_language $$;
create function pg_temp.agreed(p_token text) returns text language plpgsql as $$ begin
  perform pg_temp.as_anon();
  return (select (public_booking(p_token) #>> '{policy,words}') || ' ' || (public_booking(p_token) #>> '{policy,ticked_at}' is not null)); end $$;

-- 0. Before anything is set -------------------------------------------------------------------------------------------------
select pg_temp.rules('{}');
select pg_temp.put('first', pg_temp.online('+971501700001', 3, '10:00'));
select ok(not (public_booking_page('flags-170') -> 'salon' ? 'policy'), 'no policy: the page is told nothing new');
select ok(not (public_booking(pg_temp.g('first')) ? 'policy'), 'nor the private link');
select pg_temp.as_admin();
select is((select policy_id is null and policy_at is null from appointments where booking_token = pg_temp.g('first')), true, 'and the booking keeps nothing');

-- 1. Who may ------------------------------------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.flag('b2', 'co', 'blocked', 'missed_visits') $$, '42501', 'not_allowed', 'the front desk sets no flag');
select throws_ok($$ select pg_temp.flag('b3', 'co', 'blocked', 'missed_visits') $$, '42501', 'not_allowed', 'nor a stylist');
select throws_ok($$ select pg_temp.flag('b5', 'co', 'blocked', 'missed_visits') $$, '42501', 'not_allowed', 'nor the accountant');
select throws_ok($$ select pg_temp.flag('c0', 'co', 'blocked', 'missed_visits') $$, '42501', 'not_allowed', 'nor another salon');
select throws_ok($$ select pg_temp.flag('b1', 'co', 'blocked', '  ') $$, '22023', 'reason_required', 'a reason is needed');
select throws_ok($$ select pg_temp.flag('b1', 'co', 'blocked', 'Was rude') $$, '22023', 'reason_from_list', 'one from the list, no own words');
select throws_ok($$ select pg_temp.flag('b1', 'co', 'banned', 'missed_visits') $$, '22023', 'invalid_input', 'only the two kinds');
select lives_ok($$ select pg_temp.flag('b1', 'co', 'deposit', 'late_cancellation') $$, 'a manager sets one');
select lives_ok($$ select pg_temp.flag('a0', 'co', 'blocked', 'missed_visits') $$, 'the owner another');
select is(pg_temp.flags('a0', 'co'), 'blocked:missed_visits, deposit:late_cancellation', 'the owner reads both reasons');
select is(pg_temp.flags('b1', 'co'), 'blocked:missed_visits, deposit:late_cancellation', 'a manager too');
select is(pg_temp.flags('b2', 'co'), 'blocked:-, deposit:-', 'the front desk sees the flags, not the reasons');
select throws_ok($$ select pg_temp.flags('b3', 'co') $$, '42501', 'not_allowed', 'a stylist nothing');
select throws_ok($$ select pg_temp.flags('c0', 'co') $$, '42501', 'not_allowed', 'another salon nothing');
select pg_temp.as_user('c0');
select is((select jsonb_array_length(customer_flags_of(pg_temp.s('br2'), array[pg_temp.s('co')]))), 0, 'also not through its own branch');
select is((select count(*)::int from customer_flags), 0, 'nor from the table');
select throws_ok($$ select set_customer_flag(pg_temp.s('br2'), pg_temp.s('co'), 'blocked', 'other') $$, 'P0002', 'not_found', 'and cannot flag this salon''s customer');
select pg_temp.as_user('b2');
select is((select count(*)::int from customer_flags), 0, 'the table shows the front desk nothing');
select is((select count(*)::int from audit_log where entity_type = 'customer_flag'), 0, 'nor the history');
select pg_temp.as_user('b5');
select is((select count(*)::int from audit_log where entity_type = 'customer_flag'), 0, 'the accountant''s history leaves flags out');
select ok((select count(*)::int from audit_log) > 0, 'and shows the rest as before');
select pg_temp.as_user('b1');
select is((select count(*)::int from audit_log where entity_type = 'customer_flag'), 2, 'a manager''s history has them');
select throws_ok($$ insert into customer_flags (business_id, customer_id, kind, reason) values (pg_temp.s('b'), pg_temp.s('cs'), 'blocked', 'By hand') $$, '42501', null, 'nobody writes the table directly');
select throws_ok($$ delete from customer_flags $$, '42501', null, 'or empties it');
select pg_temp.as_anon();
select throws_ok($$ select count(*) from customer_flags $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select phone_flag(pg_temp.s('b'), '+971501700001', 'blocked') $$, '42501', null, 'and cannot ask about a number');
select throws_ok($$ select set_customer_flag(pg_temp.s('br'), pg_temp.s('co'), 'blocked', 'other') $$, '42501', null, 'or set one');

-- The live signal: it says that a list changed, and nothing about whom, which flag or why.
select pg_temp.as_admin();
select pg_temp.put('sent', (select count(*)::text from realtime.messages where payload ->> 'table' = 'customer_flags'));
select pg_temp.flag('b1', 'ct', 'blocked', 'missed_visits'), pg_temp.flag('b1', 'ct', 'blocked', 'late_cancellation'), pg_temp.unflag('b1', 'ct', 'blocked');
select pg_temp.as_admin();
select is((select count(*)::int from realtime.messages where payload ->> 'table' = 'customer_flags') - pg_temp.g('sent')::int, 3, 'setting, changing and removing a flag each send one signal');
select is((select array_agg(distinct k order by k) from realtime.messages m, jsonb_object_keys(m.payload - 'id') k where m.payload ->> 'table' = 'customer_flags'), array['op', 'table'],
  'a signal has the list''s name and what happened, nothing else');
select is((select array_agg(distinct m.topic || ' ' || m.private) from realtime.messages m where m.payload ->> 'table' = 'customer_flags'), array['business:' || pg_temp.g('b') || ' true'], 'only to this salon, on its private channel');
select is((select count(*)::int from realtime.messages m where to_jsonb(m)::text ~* 'missed.visits|late.cancellation|blocked|deposit' or to_jsonb(m)::text like '%' || pg_temp.g('ct') || '%' or to_jsonb(m)::text like '%' || pg_temp.g('co') || '%'), 0,
  'no signal at all has the reason, the kind of flag or the customer');
select is((select count(*)::int from pg_publication_tables where tablename in ('customer_flags', 'audit_log', 'booking_policies')), 0, 'and no row of flags or history is sent live another way');
-- What each login can really read from the channel, and from the list behind it.
create function pg_temp.heard(p_user text) returns text language plpgsql as $$ declare v text; begin
  perform pg_temp.as_user(p_user); perform set_config('realtime.topic', 'business:' || pg_temp.g('b'), true);
  select string_agg(distinct (payload - 'id')::text, ' ' order by (payload - 'id')::text) into v from realtime.messages where payload ->> 'table' = 'customer_flags';
  return v || ' ' || (select count(*) from customer_flags) || ' ' || (select count(*) from audit_log where entity_type = 'customer_flag'); end $$;
select is(pg_temp.heard(u), '{"op": "DELETE", "table": "customer_flags"} {"op": "INSERT", "table": "customer_flags"} {"op": "UPDATE", "table": "customer_flags"} 0 0', who || ' hears that something changed and reads nothing')
from (values ('b2', 'the front desk'), ('b3', 'a stylist'), ('b5', 'the accountant')) v(u, who);
select is(pg_temp.heard('c0'), null, 'another salon hears nothing');

-- 2. Blocked ------------------------------------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.online('+971501700001', 4, '10:00') $$, '22023', 'please_call', 'a blocked customer: please call');
select throws_ok($$ select pg_temp.online('0501700001', 4, '10:00') $$, '22023', 'please_call', 'however the number is written');
select throws_ok($$ select pg_temp.online_two('+971501700001', 4, '10:00') $$, '22023', 'please_call', 'also for a group');
select throws_ok($$ select pg_temp.wait('+971501700001', 4) $$, '22023', 'please_call', 'and the waitlist');
select pg_temp.as_admin();
select is(pg_temp.cnt('appointments where business_date = pg_temp.today() + 4'), 0, 'nothing is left behind');
select is(pg_temp.cnt('waitlist') + pg_temp.cnt('booking_groups'), 0, 'nowhere');
select is((select status::text from appointments where booking_token = pg_temp.g('first')), 'booked', 'a booking already made stays');
select pg_temp.as_anon();
select is(public_booking(pg_temp.g('first')) ->> 'can_cancel', 'true', 'and its link works');
-- Everything else is checked first: a wrong request answers the same for a blocked number and for any other.
select throws_ok($$ select pg_temp.online('+971501700001', 4, '03:10') $$, '23P01', 'slot_taken', 'a wrong time says so for a blocked number');
select throws_ok($$ select pg_temp.online('+971501700009', 4, '03:10') $$, '23P01', 'slot_taken', 'as for any other');
select throws_ok($$ select pg_temp.online('+971501700001', 4, '10:00', '{"name":"X"}') $$, '22023', 'name_required', 'a wrong name too');
-- Too many: the same answer.
select pg_temp.online('+971501700002', 5, '10:00'), pg_temp.online('+971501700002', 5, '11:00'), pg_temp.online_two('+971501700002', 5, '12:00');
select throws_ok($$ select pg_temp.online('+971501700002', 5, '15:00') $$, '22023', 'please_call', 'a fourth upcoming booking gets the same answer');
select throws_ok($$ select pg_temp.online_two('+971501700002', 5, '15:00') $$, '22023', 'please_call', 'a group too');
-- A page that was open before this release has no words for the new answer: it gets one it knows, the same for both reasons.
select throws_ok($$ select pg_temp.online('+971501700001', 4, '10:00', '{"old":1}') $$, '22023', 'booking_unavailable', 'an older page, blocked: words it knows');
select throws_ok($$ select pg_temp.online('+971501700002', 5, '15:00', '{"old":1}') $$, '22023', 'booking_unavailable', 'an older page, too many: the same words');
select throws_ok($$ select pg_temp.online_two('+971501700001', 4, '10:00', '{"old":1}') $$, '22023', 'booking_unavailable', 'a group from an older page');
select throws_ok($$ select pg_temp.wait('+971501700001', 4, true) $$, '22023', 'booking_unavailable', 'the waitlist from an older page');
select pg_temp.as_admin();
select is(public.page_answer('{}', 'please_call') || ' ' || public.page_answer('{"page":240}', 'please_call'), 'booking_unavailable please_call', 'by what the page sends');
-- The team can always book.
select pg_temp.as_user('b2');
select lives_ok($$ select create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'customer_id', pg_temp.s('co'), 'service_ids', jsonb_build_array(pg_temp.s('cut')),
  'employee_id', pg_temp.s('sami'), 'scheduled_at', pg_temp.at(6, '10:00'))) $$, 'the front desk books a blocked customer');
-- "Deposit required" alone stops nothing online.
select pg_temp.unflag('b1', 'co', 'blocked');
select is(pg_temp.flags('a0', 'co'), 'deposit:late_cancellation', 'a manager takes the block off');
select throws_ok($$ select pg_temp.unflag('b1', 'co', 'blocked') $$, 'P0002', 'not_found', 'once');
select throws_ok($$ select pg_temp.unflag('b2', 'co', 'deposit') $$, '42501', 'not_allowed', 'the front desk does not');
select lives_ok($$ select pg_temp.online('+971501700001', 7, '10:00') $$, 'and Omar books online again');
select pg_temp.as_admin();
select is((select string_agg(action || ' ' || summary, ' | ' order by created_at, action) from audit_log where entity_type = 'customer_flag' and before ->> 'kind' = 'blocked' and entity_id = pg_temp.s('co')),
  'delete No longer blocked from online booking: Omar', 'the history keeps when it ended');
select is((select before ->> 'reason' from audit_log where entity_type = 'customer_flag' and action = 'delete' and entity_id = pg_temp.s('co')), 'missed_visits', 'and why it was set');

-- 3. The policy ---------------------------------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.rules('{"policy_on":true}') $$, '22023', 'policy_words_required', 'on needs words');
select throws_ok($$ select pg_temp.rules('{"policy_on":true,"policy":{"en":"Short"}}') $$, '22023', 'policy_short', 'more than a word');
select throws_ok($$ select pg_temp.rules(jsonb_build_object('policy_on', true, 'policy', jsonb_build_object('en', repeat('x', 1001)))) $$, '22023', 'too_long', 'and not a book');
select throws_ok($$ select pg_temp.rules('{"policy_on":true,"policy":{"de":"Bitte zwölf Stunden vorher."}}') $$, '22023', 'invalid_input', 'in the app''s languages');
select lives_ok($$ select pg_temp.rules('{"policy_on":true,"policy":{"en":"Cancel 12 hours before.","ar":"الإلغاء قبل 12 ساعة."}}') $$, 'the owner switches it on');
select pg_temp.as_anon();
select is((select string_agg(x ->> 'language', ',') from jsonb_array_elements(public_booking_page('flags-170') #> '{salon,policy}') x), 'en,ar', 'the page has both languages');
select throws_ok($$ select pg_temp.online('+971501700004', 8, '10:00') $$, '22023', 'policy_required', 'no tick, no booking');
select throws_ok($$ select pg_temp.online_two('+971501700004', 8, '10:00') $$, '22023', 'policy_required', 'nor for a group');
select throws_ok($$ select pg_temp.online('+971501700004', 8, '10:00', '{"old":1}') $$, '22023', 'booking_unavailable', 'an older page cannot show the policy, so it does not book');
select throws_ok($$ select pg_temp.online('+971501700004', 8, '10:00', '{"policy":"yes"}') $$, '22023', 'policy_changed', 'only words the page shows');
select pg_temp.put('en1', pg_temp.policy());
select pg_temp.put('t1', pg_temp.online('+971501700004', 8, '10:00', jsonb_build_object('policy', pg_temp.g('en1'))));
select is(pg_temp.agreed(pg_temp.g('t1')), 'Cancel 12 hours before. true', 'the link shows the words and that they were ticked');
select pg_temp.put('t2', pg_temp.online('+971501700004', 8, '11:00', jsonb_build_object('policy', pg_temp.policy('ar'))));
select is(pg_temp.agreed(pg_temp.g('t2')), 'الإلغاء قبل 12 ساعة. true', 'in the language that was ticked');
select pg_temp.put('tg', pg_temp.online_two('+971501700005', 8, '14:00', jsonb_build_object('policy', pg_temp.g('en1'))));
select is(public_group(pg_temp.g('tg')) #>> '{policy,words}', 'Cancel 12 hours before.', 'a group''s link too');
select pg_temp.as_admin();
select is(pg_temp.cnt('appointments where policy_at is not null'), 4, 'every row of it keeps the tick');
-- Other words: the tick on the old ones no longer counts, and bookings already made keep theirs.
select pg_temp.rules('{"policy_on":true,"policy":{"en":"Cancel 24 hours before.","ar":"الإلغاء قبل 12 ساعة."}}');
select throws_ok($$ select pg_temp.online('+971501700006', 9, '10:00', jsonb_build_object('policy', pg_temp.g('en1'))) $$, '22023', 'policy_changed', 'the words changed meanwhile: read them again');
select is(pg_temp.agreed(pg_temp.g('t1')), 'Cancel 12 hours before. true', 'the earlier booking keeps the words it was made with');
select pg_temp.as_admin();
select is(pg_temp.cnt('booking_policies'), 3, 'each version once');
select pg_temp.rules('{"policy":{"en":"Cancel 12 hours before.","ar":"الإلغاء قبل 12 ساعة."}}');
select pg_temp.as_admin();
select is(pg_temp.cnt('booking_policies'), 3, 'back to the first words: the same row again');
select is((select policy_on from booking_rules where branch_id = pg_temp.s('br')), true, 'and an app that does not send the switch leaves it on');
select is((select id::text from booking_policies where active and language = 'en'), pg_temp.g('en1'), 'the words of before');
select throws_ok($$ select pg_temp.rules('{"policy":{"en":""}}') $$, '22023', 'policy_words_required', 'the last words cannot go while it is on');

-- 4. The team ------------------------------------------------------------------------------------------------------------------
create function pg_temp.desk(p_key text, p_customer text, p_day int, p_time text, p_kind text default 'booking') returns void language plpgsql as $$ declare v uuid; begin
  perform pg_temp.as_user('b2');
  v := create_appointment(jsonb_strip_nulls(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', p_kind, 'customer_id', pg_temp.s(p_customer), 'service_ids', jsonb_build_array(pg_temp.s('cut')),
    'employee_id', pg_temp.s('tariq'), 'scheduled_at', case when p_kind = 'booking' then pg_temp.at(p_day, p_time) end)));
  perform set_config('t.' || p_key, v::text, false); perform pg_temp.as_admin(); end $$;
select pg_temp.as_admin();
update customers set language = 'ar' where id = pg_temp.s('cs');
select pg_temp.desk('d1', 'co', 10, '10:00'), pg_temp.desk('d2', 'cs', 10, '11:00');
select is((select y.words || ' ' || (a.policy_at is null) from appointments a join booking_policies y on y.id = a.policy_id where a.id = pg_temp.s('d1')), 'Cancel 12 hours before. true', 'a booking by the team: the words, no tick');
select is((select y.language from appointments a join booking_policies y on y.id = a.policy_id where a.id = pg_temp.s('d2')), 'ar', 'in the customer''s language');
select pg_temp.desk('w1', 'co', 0, null, 'walk_in');
select is((select policy_id from appointments where id = pg_temp.s('w1')), null, 'a walk-in has none');
-- Off at any time: no tick any more, and what was agreed stays.
select pg_temp.rules('{"policy_on":false}');
select pg_temp.as_anon();
select ok(not (public_booking_page('flags-170') -> 'salon' ? 'policy'), 'off: the page asks for nothing');
select pg_temp.put('t3', pg_temp.online('+971501700007', 11, '10:00'));
select is(public_booking(pg_temp.g('t3')) -> 'policy', null, 'a new booking has no policy');
select is(pg_temp.agreed(pg_temp.g('t1')), 'Cancel 12 hours before. true', 'an earlier one keeps its terms');
select pg_temp.as_user('b1');
select throws_ok($$ select save_booking_rules(pg_temp.s('br'), '{"min_notice_min":30,"days_ahead":60,"policy_on":true}') $$, '42501', 'not_allowed', 'only the owner changes it');
select throws_ok($$ update booking_policies set words = 'Other words here' $$, '42501', null, 'nobody rewrites the words');
select is((select count(*)::int from booking_policies), 3, 'the branch reads them');
select pg_temp.as_user('c0');
select is((select count(*)::int from booking_policies), 0, 'another salon does not');
select pg_temp.as_admin();
select throws_ok($$ update appointments set policy_at = now(), policy_id = null where id = pg_temp.s('d1') $$, '23514', null, 'a tick always has its words');

-- 5. Merging, deleting, copies ------------------------------------------------------------------------------------------------------
select pg_temp.flag('b1', 'ct', 'deposit', 'missed_visits'), pg_temp.flag('b1', 'ct', 'blocked', 'other');
select pg_temp.as_user('b1');
select merge_customers(pg_temp.s('br'), pg_temp.s('co'), pg_temp.s('ct'));
select is(pg_temp.flags('a0', 'co'), 'blocked:other, deposit:late_cancellation', 'merged: the kept card has both flags, its own reason first');
select pg_temp.as_admin();
select is(pg_temp.cnt('customer_flags'), 2, 'none twice');
select is((select string_agg(file, ',' order by file) from export_files() where file in ('customer_flags', 'booking_policies')), 'booking_policies,customer_flags', 'both are in the salon''s copy');
insert into platform_admins (user_id) values ('00000000-0000-0000-0000-0000001700c0');
select pg_temp.as_user('c0');
select is(jsonb_array_length(admin_person_export(pg_temp.s('b'), 'customer', pg_temp.s('co'), 'Asked in writing') -> 'customer_flags'), 2, 'and in the copy a customer asks for');
select admin_person_erase(pg_temp.s('b'), 'customer', pg_temp.s('co'), 'Asked in writing', 'DELETE');
select pg_temp.as_admin();
select is(pg_temp.cnt('customer_flags'), 0, 'erased: the flags go');
select is((select string_agg(concat_ws(' ', case entity_id when pg_temp.s('co') then 'co' when pg_temp.s('ct') then 'ct' else 'else' end, action, summary, before, after), ' // ') from audit_log
           where entity_type = 'customer_flag' and concat_ws(' ', summary, before, after) ~ 'missed.visits|late.cancellation|"other"|[(]other[)]'), null, 'and the reasons leave the history');
select ok(pg_temp.cnt('audit_log where entity_type = ''customer_flag''') >= 5, 'the steps themselves stay');
select pg_temp.flag('a0', 'cs', 'blocked', 'other');
select pg_temp.as_user('a0');
select delete_customer(pg_temp.s('br'), pg_temp.s('cs'), 'Asked for it');
select pg_temp.as_admin();
select is(pg_temp.cnt('customer_flags'), 0, 'deleted by the owner: the flag goes');

select * from finish();
rollback;
