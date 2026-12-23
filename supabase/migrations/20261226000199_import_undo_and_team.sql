-- Release 5, Bring Your Data, part 5A, file 3 of 3: Undo, "Do It For Me", and the nightly clean-up.

-- ── Undo ────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Which of these records something else points at, whatever table that is: so a table added later counts by itself.
create function public.rows_used(p_table regclass, p_ids uuid[], p_skip text[] default '{}') returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare
  k record;
  v uuid[];
  v_out uuid[] := '{}';
begin
  for k in
    select c.conrelid::regclass::text as tbl, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid = p_table and a.atttypid = 'uuid'::regtype
      and not c.conrelid::regclass::text = any (p_skip)
  loop
    execute format('select array_agg(distinct %I) from %s where %I = any ($1)', k.col, k.tbl, k.col) into v using p_ids;
    v_out := v_out || coalesce(v, '{}');
  end loop;
  return v_out;
end;
$$;

-- Takes an import back, for 7 days after it ended (or while it is running). Only what nobody has used or changed goes:
-- bookings still as they came, visits from the old app, boxes and notes it filled, new services and categories, new
-- customers. Everything else stays and is listed. The owner only, also for an import the Saloqo team did.
create function public.import_undo(p_import uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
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
    'Undid an import of ' || i.kind || ': ' || (v_removed ->> 'kept') || ' records in use were kept', i.counts, v_removed);
  return v_removed;
end;
$$;

-- What Undo left, and why. For the owner.
create function public.import_kept(p_import uuid) returns table (kind text, record_id uuid, name text, reason text)
language plpgsql stable security definer set search_path = public as $$
declare
  i imports;
begin
  select * into i from imports where id = p_import;
  if i.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.require_member(i.branch_id, array['owner']::member_role[]);
  return query
    select distinct x.table_name, x.record_id, coalesce(c.name, s.name, g.name, a.customer_name), x.kept
    from import_rows x
    left join customers c on x.table_name = 'customers' and c.id = x.record_id
    left join services s on x.table_name = 'services' and s.id = x.record_id
    left join service_categories g on x.table_name = 'service_categories' and g.id = x.record_id
    left join appointments a on x.table_name = 'appointments' and a.id = x.record_id
    where x.import_id = i.id and x.kept is not null
    order by 1, 3;
end;
$$;

-- ── Do It For Me ────────────────────────────────────────────────────────────────────────────────────────────────────
-- The owner uploads the file, then gives permission here. p: branch_id, path, about, source, note, consent.
create function public.request_import(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_member(v_branch, array['owner']::member_role[]);
  v_path text := coalesce(p ->> 'path', '');
  v_id uuid;
begin
  perform 1 from businesses where id = m.business_id for update;
  if coalesce((p ->> 'consent')::boolean, false) is not true then
    raise exception 'consent_required' using errcode = '22023';
  end if;
  if v_path !~* ('^' || m.business_id || '/[a-z0-9-]+\.(csv|xlsx)$')
     or not exists (select 1 from storage.objects o where o.bucket_id = 'imports' and o.name = v_path)
     or exists (select 1 from import_requests r where r.file_path = v_path)
     or exists (select 1 from file_deletions d where d.bucket = 'imports' and d.path = v_path) then
    raise exception 'invalid_file' using errcode = '22023';
  end if;
  if (select count(*) from import_requests r where r.business_id = m.business_id and r.closed_at is null) >= 3 then
    raise exception 'too_many_files' using errcode = '22023';
  end if;
  insert into import_requests (business_id, branch_id, about, source, note, file_path, consent_by)
  values (m.business_id, v_branch, coalesce(nullif(p ->> 'about', ''), 'other'), coalesce(nullif(p ->> 'source', ''), 'file'),
          nullif(btrim(coalesce(p ->> 'note', '')), ''), v_path, m.id)
  returning id into v_id;
  perform public.write_audit(m.business_id, v_branch, m.id, 'create', 'import_request', v_id,
    'Gave the Saloqo team a file to import');
  return v_id;
end;
$$;

-- Ends a request: its file can't be opened from this moment, and is deleted within minutes.
create function public.close_import_request(p_id uuid, p_status text, p_answer text) returns public.import_requests
language plpgsql security definer set search_path = public as $$
declare
  r import_requests;
begin
  insert into file_deletions (bucket, path, reason)
  select 'imports', x.file_path, 'import request ' || p_status from import_requests x where x.id = p_id and x.file_path is not null;
  update import_requests set status = p_status, answer = p_answer, file_path = null, closed_at = now()
  where id = p_id returning * into r;
  return r;
end;
$$;

-- The owner takes the file back, until the team has started bringing rows in.
create function public.take_back_import(p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r import_requests;
  m members;
begin
  select * into r from import_requests where id = p_request for update;
  if r.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  m := public.require_member(r.branch_id, array['owner']::member_role[]);
  if r.closed_at is not null or exists (select 1 from imports i where i.request_id = r.id) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform public.close_import_request(r.id, 'taken_back', null);
  perform public.write_audit(r.business_id, r.branch_id, m.id, 'cancel', 'import_request', r.id, 'Took back a file given to the Saloqo team');
end;
$$;

-- The Console's list. No customer details in it; the file is opened with the next function.
create function public.admin_import_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'business_id', r.business_id, 'branch_id', r.branch_id,
      'salon', b.name, 'code', b.code, 'country_code', b.country_code, 'about', r.about, 'source', r.source, 'note', r.note,
      'status', r.status, 'created_at', r.created_at, 'delete_after', r.delete_after, 'closed_at', r.closed_at,
      'opened', (select count(*) from import_file_reads f where f.request_id = r.id),
      'imports', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'status', i.status, 'counts', i.counts)
                                            order by i.created_at), '[]'::jsonb) from imports i where i.request_id = r.id))
      order by r.closed_at is not null, r.created_at), '[]'::jsonb)
    from import_requests r join businesses b on b.id = r.business_id
    where r.closed_at is null or r.closed_at > now() - interval '30 days');
