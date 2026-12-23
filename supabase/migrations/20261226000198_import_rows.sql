-- Release 5, Bring Your Data, part 5A, file 2 of 3: bringing the rows in.
-- The file is read on the owner's own device; only the rows it shows come here, at most 200 at a time. The same row sent
-- twice changes nothing, so an import carries on after a lost connection. Only the owner can import, or the Saloqo team
-- with a file the owner gave them (file 3). Nothing here touches money, stock or the books, and nothing is sent to anyone.

-- ── Who is importing ────────────────────────────────────────────────────────────────────────────────────────────────
-- The branch's owner; or someone of the Saloqo team for a request they opened. member is nothing for the team.
create function public.import_actor(p_branch uuid, p_request uuid, out business uuid, out member uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_request is null then
    member := (public.require_member(p_branch, array['owner']::member_role[])).id;
    business := (select b.business_id from branches b where b.id = p_branch);
    return;
  end if;
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select r.business_id into business from import_requests r
  where r.id = p_request and r.branch_id = p_branch and r.status = 'working'
    and exists (select 1 from import_file_reads f where f.request_id = r.id and f.admin_id = auth.uid());
  if business is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

-- What the matching step needs: the salon's country, currency and time zone, its services and its people.
create function public.import_lists(p_branch uuid, p_request uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a record := public.import_actor(p_branch, p_request);
begin
  return (select jsonb_build_object('business_id', bu.id, 'country_code', bu.country_code, 'currency', bu.currency,
      'timezone', public.branch_tz(p_branch), 'today', public.branch_today(p_branch),
      'allergies', bu.country_code <> 'QA',
      'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'price_minor', s.price_minor,
                     'duration_min', s.duration_min) order by s.name), '[]'::jsonb)
                   from services s where s.business_id = bu.id and s.status = 'active' and s.place in ('salon', 'both')),
      'categories', (select coalesce(jsonb_agg(c.name order by c.sort, c.name), '[]'::jsonb)
                     from service_categories c where c.business_id = bu.id and not c.archived),
      'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name) order by e.full_name), '[]'::jsonb)
                from employees e where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)))
    from businesses bu where bu.id = a.business);
end;
$$;

-- ── Finding a customer who is already here ──────────────────────────────────────────────────────────────────────────
-- By phone, then by email. The same name too: the same person. Another name: a question, never a guess (a mother and a
-- daughter often share a number). Without phone and email, a same name is a question as well.
create function public.import_match(p_business uuid, p_name text, p_phone text, p_email text)
returns table (found text, customer_id uuid, customer_name text)
language plpgsql stable security definer set search_path = public as $$
declare
  c customers;
begin
  if p_phone is not null then
    select * into c from customers x
    where x.business_id = p_business and x.merged_into is null and x.deleted_at is null and x.phone is not null
      and x.phone_digits = regexp_replace(p_phone, '\D', '', 'g')
    order by lower(x.name) = lower(p_name) desc, x.last_visit_at desc nulls last, x.created_at, x.id limit 1;
  end if;
  if c.id is null and p_email is not null then
    select * into c from customers x
    where x.business_id = p_business and x.merged_into is null and x.deleted_at is null and x.email = p_email
    order by lower(x.name) = lower(p_name) desc, x.last_visit_at desc nulls last, x.created_at, x.id limit 1;
  end if;
  if c.id is null and p_phone is null and p_email is null then
    select * into c from customers x
    where x.business_id = p_business and x.merged_into is null and x.deleted_at is null and lower(x.name) = lower(p_name)
    order by x.last_visit_at desc nulls last, x.created_at, x.id limit 1;
    if c.id is not null then
      return query select 'ask', c.id, c.name;
      return;
    end if;
  end if;
  if c.id is null then
    return query select 'new', null::uuid, null::text;
  else
    return query select case when lower(c.name) = lower(p_name) then 'same' else 'ask' end, c.id, c.name;
  end if;
end;
$$;

