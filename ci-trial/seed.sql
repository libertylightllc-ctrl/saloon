-- A made-up database: three salons with old bookings, sales, tips, a deposit, a refund, a pet group and alerts. Saved for real, on a test machine only.
create function pg_temp.on_day(p uuid, dd date, t text) returns timestamptz language sql security definer as $$ select (dd::text||' '||t)::timestamp at time zone public.branch_tz(p) $$;
do $seed$
declare u uuid; b uuid; br uuid; e1 uuid; e2 uuid; c uuid; s1 uuid; s2 uuid; a1 uuid; d date; r jsonb; m text; n int := 0; p1 uuid; p2 uuid; sl text; at timestamptz;
begin
  foreach m in array array['gents','ladies','pets','gents'] loop
    n := n + 1; u := ('d2600000-0000-4000-8000-00000000000'||n)::uuid; sl := 'made-up-'||n;
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'made-up-'||n||'@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Made Up '||n, 'owner_name', 'Owner '||n, 'mode', m, 'vat_mode', 'off')) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b; d := branch_today(br);
    update branches set opening_hours = '{"days":[0,1,2,3,4,5,6]}', booking_slug = sl, settings = settings || '{"online_booking":true}' where id = br;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Worker A', 'staff', 1000) returning id into e1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Worker B', 'staff', 1500) returning id into e2;
    insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets) values (b, (select id from service_categories where business_id=b order by id limit 1), 'Made Cut', 2500, 30, 'hair_service', false) returning id into s1;
    insert into services (business_id, category_id, name, price_minor, duration_min, tax_category, for_pets) values (b, (select id from service_categories where business_id=b order by id limit 1), 'Made Colour', 3500, 60, 'hair_service', false) returning id into s2;
    insert into customers (business_id, name, phone) values (b, 'Person '||n, '+97150260000'||n) returning id into c;
    if m <> 'pets' then
      a1 := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', c, 'service_ids', jsonb_build_array(s1, s2), 'employee_id', e1, 'scheduled_at', pg_temp.on_day(br, d + 2, '12:00'), 'deposit_minor', 1000, 'deposit_method', 'cash'));
      a1 := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'walk_in', 'guest_name', 'Walk', 'service_ids', jsonb_build_array(s1), 'employee_id', e2));
      perform start_service(a1);
      r := create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'seed-1-'||n, 'appointment_id', a1, 'tip_minor', 500, 'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', s1, 'employee_id', e2, 'booked', true)), 'payments', '[{"method":"cash","amount_minor":3000}]'::jsonb));
      r := create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'seed-2-'||n, 'customer_id', c, 'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', s2, 'employee_id', e1)), 'payments', '[{"method":"card","amount_minor":3500}]'::jsonb));
      perform refund_sale(jsonb_build_object('sale_id', r ->> 'sale_id', 'amount_minor', 1000, 'method', 'cash', 'reason', 'Made up'));
      a1 := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'walk_in', 'guest_name', 'Still In The Chair', 'service_ids', jsonb_build_array(s2), 'employee_id', e1)); perform start_service(a1);
      perform save_booking_rules(br, '{"min_notice_min":30,"days_ahead":60,"approve_first":false}');
      perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
      perform public_book(jsonb_build_object('slug', sl, 'service_ids', jsonb_build_array(s1), 'employee_id', e2, 'starts_at', pg_temp.on_day(br, d + 3, '15:00'), 'name', 'Online '||n, 'phone', '+97150260001'||n, 'language', 'en'));
      perform set_config('role', 'postgres', true);
    else
      p1 := save_pet(jsonb_build_object('customer_id', c, 'name', 'Dog', 'kind', 'dog', 'size', 'small'));
      a1 := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', c, 'scheduled_at', pg_temp.on_day(br, d + 2, '10:00'), 'pet_id', p1, 'employee_id', e1,
        'service_ids', (select jsonb_agg(id) from (select id from services where business_id = b and for_pets and status = 'active' order by name limit 1) q)));
      insert into booking_groups (business_id, branch_id, customer_id, how) values (b, br, c, 'together');
      select starts_at into at from public_pet_slots(jsonb_build_object('slug', sl, 'date', d + 3, 'how', 'after', 'pets', (select jsonb_agg(jsonb_build_object('service_ids', jsonb_build_array(id), 'size', 'small')) from (select id from services where business_id = b and for_pets and status = 'active' order by name limit 1) q))) order by starts_at limit 1;
      if at is null then raise exception 'no pet time'; end if;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  update notifications set pushed_at = now() where pushed_at is null;
end $seed$;
select 'MADE UP: '||(select count(*) from businesses)||' salons, '||(select count(*) from appointments)||' visits, '||(select count(*) from sales)||' sales' as r;
