-- Way back for file 252. ONLY after the owner's yes: first 253 back, then the app back, then this.
begin;
set local lock_timeout='1s';
-- The new columns stay, so nothing a salon wrote is lost. Today's app does not read them.
drop trigger customers_safe_way on public.customers;
drop function public.customer_safe_way();
drop function public.set_offers(uuid, uuid, boolean);
drop function public.remove_old_allergy(uuid, uuid);
drop function public.mark_wps_sent(uuid, boolean);
drop function public.old_papers(uuid);
CREATE OR REPLACE FUNCTION public.client_card(p_branch uuid, p_customer uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  v_all boolean := public.role_level(m.role, 'viewCustomers') = 'yes';
  c customers;
begin
  select * into c from customers where id = p_customer and business_id = m.business_id
    and merged_into is null and deleted_at is null;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_all and c.id not in (select public.my_client_ids(m.id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'customer', jsonb_build_object('id', c.id, 'name', c.name,
      'phone', case when public.sees_phones(m, p_branch) then c.phone end,
      'preferences', c.preferences, 'risk_flags', c.risk_flags, 'allergies', c.allergies, 'tags', c.tags, 'no_reminders', c.no_reminders,
      'email', case when public.sees_phones(m, p_branch) then c.email end, 'birthday', case when v_all then c.birthday end, 'visit_count', c.visit_count,
      'last_visit_at', c.last_visit_at, 'notes', case when v_all then c.notes end),
    'pets', public.pets_json(c.id, public.branch_today(p_branch)),
    'service_notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'note', n.note,
        'author_name', n.author_name, 'created_at', n.created_at) order by n.created_at desc)
      from customer_notes n where n.customer_id = c.id), '[]'),
    -- Visits: a stylist's own lines with this client; the book's users every sale.
    'visits', coalesce((select jsonb_agg(v order by v.created_at desc) from (
        select s.id, s.number, s.receipt_no, s.business_date, s.created_at, s.status,
               (select jsonb_agg(distinct t.name) from sale_lines sl join pets t on t.id = sl.pet_id
                where sl.sale_id = s.id and (v_all or public.did_line(sl.id, m.id))) as pets,
               (select jsonb_agg(sl.name_snapshot order by sl.name_snapshot) from sale_lines sl
                where sl.sale_id = s.id and (v_all or public.did_line(sl.id, m.id))) as services
        from sales s
        where s.customer_id = c.id
          and (v_all or s.employee_id in (select e.id from employees e where e.member_id = m.id)
               or exists (select 1 from sale_lines sl where sl.sale_id = s.id and public.did_line(sl.id, m.id)))
        order by s.created_at desc limit 30) v), '[]'),
    'no_bill_visits', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'scheduled_at', a.scheduled_at,
        'pet', (select t.name from pets t where t.id = a.pet_id),
        'services', (select jsonb_agg(x.name_snapshot order by x.name_snapshot) from appointment_services x where x.appointment_id = a.id))
        order by a.scheduled_at desc)
      from appointments a
      where a.customer_id = c.id and a.status = 'completed' and a.sale_id is null
        and (v_all or exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id))), '[]'),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'scheduled_at', a.scheduled_at,
        'status', a.status, 'pet', (select t.name from pets t where t.id = a.pet_id)) order by a.scheduled_at)
      from appointments a
      where a.customer_id = c.id and a.status in ('booked', 'waiting', 'in_progress')
        and (v_all or exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id))), '[]'));