-- A fingerprint of a record as it is now. If it differs later, someone worked on it, and Undo leaves it alone.
create function public.import_mark(p_table text, p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select case p_table
    when 'customers' then (select md5(jsonb_build_array(c.name, c.phone, c.email, c.birthday, c.notes, c.preferences, c.allergies,
        c.tags, c.risk_flags, c.marketing_opt_in, c.language, c.preferred_employee_id, c.visit_count, c.no_show_count,
        c.merged_into, c.deleted_at)::text) from customers c where c.id = p_id)
    when 'services' then (select md5(jsonb_build_array(s.category_id, s.name, s.translations, s.price_minor, s.duration_min,
        s.buffer_min, s.requires_room, s.requires_patch_test, s.status, s.tax_category, s.place, s.home_price_minor,
        s.home_duration_min)::text) from services s where s.id = p_id)
    when 'service_categories' then (select md5(jsonb_build_array(g.name, g.icon, g.translations, g.archived)::text)
        from service_categories g where g.id = p_id)
    when 'appointments' then (select md5(jsonb_build_array(a.status, a.scheduled_at, a.duration_min, a.employee_id, a.room_id,
        a.notes, a.deposit_minor, a.sale_id, a.updated_at)::text) from appointments a where a.id = p_id)
  end
$$;

-- ── One customer ────────────────────────────────────────────────────────────────────────────────────────────────────
-- r: name, phone, email, birthday, notes, allergies, tags, offers; decision 'new' or 'merge' (with customer_id) when the
-- owner has answered. Returns {result: added | filled | same | ask, customer_id, name}. A wrong box stops the row.
create function public.import_customer(i public.imports, p_member uuid, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_country text := (select country_code from businesses where id = i.business_id);
  v_name text := btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g'));
  v_phone text;
  v_email text := nullif(lower(btrim(coalesce(r ->> 'email', ''))), '');
  v_birthday date;
  v_notes text := nullif(btrim(coalesce(r ->> 'notes', '')), '');
  v_allergies text := case when v_country <> 'QA' then nullif(btrim(coalesce(r ->> 'allergies', '')), '') end;
  v_tags text[] := case when jsonb_typeof(r -> 'tags') = 'array' then array(select btrim(x) from jsonb_array_elements_text(r -> 'tags') x
                                                                          where btrim(x) <> '') else '{}' end;
  v_offers boolean := i.offers_ok and coalesce((r ->> 'offers')::boolean, false);
  v_decision text := nullif(r ->> 'decision', '');
  m record;
  c customers;
  v_filled jsonb := '{}';
begin
  if v_name = '' then
    raise exception 'name_required' using errcode = '22023';
  elsif length(v_name) > 80 then
    raise exception 'name_too_long' using errcode = '22023';
  end if;
  v_phone := public.normalize_phone(r ->> 'phone', v_country);   -- the same check as everywhere: invalid_phone
  if v_email is not null and not public.email_ok(v_email) then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if coalesce(r ->> 'birthday', '') <> '' then
    if not pg_input_is_valid(r ->> 'birthday', 'date') or (r ->> 'birthday') !~ '^\d{4}-\d\d-\d\d$'
       or (r ->> 'birthday')::date not between '1900-01-01' and (now() + interval '1 day')::date then
      raise exception 'invalid_birthday' using errcode = '22023';
    end if;
    v_birthday := (r ->> 'birthday')::date;
  end if;
  if length(v_notes) > 2000 or length(v_allergies) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  if not public.tags_ok(v_tags) then
    raise exception 'invalid_tags' using errcode = '22023';
  end if;

  if v_decision = 'merge' then
    select * into c from customers where id = public.customer_now(i.business_id, (r ->> 'customer_id')::uuid) for update;
    if c.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  elsif v_decision is null then
    select * into m from public.import_match(i.business_id, v_name, v_phone, v_email);
    if m.found = 'ask' then
      return jsonb_build_object('result', 'ask', 'customer_id', m.customer_id, 'name', m.customer_name);
    elsif m.found = 'same' then
      select * into c from customers where id = m.customer_id for update;
    end if;
  elsif v_decision <> 'new' then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;

  if c.id is null then
    insert into customers (business_id, name, phone, email, birthday, notes, allergies, tags, risk_flags, marketing_opt_in, created_by)
    values (i.business_id, v_name, v_phone, v_email, v_birthday, v_notes, v_allergies, v_tags,
            case when v_allergies is null then '{}' else array['allergy'] end, v_offers, p_member)
    returning * into c;
    insert into import_rows (import_id, row_no, table_name, record_id, result, mark)
    values (i.id, p_row, 'customers', c.id, 'added', public.import_mark('customers', c.id));
    return jsonb_build_object('result', 'added', 'customer_id', c.id, 'name', c.name);
  end if;

  -- Already here: Saloqo wins. Only empty boxes are filled, and notes are added below. Offers are never turned on.
  if c.phone is null and v_phone is not null then v_filled := v_filled || jsonb_build_object('phone', md5(v_phone)); end if;
  if c.email is null and v_email is not null then v_filled := v_filled || jsonb_build_object('email', md5(v_email)); end if;
  if c.birthday is null and v_birthday is not null then v_filled := v_filled || jsonb_build_object('birthday', md5(v_birthday::text)); end if;
  if c.allergies is null and v_allergies is not null then
    v_filled := v_filled || jsonb_build_object('allergies', md5(v_allergies), 'flag', not ('allergy' = any (c.risk_flags)));
  end if;
  if c.tags = '{}' and v_tags <> '{}' then v_filled := v_filled || jsonb_build_object('tags', true); end if;
  if v_notes is not null and strpos(coalesce(c.notes, ''), v_notes) = 0 then
    -- How long the notes were before: Undo cuts back to there, if nobody has written in them since.
    v_filled := v_filled || jsonb_build_object('notes_before', case when c.notes is null then -1 else length(c.notes) end);
  end if;
  if v_filled = '{}' then
    insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'customers', c.id, 'same');
    return jsonb_build_object('result', 'same', 'customer_id', c.id, 'name', c.name);
  end if;
  update customers set
    phone = coalesce(phone, v_phone), email = coalesce(email, v_email), birthday = coalesce(birthday, v_birthday),
    allergies = coalesce(allergies, v_allergies),
    risk_flags = case when v_filled @> '{"flag": true}' then risk_flags || array['allergy'] else risk_flags end,
    tags = case when v_filled ? 'tags' then v_tags else tags end,
    notes = case when v_filled ? 'notes_before' then concat_ws(E'\n', notes, v_notes) else notes end
  where id = c.id
  returning * into c;
  v_filled := v_filled || case when v_filled ? 'tags' then jsonb_build_object('tags', md5(c.tags::text)) else '{}' end
                       || case when v_filled ? 'notes_before' then jsonb_build_object('notes', md5(c.notes)) else '{}' end;
  insert into import_rows (import_id, row_no, table_name, record_id, result, filled)
  values (i.id, p_row, 'customers', c.id, 'filled', v_filled);
  -- Made by an earlier row of this same import: still only this import's work.
  update import_rows set mark = public.import_mark('customers', c.id)
  where import_id = i.id and table_name = 'customers' and record_id = c.id and result = 'added';
  return jsonb_build_object('result', 'filled', 'customer_id', c.id, 'name', c.name);
end;
$$;

-- ── One service ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- r: name, category, price_minor, duration_min (may be empty). The same name at the same price is already here; at another
-- price it is a question: decision 'new' adds it beside the old one, 'keep' leaves it out. A price here is never replaced.
create function public.import_service(i public.imports, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g'));
  v_category text := btrim(regexp_replace(coalesce(r ->> 'category', ''), '\s+', ' ', 'g'));
  v_price bigint;
  v_minutes int;
  v_decision text := nullif(r ->> 'decision', '');
  s services;
  v_cat uuid;
begin
  if v_name = '' then
    raise exception 'name_required' using errcode = '22023';
  elsif length(v_name) > 60 or length(v_category) > 40 then
    raise exception 'name_too_long' using errcode = '22023';
  elsif v_category = '' then
    raise exception 'category_required' using errcode = '22023';
  elsif coalesce(r ->> 'price_minor', '') !~ '^\d{1,12}$' then
    raise exception 'invalid_amount' using errcode = '22023';
  elsif coalesce(nullif(r ->> 'duration_min', ''), '30') !~ '^\d{1,4}$'
        or coalesce(nullif(r ->> 'duration_min', '')::int, 30) not between 5 and 600 then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  v_price := (r ->> 'price_minor')::bigint;
  v_minutes := nullif(r ->> 'duration_min', '')::int;

  select * into s from services x where x.business_id = i.business_id and x.status = 'active' and lower(x.name) = lower(v_name)
  order by x.price_minor = v_price desc, x.created_at, x.id limit 1;
  if s.id is not null and v_decision is distinct from 'new' then
    if s.price_minor <> v_price and v_decision is null then
      return jsonb_build_object('result', 'ask', 'service_id', s.id, 'name', s.name, 'price_minor', s.price_minor,
                                'duration_min', s.duration_min);
    end if;
    insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'services', s.id, 'same');
    return jsonb_build_object('result', 'same', 'service_id', s.id, 'name', s.name);
  end if;

  select g.id into v_cat from service_categories g
  where g.business_id = i.business_id and not g.archived and lower(g.name) = lower(v_category);
  if v_cat is null then
    insert into service_categories (business_id, name, sort)
    values (i.business_id, v_category,
            (select coalesce(max(g.sort), 0) + 1 from service_categories g where g.business_id = i.business_id))
    returning id into v_cat;
    insert into import_rows (import_id, row_no, table_name, record_id, result, mark)
    values (i.id, p_row, 'service_categories', v_cat, 'added', public.import_mark('service_categories', v_cat));
  end if;
  insert into services (business_id, category_id, name, price_minor, duration_min)
  values (i.business_id, v_cat, v_name, v_price, v_minutes) returning * into s;
  insert into import_rows (import_id, row_no, table_name, record_id, result, mark)
  values (i.id, p_row, 'services', s.id, 'added', public.import_mark('services', s.id));
  update businesses set services_checked_at = now() where id = i.business_id and services_checked_at is null;
  return jsonb_build_object('result', 'added', 'service_id', s.id, 'name', s.name);
end;
$$;

-- ── One booking ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- Why a time does not fit, or nothing. The same rules as a new booking.
create function public.import_clash(p_branch uuid, p_employee uuid, p_at timestamptz, p_minutes int) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_employee is not null then
    if exists (select 1 from appointments a
               where a.branch_id = p_branch and a.employee_id = p_employee and a.status in ('booked', 'waiting', 'in_progress')
                 and public.visits_clash(a.scheduled_at, a.duration_min, public.travel_before(a.id), public.travel_after(a.id),
                                         p_at, p_minutes, 0, 0)) then
      return 'slot_taken';
    end if;
    if public.on_leave(p_employee, public.business_day(p_branch, p_at), public.day_minute(p_branch, p_at),
                       public.day_minute(p_branch, p_at) + p_minutes) then
      return 'on_leave';
    end if;
  end if;
  return case public.hours_problem(p_branch, p_employee, p_at, p_minutes)
           when 'closed' then 'salon_closed' when 'break' then 'salon_break' when 'hours' then 'outside_hours'
           when 'staff' then 'outside_hours' end;
end;
$$;

-- r: at ('2027-01-05 14:30', the branch's own clock), customer {as above}, notes, price_minor.
-- Later than now: service_ids, employee_id (may be empty), duration_min; it goes on the calendar. decision 'keep' books it
-- although the time does not fit. Earlier: what, staff; it goes into the customer's history only.
create function public.import_booking(i public.imports, p_member uuid, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_when text := replace(coalesce(r ->> 'at', ''), 'T', ' ');
  v_at timestamptz;
  v_services uuid[];
  v_employee uuid := nullif(r ->> 'employee_id', '')::uuid;
  v_minutes int;
  v_price bigint;
  v_notes text := nullif(btrim(coalesce(r ->> 'notes', '')), '');
  v_what text := nullif(btrim(coalesce(r ->> 'what', '')), '');
  v_staff text := nullif(btrim(coalesce(r ->> 'staff', '')), '');
  v_clash text;
  v_room uuid;
  v_need_room boolean;
  c jsonb;
  v_customer uuid;
  v_id uuid;
begin
  if v_when !~ '^\d{4}-\d\d-\d\d \d\d:\d\d$' or not pg_input_is_valid(v_when, 'timestamp') then
    raise exception 'invalid_time' using errcode = '22023';
  end if;
  v_at := v_when::timestamp at time zone public.branch_tz_on(i.branch_id, left(v_when, 10)::date);
  if v_at > now() + interval '2 years' or v_at < '2000-01-01' then
    raise exception 'invalid_time' using errcode = '22023';
  end if;
  if coalesce(r ->> 'price_minor', '0') !~ '^\d{1,12}$' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_price := nullif(r ->> 'price_minor', '')::bigint;

  if v_at <= now() then
    if length(v_what) > 200 or length(v_staff) > 80 then
      raise exception 'too_long' using errcode = '22023';
    end if;
    c := public.import_customer(i, p_member, p_row, coalesce(r -> 'customer', '{}'));
    if c ->> 'result' = 'ask' then
      return c;
    end if;
    v_customer := (c ->> 'customer_id')::uuid;
    select o.id into v_id from old_visits o
    where o.customer_id = v_customer and o.visited_on = left(v_when, 10)::date and o.what is not distinct from v_what
      and not exists (select 1 from import_rows x where x.import_id = i.id and x.table_name = 'old_visits' and x.record_id = o.id)
    limit 1;
    if v_id is not null then
      insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'old_visits', v_id, 'same');
      return jsonb_build_object('result', 'same', 'visit', 'past');
    end if;
    insert into old_visits (business_id, branch_id, customer_id, import_id, visited_on, what, staff_name, amount_minor)
    values (i.business_id, i.branch_id, v_customer, i.id, left(v_when, 10)::date, v_what, v_staff, v_price)
    returning id into v_id;
    insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'old_visits', v_id, 'added');
    return jsonb_build_object('result', 'added', 'visit', 'past', 'customer', c ->> 'result');
  end if;

  v_services := case when jsonb_typeof(r -> 'service_ids') = 'array'
                     then array(select distinct x::uuid from jsonb_array_elements_text(r -> 'service_ids') x) else '{}' end;
  if cardinality(v_services) = 0 then
    raise exception 'services_required' using errcode = '22023';
  end if;
  select l.minutes, l.needs_room into v_minutes, v_need_room from public.booking_length(i.business_id, v_services) l;
  if v_minutes is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  if coalesce(r ->> 'duration_min', '') <> '' then
    if (r ->> 'duration_min') !~ '^\d{1,4}$' or (r ->> 'duration_min')::int not between 5 and 720 then
      raise exception 'invalid_duration' using errcode = '22023';
    end if;
    v_minutes := (r ->> 'duration_min')::int;
  end if;
  if v_employee is not null and not exists (select 1 from employees e where e.id = v_employee and e.branch_id = i.branch_id and e.active) then
    raise exception 'staff_not_found' using errcode = '22023';
  end if;
  if length(v_notes) > 500 then
    raise exception 'too_long' using errcode = '22023';
  end if;

  c := public.import_customer(i, p_member, p_row, coalesce(r -> 'customer', '{}'));
  if c ->> 'result' = 'ask' then
    return c;
  end if;
  v_customer := (c ->> 'customer_id')::uuid;
  -- The same booking, brought in before or already typed by hand.
  select a.id into v_id from appointments a
  where a.branch_id = i.branch_id and a.customer_id = v_customer and a.scheduled_at = v_at and a.status in ('booked', 'waiting', 'in_progress')
  limit 1;
  if v_id is not null then
    insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'appointments', v_id, 'same');
    return jsonb_build_object('result', 'same', 'visit', 'coming');
  end if;
  v_clash := public.import_clash(i.branch_id, v_employee, v_at, v_minutes);
  if v_clash is not null and r ->> 'decision' is distinct from 'keep' then
    -- Undone by the caller: a customer is not made for a booking that is still a question.
    raise exception '%', v_clash using errcode = 'PT409';
  end if;
  if v_need_room and public.mode_uses_rooms((select mode from branches where id = i.branch_id)) then
    v_room := public.free_room(i.branch_id, v_at, v_minutes);
  end if;
  insert into appointments (business_id, branch_id, customer_id, customer_name, source, status, scheduled_at, business_date,
                            duration_min, employee_id, room_id, notes, created_by, import_id)
  select i.business_id, i.branch_id, v_customer, cu.name, 'staff', 'booked', v_at, public.business_day(i.branch_id, v_at),
         v_minutes, v_employee, v_room, v_notes, p_member, i.id
  from customers cu where cu.id = v_customer
  returning id into v_id;
  -- One service: the price the customer was told in the old app. Several: the salon's prices, as the file has one total.
  insert into appointment_services (appointment_id, service_id, name_snapshot, employee_id, duration_min, price_minor)
  select v_id, s.id, s.name, v_employee, coalesce(s.duration_min, 0),
         case when cardinality(v_services) = 1 then coalesce(v_price, s.price_minor) else s.price_minor end
  from services s where s.id = any (v_services);
  insert into import_rows (import_id, row_no, table_name, record_id, result, mark)
  values (i.id, p_row, 'appointments', v_id, 'added', public.import_mark('appointments', v_id));
  return jsonb_build_object('result', 'added', 'visit', 'coming', 'customer', c ->> 'result', 'clash', v_clash,
                            'needs_room', coalesce(v_need_room, false) and v_room is null
                                          and public.mode_uses_rooms((select mode from branches where id = i.branch_id)));
