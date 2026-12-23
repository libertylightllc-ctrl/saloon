-- Release 6A, file 5 of 5: one payment for all pets, packages by size, pet names on receipts, and pets in merging,
-- deleting, the data requests and the backup. A sale without pets runs the same lines and writes the same books as today.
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
  execute v_def;
end;
$patch$;

-- ── One payment ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- Which pet a line was for. The name is not copied: it is read from the pet, so erasing the customer clears receipts too.
alter table public.sale_lines add column pet_id uuid references public.pets (id);
create index sale_lines_pet on public.sale_lines (pet_id) where pet_id is not null;
-- The sizes a package covers; empty = every size. The customer's copy keeps what was sold.
alter table public.package_items add column sizes text[]
  check (cardinality(sizes) between 1 and 4 and sizes <@ array['small', 'medium', 'large', 'giant']);
alter table public.customer_package_items add column sizes text[]
  check (cardinality(sizes) between 1 and 4 and sizes <@ array['small', 'medium', 'large', 'giant']);

-- Today's checkout takes the group's bookings ("appointment_ids") and a line's own booking or pet. It stays one sale with
-- today's money rules: nothing about totals, tax, payments or journal lines is touched here.
select pg_temp.patch('public.create_sale(jsonb)',
$o$  v_stylist_cash bigint := 0;
begin$o$,
$n$  v_stylist_cash bigint := 0;
  -- Release 6: a pet salon, the bookings paid together, and the line's booking, pet, size and coat.
  v_pets boolean := false;
  v_group uuid[] := '{}';
  v_line_appt uuid;
  v_pet uuid;
  v_size text;
  v_coat text;
begin$n$,
$o$  if nullif(p ->> 'appointment_id', '') is not null then
    select * into a from appointments$o$,
$n$  if jsonb_typeof(p -> 'appointment_ids') = 'array' and jsonb_array_length(p -> 'appointment_ids') > 0 then
    v_group := array(select distinct x::uuid from jsonb_array_elements_text(p -> 'appointment_ids') x);
    perform 1 from appointments where id = any (v_group) for update;
    -- The booking that holds the group's deposit leads, so the deposit is used on this bill.
    p := p || jsonb_build_object('appointment_id', (select id from appointments where id = any (v_group)
                                                    order by (deposit_status = 'held') desc, scheduled_at, id limit 1));
  end if;
  if nullif(p ->> 'appointment_id', '') is not null then
    select * into a from appointments$n$,
$o$  if a.id is not null then
    select * into hv from home_visits where appointment_id = a.id;
  end if;$o$,
$n$  if a.id is not null then
    select * into hv from home_visits where appointment_id = a.id;
  end if;
  v_pets := b.mode::text = 'pets';
  if cardinality(v_group) > 0 then
    if a.id is null or a.group_id is null
       or (select count(*) from appointments x where x.id = any (v_group) and x.group_id = a.group_id and x.branch_id = v_branch
             and x.status in ('booked', 'waiting', 'in_progress')) <> cardinality(v_group) then
      raise exception 'invalid_group' using errcode = '22023';
    end if;
    -- A groomer's sale is in their own name, so they can't take the payment of another groomer's pet.
    if m.role = 'staff' and exists (select 1 from appointments x where x.id = any (v_group) and x.employee_id is not null
                                      and x.employee_id not in (select e.id from employees e where e.member_id = m.id)) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;$n$,
$o$    value bigint, from_line int
  ) on commit drop;$o$,
$n$    value bigint, from_line int,
    pet_id uuid, pet_size text  -- Release 6
  ) on commit drop;$n$,
$o$    if v_kind = 'service' then
      select * into v_service from services$o$,
$n$    v_line_appt := coalesce(nullif(l ->> 'appointment_id', '')::uuid, a.id);
    if v_line_appt is distinct from a.id and (v_line_appt is null or not v_line_appt = any (v_group)) then
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    v_pet := null;
    v_size := null;
    v_coat := null;
    if v_pets then
      select x.pet_id, x.pet_size, x.pet_coat into v_pet, v_size, v_coat from appointments x where x.id = v_line_appt;
      if v_pet is null and nullif(l ->> 'pet_id', '') is not null then
        select x.id, x.size, x.coat into v_pet, v_size, v_coat from pets x
        where x.id = (l ->> 'pet_id')::uuid and x.customer_id = v_customer.id;
        if v_pet is null then
          raise exception 'not_found' using errcode = 'P0002';
        end if;
      end if;
      if v_line_appt is null then
        v_size := coalesce(nullif(l ->> 'pet_size', ''), v_size);
        v_coat := coalesce(nullif(l ->> 'pet_coat', ''), v_coat);
      end if;
    end if;
    if v_kind = 'service' then
      select * into v_service from services$n$,
