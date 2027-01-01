-- Way back for file 253. ONLY after the owner's yes, and BEFORE the app goes back.
begin;
set local lock_timeout='1s';
drop trigger customers_no_health on public.customers;
drop function public.customer_no_health();
alter table public.customer_flags drop constraint customer_flags_reason_list;
create policy "documents by login type: upload" on storage.objects for insert to authenticated with check (((bucket_id = 'documents'::text) AND (((storage.foldername(name))[1] IN ( SELECT (x.x)::text AS x
   FROM my_business_ids(ARRAY['owner'::member_role]) x(x))) OR (((storage.foldername(name))[2] = 'compliance'::text) AND ((storage.foldername(name))[1] IN ( SELECT (x.x)::text AS x
   FROM my_business_ids_can('manageCompliance'::text) x(x)))) OR (((storage.foldername(name))[2] = 'hygiene'::text) AND ((storage.foldername(name))[1] IN ( SELECT (x.x)::text AS x
   FROM my_business_ids_can('signHygiene'::text) x(x)))) OR (((storage.foldername(name))[2] = 'wps'::text) AND ((storage.foldername(name))[1] IN ( SELECT (x.x)::text AS x
   FROM my_business_ids_can('payPayroll'::text) x(x)))))));
update public.platform_settings set papers_until = null where id;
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
  v_offers_on date;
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
    v_birthday := make_date(1904, extract(month from (r ->> 'birthday')::date)::int, extract(day from (r ->> 'birthday')::date)::int);
  end if;
  if v_offers and (select offers_day_on from platform_settings where id) then
    -- The new page asks for the day. Without a real one they come in as "not asked yet".
    if not pg_input_is_valid(coalesce(r ->> 'offers_on', ''), 'date') or (r ->> 'offers_on')::date > public.business_today(i.business_id) then
      v_offers := false;
    else
      v_offers_on := (r ->> 'offers_on')::date;
    end if;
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
    insert into customers (business_id, name, phone, email, birthday, notes, allergies, tags, risk_flags, marketing_opt_in, offers_yes_on, created_by)
    values (i.business_id, v_name, v_phone, v_email, v_birthday, v_notes, v_allergies, v_tags,
            case when v_allergies is null then '{}' else array['allergy'] end, v_offers, v_offers_on, p_member)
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
CREATE OR REPLACE FUNCTION public.import_undo(p_import uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  i imports;
  m members;
  v_used uuid[];
  t text;
  v_gone uuid[];
  v_removed jsonb := '{}';
  f record;
  c customers;
  n int;
begin
  select * into i from imports where id = p_import for update;
  if i.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  m := public.require_member(i.branch_id, array['owner']::member_role[]);
  if i.status = 'undone' then
    raise exception 'invalid_status' using errcode = '22023';
  elsif i.status = 'done' and i.undo_until <= now() then
    raise exception 'undo_closed' using errcode = '22023';
  end if;
  perform set_config('saloqo.quiet', 'on', true);

  if i.kind in ('stock', 'gift_cards', 'packages') then
    v_removed := public.undo_balances(i, m.id);
    update imports set status = 'undone', undone_at = now(), counts = counts || jsonb_build_object('undo', v_removed) where id = i.id;
    perform set_config('saloqo.quiet', 'off', true);
    perform public.import_tell(i);
    perform public.write_audit(i.business_id, i.branch_id, m.id, 'undo', 'import', i.id,
      'Undid an import; records in use that stayed: ' || (v_removed ->> 'kept'), i.counts, v_removed);
    return v_removed;
  end if;

  delete from old_visits where import_id = i.id;
  get diagnostics n = row_count;
  v_removed := jsonb_build_object('old_visits', n);

  -- What it filled on customers who were already here: emptied again if nobody has changed it since.
  for f in select x.* from import_rows x
           where x.import_id = i.id and x.table_name = 'customers' and x.result = 'filled'
             and not exists (select 1 from import_rows y where y.import_id = i.id and y.table_name = 'customers'
                             and y.record_id = x.record_id and y.result = 'added')
           order by x.row_no desc loop
    select * into c from customers where id = f.record_id and merged_into is null and deleted_at is null for update;
    if c.id is null then
      update import_rows set kept = 'changed' where import_id = i.id and row_no = f.row_no and table_name = 'customers';
      continue;
    end if;
    if (f.filled ? 'phone' and md5(coalesce(c.phone, '')) <> f.filled ->> 'phone')
       or (f.filled ? 'email' and md5(coalesce(c.email, '')) <> f.filled ->> 'email')
       or (f.filled ? 'birthday' and md5(coalesce(c.birthday::text, '')) <> f.filled ->> 'birthday')
       or (f.filled ? 'allergies' and md5(coalesce(c.allergies, '')) <> f.filled ->> 'allergies')
       or (f.filled ? 'tags' and md5(c.tags::text) <> f.filled ->> 'tags')
       or (f.filled ? 'notes' and md5(coalesce(c.notes, '')) <> f.filled ->> 'notes') then
      update import_rows set kept = 'changed' where import_id = i.id and row_no = f.row_no and table_name = 'customers';
    end if;
    update customers set
      phone = case when md5(phone) = f.filled ->> 'phone' then null else phone end,
      email = case when md5(email) = f.filled ->> 'email' then null else email end,
      birthday = case when md5(birthday::text) = f.filled ->> 'birthday' then null else birthday end,
      risk_flags = case when md5(allergies) = f.filled ->> 'allergies' and f.filled @> '{"flag": true}'
                        then array_remove(risk_flags, 'allergy') else risk_flags end,
      allergies = case when md5(allergies) = f.filled ->> 'allergies' then null else allergies end,
      tags = case when md5(tags::text) = f.filled ->> 'tags' then '{}' else tags end,
      notes = case when md5(notes) = f.filled ->> 'notes'
                   then case when (f.filled ->> 'notes_before')::int < 0 then null else left(notes, (f.filled ->> 'notes_before')::int) end
                   else notes end
    where id = c.id;
  end loop;

  -- New records, in the order that frees the next: bookings, services, their categories, customers.
  foreach t in array array['appointments', 'services', 'service_categories', 'customers'] loop
    update import_rows x set kept = 'changed'
    where x.import_id = i.id and x.table_name = t and x.result = 'added' and x.mark is distinct from public.import_mark(t, x.record_id);
    v_used := public.rows_used(t::regclass,
      array(select x.record_id from import_rows x where x.import_id = i.id and x.table_name = t and x.result = 'added' and x.kept is null),
      case t when 'appointments' then array['appointment_services'] else '{}'::text[] end);
    update import_rows x set kept = 'used'
    where x.import_id = i.id and x.table_name = t and x.result = 'added' and x.kept is null and x.record_id = any (v_used);
    v_gone := array(select x.record_id from import_rows x
                    where x.import_id = i.id and x.table_name = t and x.result = 'added' and x.kept is null);
    execute format('delete from public.%I where id = any ($1)', t) using v_gone;
    get diagnostics n = row_count;
    v_removed := v_removed || jsonb_build_object(t, n);
  end loop;
  v_removed := v_removed || jsonb_build_object('kept', (select count(distinct x.record_id) from import_rows x
                                                        where x.import_id = i.id and x.kept is not null));
  update imports set status = 'undone', undone_at = now(), counts = counts || jsonb_build_object('undo', v_removed) where id = i.id;
  perform set_config('saloqo.quiet', 'off', true);
  perform public.import_tell(i);
  perform public.write_audit(i.business_id, i.branch_id, m.id, 'undo', 'import', i.id,
    'Undid an import; records in use that stayed: ' || (v_removed ->> 'kept'), i.counts, v_removed);
  return v_removed;
end;
$function$;
CREATE OR REPLACE FUNCTION public.set_customer_flag(p_branch uuid, p_customer uuid, p_kind text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_member(p_branch, array['owner', 'manager']::member_role[]);
  v_reason text := btrim(coalesce(p_reason, ''));
  c customers;
begin
  perform public.require_plan(m.business_id);
  if p_kind is null or p_kind not in ('deposit', 'blocked') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into customer_flags (business_id, customer_id, kind, reason, set_by) values (m.business_id, c.id, p_kind, v_reason, m.id)
  on conflict (customer_id, kind) do update set reason = excluded.reason, set_by = excluded.set_by, set_at = now();
  perform public.write_audit(m.business_id, p_branch, m.id, 'create', 'customer_flag', c.id,
    case p_kind when 'blocked' then 'Blocked from online booking: ' else 'Deposit required: ' end || c.name || ' (' || v_reason || ')',
    null, jsonb_build_object('kind', p_kind, 'reason', v_reason));
end;
$function$;
CREATE OR REPLACE FUNCTION public.forget_flags(p_business uuid, p_customer uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update audit_log set summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),
    before = case when before ? 'reason' then before || '{"reason":"—"}' end, after = case when after ? 'reason' then after || '{"reason":"—"}' end
  where business_id = p_business and entity_type = 'customer_flag'
    and entity_id in (select id from customers where id = p_customer or merged_into = p_customer);
  delete from customer_flags where customer_id = p_customer;
end;
$function$;
CREATE OR REPLACE FUNCTION public.attach_document_evidence(p_document uuid, p_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d compliance_documents;
  m members;
begin
  select * into d from compliance_documents where id = p_document for update;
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
  if split_part(p_path, '/', 1) <> d.business_id::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = p_path) then
    raise exception 'receipt_missing' using errcode = '22023';
  end if;
  update compliance_documents set evidence_path = p_path where id = d.id;
  perform public.write_audit(d.business_id, d.branch_id, m.id, 'attach', 'compliance_document', d.id,
    'Added evidence for ' || public.doc_label(d.doc_type));
end;
$function$;
CREATE OR REPLACE FUNCTION public.attach_wps_evidence(p_line uuid, p_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  l payroll_lines;
  m members;
begin
  select * into l from payroll_lines where id = p_line for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(l.branch_id, 'payPayroll');
  if l.paid_at is null or l.wps_status = 'na' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if split_part(p_path, '/', 1) <> l.business_id::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = p_path) then
    raise exception 'receipt_missing' using errcode = '22023';
  end if;
  update payroll_lines set wps_status = 'proven', wps_evidence_path = p_path where id = l.id;
  perform public.write_audit(l.business_id, l.branch_id, m.id, 'attach', 'payroll_line', l.id, 'Added WPS transfer proof');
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
CREATE OR REPLACE FUNCTION public.save_document(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members;
  v_type text := nullif(btrim(p ->> 'doc_type'), '');
  v_holder text := p ->> 'holder_type';
  v_employee uuid := nullif(p ->> 'employee_id', '')::uuid;
  v_branch uuid := nullif(p ->> 'branch_id', '')::uuid;
  prev compliance_documents;
  v_id uuid;
begin
  m := public.require_can_business(v_business, 'manageCompliance');
  if v_type is null or v_holder not in ('company', 'premises', 'employee') then
    raise exception 'invalid_line' using errcode = '22023';
  end if;
  if v_holder = 'employee' then
    select branch_id into v_branch from employees where id = v_employee and business_id = v_business;
    if v_branch is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  else
    v_employee := null;
    if v_branch is null or not exists (select 1 from branches where id = v_branch and business_id = v_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  if (p ->> 'expires_on') is not null and (p ->> 'issued_on') is not null
     and (p ->> 'expires_on')::date < (p ->> 'issued_on')::date then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  select * into prev from compliance_documents
  where business_id = v_business and active and doc_type = v_type and employee_id is not distinct from v_employee
    and (v_holder = 'employee' or branch_id is not distinct from v_branch)
  for update;
  if prev.id is not null then
    update compliance_documents set active = false where id = prev.id;
  end if;
  if not public.in_my_branches(v_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into compliance_documents (business_id, branch_id, doc_type, holder_type, employee_id, number, issued_on, expires_on,
                                    renewal_cost_minor, reminder_days, version, previous_id, created_by, local_name)
  values (v_business, v_branch, v_type, v_holder, v_employee, nullif(btrim(p ->> 'number'), ''),
          nullif(p ->> 'issued_on', '')::date, nullif(p ->> 'expires_on', '')::date,
          nullif(p ->> 'renewal_cost_minor', '')::bigint, coalesce(nullif(p ->> 'reminder_days', '')::int, 30),
          coalesce(prev.version, 0) + 1, prev.id, m.id,
          case when v_type = 'pet_permit' then
            case when p ? 'local_name' then nullif(left(btrim(p ->> 'local_name'), 60), '') else prev.local_name end end)
  returning id into v_id;
  delete from compliance_removals x
  where x.business_id = v_business and x.doc_type = v_type and coalesce(x.employee_id, x.branch_id) = coalesce(v_employee, v_branch);
  perform public.write_audit(v_business, v_branch, m.id, case when prev.id is null then 'create' else 'renew' end,
    'compliance_document', v_id,
    case when prev.id is null then 'Added ' else 'Renewed ' end || public.doc_label(v_type)
    || coalesce(' for ' || (select full_name from employees where id = v_employee), '')
    || coalesce(', expires ' || to_char(nullif(p ->> 'expires_on', '')::date, 'DD Mon YYYY'), ''));
  return v_id;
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
  set number = case when p ? 'number' then nullif(btrim(p ->> 'number'), '') else number end, issued_on = v_issued, expires_on = v_expires,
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
commit;