end;
$$;

-- ── The rows ────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Up to 200 rows, each on its own: a wrong one is reported and the rest go in. Returns one line per row:
-- {row, result: added | filled | same | ask | clash | problem | already, reason, ...}.
create function public.import_run(i public.imports, p_member uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  v_row int;
  v_one jsonb;
  v_rule text;
  v_out jsonb := '[]';
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;
  for r in select x from jsonb_array_elements(p_rows) x loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'row', '') !~ '^\d{1,4}$' or (r ->> 'row')::int not between 1 and i.rows_total then
      raise exception 'invalid_rows' using errcode = '22023';
    end if;
    v_row := (r ->> 'row')::int;
    if exists (select 1 from import_rows x where x.import_id = i.id and x.row_no = v_row) then
      v_one := jsonb_build_object('result', 'already');
    else
      begin
        v_one := case i.kind when 'customers' then public.import_customer(i, p_member, v_row, r)
                             when 'services' then public.import_service(i, v_row, r)
                             when 'bookings' then public.import_booking(i, p_member, v_row, r) end;
      exception
        when sqlstate 'PT409' then
          v_one := jsonb_build_object('result', 'clash', 'reason', sqlerrm);
        when sqlstate '22023' or sqlstate 'P0002' or invalid_text_representation then
          v_one := jsonb_build_object('result', 'problem',
                     'reason', case when sqlstate = '22P02' then 'invalid_rows' else split_part(sqlerrm, ':', 1) end);
        -- A rule of a table that no check above knows (or a record someone removed this very moment): this row stays out,
        -- the rest go in. The log gets the rule's name, never what was in the row. Anything else, such as an ended plan,
        -- a missing right or a fault of our own, is not about the row and still stops the import.
        when check_violation or unique_violation or foreign_key_violation or exclusion_violation
             or numeric_value_out_of_range or string_data_right_truncation then
          get stacked diagnostics v_rule = constraint_name;
          raise warning 'import %, row %: % %', i.id, v_row, sqlstate, v_rule;
          v_one := jsonb_build_object('result', 'problem', 'reason', 'not_saved');
      end;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('row', v_row) || v_one);
  end loop;
  return v_out;
