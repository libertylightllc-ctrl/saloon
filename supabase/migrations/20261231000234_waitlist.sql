-- Release 7 A-1, part 4 of 4: The Waitlist (the owner's plan, 27 Dec 2026). Advanced and Team. And the new records in the
-- salon's backup, a merge, a deletion and an export.
--   A customer who finds a day full leaves their name; the team can add someone too. When a booking is cancelled or moved and
--   someone waiting fits, the front desk and managers get one alert. They offer the time on WhatsApp; it is not held. An entry
--   ends with its day.
-- No row is changed.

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

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  customer_id uuid not null references public.customers (id),
  service_ids uuid[] not null default '{}',
  option_ids uuid[] not null default '{}',
  pets jsonb,                                          -- a pet salon: each pet's services, size and coat
  employee_id uuid references public.employees (id) on delete set null,   -- empty: anyone
  day date not null,
  part text not null default 'any' check (part in ('any', 'morning', 'afternoon', 'evening')),
  note text check (length(note) <= 300),
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'booked', 'left', 'ended')),
  source text not null default 'team' check (source in ('team', 'page')),
  offered_at timestamptz,
  offered_time timestamptz,
  offered_by uuid references public.members (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  language text check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  token text not null unique default public.new_booking_token(),   -- only for "Leave The Waitlist" on the customer's own phone
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  check (pets is not null or cardinality(service_ids) between 1 and 20)
);
create index waitlist_day on public.waitlist (branch_id, day) where status in ('waiting', 'offered');
create index waitlist_customer on public.waitlist (customer_id);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
-- The private link stays out of reach, as with booking groups.
grant select (id, business_id, branch_id, customer_id, service_ids, option_ids, pets, employee_id, day, part, note, status, source, offered_at,
  offered_time, offered_by, appointment_id, language, created_by, created_at) on public.waitlist to authenticated;
create policy "the whole queue's readers read the waitlist" on public.waitlist for select to authenticated
  using (branch_id in (select public.my_branch_ids()) and business_id in (select public.my_business_ids_at('viewQueue', 'yes')));
insert into public.advanced_features (feature, sort) values ('waitlist', 16);
create trigger waitlist_plan before insert or update on public.waitlist for each row execute function public.gate_plan();
create trigger waitlist_feature before insert on public.waitlist for each row execute function public.gate_feature('waitlist');
create trigger waitlist_broadcast after insert or update or delete on public.waitlist
  for each row execute function public.broadcast_change('branch');

-- ── Which times fit ─────────────────────────────────────────────────────────────────────────────────────────────────
-- The pet page's free times, moved here line by line from public_pet_slots, so the waitlist can ask for a branch too.
create function public.pet_page_times(b branches, p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_date date := nullif(p ->> 'date', '')::date;
  v_how text := coalesce(p ->> 'how', 'after');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_lengths int[];
  v_rostered boolean;
  v_wants jsonb;
  v_notice int;
begin
  if b.id is null or b.mode::text <> 'pets' or v_date is null or v_date < public.branch_today(b.id)
     or v_date > public.branch_today(b.id) + public.book_days(b.id) or v_how not in ('together', 'after') then
    return;
  end if;
  if public.home_asked(p) and not public.home_on(b.id) then
    return;
  end if;
  v_lengths := public.pet_lengths(b.business_id, p -> 'pets', public.home_asked(p));
  if v_lengths is null or (not public.home_asked(p) and v_how = 'together' and v_employee is not null and cardinality(v_lengths) > 1) then
    return;
  end if;
  if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id
                                              and e.active and public.takes_clients(e.role_title)) then
    return;
  end if;
  v_notice := public.book_notice(b.id);
  v_rostered := exists (select 1 from rosters r join employees e on e.id = r.employee_id where e.branch_id = b.id and e.active);
  if public.home_asked(p) then
    return query
      select s.slot, s.starts_at from public.pet_home_slots(b.id, v_date, (select sum(l)::int from unnest(v_lengths) l), v_employee,
                                                            public.home_travel_min(b.id)) s
      where s.starts_at >= now() + make_interval(mins => v_notice + public.home_travel_min(b.id))
        and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
      order by s.starts_at;
    return;
  end if;
  v_wants := public.public_wants(b.business_id, p);
  if public.pets_split(b.id, v_wants) then
    return query
      select s.slot, s.starts_at from public.pet_times(b.id, v_date, v_wants) s
      where s.starts_at >= now() + make_interval(mins => v_notice)
        and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
      order by s.starts_at;
    return;
  end if;
  return query
    select s.slot, s.starts_at
    from public.group_slots(b.id, v_date, case when cardinality(v_lengths) = 1 then 'after' else v_how end, v_lengths,
                            array_fill(v_employee, array[cardinality(v_lengths)])) s
    where s.starts_at >= now() + make_interval(mins => v_notice)
      and (v_rostered or public.hours_known(b.id, v_date) or s.slot between '09:00' and '23:30')
    order by s.starts_at;
