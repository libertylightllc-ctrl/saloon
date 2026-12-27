-- Release 7 A-1, part 3 of 4: Price By Person (the owner's plan, 27 Dec 2026). Advanced and Team.
--   A service may cost more, or take longer, with one person of the team. Empty means the usual price or time. "Anyone" is the
--   usual price; the price a booking was made at stays. Not for pets (their prices go by size), and at a customer's home the
--   home price is the same for everyone.
-- No row is changed. Without a person's own price every function gives what it gave before.

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
create or replace function pg_temp.patch(p_fn text, variadic p_edits text[]) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int;
begin
  for i in 1 .. array_length(p_edits, 1) by 2 loop
    v_times := (length(v_def) - length(replace(v_def, p_edits[i], ''))) / length(p_edits[i]);
    if v_times <> 1 then
      raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_edits[i], 80);
    end if;
    v_def := replace(v_def, p_edits[i], p_edits[i + 1]);
  end loop;
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

create table public.service_staff_prices (
  service_id uuid not null references public.services (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  price_minor bigint check (price_minor >= 0),               -- empty: the usual price
  duration_min int check (duration_min between 5 and 600),   -- empty: the usual time
  primary key (service_id, employee_id),
  check (price_minor is not null or duration_min is not null)
);
create index service_staff_prices_employee on public.service_staff_prices (employee_id);
alter table public.service_staff_prices enable row level security;
revoke all on public.service_staff_prices from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.service_staff_prices from authenticated;
grant select on public.service_staff_prices to authenticated;
create policy "members read staff prices" on public.service_staff_prices for select to authenticated
  using (business_id in (select public.my_business_ids(null::member_role[])));
insert into public.advanced_features (feature, sort) values ('staff_prices', 15);
create trigger service_staff_prices_feature before insert or update on public.service_staff_prices
  for each row execute function public.gate_feature('staff_prices');
create trigger service_staff_prices_broadcast after insert or update or delete on public.service_staff_prices
  for each row execute function public.broadcast_change('business');

-- The one place that says what a service costs and takes, now with the person. In Starter the saved prices rest: usual price.
create or replace function public.service_quote(p_service uuid, p_employee uuid default null, p_home boolean default false)
returns table (price_minor bigint, minutes int)
language sql stable security definer set search_path = public as $$
  select coalesce(case when p_home then s.home_price_minor end, x.price_minor, s.price_minor),
         coalesce(case when p_home then s.home_duration_min end, x.duration_min, s.duration_min, 0)
  from services s
  left join service_staff_prices x on x.service_id = s.id and x.employee_id = p_employee and not p_home and not s.for_pets
    and public.plan_has(s.business_id, 'staff_prices')
  where s.id = p_service
$$;

-- For the booking page: the people of this branch with a price or time of their own; nothing when there are none.
create function public.service_staff_json(p_service uuid, p_branch uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('staff_prices', jsonb_agg(jsonb_build_object('employee_id', x.employee_id,
                            'price_minor', x.price_minor, 'duration_min', x.duration_min) order by e.full_name, e.id))
                   from service_staff_prices x join employees e on e.id = x.employee_id
                   where x.service_id = p_service and e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)
                     and public.plan_has(x.business_id, 'staff_prices') having count(*) > 0), '{}'::jsonb)
$$;
select pg_temp.patch('public.public_booking_page(text)',
  $o$|| public.service_options_json(s.id)$o$, $n$|| public.service_options_json(s.id)
                                             || case when s.for_pets then '{}'::jsonb else public.service_staff_json(s.id, b.id) end$n$);

create function public.save_staff_prices(p_service uuid, p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
  v_before jsonb;
begin
  select * into sv from services where id = p_service for update;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  perform public.require_plan(sv.business_id);
  if sv.for_pets or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 200 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) x
             where coalesce(nullif(x ->> 'price_minor', '')::bigint, 0) < 0 or coalesce(nullif(x ->> 'duration_min', '')::int, 5) not between 5 and 600) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) x
             where not exists (select 1 from employees e where e.id = (x ->> 'employee_id')::uuid and e.business_id = sv.business_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) - 'business_id' - 'service_id' order by x.employee_id), '[]') into v_before
  from service_staff_prices x where x.service_id = sv.id;
  delete from service_staff_prices where service_id = sv.id;
  insert into service_staff_prices (service_id, employee_id, business_id, price_minor, duration_min)
  select sv.id, (x ->> 'employee_id')::uuid, sv.business_id, nullif(x ->> 'price_minor', '')::bigint, nullif(x ->> 'duration_min', '')::int
  from jsonb_array_elements(p_rows) x
  where nullif(x ->> 'price_minor', '') is not null or nullif(x ->> 'duration_min', '') is not null;
  perform public.write_audit(sv.business_id, null, m.id, 'update', 'service', sv.id, 'Changed the prices by person of ' || sv.name, v_before,
    (select coalesce(jsonb_agg(to_jsonb(x) - 'business_id' - 'service_id' order by x.employee_id), '[]') from service_staff_prices x where x.service_id = sv.id));
end;
$$;

-- Checkout: a service that was not booked costs what the person named for it costs. Nobody named: the usual price.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$      v_catalog := coalesce(case when hv.appointment_id is not null then v_service.home_price_minor end, v_service.price_minor);$o$,
  $n$      select q.price_minor into v_catalog
      from public.service_quote(v_service.id, case when m.role = 'staff' then v_default_employee
        else coalesce(nullif(l ->> 'employee_id', '')::uuid, nullif(p ->> 'employee_id', '')::uuid, a.employee_id) end, hv.appointment_id is not null) q;$n$);

revoke execute on function public.service_staff_json(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.save_staff_prices(uuid, jsonb) from public, anon;
grant execute on function public.save_staff_prices(uuid, jsonb) to authenticated;
