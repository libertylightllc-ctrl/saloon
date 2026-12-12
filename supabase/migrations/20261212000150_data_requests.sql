-- Platform console, still-open brief of 29 Nov 2026, Part 3.2 (first half): data requests on a salon's page.
--
-- 1. Export all data: the same files as the salon's own Settings → Backup & recovery ZIP, read by the console. A
--    reason comes first and is written in Changes ("data:export"); that line is the key that lets the same platform
--    owner read the salon's files for the next 2 hours, page by page (1,000 rows), with the columns a salon's owner
--    may read (staff pay and stock costs as the owner's own functions give them).
-- 2. One person: find a customer or a staff member by name or phone; export everything about them; or delete their
--    personal data on request. Their name, phone and notes are erased (they become "Deleted customer" / "Former staff
--    member"), a customer's notes and a staff member's documents are removed (the files too, by the scheduled job),
--    and a staff member's login can no longer sign in. Their sales, bookings, attendance and pay stay for the salon's
--    books: recorded money is never changed. Changes names which record (its kind and the start of its id), never the
--    person. Deleting needs DELETE typed.

-- Erased on request (never undone).
alter table public.customers add column erased_at timestamptz;
alter table public.employees add column erased_at timestamptz;

-- Stored files to remove (a staff member's documents now; a deleted salon's files are removed by folder). Only the
-- scheduled job (service role) reads it.
create table public.file_deletions (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('receipts', 'documents', 'logos')),
  path text not null,
  reason text not null,
  created_at timestamptz not null default clock_timestamp(),
  done_at timestamptz
);
alter table public.file_deletions enable row level security;
revoke all on public.file_deletions from anon, authenticated;
create index file_deletions_open on public.file_deletions (created_at) where done_at is null;

-- A data request from the console is not salon work: an ended plan or a closed salon does not stop it.
create or replace function public.gate_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Scheduled jobs and the service role are never blocked; people are.
  if auth.uid() is null then
    return new;
  end if;
  -- A platform owner's data request (Part 3.2), set only inside those functions.
  if current_setting('saloqo.data_request', true) = 'on' then
    return new;
  end if;
  -- Opening stock is part of setting up.
  if tg_table_name = 'stock_movements' and to_jsonb(new) ->> 'reason' = 'opening' then
    return new;
  end if;
  perform public.require_plan(new.business_id);
  return new;
end;
$$;

-- Every string inside a JSON value with one text replaced (keys left as they are).
create function public.jsonb_scrub(p jsonb, p_old text, p_new text) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if p is null or p_old is null or p_old = '' then
    return p;
  end if;
  return case jsonb_typeof(p)
    when 'object' then (select coalesce(jsonb_object_agg(e.key, public.jsonb_scrub(e.value, p_old, p_new)), '{}'::jsonb) from jsonb_each(p) e)
    when 'array' then (select coalesce(jsonb_agg(public.jsonb_scrub(a.value, p_old, p_new) order by a.n), '[]'::jsonb)
                       from jsonb_array_elements(p) with ordinality a(value, n))
    when 'string' then to_jsonb(replace(p #>> '{}', p_old, p_new))
    else p end;
end;
$$;
revoke execute on function public.jsonb_scrub(jsonb, text, text) from public, anon, authenticated;

-- 1. Export all data -----------------------------------------------------------------------------------------------

-- The files of a salon's backup (src/features/settings/backup.ts), in the same order: tables read by business_id,
-- tables read through their parent row, then staff and stock.
create function public.export_files()
returns table (file text, parent text, fk text, sort text)
language sql immutable set search_path = public as $$
  select * from (values
    ('businesses', null, null, 'id'),
    ('branches', null, null, 'id'), ('members', null, null, 'id'), ('customers', null, null, 'id'),
    ('service_categories', null, null, 'id'), ('services', null, null, 'id'), ('rooms', null, null, 'id'),
    ('appointments', null, null, 'id'), ('sales', null, null, 'id'), ('refunds', null, null, 'id'),
    ('refund_requests', null, null, 'id'), ('expense_categories', null, null, 'id'), ('expenses', null, null, 'id'),
    ('suppliers', null, null, 'id'), ('purchase_bills', null, null, 'id'), ('supplier_payments', null, null, 'id'),
    ('stock_movements', null, null, 'id'), ('stock_counts', null, null, 'id'), ('rosters', null, null, 'employee_id'),
    ('attendance', null, null, 'id'), ('payroll_runs', null, null, 'id'), ('payroll_lines', null, null, 'id'),
    ('payroll_adjustments', null, null, 'id'), ('tip_payouts', null, null, 'id'), ('cash_closings', null, null, 'id'),
    ('compliance_documents', null, null, 'id'), ('hygiene_logs', null, null, 'id'), ('accounts', null, null, 'id'),
    ('journal_entries', null, null, 'id'), ('periods', null, null, 'month'), ('audit_log', null, null, 'id'),
    ('access_history', null, null, 'id'),
    -- Gift cards and full tax invoices (global tax brief, Part B).
    ('gift_cards', null, null, 'id'), ('gift_card_uses', null, null, 'id'), ('tax_invoices', null, null, 'id'),
    ('sale_lines', 'sales', 'sale_id', 'id'), ('sale_payments', 'sales', 'sale_id', 'id'),
    ('appointment_services', 'appointments', 'appointment_id', 'id'),
    ('service_recipe_items', 'services', 'service_id', 'service_id'),
    ('purchase_bill_lines', 'purchase_bills', 'bill_id', 'id'), ('journal_lines', 'journal_entries', 'entry_id', 'id'),
    ('employees', null, null, null), ('inventory', null, null, null)
  ) f(file, parent, fk, sort)
$$;
revoke execute on function public.export_files() from public, anon, authenticated;

-- Start: a reason, written in Changes; returns the key and the salon's branches (one stock file each).
create function public.admin_export_start(p_business uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from businesses where id = p_business;
  if b.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  insert into platform_audit (actor, action, business_id, subject, before, after)
  values (auth.uid(), 'data:export', b.id, b.code, null, jsonb_build_object('reason', v_reason))
  returning id into v_id;
  return jsonb_build_object('export_id', v_id, 'name', b.name, 'timezone', b.timezone,
    'branches', coalesce((select jsonb_agg(br.id order by br.created_at, br.id) from branches br where br.business_id = b.id), '[]'::jsonb));
end;
$$;
revoke execute on function public.admin_export_start(uuid, text) from public, anon;
grant execute on function public.admin_export_start(uuid, text) to authenticated;

-- One page of one file, for the platform owner who started the export, for 2 hours after.
create function public.admin_export_page(p_export uuid, p_file text, p_from integer default 0, p_branch uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_business uuid;
  f record;
  v_cols text;
  v_rows jsonb;
  v_from int := greatest(coalesce(p_from, 0), 0);
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select a.business_id into v_business from platform_audit a
  where a.id = p_export and a.action = 'data:export' and a.actor = auth.uid() and a.created_at > now() - interval '2 hours';
  if v_business is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into f from public.export_files() x where x.file = p_file;
  if f.file is null then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;

  if f.file = 'employees' then
    -- As staff_directory gives them to the salon's owner (pay included).
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows from (
      select e.id as employee_id, e.branch_id, e.member_id, m.username, e.full_name, e.employee_code, e.role_title,
             e.commission_bps, e.base_salary_minor, e.wps_required, e.phone, e.colour, e.active and coalesce(m.active, true) as active,
             coalesce((select jsonb_agg(jsonb_build_object('weekday', r.weekday, 'start', to_char(r.start_time, 'HH24:MI'),
                                                           'end', to_char(r.end_time, 'HH24:MI')) order by r.weekday)
                       from rosters r where r.employee_id = e.id), '[]'::jsonb) as roster
      from employees e left join members m on m.id = e.member_id
      where e.business_id = v_business
      order by e.active desc, e.full_name, e.id
      limit 1000 offset v_from) x;
  elsif f.file = 'inventory' then
    -- As inventory_levels gives them to the salon's owner (costs included), for one of its branches.
    if not exists (select 1 from branches br where br.id = p_branch and br.business_id = v_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows from (
      select i.id as item_id, i.name, i.kind, i.unit, i.location, i.reorder_level, coalesce(s.qty, 0) as qty,
             public.stock_state(i.kind, i.active, coalesce(s.qty, 0), i.reorder_level) is not null as low,
             i.avg_unit_cost_minor, round(coalesce(s.qty, 0) * i.avg_unit_cost_minor)::bigint as value_minor,
             i.sell_price_minor, i.condition, i.next_service_date, i.assigned_to, i.montaji_reg_no, i.active,
             (select count(*)::int from stock_movements sm where sm.item_id = i.id and sm.branch_id = p_branch
                and sm.created_at > now() - interval '30 days') as movements_30d,
             (select max(sm.created_at) from stock_movements sm where sm.item_id = i.id and sm.branch_id = p_branch) as last_movement_at
      from inventory_items i left join stock_levels s on s.item_id = i.id and s.branch_id = p_branch
      where i.business_id = v_business
      order by i.active desc, i.name, i.id
      limit 1000 offset v_from) x;
  else
    -- The columns a salon's owner may read.
    select string_agg(format('t.%I', c.column_name), ', ' order by c.ordinal_position) into v_cols
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = f.file
      and has_column_privilege('authenticated', format('public.%I', f.file), c.column_name, 'SELECT');
    if f.parent is null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select %s from public.%I t where t.%I = $1 order by t.%I limit 1000 offset $2) x',
                     v_cols, f.file, case when f.file = 'businesses' then 'id' else 'business_id' end, f.sort)
        into v_rows using v_business, v_from;
    else
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select %s from public.%I t join public.%I p on p.id = t.%I where p.business_id = $1 order by t.%I limit 1000 offset $2) x',
                     v_cols, f.file, f.parent, f.fk, f.sort)
        into v_rows using v_business, v_from;
    end if;
  end if;
  return v_rows;
end;
$$;
revoke execute on function public.admin_export_page(uuid, text, integer, uuid) from public, anon;
grant execute on function public.admin_export_page(uuid, text, integer, uuid) to authenticated;

-- 2. One person ----------------------------------------------------------------------------------------------------

-- Customers and staff of a salon by name or phone (at least 2 letters or 3 digits), the 50 best matches.
create function public.admin_people(p_business uuid, p_search text)
returns table (kind text, id uuid, name text, phone text, detail text, erased_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_text text := btrim(coalesce(p_search, ''));
  -- Digits without the leading 0 of a local number (050 … is stored as +97150 …).
  v_digits text := ltrim(regexp_replace(coalesce(p_search, ''), '\D', '', 'g'), '0');
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_text) < 2 then
    return;
  end if;
  return query
    select * from (
      select 'customer'::text, c.id, c.name, c.phone,
             concat_ws(' · ', c.visit_count || ' visit(s)', case when c.deleted_at is not null then 'removed by the salon' end),
             c.erased_at, c.created_at
      from customers c
      where c.business_id = p_business
        and (c.name ilike '%' || v_text || '%' or (char_length(v_digits) >= 3 and c.phone_digits like '%' || v_digits || '%'))
      union all
      select 'staff'::text, e.id, e.full_name, e.phone,
             concat_ws(' · ', nullif(e.role_title, ''), case when e.active then 'active' else 'left' end),
             e.erased_at, e.created_at
      from employees e
      where e.business_id = p_business
        and (e.full_name ilike '%' || v_text || '%'
             or (char_length(v_digits) >= 3 and regexp_replace(coalesce(e.phone, ''), '\D', '', 'g') like '%' || v_digits || '%'))
    ) p(kind, id, name, phone, detail, erased_at, created_at)
    order by p.erased_at is not null, p.name, p.id
    limit 50;
end;
$$;
revoke execute on function public.admin_people(uuid, text) from public, anon;
grant execute on function public.admin_people(uuid, text) to authenticated;

-- Everything the salon holds about one person, by file; written in Changes (which record, not who).
create function public.admin_person_export(p_business uuid, p_kind text, p_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  e employees;
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_kind = 'customer' then
    if not exists (select 1 from customers c where c.id = p_id and c.business_id = p_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'customer', (select jsonb_agg(to_jsonb(c)) from customers c where c.id = p_id),
      'customer_notes', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]'::jsonb) from customer_notes n where n.customer_id = p_id),
      'appointments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.scheduled_at), '[]'::jsonb) from appointments a where a.customer_id = p_id),
      'appointment_services', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from appointment_services s
                               join appointments a on a.id = s.appointment_id where a.customer_id = p_id),
      'sales', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb) from sales s where s.customer_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l join sales s on s.id = l.sale_id where s.customer_id = p_id),
      -- Full tax invoices of their sales, and gift cards in their name (global tax brief, Part B).
      'tax_invoices', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb) from tax_invoices t
                       join sales s on s.id = t.sale_id where s.customer_id = p_id),
      'gift_cards', (select coalesce(jsonb_agg(to_jsonb(g) order by g.created_at), '[]'::jsonb) from gift_cards g where g.customer_id = p_id),
      'gift_card_uses', (select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at), '[]'::jsonb) from gift_card_uses u
                         join gift_cards g on g.id = u.gift_card_id where g.customer_id = p_id));
  elsif p_kind = 'staff' then
    select * into e from employees x where x.id = p_id and x.business_id = p_business;
    if e.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'employee', jsonb_build_array(to_jsonb(e)),
      'login', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'username', m.username, 'role', m.role,
                  'display_name', m.display_name, 'phone', m.phone, 'active', m.active, 'created_at', m.created_at)), '[]'::jsonb)
                from members m where m.id = e.member_id),
      'rosters', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from rosters r where r.employee_id = p_id),
      'attendance', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from attendance a where a.employee_id = p_id),
      'payroll_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from payroll_lines l where l.employee_id = p_id),
      'payroll_adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from payroll_adjustments a where a.employee_id = p_id),
      'tip_payouts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from tip_payouts t where t.employee_id = p_id),
      'compliance_documents', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from compliance_documents d where d.employee_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l where l.employee_id = p_id),
      'access_history', (select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from access_history h
                         where e.member_id is not null and h.member_id = e.member_id));
  else
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  perform public.platform_audit_write('data:person_export', p_business, p_kind || ' ' || left(p_id::text, 8), null,
    jsonb_build_object('kind', p_kind, 'reason', v_reason));
  return v_out;
