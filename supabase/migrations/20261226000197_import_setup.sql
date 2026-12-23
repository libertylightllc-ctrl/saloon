-- Release 5, Bring Your Data, part 5A, file 1 of 3 (plan approved by the owner on 23 Dec 2026): where things are kept.
-- * New boxes on a customer: email, birthday, allergy details and tags.
-- * Imports, what each row of a file made (so it can be undone), visits from an old app, and files for "Do It For Me".
-- * Merging, deleting, exporting and backing up a customer know the new boxes.
-- Nothing changes for a salon that doesn't import: no old row is written, and every new box starts empty.
-- Part 5B (stock, gift cards, packages) adds its kinds to imports.kind; nothing here has to be made again.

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
  execute v_def;
end;
$patch$;

-- ── New boxes on a customer ─────────────────────────────────────────────────────────────────────────────────────────
create function public.email_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select length(p) <= 254 and p ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
$$;
create function public.tags_ok(p text[]) returns boolean
language sql immutable set search_path = public as $$
  select cardinality(p) <= 20 and array_position(p, null) is null
     and not exists (select 1 from unnest(p) t where length(btrim(t)) not between 1 and 30)
$$;
alter table public.customers
  add column email text check (public.email_ok(email)),
  add column birthday date check (birthday between '1900-01-01' and '2100-12-31'),   -- the year 1904: year not known
  add column allergies text check (length(btrim(allergies)) between 1 and 300),
  add column tags text[] not null default '{}' check (public.tags_ok(tags));
-- The people who may write in the customer book (owner, managers, front desk) may fill the new boxes too.
grant insert (email, birthday, allergies, tags), update (email, birthday, allergies, tags) on public.customers to authenticated;
create index customers_phone_digits_idx on public.customers (business_id, phone_digits) where phone is not null;
create index customers_email_idx on public.customers (business_id, email) where email is not null;

-- Emails in small letters, tags without doubles, empty text as nothing. Allergy details are health details: not kept for
-- salons in Qatar until the owner of Saloqo has a lawyer's view (the Allergy mark that is there today stays as it is).
create function public.customer_boxes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := nullif(lower(btrim(new.email)), '');
  new.allergies := nullif(btrim(new.allergies), '');
  new.tags := coalesce((select array_agg(x.t order by x.o) from (
                          select distinct on (lower(btrim(t))) btrim(t) as t, o from unnest(new.tags) with ordinality u(t, o)
                          where btrim(coalesce(t, '')) <> '' order by lower(btrim(t)), o) x), '{}');
  if new.allergies is not null and (tg_op = 'INSERT' or new.allergies is distinct from old.allergies)
     and (select country_code from businesses where id = new.business_id) = 'QA' then
    raise exception 'allergies_not_kept' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger customers_boxes before insert or update of email, allergies, tags on public.customers
  for each row execute function public.customer_boxes();

-- ── Imports ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- "Do It For Me": a file the owner gave the Saloqo team, with permission. The file itself is in the private store below.
create table public.import_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  about text not null check (about in ('customers', 'services', 'bookings', 'other')),
  source text not null default 'file' check (source in ('fresha', 'booksy', 'file')),
  note text check (length(note) <= 300),
  file_path text,                          -- nothing once the file is deleted
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'returned', 'taken_back', 'expired')),
  answer text check (length(answer) <= 300),   -- from the team, when a file is returned
  consent_at timestamptz not null default now(),
  consent_by uuid references public.members (id) on delete set null,
  delete_after date not null default (now() at time zone 'UTC')::date + 30,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status in ('waiting', 'working')) = (file_path is not null)),
  check ((status in ('waiting', 'working')) = (closed_at is null))
);
create index import_requests_business on public.import_requests (business_id, created_at desc);
create index import_requests_open on public.import_requests (created_at) where closed_at is null;