$o$then v_service.home_price_minor end, v_service.price_minor);$o$,
$n$then v_service.home_price_minor end, v_service.price_minor);
      if v_pets then
        select x.price_minor into v_catalog from public.pet_price(v_service.id, v_size, v_coat) x;
      end if;$n$,
$o$where x.appointment_id = a.id and x.service_id = v_service.id$o$,
$n$where x.appointment_id = v_line_appt and x.service_id = v_service.id$n$,
$o$                            else coalesce(nullif(l ->> 'employee_id', '')::uuid, v_default_employee) end;$o$,
$n$                            else coalesce(nullif(l ->> 'employee_id', '')::uuid,
                                          case when cardinality(v_group) > 0 then (select x.employee_id from appointments x where x.id = v_line_appt) end,
                                          v_default_employee) end;$n$,
$o$                             from_line, own_discount, benefit)
    values (v_idx, v_kind$o$,
$n$                             from_line, own_discount, benefit, pet_id, pet_size)
    values (v_idx, v_kind$n$,
$o$            case when v_off_id is not null then 'membership_off' end);$o$,
$n$            case when v_off_id is not null then 'membership_off' end, v_pet, v_size);$n$,
$o$    if ci.id is null or ci.sessions - ci.used - ci.refunded - ci.expired < 1 then$o$,
$n$    if ci.sizes is not null and (pl.pet_size is null or not pl.pet_size = any (ci.sizes)) then
      raise exception 'package_size' using errcode = '22023';
    end if;
    if ci.id is null or ci.sessions - ci.used - ci.refunded - ci.expired < 1 then$n$,
$o$    insert into customer_package_items (customer_package_id, service_id, name, sessions, value_minor, tax_minor, tax_codes)$o$,
$n$    insert into customer_package_items (customer_package_id, service_id, name, sessions, value_minor, tax_minor, tax_codes, sizes)$n$,
$o$           coalesce(v_tax #> array['lines', (tp2.pidx - 1)::text, 'codes'], '[]')
    from _tax_parts tp2$o$,
$n$           coalesce(v_tax #> array['lines', (tp2.pidx - 1)::text, 'codes'], '[]'),
           (select pi.sizes from package_items pi where pi.package_id = pl.package_id and pi.service_id = tp2.service_id)
    from _tax_parts tp2$n$,
$o$                          membership_period_id, value_minor, benefit)
  select v_sale, kind$o$,
$n$                          membership_period_id, value_minor, benefit, pet_id)
  select v_sale, kind$n$,
$o$         customer_package_item_id, customer_membership_id, membership_period_id, value, benefit
  from _sale_lines order by idx;$o$,
$n$         customer_package_item_id, customer_membership_id, membership_period_id, value, benefit, pet_id
  from _sale_lines order by idx;$n$,
$o$    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id;$o$,
$n$    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id;
    update appointments set status = 'completed', completed_at = now(), sale_id = v_sale, updated_at = now(),
      started_at = coalesce(started_at, now())
    where id = any (v_group) and id <> a.id;$n$,
