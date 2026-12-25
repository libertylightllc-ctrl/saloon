-- Pet Grooming fixes (owner's A-to-Z test, 25 Dec 2026; migrations 20261227000209 to 212). A pet salon set up with hours,
-- a manager, a cashier and two groomers. 1. Setup: hours, prices. 2. Vaccinations. 3. Start. 4. Pick-up. 5. Visits and sale
-- numbers. 6. Compliance. 7. Hours of other salons and branches.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001430' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'petfix-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0', 'd0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001430' || p)::uuid,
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
-- The day after tomorrow at an hour, in Dubai.
create function pg_temp.at(p_hour text, p_days int default 2) returns timestamptz language sql as $$
  select (((now() at time zone 'Asia/Dubai')::date + p_days)::text || ' ' || p_hour)::timestamp at time zone 'Asia/Dubai' $$;
create function pg_temp.day(p_days int default 2) returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date + p_days $$;

-- ── 1. Setup: hours from the first day, round prices, the bather ────────────────────────────────────────────────────
create function pg_temp.week(p_from int, p_to int, variadic p_days int[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('weekday', d, 'hours', jsonb_build_array(jsonb_build_array(p_from, p_to)))) from unnest(p_days) d $$;
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business(jsonb_build_object('business_name', 'Clean Tails', 'owner_name', 'Owner', 'mode', 'pets',
  'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb, 'week_hours', pg_temp.week(540, 1260, 1, 2, 3, 4, 5, 6), 'day_end_min', 0)) ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select is((select string_agg(z.size || ' ' || z.price_minor, ', ' order by z.price_minor) from service_size_prices z join services s on s.id = z.service_id
           where s.business_id = pg_temp.s('b') and s.name = 'Full Groom'), 'small 15000, medium 19000, large 23000, giant 30000', 'Full Groom in round prices');
select is((select count(*) from service_size_prices z join services s on s.id = z.service_id where s.business_id = pg_temp.s('b') and z.price_minor % 1000 <> 0),
  0::bigint, 'every starter price is a round ten');
select pg_temp.as_admin();
create function pg_temp.member(p_user text, p_role text, p_name text, p_job text default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001430' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || 'tails') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_job is not null then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, p_job, 1000) returning id into e;
    perform set_config('t.e' || p_user, e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami', 'staff');
select lives_ok($$ select pg_temp.member('b4', 'staff', 'Tariq', 'bather') $$, 'a bather is a job');
select is(takes_clients('bather'), true, 'who is booked for services');
-- One source: what staff booking, the booking page and the calendar read. 27 Dec 2026 is a Sunday, 28 Dec a Monday.
create function pg_temp.next_day(p_weekday int) returns date language sql as $$
  select d::date from generate_series(pg_temp.day(1), pg_temp.day(7), interval '1 day') d where extract(dow from d) = p_weekday limit 1 $$;
select is(open_hours(pg_temp.s('br'), pg_temp.next_day(1)), '{[540,1260)}'::int4multirange, 'Monday 9 AM to 9 PM, as set up');
select is(isempty(open_hours(pg_temp.s('br'), pg_temp.next_day(0))), true, 'closed on Sunday');
select pg_temp.as_user('a0');
select is((select min(slot) || ' ' || max(slot) from available_slots(pg_temp.s('br'), pg_temp.next_day(1), 60)), '09:00 20:00', 'staff booking offers the same hours');
select update_branch(pg_temp.s('br'), '{"open_days":[0,1,2,3,4,5,6]}');
select pg_temp.as_admin();
select is(open_hours(pg_temp.s('br'), pg_temp.next_day(0)), '{[540,1260)}'::int4multirange, 'Sunday switched on later takes the usual hours, not the whole day');

-- ── 2. The usual vaccinations are asked for until the owner chooses ─────────────────────────────────────────────────
create function pg_temp.service(p_key text, p_name text, p_price bigint) returns void language plpgsql as $$
declare v uuid;
begin
  insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets)
  values (pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1),
          p_name, p_price, 30, 'other_service', true) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.service('bath', 'Dog Bath', 10000);
do $$ declare v uuid; begin
  insert into customers (business_id, name, phone) values (pg_temp.s('b'), 'Rania', '+971501430001') returning id into v;
  perform set_config('t.cr', v::text, false);
end $$;
select pg_temp.as_user('b2');
create function pg_temp.pet(p_key text, p_name text) returns void language sql as $$
  select pg_temp.put(p_key, save_pet(jsonb_build_object('customer_id', pg_temp.s('cr'), 'name', p_name, 'kind', 'dog', 'size', 'small'))::text) $$;
select pg_temp.pet('rocky', 'Rocky'), pg_temp.pet('daisy', 'Daisy'), pg_temp.pet('teddy', 'Teddy');
select save_vaccination(jsonb_build_object('pet_id', pg_temp.s('rocky'), 'name', x.n, 'expires_on', pg_temp.day(x.d)))
from (values ('Rabies', -5), ('DHPP', 200), ('Bordetella', 200)) x(n, d);
select pg_temp.as_admin();
select is(pet_vaccination_state(pg_temp.s('daisy'), pg_temp.day(0)) - 'expired', '{"stop":false,"missing":["Bordetella","DHPP","Rabies"]}'::jsonb,
  'a dog with nothing is flagged though the owner never saved a list, and not stopped');
select is(pet_vaccination_state(pg_temp.s('rocky'), pg_temp.day(0)) - 'missing', '{"stop":false,"expired":["Rabies"]}'::jsonb, 'an ended one is flagged');
select pg_temp.as_user('a0');
-- A page opened before the update sends the empty lists it was shown.
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'required_dog', '[]'::jsonb, 'required_cat', '[]'::jsonb));
select pg_temp.as_admin();
select is(jsonb_array_length(pet_vaccination_state(pg_temp.s('daisy'), pg_temp.day(0)) -> 'missing'), 3, 'empty lists nobody chose still mean the usual ones');