end;
$function$;
CREATE OR REPLACE FUNCTION public.merge_customers(p_branch uuid, p_keep uuid, p_drop uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_can(p_branch, 'mergeCustomers');
  k customers;
  d customers;
  v_sales int;
  v_visits int;
begin
  if p_keep = p_drop then
    raise exception 'same_customer' using errcode = '22023';
  end if;
  select * into k from customers where id = p_keep and business_id = m.business_id
    and merged_into is null and deleted_at is null for update;
  select * into d from customers where id = p_drop and business_id = m.business_id
    and merged_into is null and deleted_at is null for update;
  if k.id is null or d.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update sales set customer_id = k.id where customer_id = d.id;
  get diagnostics v_sales = row_count;
  update appointments set customer_id = k.id where customer_id = d.id;
  get diagnostics v_visits = row_count;
  update customer_notes set customer_id = k.id where customer_id = d.id;
  update customer_addresses set customer_id = k.id where customer_id = d.id;
  update old_visits set customer_id = k.id where customer_id = d.id;
  update pets set customer_id = k.id, updated_at = now() where customer_id = d.id;
  update booking_groups set customer_id = k.id where customer_id = d.id;
  update waitlist set customer_id = k.id where customer_id = d.id;
  update customer_flags f set customer_id = k.id where f.customer_id = d.id
    and not exists (select 1 from customer_flags x where x.customer_id = k.id and x.kind = f.kind);
  delete from customer_flags where customer_id = d.id;
  -- Release 3 (and gift cards, which stayed behind before): what the duplicate holds moves to the one kept.
  update gift_cards set customer_id = k.id where customer_id = d.id;
  update customer_packages set customer_id = k.id where customer_id = d.id;
  delete from customer_package_users u where u.customer_id = d.id
    and (exists (select 1 from customer_package_users x where x.customer_package_id = u.customer_package_id
                 and x.customer_id = k.id)
         or exists (select 1 from customer_packages cp where cp.id = u.customer_package_id and cp.customer_id = k.id));
  update customer_package_users set customer_id = k.id where customer_id = d.id;
  delete from customer_package_users u using customer_packages cp
  where cp.id = u.customer_package_id and u.customer_id = cp.customer_id;
  update customer_memberships set customer_id = k.id where customer_id = d.id;
  update loyalty_entries set customer_id = k.id where customer_id = d.id;
  update customers set
    phone = coalesce(k.phone, d.phone),
    email = coalesce(k.email, d.email),
    birthday = coalesce(k.birthday, d.birthday),
    allergies = case when k.allergies is null or d.allergies is null or lower(k.allergies) = lower(d.allergies)
                     then coalesce(k.allergies, d.allergies) else left(k.allergies || '; ' || d.allergies, 300) end,
    tags = (k.tags || d.tags)[1:20],
    notes = case when d.notes is null or d.notes = k.notes then k.notes
                 else concat_ws(E'\n', k.notes, d.notes) end,
    preferences = case when d.preferences is null or d.preferences = k.preferences then k.preferences
                       else concat_ws(E'\n', k.preferences, d.preferences) end,
    risk_flags = array(select distinct x from unnest(k.risk_flags || d.risk_flags) x order by x),
    visit_count = k.visit_count + d.visit_count,
    no_show_count = k.no_show_count + d.no_show_count,
    last_visit_at = greatest(k.last_visit_at, d.last_visit_at),
    last_purchase_at = greatest(k.last_purchase_at, d.last_purchase_at),
    preferred_employee_id = coalesce(k.preferred_employee_id, d.preferred_employee_id),
    marketing_opt_in = k.marketing_opt_in or d.marketing_opt_in,
    no_reminders = k.no_reminders or d.no_reminders,   -- a "no" is never lost
    created_at = least(k.created_at, d.created_at)
  where id = k.id;
  update customers set merged_into = k.id where id = d.id;
  perform public.write_audit(m.business_id, p_branch, m.id, 'merge', 'customer', k.id,
    'Merged customer ' || d.name || coalesce(' (' || d.phone || ')', '') || ' into ' || k.name,
    to_jsonb(d) - array['email', 'birthday', 'allergies'], jsonb_build_object('kept', k.id, 'sales_moved', v_sales, 'visits_moved', v_visits));
  return jsonb_build_object('customer_id', k.id, 'sales_moved', v_sales, 'visits_moved', v_visits);
end;
$function$;
CREATE OR REPLACE FUNCTION public.delete_customer(p_branch uuid, p_customer uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_can(p_branch, 'deleteCustomers');
  c customers;
begin
  select * into c from customers where id = p_customer and business_id = m.business_id
    and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update customers set name = 'Deleted customer', phone = null, email = null, birthday = null, allergies = null, tags = '{}', notes = null, preferences = null, risk_flags = '{}',
    marketing_opt_in = false, preferred_employee_id = null, deleted_at = now(), deleted_by = m.id
  where id = c.id;
  update appointments set customer_name = 'Deleted customer' where customer_id = c.id;
  delete from customer_notes where customer_id = c.id;
  delete from waitlist where customer_id = c.id;
  perform public.forget_booking_push(c.id); perform public.forget_alerts(c.id, c.name, c.phone, c.email);
  delete from customer_flags where customer_id = c.id;
  perform public.forget_guests(c.id, 'Deleted customer', false);
  delete from old_visits where customer_id = c.id;
  perform public.forget_addresses(c.id);
  perform public.forget_pets(c.id);
  update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
  update gift_cards set from_name = null where business_id = c.business_id and import_id is not null and customer_id is null
    and lower(from_name) = lower(left(c.name, 60));
  -- The audit line does not repeat the details that were removed.
  perform public.write_audit(m.business_id, p_branch, m.id, 'delete', 'customer', c.id,
    'Deleted a customer''s personal details: ' || btrim(p_reason));
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_person_erase(p_business uuid, p_kind text, p_id uuid, p_reason text, p_confirm text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  c customers;
  e employees;
  m members;
  v_files int := 0;
  v_new text;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if btrim(coalesce(p_confirm, '')) <> 'DELETE' then
    raise exception 'confirm_required' using errcode = '22023';
  end if;
  if p_kind not in ('customer', 'staff') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  -- Written first, while the platform owner is the one signed in.
  perform public.platform_audit_write('data:person_erase', p_business, p_kind || ' ' || left(p_id::text, 8), null,
    jsonb_build_object('kind', p_kind, 'reason', v_reason));
  perform set_config('saloqo.data_request', 'on', true);

  if p_kind = 'customer' then
    select * into c from customers x where x.id = p_id and x.business_id = p_business for update;
    if c.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if c.erased_at is not null then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
    v_new := 'Deleted customer';
    perform public.scrub_history(p_business, c.name, v_new);
    perform public.scrub_history(p_business, c.phone, '—');
    perform public.scrub_history(p_business, c.email, '—');
    update appointments set customer_name = v_new, notes = null where customer_id = c.id;
    update sales set customer_name = v_new where customer_id = c.id;
    -- Full tax invoices of their sales keep the amounts and numbers; the buyer's details go (global tax brief, Part B).
    update tax_invoices t set customer_name = v_new, customer_address = null, customer_tax_id = null,
                              customer_state = null, customer_contact = null,
                              snapshot = case when t.snapshot ? 'buyer' then jsonb_set(t.snapshot, '{buyer}', jsonb_build_object('name', v_new))
                                              else t.snapshot end
    from sales s where s.id = t.sale_id and s.customer_id = c.id;
    delete from customer_notes where customer_id = c.id;
    delete from waitlist where customer_id = c.id;
    perform public.forget_booking_push(c.id); perform public.forget_alerts(c.id, c.name, c.phone, c.email);
    perform public.forget_flags(p_business, c.id);
    perform public.forget_guests(c.id, v_new, true);
    delete from old_visits where customer_id = c.id;
    perform public.forget_addresses(c.id);
    perform public.forget_pets(c.id);
    update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
    update gift_cards set from_name = null where business_id = p_business and import_id is not null and customer_id is null
      and lower(from_name) = lower(left(c.name, 60));
    update customers set name = v_new, phone = null, email = null, birthday = null, allergies = null, tags = '{}', notes = null, preferences = null,
                         risk_flags = '{}', marketing_opt_in = false, preferred_employee_id = null,
                         deleted_at = coalesce(deleted_at, now()), erased_at = now()
    where id = c.id;
  else
    select * into e from employees x where x.id = p_id and x.business_id = p_business for update;
    if e.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if e.erased_at is not null then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
    select * into m from members x where x.id = e.member_id;
    -- An owner is removed by deleting their account (Console → Accounts), not here.
    if m.role = 'owner' then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
    v_new := 'Former staff member';
    perform public.scrub_history(p_business, e.full_name, v_new);
    perform public.scrub_history(p_business, e.phone, '—');
    update approvals set approved_name = v_new where business_id = p_business and approved_name = e.full_name;
    update approvals set requested_name = v_new where business_id = p_business and requested_name = e.full_name;
    update deliveries set received_name = v_new where business_id = p_business and received_name = e.full_name;
    -- Their documents: the numbers and the files.
    insert into file_deletions (bucket, path, reason)
    select 'documents', d.evidence_path, 'staff data deleted on request'
    from compliance_documents d where d.employee_id = e.id and d.evidence_path is not null;
    get diagnostics v_files = row_count;
    update compliance_documents set number = null, evidence_path = null, active = false,
                                    removed_at = coalesce(removed_at, now()),
                                    remove_reason = coalesce(remove_reason, 'Personal data deleted on request')
    where employee_id = e.id;
    update employees set full_name = v_new, phone = null, active = false, left_on = coalesce(left_on, current_date),
                         erased_at = now()
    where id = e.id;
    if m.id is not null then
      perform public.scrub_history(p_business, m.display_name, v_new);
      perform public.scrub_history(p_business, m.username, 'former');
      update customer_notes set author_name = v_new where author_id = m.id;
      delete from member_pins where member_id = m.id;
      delete from push_tokens where member_id = m.id;
      update members set display_name = v_new, phone = null, username = 'erased-' || left(m.id::text, 8), active = false
      where id = m.id;
      -- Their staff login (only theirs: no other salon) can no longer sign in, and no longer carries their name.
      if not exists (select 1 from members o where o.user_id = m.user_id and o.id <> m.id) then
        update auth.users set email = 'erased-' || m.id || '@erased.staff.internal', raw_user_meta_data = '{}'::jsonb,
                              phone = null, banned_until = 'infinity', updated_at = now()
        where id = m.user_id and email like '%.staff.internal';
        update auth.identities set identity_data = identity_data || jsonb_build_object('email', 'erased-' || m.id || '@erased.staff.internal')
        where user_id = m.user_id and provider = 'email';
        delete from auth.sessions where user_id = m.user_id;
      end if;
    end if;
  end if;
  return jsonb_build_object('kind', p_kind, 'files', v_files);
end;
$function$;
CREATE OR REPLACE FUNCTION public.import_customer(i imports, p_member uuid, p_row integer, r jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.import_mark(p_table text, p_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.compliance_status(p_business uuid)
 RETURNS TABLE(slot_key text, doc_type text, holder_type text, branch_id uuid, employee_id uuid, holder_name text, required boolean, document_id uuid, number text, issued_on date, expires_on date, renewal_cost_minor bigint, reminder_days integer, evidence_path text, version integer, status text, days_left integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_today date := (now() at time zone (select timezone from businesses where id = p_business))::date;
begin
  perform public.require_can_business(p_business, 'viewCompliance');
  return query
  with tmpl as (
    select * from public.compliance_template(p_business)
  ), slots as (
    select t.doc_type, t.holder_type, b.id as branch_id, null::uuid as employee_id, b.name as holder_name, true as required
    from branches b
    cross join tmpl t
    where b.business_id = p_business and t.holder_type <> 'employee'
      and (t.doc_type <> 'pet_permit' or b.mode::text = 'pets')
      and not exists (select 1 from compliance_removals x
                      where x.business_id = p_business and x.doc_type = t.doc_type and x.branch_id = b.id)
    union all
    select t.doc_type, 'employee', e.branch_id, e.id, e.full_name, true
    from employees e
    cross join tmpl t
    where e.business_id = p_business and e.active and t.holder_type = 'employee'
      and not exists (select 1 from compliance_removals x
                      where x.business_id = p_business and x.doc_type = t.doc_type and x.employee_id = e.id)
    union all
    -- The owner's own documents beyond the template.
    select d.doc_type, d.holder_type, d.branch_id, d.employee_id,
           coalesce((select full_name from employees where id = d.employee_id), (select name from branches where id = d.branch_id)),
           false
    from compliance_documents d
    where d.business_id = p_business and d.active
      and d.doc_type not in (select t.doc_type from tmpl t)
  )
  select s.doc_type || ':' || coalesce(s.employee_id, s.branch_id)::text, s.doc_type, s.holder_type, s.branch_id, s.employee_id,
         s.holder_name, s.required, d.id, d.number, d.issued_on, d.expires_on, d.renewal_cost_minor, d.reminder_days,
         d.evidence_path, d.version,
         case when d.id is null then 'missing'
              when d.expires_on is null then 'missing_date'
              when d.expires_on < v_today then 'expired'
              when d.evidence_path is null then 'evidence_missing'
              when d.expires_on <= v_today + d.reminder_days then 'due_soon'
              else 'valid' end,
         (d.expires_on - v_today)::int
  from slots s
  left join compliance_documents d on d.business_id = p_business and d.active and d.doc_type = s.doc_type
    and d.employee_id is not distinct from s.employee_id
    and (s.holder_type = 'employee' or d.branch_id is not distinct from s.branch_id)
  -- A manager sees their branches' records.
  where public.in_my_branches(s.branch_id)
  order by s.holder_type = 'employee', s.holder_name, s.doc_type;
end;
$function$;
CREATE OR REPLACE FUNCTION public.update_document(p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d compliance_documents;
  m members;
  v_name text := nullif(btrim(p ->> 'doc_type'), '');
  v_issued date := nullif(p ->> 'issued_on', '')::date;
  v_expires date := nullif(p ->> 'expires_on', '')::date;
  v_reminder int := coalesce(nullif(p ->> 'reminder_days', '')::int, 30);
  v_cost bigint := nullif(p ->> 'renewal_cost_minor', '')::bigint;
begin
  select * into d from compliance_documents where id = (p ->> 'id')::uuid for update;
  if d.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(d.business_id, 'manageCompliance');
  if not public.in_my_branches(d.branch_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not d.active then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_expires < v_issued then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if v_reminder not between 0 and 365 or v_cost < 0 or length(btrim(p ->> 'number')) > 60 then
    raise exception 'invalid_line' using errcode = '22023';
  end if;
  if v_name is not null and v_name <> d.doc_type then
    -- Checklist items keep their names; another current record with the new name is a clash.
    if exists (select 1 from public.compliance_template(d.business_id) t where t.doc_type in (d.doc_type, v_name))
       or length(v_name) > 60 then
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    if exists (select 1 from compliance_documents o where o.business_id = d.business_id and o.active and o.id <> d.id
               and o.doc_type = v_name and o.employee_id is not distinct from d.employee_id
               and (d.holder_type = 'employee' or o.branch_id is not distinct from d.branch_id)) then
      raise exception 'document_exists' using errcode = '23505';
    end if;
    update compliance_documents set doc_type = v_name
    where business_id = d.business_id and doc_type = d.doc_type and employee_id is not distinct from d.employee_id
      and (d.holder_type = 'employee' or branch_id is not distinct from d.branch_id);
  end if;
  update compliance_documents
  set number = nullif(btrim(p ->> 'number'), ''), issued_on = v_issued, expires_on = v_expires,
      renewal_cost_minor = v_cost, reminder_days = v_reminder,
      local_name = case when doc_type = 'pet_permit' and p ? 'local_name'
                        then nullif(left(btrim(p ->> 'local_name'), 60), '') else local_name end
  where id = d.id;
  perform public.write_audit(d.business_id, d.branch_id, m.id, 'edit', 'compliance_document', d.id,
    'Edited ' || public.doc_label(coalesce(v_name, d.doc_type))
    || coalesce(' for ' || (select full_name from employees where id = d.employee_id), '')
    || case when d.expires_on is distinct from v_expires
            then ': expires ' || coalesce(to_char(d.expires_on, 'DD Mon YYYY'), '—') || ' → '
                 || coalesce(to_char(v_expires, 'DD Mon YYYY'), '—')
            else '' end);
end;
$function$;
CREATE OR REPLACE FUNCTION public.sign_hygiene_log(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'signHygiene');
  v_today date := public.branch_today(v_branch);
  v_path text := nullif(p ->> 'evidence_path', '');
  v_list jsonb := '{}';
  k text;
  v_id uuid;
begin
  foreach k in array public.branch_hygiene_items(v_branch) loop
    v_list := v_list || jsonb_build_object(k, coalesce((p -> 'checklist' ->> k)::boolean, false));
  end loop;
  if coalesce((public.branch_setting(v_branch, 'require_hygiene_evidence', 'false'))::text::boolean, false)
     and v_path is null then
    raise exception 'evidence_required' using errcode = '22023';
  end if;
  if v_path is not null and (split_part(v_path, '/', 1) <> m.business_id::text or split_part(v_path, '/', 2) <> 'hygiene'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = v_path)) then
    raise exception 'receipt_missing' using errcode = '22023';
  end if;
  if exists (select 1 from hygiene_logs where branch_id = v_branch and business_date = v_today) then
    raise exception 'already_signed' using errcode = '22023';
  end if;
  insert into hygiene_logs (business_id, branch_id, business_date, checklist, note, evidence_path, signed_by)
  values (m.business_id, v_branch, v_today, v_list, nullif(btrim(p ->> 'note'), ''), v_path, m.id)
  returning id into v_id;
  perform public.write_audit(m.business_id, v_branch, m.id, 'sign', 'hygiene_log', v_id,
    'Signed the hygiene log: ' || (select count(*) from jsonb_each_text(v_list) where value = 'true') || ' of '
    || array_length(public.branch_hygiene_items(v_branch), 1) || ' done');
  return v_id;
end;
$function$;
commit;