end;
$$;

-- Start, or carry on with the same file. p: branch_id, kind, source, rows, file_mark, currency, offers_ok, request_id.
create function public.import_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  v_request uuid := nullif(p ->> 'request_id', '')::uuid;
  a record := public.import_actor(v_branch, v_request);
  v_kind text := coalesce(p ->> 'kind', '');
  v_source text := coalesce(p ->> 'source', '');
  v_mark text := nullif(p ->> 'file_mark', '');
  i imports;
begin
  perform 1 from businesses where id = a.business for update;
  if v_kind not in ('customers', 'services', 'bookings') or v_source not in ('fresha', 'booksy', 'file', 'contacts')
     or (v_source = 'contacts' and v_kind <> 'customers') or v_mark !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_import' using errcode = '22023';
  end if;
  if coalesce(p ->> 'rows', '') !~ '^\d{1,6}$' or (p ->> 'rows')::int = 0 then
    raise exception 'no_rows' using errcode = '22023';
  elsif (p ->> 'rows')::int > 5000 then
    raise exception 'too_many_rows' using errcode = '22023';
  end if;
  -- Prices in another currency than the salon's: nothing is converted.
  if coalesce(p ->> 'currency', '') <> '' and upper(p ->> 'currency') <> (select currency from businesses where id = a.business) then
    raise exception 'currency_differs' using errcode = '22023';
  end if;
  select * into i from imports x where x.business_id = a.business and x.status = 'running';
  if i.id is not null then
    if i.branch_id = v_branch and i.kind = v_kind and i.file_mark = v_mark and i.rows_total = (p ->> 'rows')::int
       and i.request_id is not distinct from v_request then
      return jsonb_build_object('import_id', i.id, 'next_row', i.last_row + 1);
    end if;
    raise exception 'import_running' using errcode = '22023';
  end if;
  insert into imports (business_id, branch_id, kind, source, request_id, rows_total, file_mark, offers_ok, created_by)
  values (a.business, v_branch, v_kind, v_source, v_request, (p ->> 'rows')::int, v_mark,
          coalesce((p ->> 'offers_ok')::boolean, false), a.member)
  returning * into i;
  return jsonb_build_object('import_id', i.id, 'next_row', 1);