-- ── 3. Start is stopped, whenever blocking was switched on ──────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
create function pg_temp.walk_in(p_key text, p_pets text[], p_groomer text default null) returns void language plpgsql as $$
declare r jsonb := save_group_booking(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'walk_in', 'customer_id', pg_temp.s('cr'), 'how', 'after',
  'pets', (select jsonb_agg(jsonb_build_object('pet_id', pg_temp.s(x), 'service_ids', jsonb_build_array(pg_temp.s('bath')), 'employee_id', pg_temp.s(p_groomer))) from unnest(p_pets) x)));
begin
  for i in 0 .. jsonb_array_length(r -> 'ids') - 1 loop
    perform set_config('t.' || p_key || (i + 1), r -> 'ids' ->> i, false);
  end loop;
end $$;
select lives_ok($$ select pg_temp.walk_in('w', array['rocky']) $$, 'a walk-in while blocking is off');
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'vaccination_block', true));
select pg_temp.as_user('b2');
select throws_ok($$ select pg_temp.walk_in('no', array['daisy']) $$, '22023', 'vaccination_needed', 'now a walk-in without its vaccinations is stopped');
select throws_ok(format($$ select start_service('%s') $$, pg_temp.s('w1')), '22023', 'vaccination_needed', 'and Start of the one already in the queue');
select throws_ok(format($$ select start_pet_visit('{"id":"%s"}') $$, pg_temp.s('w1')), '22023', 'vaccination_needed', 'from the new Start too');
select throws_ok(format($$ select start_pet_visit('{"id":"%s","let_in_reason":"Vet called"}') $$, pg_temp.s('w1')), '42501', 'manager_needed', 'a cashier can''t let it in');
select pg_temp.as_user('b1');
select throws_ok(format($$ select start_pet_visit('{"id":"%s","let_in_reason":"x"}') $$, pg_temp.s('w1')), '22023', 'reason_required', 'a manager writes a real reason');
select start_pet_visit(jsonb_build_object('id', pg_temp.s('w1'), 'let_in_reason', 'Vet called', 'employee_id', pg_temp.s('eb3')));
select pg_temp.as_admin();
select is((select a.status || ' ' || a.let_in_reason || ' ' || m.display_name || ' ' || e.full_name from appointments a join members m on m.id = a.let_in_by
           join employees e on e.id = a.employee_id where a.id = pg_temp.s('w1')), 'in_progress Vet called Mona Sami', 'started, with the reason, who let it in and who grooms');
