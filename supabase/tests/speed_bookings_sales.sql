-- Not a test file: how long a booking, a sale and a clock-in take (run alone, and again while the job of the team alerts runs).
\set ON_ERROR_STOP on
set lock_timeout = '2s';
select set_config('salon.plan_check', 'off', false);
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'speed-' || gen_random_uuid() || '@test.local', 'x', now(), now(), now(), '{}', '{}' returning id as u \gset
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, false) \gset
select create_business('{"business_name":"Traffic","owner_name":"Owner","mode":"gents"}') ->> 'business_id' as b \gset
select id as br from branches where business_id = :'b' \gset
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6],"open":"00:00","close":"23:30"}' where id = :'br';
insert into employees (business_id, branch_id, full_name, role_title, started_on) values (:'b', :'br', 'Worker', 'staff', '2026-01-01') returning id as e \gset
insert into services (business_id, category_id, name, price_minor, duration_min, tax_category) values (:'b', (select id from service_categories where business_id = :'b' limit 1), 'Speed Cut', 5000, 30, 'hair_service') returning id as s \gset
create function pg_temp.one(p_kind text, n int, br uuid, e uuid, s uuid) returns text language plpgsql as $$
declare t timestamptz := clock_timestamp();
begin
  if p_kind = 'booking' then
    perform create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'guest_name', 'Guest', 'service_ids', jsonb_build_array(s), 'employee_id', e,
      'scheduled_at', ((now() at time zone 'Asia/Dubai')::date + 2 + n / 20 + make_interval(mins => 480 + (n % 20) * 30)) at time zone 'Asia/Dubai'));
  else
    perform create_sale(jsonb_build_object('branch_id', br, 'client_ref', gen_random_uuid(), 'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', s, 'qty', 1, 'employee_id', e)),
      'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', 5000))));
  end if;
  return 'TIME ' || p_kind || ' ' || round((extract(epoch from clock_timestamp() - t) * 1000)::numeric, 1);
end $$;
select format('select pg_temp.one(%L, %s, %L, %L, %L)', k, n, :'br', :'e', :'s') from generate_series(0, 79) n, (values ('booking'), ('sale')) v(k) order by n, k \gexec