end;
$$;

-- The preview: the real import of these rows, undone again straight away. So the preview and the import can't differ.
create function public.import_preview(p jsonb, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a record := public.import_actor((p ->> 'branch_id')::uuid, nullif(p ->> 'request_id', '')::uuid);
  v_id uuid;
  i imports;
  v_out jsonb;
begin
  begin
    perform set_config('saloqo.quiet', 'on', true);
    v_id := (public.import_start(p - 'file_mark') ->> 'import_id')::uuid;
    select * into i from imports where id = v_id;
    v_out := public.import_run(i, a.member, p_rows);
    raise exception 'preview' using errcode = 'PT200';
  exception when sqlstate 'PT200' then
    null;
  end;
  return v_out;
end;
$$;

create function public.import_rows_add(p_import uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  i imports;
  a record;
  v_out jsonb;
begin
  select * into i from imports where id = p_import for update;
  if i.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  a := public.import_actor(i.branch_id, i.request_id);
  if i.status <> 'running' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform set_config('saloqo.quiet', 'on', true);
  v_out := public.import_run(i, a.member, p_rows);
  update imports set last_row = greatest(last_row, (select max((x ->> 'row')::int) from jsonb_array_elements(v_out) x)) where id = i.id;
  perform set_config('saloqo.quiet', 'off', true);
  perform public.import_tell(i);
  return v_out;
end;
$$;

-- One word to the salon's open phones: read these again.
create function public.import_tell(i public.imports) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('table', 'customers', 'op', 'UPDATE'), 'change', 'business:' || i.business_id, true);
  if i.kind = 'services' then
    perform realtime.send(jsonb_build_object('table', 'services', 'op', 'UPDATE'), 'change', 'business:' || i.business_id, true);
  elsif i.kind = 'bookings' then
    perform realtime.send(jsonb_build_object('table', 'appointments', 'op', 'UPDATE'), 'change', 'branch:' || i.branch_id, true);
  end if;
end;
$$;

-- The end: the counts, one line in the activity log, and 7 days to undo. Rows never sent count as left out.
create function public.import_finish(p_import uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  i imports;
  a record;
  v jsonb;
begin
  select * into i from imports where id = p_import for update;
  if i.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  a := public.import_actor(i.branch_id, i.request_id);
  if i.status <> 'running' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select jsonb_build_object('rows', i.rows_total, 'left_out', i.rows_total - count(distinct x.row_no),
      'customers_added', count(*) filter (where x.table_name = 'customers' and x.result = 'added'),
      'customers_filled', count(distinct x.record_id) filter (where x.table_name = 'customers' and x.result = 'filled'),
      'services_added', count(*) filter (where x.table_name = 'services' and x.result = 'added'),
      'bookings_added', count(*) filter (where x.table_name = 'appointments' and x.result = 'added'),
      'visits_added', count(*) filter (where x.table_name = 'old_visits' and x.result = 'added'),
      'already_here', count(distinct x.row_no) filter (where x.result = 'same'
                                                         and x.table_name = case i.kind when 'customers' then 'customers'
                                                           when 'services' then 'services' else x.table_name end
                                                         and (i.kind <> 'bookings' or x.table_name in ('appointments', 'old_visits'))))
    into v from import_rows x where x.import_id = i.id;
  update imports set status = 'done', counts = v, finished_at = now(), undo_until = now() + interval '7 days' where id = i.id;
  perform public.write_audit(i.business_id, i.branch_id, a.member, 'import', 'import', i.id,
    case when i.request_id is null then 'Imported ' else 'The Saloqo team imported ' end
    || case i.kind when 'customers' then 'customers: ' || (v ->> 'customers_added')
                   when 'services' then 'services: ' || (v ->> 'services_added')
                   else 'bookings: ' || (v ->> 'bookings_added') || ' and past visits: ' || (v ->> 'visits_added') end
    || ', from ' || i.rows_total || ' rows', null, v || jsonb_build_object('source', i.source, 'offers_ok', i.offers_ok));
  return v;
end;
$$;

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────────────────
revoke execute on function public.import_actor(uuid, uuid), public.import_match(uuid, text, text, text),
  public.import_mark(text, uuid), public.import_customer(public.imports, uuid, int, jsonb),
  public.import_service(public.imports, int, jsonb), public.import_clash(uuid, uuid, timestamptz, int),
  public.import_booking(public.imports, uuid, int, jsonb), public.import_run(public.imports, uuid, jsonb),
  public.import_tell(public.imports) from public, anon, authenticated;
revoke execute on function public.import_lists(uuid, uuid), public.import_start(jsonb), public.import_preview(jsonb, jsonb),
  public.import_rows_add(uuid, jsonb), public.import_finish(uuid) from public, anon;
grant execute on function public.import_lists(uuid, uuid), public.import_start(jsonb), public.import_preview(jsonb, jsonb),
  public.import_rows_add(uuid, jsonb), public.import_finish(uuid) to authenticated;