select is((select employee_id from appointment_services where appointment_id = pg_temp.s('w1')), pg_temp.s('eb3'), 'the service has its groomer, so the commission follows');
select is((select count(*) from audit_log where business_id = pg_temp.s('b') and summary = 'Let a pet in without a valid vaccination: Vet called'), 1::bigint, 'and it is in the activity log');
select pg_temp.as_user('a0');
select save_pet_settings(jsonb_build_object('business_id', pg_temp.s('b'), 'required_dog', '[]'::jsonb, 'required_cat', '[]'::jsonb, 'vaccinations_chosen', true));
select pg_temp.as_admin();
select is(pet_vaccination_state(pg_temp.s('daisy'), pg_temp.day(0)) ->> 'stop', 'false', 'an owner who chose "none" is asked for none');

-- ── 4. Ready and picked up, the whole booking in one tap ────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.walk_in('g', array['rocky', 'daisy', 'teddy'], 'eb3');
select start_pet_visit(jsonb_build_object('id', pg_temp.s(x))) from unnest(array['g1', 'g2']) x;
select throws_ok(format($$ select pet_group_step('%s', 'gone') $$, pg_temp.s('g1')), '22023', 'invalid_input', 'ready or picked up only');
select is(pet_group_step(pg_temp.s('g1'), 'ready'), '["Rocky","Daisy"]'::jsonb, 'both started pets are ready');
select is((select ready_at from appointments where id = pg_temp.s('g3')), null, 'the one still waiting is not');
select pet_picked_up(pg_temp.s('g2'));
select is(pet_group_step(pg_temp.s('g1'), 'pickedUp'), '["Rocky"]'::jsonb, 'one pet can go home first; the tap then takes the rest');
select is((select string_agg(case when picked_up_at is null then 'here' else 'gone' end, ' ' order by scheduled_at, id = pg_temp.s('g3')) from appointments
           where id in (pg_temp.s('g1'), pg_temp.s('g2'), pg_temp.s('g3'))), 'gone gone here', 'and the third stays');
select pg_temp.as_user('b4');
select throws_ok(format($$ select pet_group_step('%s', 'ready') $$, pg_temp.s('g3')), '42501', null, 'not another groomer''s pets');

-- ── 5. A pet's visits, and one sale number ──────────────────────────────────────────────────────────────────────────
select pg_temp.as_user('b2');
select pg_temp.put('sale', create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'client_ref', 'tails-1', 'appointment_ids', jsonb_build_array(pg_temp.s('w1')),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('bath'), 'appointment_id', pg_temp.s('w1'), 'booked', true)),
  'payments', '[{"method":"cash","amount_minor":10000}]'::jsonb)) ->> 'sale_id');