end;
$$;

-- Opening the file: written down first, for the owner and in the Console's Changes. It can then be read for 15 minutes.
create function public.admin_open_import(p_request uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  r import_requests;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into r from import_requests where id = p_request for update;
  if r.id is null or r.closed_at is not null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  insert into import_file_reads (request_id, business_id, admin_id, admin_name)
  select r.id, r.business_id, auth.uid(), coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), 'Saloqo')
  from auth.users u where u.id = auth.uid();
  update import_requests set status = 'working' where id = r.id;
  perform public.platform_audit_write('import:open_file', r.business_id, 'import ' || left(r.id::text, 8), null, '{}'::jsonb);
  return r.file_path;
end;
$$;

-- Done, or given back with a reason. Either way the file is deleted and the owner is told in the app.
create function public.admin_close_import(p_request uuid, p_done boolean, p_answer text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  r import_requests;
  v_answer text := nullif(btrim(coalesce(p_answer, '')), '');
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into r from import_requests where id = p_request for update;
  if r.id is null or r.status <> 'working' or exists (select 1 from imports i where i.request_id = r.id and i.status = 'running')
     or (p_done and not exists (select 1 from imports i where i.request_id = r.id and i.status = 'done')) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if not p_done and v_answer is null then
    raise exception 'reason_required' using errcode = '22023';
  elsif length(v_answer) > 300 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  perform public.close_import_request(r.id, case when p_done then 'done' else 'returned' end, v_answer);
  perform public.platform_audit_write(case when p_done then 'import:done' else 'import:returned' end, r.business_id,
    'import ' || left(r.id::text, 8), null, '{}'::jsonb);
  perform public.notify(r.business_id, null, array['owner']::member_role[], case when p_done then 'import_done' else 'import_returned' end,
    case when p_done then 'Your data is in Saloqo' else 'We could not import your file' end,
    coalesce(v_answer, 'Open Bring Your Data to see what came in.'), 'import_request', r.id, jsonb_build_object('answer', v_answer),
    'import:' || r.id, null, false, false);
end;
$$;

-- ── Every night ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- Files nobody finished are deleted when their 30 days end, and so are files that were uploaded without a request. Imports
-- left halfway for a week are ended. The fingerprints kept for Undo go when Undo has closed.
create function public.imports_nightly() returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in select x.id, x.business_id from import_requests x
           where x.closed_at is null and x.delete_after <= (now() at time zone 'UTC')::date
             and not exists (select 1 from imports i where i.request_id = x.id and i.status = 'running') loop
    perform public.close_import_request(r.id, 'expired', null);
    perform public.notify(r.business_id, null, array['owner']::member_role[], 'import_expired', 'Your file was deleted',
      'It was not imported within 30 days. You can upload it again.', 'import_request', r.id, '{}', 'import:' || r.id, null, false, false);
  end loop;
  insert into file_deletions (bucket, path, reason)
  select 'imports', o.name, 'uploaded without a request' from storage.objects o
  where o.bucket_id = 'imports' and o.created_at < now() - interval '1 day'
    and not exists (select 1 from import_requests q where q.file_path = o.name)
    and not exists (select 1 from file_deletions d where d.bucket = 'imports' and d.path = o.name and d.done_at is null);
  update imports i set status = 'done', finished_at = now(), undo_until = now() + interval '7 days',
    counts = jsonb_build_object('rows', i.rows_total, 'stopped', true,
                                'left_out', i.rows_total - (select count(distinct x.row_no) from import_rows x where x.import_id = i.id))
  where i.status = 'running' and i.created_at < now() - interval '7 days';
  delete from import_rows x using imports i
  where i.id = x.import_id and ((i.status = 'done' and i.undo_until < now()) or (i.status = 'undone' and i.undone_at < now() - interval '30 days'));
end;
$$;
select cron.schedule('imports-nightly', '35 3 * * *', $$select public.imports_nightly()$$);

revoke execute on function public.rows_used(regclass, uuid[], text[]), public.close_import_request(uuid, text, text),
  public.imports_nightly() from public, anon, authenticated;
revoke execute on function public.import_undo(uuid), public.import_kept(uuid), public.request_import(jsonb),
  public.take_back_import(uuid), public.admin_import_requests(), public.admin_open_import(uuid),
  public.admin_close_import(uuid, boolean, text) from public, anon;
grant execute on function public.import_undo(uuid), public.import_kept(uuid), public.request_import(jsonb),
  public.take_back_import(uuid), public.admin_import_requests(), public.admin_open_import(uuid),
  public.admin_close_import(uuid, boolean, text) to authenticated;