end;
$$;
revoke execute on function public.admin_person_export(uuid, text, uuid, text) from public, anon;
grant execute on function public.admin_person_export(uuid, text, uuid, text) to authenticated;

-- A name or phone number taken out of the salon's own history and alerts (what Settings → Activity shows).
create function public.scrub_history(p_business uuid, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_old is null or char_length(btrim(p_old)) < 3 then
    return;
  end if;
  update audit_log set summary = replace(summary, p_old, p_new), before = public.jsonb_scrub(before, p_old, p_new),
                       after = public.jsonb_scrub(after, p_old, p_new)
  where business_id = p_business
    and (strpos(summary, p_old) > 0 or strpos(coalesce(before::text, ''), p_old) > 0 or strpos(coalesce(after::text, ''), p_old) > 0);
  update notifications n set title = replace(n.title, p_old, p_new), body = replace(n.body, p_old, p_new),
                             data = public.jsonb_scrub(n.data, p_old, p_new)
  where n.business_id = p_business
    and (strpos(coalesce(n.title, ''), p_old) > 0 or strpos(coalesce(n.body, ''), p_old) > 0 or strpos(coalesce(n.data::text, ''), p_old) > 0);
end;
$$;
revoke execute on function public.scrub_history(uuid, text, text) from public, anon, authenticated;

-- Delete one person's personal data, typed DELETE. Their money and work records stay, under the new name.
create function public.admin_person_erase(p_business uuid, p_kind text, p_id uuid, p_reason text, p_confirm text)
returns jsonb
language plpgsql security definer set search_path = public as $$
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
    update appointments set customer_name = v_new, notes = null where customer_id = c.id;
    update sales set customer_name = v_new where customer_id = c.id;
    -- Full tax invoices of their sales keep the amounts and numbers; the buyer's details go (global tax brief, Part B).
    update tax_invoices t set customer_name = v_new, customer_address = null, customer_tax_id = null,
                              customer_state = null, customer_contact = null,
                              snapshot = case when t.snapshot ? 'buyer' then jsonb_set(t.snapshot, '{buyer}', jsonb_build_object('name', v_new))
                                              else t.snapshot end
    from sales s where s.id = t.sale_id and s.customer_id = c.id;
    delete from customer_notes where customer_id = c.id;
    update customers set name = v_new, phone = null, notes = null, preferences = null,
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
$$;
revoke execute on function public.admin_person_erase(uuid, text, uuid, text, text) from public, anon;
grant execute on function public.admin_person_erase(uuid, text, uuid, text, text) to authenticated;