select results_eq(format($$ select pet_id, services, staff_name from pet_visits('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('cr')),
  format($$ values ('%s'::uuid, array['Dog Bath'], 'Sami'::text) $$, pg_temp.s('rocky')), 'what was done for which pet, by whom');
select pg_temp.as_user('b4');
select throws_ok(format($$ select * from pet_visits('%s', '%s') $$, pg_temp.s('br'), pg_temp.s('cr')), '42501', null, 'a groomer opens their own clients only');
select pg_temp.as_user('b3');
select is((client_card(pg_temp.s('br'), pg_temp.s('cr')) #> '{visits,0,pets}'), '["Rocky"]'::jsonb, 'the groomer''s client card names the pet');
select is((client_card(pg_temp.s('br'), pg_temp.s('cr')) #>> '{visits,0,receipt_no}'), (select receipt_no from sales where id = pg_temp.s('sale')), 'and the receipt''s number');
select pg_temp.as_user('b2');
select request_refund(jsonb_build_object('sale_id', pg_temp.s('sale'), 'amount_minor', 1000, 'reason', 'Unhappy'));
select pg_temp.as_admin();
select is((select count(*) from audit_log a join sales s on s.id = pg_temp.s('sale') where a.business_id = s.business_id
           and a.summary like '% on sale ' || s.receipt_no || ': Unhappy'), 1::bigint, 'a refund request says the receipt''s number');
select ok((select bool_and(n.data ->> 'receipt_no' = s.receipt_no and n.body like 'Sale ' || s.receipt_no || ' · %') from notifications n
           join sales s on s.id = pg_temp.s('sale') where n.business_id = s.business_id and n.type = 'refund_requested'), 'and so does the alert');

-- ── 6. The pet facility approval and the hygiene list ───────────────────────────────────────────────────────────────
select pg_temp.as_user('a0');
select is((select status from compliance_status(pg_temp.s('b')) where doc_type = 'pet_permit'), 'missing', 'a pet salon is asked for its approval');
select save_document(jsonb_build_object('business_id', pg_temp.s('b'), 'branch_id', pg_temp.s('br'), 'doc_type', 'pet_permit', 'holder_type', 'premises',
  'local_name', 'Veterinary Section Permit', 'number', 'P-1', 'expires_on', pg_temp.day(200)));
select is((select local_name from compliance_documents where business_id = pg_temp.s('b')), 'Veterinary Section Permit', 'under the name its city uses');
select update_document(jsonb_build_object('id', (select id from compliance_documents where business_id = pg_temp.s('b')), 'number', 'P-2', 'expires_on', pg_temp.day(300)));
select is((select local_name || ' ' || number from compliance_documents where business_id = pg_temp.s('b')), 'Veterinary Section Permit P-2', 'kept when only the number changes');
select sign_hygiene_log(jsonb_build_object('branch_id', pg_temp.s('br'), 'checklist', '{"tubs_cleaned":true,"floors_mopped":true}'::jsonb));
select is((select (checklist ->> 'tubs_cleaned') || ' ' || (checklist ->> 'dryers_cleaned') || ' ' || (select count(*) from jsonb_object_keys(checklist))
           from hygiene_logs where branch_id = pg_temp.s('br')), 'true false 8', 'tubs, dryers and crates are in the list');

-- ── 7. Hours: other salon types, old salons and second branches ─────────────────────────────────────────────────────
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business(jsonb_build_object('business_name', 'Late Cuts', 'owner_name', 'Other', 'mode', 'gents',
  'week_hours', pg_temp.week(840, 1560, 0, 1, 2, 3, 4, 5, 6), 'day_end_min', 120)) ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select is((select count(*) from compliance_status(pg_temp.s('b2')) where doc_type = 'pet_permit'), 0::bigint, 'a barbershop is not asked for a pet approval');
select sign_hygiene_log(jsonb_build_object('branch_id', pg_temp.s('br2'), 'checklist', '{}'::jsonb));
select is((select count(*) from hygiene_logs, jsonb_object_keys(checklist) where branch_id = pg_temp.s('br2')), 5::bigint, 'nor for tubs');
select pg_temp.put('br3', create_branch(jsonb_build_object('business_id', pg_temp.s('b2'), 'name', 'Second', 'mode', 'gents', 'address', '', 'phone', ''))::text);
select pg_temp.as_admin();
select is(open_hours(pg_temp.s('br2'), pg_temp.day(2)), '{[840,1560)}'::int4multirange, 'open until 2 AM from the first day');
select is(open_hours(pg_temp.s('br3'), pg_temp.day(2)), '{[840,1560)}'::int4multirange, 'a new branch starts with the first branch''s hours');
select pg_temp.as_user('d0');
select pg_temp.put('b4', create_business('{"business_name":"Old Way","owner_name":"Old","mode":"ladies"}') ->> 'business_id');
select is((select count(*) from branch_week_hours w join branches b on b.id = w.branch_id where b.business_id = pg_temp.s('b4')), 0::bigint,
  'a salon that sent no hours has none set for it: it keeps today''s behaviour');
select throws_ok($$ select create_business(jsonb_build_object('business_name', 'Wrong', 'owner_name', 'X', 'mode', 'gents', 'week_hours', '[{"weekday":1,"hours":[[1260,540]]}]'::jsonb)) $$,
  '22023', null, 'hours that make no sense are refused');
select * from finish();
rollback;