-- Each time someone of the Saloqo team opens the file. The salon's owner can read this list.
create table public.import_file_reads (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.import_requests (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  admin_id uuid not null,
  admin_name text not null,
  read_at timestamptz not null default clock_timestamp()
);
create index import_file_reads_request on public.import_file_reads (request_id, read_at desc);

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  kind text not null check (kind in ('customers', 'services', 'bookings')),
  source text not null check (source in ('fresha', 'booksy', 'file', 'contacts')),
  request_id uuid references public.import_requests (id) on delete set null,   -- done by the Saloqo team
  status text not null default 'running' check (status in ('running', 'done', 'undone')),
  rows_total int not null check (rows_total between 1 and 5000),
  last_row int not null default 0,          -- carries on after this row
  file_mark text check (file_mark ~ '^[0-9a-f]{64}$'),   -- a fingerprint, to know the same file again; never its name
  offers_ok boolean not null default false,   -- the owner said: these customers agreed to get offers from my salon
  counts jsonb not null default '{}',
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  undo_until timestamptz,
  undone_at timestamptz
);
create unique index imports_one_running on public.imports (business_id) where status = 'running';
create index imports_business on public.imports (business_id, created_at desc);

-- What each row made or filled. No names, numbers or notes in here: only which record, and short fingerprints.
create table public.import_rows (
  import_id uuid not null references public.imports (id) on delete cascade,
  row_no int not null check (row_no between 1 and 5000),
  table_name text not null check (table_name in ('customers', 'services', 'service_categories', 'appointments', 'old_visits')),
  record_id uuid not null,
  result text not null check (result in ('added', 'filled', 'same')),
  mark text,                                -- the record as it was made: changed since then, it stays on Undo
  filled jsonb,                             -- the boxes filled on a customer who was already here
  kept text check (kept in ('used', 'changed')),   -- why Undo left it
  primary key (import_id, row_no, table_name)
);
create index import_rows_record on public.import_rows (record_id);

-- Visits from the old app: history to read. Never a sale, a point, a commission or a visit for loyalty.
create table public.old_visits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  import_id uuid not null references public.imports (id) on delete cascade,
  visited_on date not null,
  what text check (length(what) <= 200),
  staff_name text check (length(staff_name) <= 80),
  amount_minor bigint check (amount_minor >= 0),
  created_at timestamptz not null default now()
);
create index old_visits_customer on public.old_visits (customer_id, visited_on desc);
create index old_visits_import on public.old_visits (import_id);

-- A booking that came from a file.
alter table public.appointments add column import_id uuid references public.imports (id) on delete set null;
create index appointments_import on public.appointments (import_id) where import_id is not null;

-- ── Who sees what ───────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.import_requests enable row level security;
alter table public.import_file_reads enable row level security;
alter table public.imports enable row level security;
alter table public.import_rows enable row level security;
alter table public.old_visits enable row level security;
-- Changed only through functions; what each row made is not read from the app at all.
revoke all on public.import_requests, public.import_file_reads, public.imports, public.import_rows, public.old_visits from public, anon;
revoke insert, update, delete, truncate, references, trigger
  on public.import_requests, public.import_file_reads, public.imports, public.old_visits from authenticated;
revoke all on public.import_rows from authenticated;
create policy "owner reads import requests" on public.import_requests for select to authenticated
  using (business_id in (select public.my_business_ids(array['owner']::member_role[])));
create policy "owner reads who opened a file" on public.import_file_reads for select to authenticated
  using (business_id in (select public.my_business_ids(array['owner']::member_role[])));
create policy "owner reads imports" on public.imports for select to authenticated
  using (business_id in (select public.my_business_ids(array['owner']::member_role[])));
create policy "customer book reads old visits" on public.old_visits for select to authenticated
  using (business_id in (select public.my_business_ids_can('manageCustomers')));
create trigger imports_broadcast after insert or update on public.imports
  for each row execute function public.broadcast_change('owners');
create trigger import_requests_broadcast after insert or update on public.import_requests
  for each row execute function public.broadcast_change('owners');