end;
$$;
create or replace function public.public_pet_slots(p jsonb) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
begin
  if b.id is not null then
    return query select * from public.pet_page_times(b, p);
  end if;
end;
$$;

-- Morning before 12, afternoon before 5, evening after (and after midnight, for a salon open late).
create function public.waitlist_times(w waitlist) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
begin
  select * into b from branches where id = w.branch_id;
  return query
    select x.slot, x.starts_at from (
      select s.slot, s.starts_at from public.booking_times(w.branch_id, w.day, w.service_ids, w.employee_id, false, w.option_ids) s
      where w.pets is null
      union all
      select s.slot, s.starts_at from public.pet_page_times(b, jsonb_build_object('pets', w.pets, 'how', 'after', 'employee_id', w.employee_id, 'date', w.day)) s
      where w.pets is not null) x
    where case w.part when 'morning' then x.slot between '05:00' and '11:59' when 'afternoon' then x.slot between '12:00' and '16:59'
                      when 'evening' then x.slot >= '17:00' or x.slot < '05:00' else true end
    order by x.starts_at;
end;
$$;

-- ── A time is free again ────────────────────────────────────────────────────────────────────────────────────────────
create function public.waitlist_wake(p_branch uuid, p_day date, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (select business_id from branches where id = p_branch);
  n int;
begin
  if p_day < public.branch_today(p_branch) or not public.plan_has(v_business, 'waitlist')
     or not exists (select 1 from waitlist where branch_id = p_branch and day = p_day and status = 'waiting') then
    return;
  end if;
  select count(*) into n
  from (select x from waitlist x where x.branch_id = p_branch and x.day = p_day and x.status = 'waiting' order by x.created_at limit 20) y
  where exists (select 1 from public.waitlist_times(y.x));
  if n > 0 then
    perform public.notify(v_business, p_branch, array['manager', 'cashier']::member_role[], 'waitlist_free', 'A time is free for the waitlist',
      n || ' waiting · ' || to_char(p_day, 'Dy DD Mon'), 'waitlist', null, jsonb_build_object('count', n, 'date', p_day),
      'waitlist:' || p_key, public.branch_day_end(p_branch, (p_day::timestamp + interval '12 hours') at time zone public.branch_tz(p_branch)), true, false);
  end if;
end;
$$;
create function public.on_time_freed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.waitlist_wake(old.branch_id, old.business_date, public.alert_key(new) || ':' || now());
  exception when others then
    -- The waitlist never stops a booking from being cancelled or moved.
    raise warning 'waitlist: %', sqlerrm;
  end;
  return null;
end;
$$;
create trigger zz_waitlist_time_freed after update on public.appointments for each row
  when (old.status = 'booked' and (new.status in ('cancelled', 'no_show') or (new.status = 'booked' and (new.scheduled_at is distinct from old.scheduled_at
        or new.employee_id is distinct from old.employee_id or new.duration_min < old.duration_min))))
  execute function public.on_time_freed();

-- Their booking is made, by the team or on the page: off the list.
create function public.on_waiting_booked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update waitlist set status = 'booked', appointment_id = new.id
  where branch_id = new.branch_id and customer_id = new.customer_id and day = new.business_date and status in ('waiting', 'offered');
  return null;
end;
$$;
create trigger zz_waitlist_booked after insert on public.appointments for each row
  when (new.customer_id is not null and new.import_id is null) execute function public.on_waiting_booked();

create function public.end_old_waitlist() returns int
language sql security definer set search_path = public as $$
  with x as (update waitlist w set status = 'ended' where w.status in ('waiting', 'offered') and w.day < public.branch_today(w.branch_id) returning 1)
  select count(*)::int from x
$$;
select cron.schedule('waitlist-end', '23 * * * *', $$select public.end_old_waitlist()$$);

-- ── On the booking page ─────────────────────────────────────────────────────────────────────────────────────────────
create function public.public_waitlist_join(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b branches := public.booking_branch(p ->> 'slug');
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_phone text;
  v_right text;
  v_language text := case when p ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p ->> 'language' end;
  v_day date := nullif(p ->> 'day', '')::date;
  v_part text := coalesce(nullif(p ->> 'part', ''), 'any');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_services uuid[] := public.json_ids(p -> 'service_ids');
  v_options uuid[] := public.json_ids(p -> 'option_ids');
  v_pets jsonb := case when jsonb_typeof(p -> 'pets') = 'array' then p -> 'pets' end;
  x jsonb;
  c customers;
  w waitlist;
begin
  if b.id is null or not coalesce((public.book_rules_json(b.id) ->> 'waitlist')::boolean, false) then
    raise exception 'booking_unavailable' using errcode = 'P0002';
  end if;
  perform 1 from branches where id = b.id for update;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  v_phone := public.phone_or_null(btrim(coalesce(p ->> 'phone', '')), (select country_code from businesses where id = b.business_id));
  if v_phone is null then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_right := right(regexp_replace(v_phone, '\D', '', 'g'), 9);
  if v_day is null or v_day < public.branch_today(b.id) or v_day > public.branch_today(b.id) + public.book_days(b.id)
     or v_part not in ('any', 'morning', 'afternoon', 'evening')
     or (v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if b.mode::text = 'pets' then
    v_services := '{}';
    v_options := '{}';
    if v_pets is null or public.pet_lengths(b.business_id, v_pets, false) is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    for x in select * from jsonb_array_elements(v_pets) loop
      perform public.check_options(b.business_id, public.json_ids(x -> 'service_ids'), public.json_ids(x -> 'option_ids'), false);
    end loop;
    -- Only what the times need, and the name the customer gave the pet.
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('service_ids', y -> 'service_ids', 'option_ids', y -> 'option_ids', 'size', y ->> 'size',
             'coat', y ->> 'coat', 'name', left(btrim(y ->> 'name'), 40)))) into v_pets from jsonb_array_elements(v_pets) y;
  else
    v_pets := null;
    if not exists (select 1 from public.visit_length(b.business_id, v_services, false, v_employee, '{}')) then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
    perform public.check_options(b.business_id, v_services, v_options, false);
  end if;
  -- Against floods, as with bookings.
  if (select count(*) from waitlist y join customers cu on cu.id = y.customer_id
      where y.business_id = b.business_id and y.status in ('waiting', 'offered') and y.day >= public.branch_today(b.id) and y.day <> v_day
        and right(regexp_replace(coalesce(cu.phone, ''), '\D', '', 'g'), 9) = v_right) >= 3 then
    raise exception 'too_many_bookings' using errcode = '22023';
  end if;
  if (select count(*) from waitlist y where y.branch_id = b.id and y.source = 'page' and y.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  select * into c from customers
  where business_id = b.business_id and merged_into is null and deleted_at is null
    and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = v_right
  order by last_visit_at desc nulls last, created_at desc limit 1;
  if c.id is null then
    insert into customers (business_id, name, phone, language) values (b.business_id, v_name, v_phone, v_language) returning * into c;
  end if;
  -- Once for a day: joining again changes what they wait for.
  select * into w from waitlist where branch_id = b.id and customer_id = c.id and day = v_day and status = 'waiting' order by created_at limit 1 for update;
  if w.id is null then
    insert into waitlist (business_id, branch_id, customer_id, service_ids, option_ids, pets, employee_id, day, part, source, language)
    values (b.business_id, b.id, c.id, v_services, v_options, v_pets, v_employee, v_day, v_part, 'page', coalesce(v_language, c.language))
    returning * into w;
    perform public.write_audit(b.business_id, b.id, null, 'create', 'waitlist', w.id, 'Joined the waitlist online: ' || c.name);
  else
    -- A new link for this phone, so the link given before can no longer be used by anyone else.
    update waitlist set service_ids = v_services, option_ids = v_options, pets = v_pets, employee_id = v_employee, part = v_part,
      token = public.new_booking_token() where id = w.id returning * into w;
  end if;
  return jsonb_build_object('token', w.token, 'day', w.day);
end;
$$;
create function public.public_waitlist_leave(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  update waitlist set status = 'left' where token = p_token and status in ('waiting', 'offered');
end;
$$;

-- ── The team ────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Who runs the waitlist: whoever books for everyone (the owner, managers, the front desk).
create function public.require_waitlist(p_branch uuid) returns members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'book');
begin
  if m.role = 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return m;
end;
$$;
create function public.waitlist_add(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_waitlist((p ->> 'branch_id')::uuid);
  b branches;
  v_customer uuid := public.customer_now(m.business_id, nullif(p ->> 'customer_id', '')::uuid);
  v_services uuid[] := public.json_ids(p -> 'service_ids');
  v_options uuid[] := public.json_ids(p -> 'option_ids');
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_day date := nullif(p ->> 'day', '')::date;
  v_pets jsonb;
  v_id uuid;
begin
  select * into b from branches where id = (p ->> 'branch_id')::uuid for update;
  if v_customer is null then
    raise exception 'customer_required' using errcode = '22023';
  end if;
  if v_day is null or v_day < public.branch_today(b.id) or v_day > public.branch_today(b.id) + 180
     or coalesce(nullif(p ->> 'part', ''), 'any') not in ('any', 'morning', 'afternoon', 'evening') or length(coalesce(p ->> 'note', '')) > 300
     or (v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = b.id and e.active)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if cardinality(v_services) = 0 then
    raise exception 'services_required' using errcode = '22023';
  end if;
  if b.mode::text = 'pets' then
    v_pets := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('service_ids', to_jsonb(v_services), 'option_ids', to_jsonb(v_options),
      'size', nullif(p ->> 'pet_size', ''), 'coat', nullif(p ->> 'pet_coat', ''), 'name', left(btrim(p ->> 'pet_name'), 40))));
    if public.pet_lengths(b.business_id, v_pets, false) is null then
      raise exception 'service_unavailable' using errcode = '22023';
    end if;
  elsif not exists (select 1 from public.visit_length(b.business_id, v_services, false, v_employee, '{}')) then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  perform public.check_options(b.business_id, v_services, v_options, false);
  insert into waitlist (business_id, branch_id, customer_id, service_ids, option_ids, pets, employee_id, day, part, note, source, created_by, language)
  values (b.business_id, b.id, v_customer, case when v_pets is null then v_services else '{}' end, case when v_pets is null then v_options else '{}' end,
          v_pets, v_employee, v_day, coalesce(nullif(p ->> 'part', ''), 'any'), nullif(btrim(p ->> 'note'), ''), 'team', m.id,
          (select language from customers where id = v_customer))
  returning id into v_id;
  perform public.write_audit(b.business_id, b.id, m.id, 'create', 'waitlist', v_id,
    'Added ' || (select name from customers where id = v_customer) || ' to the waitlist');
  return v_id;
end;
$$;

-- Everyone waiting from today on, with whether a time fits now (worked out for the first 60).
create function public.waitlist_open(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_waitlist(p_branch);
  v_phones boolean := public.sees_phones(m, p_branch);
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', y.w_id, 'customer_id', c.id, 'customer_name', c.name, 'phone', case when v_phones then c.phone end, 'language', coalesce((y.x).language, c.language),
      'service_ids', (y.x).service_ids, 'option_ids', (y.x).option_ids, 'pets', (y.x).pets,
      'services', coalesce((select jsonb_agg(s.name order by s.name) from services s
                            where s.id = any ((y.x).service_ids || (select coalesce(array_agg(z::uuid), '{}') from jsonb_array_elements(coalesce((y.x).pets, '[]')) q,
                                                                    jsonb_array_elements_text(q -> 'service_ids') z))), '[]'),
      'options', coalesce((select jsonb_agg(o.name order by o.name) from service_options o
                           where o.id = any ((y.x).option_ids || (select coalesce(array_agg(z::uuid), '{}') from jsonb_array_elements(coalesce((y.x).pets, '[]')) q,
                                                                  jsonb_array_elements_text(coalesce(q -> 'option_ids', '[]')) z))), '[]'),
      'employee_id', (y.x).employee_id, 'staff_name', e.full_name, 'day', (y.x).day, 'part', (y.x).part, 'note', (y.x).note,
      'status', (y.x).status, 'source', (y.x).source, 'offered_at', (y.x).offered_at, 'offered_time', (y.x).offered_time,
      'offered_by', (select display_name from members where id = (y.x).offered_by), 'created_at', (y.x).created_at,
      'fits', y.n <= 60 and exists (select 1 from public.waitlist_times(y.x)))
      order by (y.x).day, (y.x).created_at, y.w_id)
    from (select w as x, w.id as w_id, row_number() over (order by w.day, w.created_at) as n from waitlist w
          where w.branch_id = p_branch and w.status in ('waiting', 'offered') and w.day >= public.branch_today(p_branch)) y
    join customers c on c.id = (y.x).customer_id
    left join employees e on e.id = (y.x).employee_id), '[]');