-- The salon's usual kind of service, for lines typed at the till, travel and memberships: "other service", as for ladies.
$o$                       case when b.mode in ('ladies', 'wellness') then 'other_service' else 'hair_service' end);$o$,
$n$                       case when b.mode::text in ('ladies', 'wellness', 'pets') then 'other_service' else 'hair_service' end);$n$,
$o$                            else case when b.mode in ('ladies', 'wellness') then$o$,
$n$                            else case when b.mode::text in ('ladies', 'wellness', 'pets') then$n$,
$o$        v_cat_list := array[case when b.mode in ('ladies', 'wellness') then$o$,
$n$        v_cat_list := array[case when b.mode::text in ('ladies', 'wellness', 'pets') then$n$);

-- ── Packages by size, receipts and the client card ──────────────────────────────────────────────────────────────────
select pg_temp.patch('public.save_package(jsonb)',
$o$  insert into package_items (package_id, service_id, sessions)
  select v_id, (x ->> 'service_id')::uuid, (x ->> 'sessions')::int from jsonb_array_elements(p -> 'items') x;$o$,
$n$  insert into package_items (package_id, service_id, sessions, sizes)
  select v_id, (x ->> 'service_id')::uuid, (x ->> 'sessions')::int,
         case when jsonb_typeof(x -> 'sizes') = 'array' and jsonb_array_length(x -> 'sizes') > 0
              then array(select distinct z from jsonb_array_elements_text(x -> 'sizes') z order by z) end
  from jsonb_array_elements(p -> 'items') x;$n$);
select pg_temp.patch('public.package_json(uuid)',
$o$jsonb_build_object('service_id', i.service_id, 'sessions', i.sessions)$o$,
$n$jsonb_build_object('service_id', i.service_id, 'sessions', i.sessions)
                       || case when i.sizes is not null then jsonb_build_object('sizes', i.sizes) else '{}'::jsonb end$n$);
select pg_temp.patch('public.customer_benefits(uuid,uuid)',
$o$                                                      'sessions', i.sessions,$o$,
$n$                                                      'sessions', i.sessions, 'sizes', i.sizes,$n$);
select pg_temp.patch('public.public_receipt(text)',
$o$          'benefit', l.benefit, $o$,
$n$          'pet_name', (select t.name from pets t where t.id = l.pet_id), 'benefit', l.benefit, $n$);
select pg_temp.patch('public.client_card(uuid,uuid)',
$o$    'service_notes', coalesce($o$,
$n$    'pets', public.pets_json(c.id, public.branch_today(p_branch)),
    'service_notes', coalesce($n$);

-- ── Merging, deleting, data requests, the backup ────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.merge_customers(uuid,uuid,uuid)',
$o$  update old_visits set customer_id = k.id where customer_id = d.id;$o$,
$n$  update old_visits set customer_id = k.id where customer_id = d.id;
  update pets set customer_id = k.id, updated_at = now() where customer_id = d.id;
  update booking_groups set customer_id = k.id where customer_id = d.id;$n$);
-- The pet's name, breed, notes and vaccinations go. An empty "Pet" stays with its kind and size, so visits and receipts
-- still add up.
create function public.forget_pets(p_customer uuid) returns void
language sql security definer set search_path = public as $$
  delete from pet_vaccinations where pet_id in (select id from pets where customer_id = p_customer);
  update appointments set let_in_reason = null, let_in_by = null
  where let_in_reason is not null and pet_id in (select id from pets where customer_id = p_customer);
  update pets set name = 'Pet', breed = null, weight_g = null, born_on = null, allergies = null, warnings = '{}', notes = null,
    gone_at = coalesce(gone_at, now()), updated_at = now() where customer_id = p_customer;
$$;
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
$o$  perform public.forget_addresses(c.id);$o$, $n$  perform public.forget_addresses(c.id);
  perform public.forget_pets(c.id);$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
$o$    perform public.forget_addresses(c.id);$o$, $n$    perform public.forget_addresses(c.id);
    perform public.forget_pets(c.id);$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
$o$      -- Release 4: their addresses and home visits.$o$,
$n$      -- Release 6: their pets and the pets' vaccinations.
      'pets', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb) from pets t where t.customer_id = p_id),
      'pet_vaccinations', (select coalesce(jsonb_agg(to_jsonb(v) order by v.expires_on), '[]'::jsonb) from pet_vaccinations v
                           join pets t on t.id = v.pet_id where t.customer_id = p_id),
      -- Release 4: their addresses and home visits.$n$);
select pg_temp.patch('public.export_files()',
$o$    -- Home Service (Release 4).$o$,
$n$    -- Pets (Release 6).
    ('pets', null, null, 'id'), ('pet_vaccinations', null, null, 'id'), ('pet_settings', null, null, 'business_id'),
    ('service_size_prices', null, null, 'service_id'), ('service_coat_extras', null, null, 'service_id'),
    ('booking_groups', null, null, 'id'),
    -- Home Service (Release 4).$n$);
select pg_temp.patch('public.purge_salon(uuid)',
$o$  -- Release 4: Home Service.
  delete from stylist_cash$o$,
$n$  -- Release 6: pets. The bookings themselves go with the salon, below.
  update appointments set pet_id = null, group_id = null where business_id = b.id and (pet_id is not null or group_id is not null);
  delete from booking_groups where business_id = b.id;
  delete from pet_vaccinations where business_id = b.id;
  delete from pets where business_id = b.id;
  -- Release 4: Home Service.
  delete from stylist_cash$n$);

revoke all on function public.forget_pets(uuid) from public, anon, authenticated;