-- The private file store: 5 MB a file, in the salon's own folder. The owner puts a file in. Nobody lists or reads it,
-- except someone of the Saloqo team in the 15 minutes after opening it with admin_open_import, which writes that down.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imports', 'imports', false, 5242880,
        array['text/csv', 'text/plain', 'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;
-- The room there is: at most 5 files in a salon's folder, and nobody adds one once the whole store holds 200 MB, so that
-- imports can't fill Supabase's Free plan (1 GB). Files count until they are really deleted. Both limits are only here.
-- It answers for the caller's own salon only, and reads the store past its rules, so the rule below doesn't call itself.
create function public.may_add_import_file(p_path text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  c_files_per_salon constant int := 5;
  c_store_bytes constant bigint := 200 * 1024 * 1024;
  c_biggest_file constant bigint := 5242880;   -- what a file counts as while its size isn't known yet
  v_folder text := split_part(p_path, '/', 1);
begin
  if not exists (select 1 from public.my_business_ids(array['owner']::member_role[]) x where x::text = v_folder) then
    return false;
  end if;
  return (select count(*) filter (where split_part(o.name, '/', 1) = v_folder) < c_files_per_salon
             and coalesce(sum(case when o.metadata ->> 'size' ~ '^\d{1,15}$' then (o.metadata ->> 'size')::bigint
                                   else c_biggest_file end), 0) < c_store_bytes
          from storage.objects o where o.bucket_id = 'imports');
end;
$$;
create policy "owner uploads import files" on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and name ~* '\.(csv|xlsx)$'
              and (storage.foldername(name))[1] in (select x::text from public.my_business_ids(array['owner']::member_role[]) x)
              and public.may_add_import_file(name));
create function public.may_read_import_file(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_platform_admin()
     and exists (select 1 from import_requests r join import_file_reads f on f.request_id = r.id
                 where r.file_path = p_path and r.status = 'working' and f.admin_id = auth.uid()
                   and f.read_at > now() - interval '15 minutes')
$$;
create policy "the team reads an import file it opened" on storage.objects for select to authenticated
  using (bucket_id = 'imports' and public.may_read_import_file(name));

-- Files to delete go the way staff documents already do; a waiting import file also wakes that job (every 10 minutes).
alter table public.file_deletions drop constraint file_deletions_bucket_check;
alter table public.file_deletions add constraint file_deletions_bucket_check
  check (bucket in ('receipts', 'documents', 'logos', 'imports'));
select pg_temp.patch('public.dispatch_plan_alerts()',
  $o$         and not exists (select 1 from owner_emails where claimed_at is null and created_at > now() - interval '7 days')
$o$, $n$         and not exists (select 1 from owner_emails where claimed_at is null and created_at > now() - interval '7 days')
         and not exists (select 1 from file_deletions where bucket = 'imports' and done_at is null)
$n$);

-- ── What already exists learns the new parts ────────────────────────────────────────────────────────────────────────
-- An import tells open phones once for each 200 rows, not once for each customer.
select pg_temp.patch('public.broadcast_change()',
  $o$  if tg_op = 'DELETE' then j := to_jsonb(old);$o$,
  $n$  if current_setting('saloqo.quiet', true) = 'on' then
    return null;
  end if;
  if tg_op = 'DELETE' then j := to_jsonb(old);$n$);
-- Imported bookings don't alert the team one by one.
select pg_temp.patch('public.on_booking_created()',
  $o$  if new.status = 'booked' then$o$, $n$  if new.import_id is not null then
    return new;
  end if;
  if new.status = 'booked' then$n$);

-- A stylist reads the allergies and tags of their own clients; the email only with the phone number, the birthday not.
select pg_temp.patch('public.client_card(uuid, uuid)',
  $o$'preferences', c.preferences, 'risk_flags', c.risk_flags,$o$,
  $n$'preferences', c.preferences, 'risk_flags', c.risk_flags, 'allergies', c.allergies, 'tags', c.tags,
      'email', case when public.sees_phones(m, p_branch) then c.email end, 'birthday', case when v_all then c.birthday end,$n$);

-- Two customers into one: the one kept wins, empty boxes are filled, tags and allergies of both stay.
select pg_temp.patch('public.merge_customers(uuid, uuid, uuid)',
  $o$  update customer_addresses set customer_id = k.id where customer_id = d.id;
$o$, $n$  update customer_addresses set customer_id = k.id where customer_id = d.id;
  update old_visits set customer_id = k.id where customer_id = d.id;
$n$,
  $o$    phone = coalesce(k.phone, d.phone),
$o$, $n$    phone = coalesce(k.phone, d.phone),
    email = coalesce(k.email, d.email),
    birthday = coalesce(k.birthday, d.birthday),
    allergies = case when k.allergies is null or d.allergies is null or lower(k.allergies) = lower(d.allergies)
                     then coalesce(k.allergies, d.allergies) else left(k.allergies || '; ' || d.allergies, 300) end,
    tags = (k.tags || d.tags)[1:20],
$n$,
  $o$    to_jsonb(d), jsonb_build_object('kept'$o$,
  $n$    to_jsonb(d) - array['email', 'birthday', 'allergies'], jsonb_build_object('kept'$n$);

select pg_temp.patch('public.delete_customer(uuid, uuid, text)',
  $o$name = 'Deleted customer', phone = null,$o$,
  $n$name = 'Deleted customer', phone = null, email = null, birthday = null, allergies = null, tags = '{}',$n$,
  $o$  delete from customer_notes where customer_id = c.id;
$o$, $n$  delete from customer_notes where customer_id = c.id;
  delete from old_visits where customer_id = c.id;
$n$);
select pg_temp.patch('public.admin_person_erase(uuid, text, uuid, text, text)',
  $o$    perform public.scrub_history(p_business, c.phone, '—');
$o$, $n$    perform public.scrub_history(p_business, c.phone, '—');
    perform public.scrub_history(p_business, c.email, '—');
$n$,
  $o$    update customers set name = v_new, phone = null,$o$,
  $n$    update customers set name = v_new, phone = null, email = null, birthday = null, allergies = null, tags = '{}',$n$,
  $o$    delete from customer_notes where customer_id = c.id;
$o$, $n$    delete from customer_notes where customer_id = c.id;
    delete from old_visits where customer_id = c.id;
$n$);
select pg_temp.patch('public.admin_person_export(uuid, text, uuid, text)',
  $o$      -- Release 4: their addresses and home visits.
$o$, $n$      -- Release 5: their visits from an old app.
      'old_visits', (select coalesce(jsonb_agg(to_jsonb(o) order by o.visited_on), '[]'::jsonb) from old_visits o
                     where o.customer_id = p_id),
      -- Release 4: their addresses and home visits.
$n$);
select pg_temp.patch('public.export_files()',
  $o$    -- Home Service (Release 4).
$o$, $n$    -- Bring Your Data (Release 5).
    ('imports', null, null, 'id'), ('old_visits', null, null, 'id'),
    -- Home Service (Release 4).
$n$);
select pg_temp.patch('public.purge_salon(uuid)',
  $o$  -- Release 4: Home Service.
$o$, $n$  -- Release 5: imports, visits from an old app, and files waiting for the team.
  insert into file_deletions (bucket, path, reason)
  select 'imports', r.file_path, 'salon data deleted' from import_requests r
  where r.business_id = b.id and r.file_path is not null;
  delete from old_visits where business_id = b.id;
  update appointments set import_id = null where business_id = b.id and import_id is not null;
  delete from imports where business_id = b.id;
  delete from import_requests where business_id = b.id;
  -- Release 4: Home Service.
$n$);

revoke execute on function public.email_ok(text), public.tags_ok(text[]) from public, anon;
grant execute on function public.email_ok(text), public.tags_ok(text[]) to authenticated;   -- the boxes' own checks
revoke execute on function public.customer_boxes(), public.may_read_import_file(text), public.may_add_import_file(text)
  from public, anon, authenticated;
grant execute on function public.may_read_import_file(text), public.may_add_import_file(text) to authenticated;   -- the store's rules