end;
$$;
create function public.waitlist_free(p_id uuid) returns table (slot text, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  w waitlist;
begin
  select * into w from waitlist where id = p_id;
  if w.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.require_waitlist(w.branch_id);
  return query select * from public.waitlist_times(w);
end;
$$;
-- "Offer On WhatsApp" was opened with this time. The time is not held: whoever books it first has it.
create function public.waitlist_offer(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare
  w waitlist;
  m members;
begin
  select * into w from waitlist where id = p_id for update;
  if w.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_waitlist(w.branch_id);
  if w.status not in ('waiting', 'offered') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_at is null or not exists (select 1 from public.waitlist_times(w) t where t.starts_at = p_at) then
    raise exception 'slot_taken' using errcode = '23P01';
  end if;
  update waitlist set status = 'offered', offered_at = now(), offered_time = p_at, offered_by = m.id where id = w.id;
  perform public.write_audit(w.business_id, w.branch_id, m.id, 'update', 'waitlist', w.id,
    'Offered a time to ' || (select name from customers where id = w.customer_id) || ' from the waitlist');
end;
$$;
create function public.waitlist_remove(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  w waitlist;
  m members;
begin
  select * into w from waitlist where id = p_id for update;
  if w.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_waitlist(w.branch_id);
  if w.status not in ('waiting', 'offered') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  update waitlist set status = 'left' where id = w.id;
  perform public.write_audit(w.business_id, w.branch_id, m.id, 'update', 'waitlist', w.id,
    'Took ' || (select name from customers where id = w.customer_id) || ' off the waitlist');
end;
$$;

-- ── Records: the plan, a merge, a deletion, an export, the backup, a salon that closes ──────────────────────────────
select pg_temp.patch('public.plan_features_used(uuid)',
  $o$then 'home_service' end
$o$, $n$then 'home_service' end,
    case when exists (select 1 from service_staff_prices where business_id = p_business) then 'staff_prices' end,
    case when exists (select 1 from waitlist where business_id = p_business) then 'waitlist' end
$n$);
select pg_temp.patch('public.skip_locked_alert()',
  $o$when 'month_ready' then 'accounting' end;$o$, $n$when 'month_ready' then 'accounting'
    when 'waitlist_free' then 'waitlist' end;$n$);
select pg_temp.patch('public.merge_customers(uuid,uuid,uuid)',
  $o$  update booking_groups set customer_id = k.id where customer_id = d.id;$o$,
  $n$  update booking_groups set customer_id = k.id where customer_id = d.id;
  update waitlist set customer_id = k.id where customer_id = d.id;$n$);
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from customer_notes where customer_id = c.id;$o$, $n$  delete from customer_notes where customer_id = c.id;
  delete from waitlist where customer_id = c.id;$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from customer_notes where customer_id = c.id;$o$, $n$    delete from customer_notes where customer_id = c.id;
    delete from waitlist where customer_id = c.id;$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
  $o$      -- Release 4: their addresses and home visits.$o$,
  $n$      -- Release 7: the waitlist, and the add-ons of their bookings.
      'waitlist', (select coalesce(jsonb_agg(to_jsonb(x) - 'token' order by x.created_at), '[]'::jsonb) from waitlist x where x.customer_id = p_id),
      'appointment_options', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from appointment_options x
                              join appointments a on a.id = x.appointment_id where a.customer_id = p_id),
      -- Release 4: their addresses and home visits.$n$);
select pg_temp.patch('public.export_files()',
  $o$    -- Home Service (Release 4).$o$,
  $n$    -- Release 7: booking rules, add-ons, prices by person, the waitlist.
    ('booking_rules', null, null, 'branch_id'), ('service_option_groups', null, null, 'id'), ('service_options', null, null, 'id'),
    ('appointment_options', null, null, 'id'), ('service_staff_prices', null, null, 'service_id'), ('waitlist', null, null, 'id'),
    -- Home Service (Release 4).$n$);
select pg_temp.patch('public.purge_salon(uuid)',
  $o$  delete from appointment_services where appointment_id in (select a.id from appointments a where a.business_id = b.id);$o$,
  $n$  delete from waitlist where business_id = b.id;
  delete from appointment_options where business_id = b.id;
  delete from appointment_services where appointment_id in (select a.id from appointments a where a.business_id = b.id);
  delete from service_options where business_id = b.id;
  delete from service_option_groups where business_id = b.id;$n$);

revoke execute on function public.pet_page_times(branches, jsonb), public.waitlist_times(waitlist), public.waitlist_wake(uuid, date, text),
  public.on_time_freed(), public.on_waiting_booked(), public.end_old_waitlist(), public.require_waitlist(uuid) from public, anon, authenticated;
revoke execute on function public.public_waitlist_join(jsonb), public.public_waitlist_leave(text), public.waitlist_add(jsonb),
  public.waitlist_open(uuid), public.waitlist_free(uuid), public.waitlist_offer(uuid, timestamptz), public.waitlist_remove(uuid) from public, anon;
grant execute on function public.public_waitlist_join(jsonb), public.public_waitlist_leave(text) to anon, authenticated;
grant execute on function public.waitlist_add(jsonb), public.waitlist_open(uuid), public.waitlist_free(uuid),
  public.waitlist_offer(uuid, timestamptz), public.waitlist_remove(uuid) to authenticated;
