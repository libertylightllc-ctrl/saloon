begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select 'customers'::text t, array['avoid_products','offers_yes_on','offers_yes_by','offers_stopped_on'] c union all select 'platform_settings', array['offers_day_on','papers_until'];
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
set local statement_timeout = '20s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20270101000251' then raise exception 'not the start expected'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;
-- The Safe Way, file 1 of 2: what the new app needs. Today's app keeps working after it.
--   Customers: "Products to avoid" beside the old allergy text; the day of a yes or a no to offers; a birthday without the year.
--   Papers: a record is complete with its dates, without a copy. A salary transfer is ticked, without a proof.
--   Old copies: the owner gets a list to download them.
-- No row is changed or deleted here.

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

-- ── 1. Customers ────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.platform_settings
  add column offers_day_on boolean not null default false,   -- on together with the new Privacy page, not before
  add column papers_until date;                              -- old copies: "please download them by"; set by file 2
grant select (offers_day_on) on public.platform_settings to authenticated;

alter table public.customers
  add column avoid_products text check (length(btrim(avoid_products)) > 0),   -- typed: up to 300 letters (the trigger); two joined: longer
  add column offers_yes_on date,        -- when they said yes to offers; none: not known
  add column offers_yes_by uuid references public.members (id) on delete set null,   -- who saved it
  add column offers_stopped_on date;    -- when they said no again
-- Two old texts joined into one may be longer than one typed text: nothing of a warning is cut.
alter table public.customers drop constraint customers_allergies_check, add constraint customers_allergies_check check (length(btrim(allergies)) > 0);
-- The day and who saved it are written by the database only.
grant insert (avoid_products), update (avoid_products) on public.customers to authenticated;

create function public.customer_safe_way() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_country text;
  v_keep boolean := coalesce(current_setting('saloqo.keep_customer', true), '') = '1';   -- two customers become one
begin
  new.avoid_products := nullif(btrim(new.avoid_products), '');
  if new.avoid_products is not null and (tg_op = 'INSERT' or new.avoid_products is distinct from old.avoid_products) then
    select country_code into v_country from businesses where id = new.business_id;
    if v_country = 'QA' then
      raise exception 'allergies_not_kept' using errcode = '22023';
    end if;
    -- 300 letters for typing. A text that two customers brought together may stay as long as it is.
    if not v_keep and length(new.avoid_products) > greatest(300, case when tg_op = 'UPDATE' then length(old.avoid_products) end) then
      raise exception 'too_long' using errcode = '22023';
    end if;
    -- The product is written, so nobody has to ask any more. An old allergy text keeps its warning until it is removed.
    if tg_op = 'INSERT' or old.avoid_products is null then
      new.risk_flags := array_remove(new.risk_flags, 'ask_products');
      if new.allergies is null then
        new.risk_flags := array_remove(new.risk_flags, 'allergy');
      end if;
    end if;
  end if;
  -- Day and month only. The year 1904 means "no year", as before.
  if new.birthday is not null and (tg_op = 'INSERT' or new.birthday is distinct from old.birthday) then
    new.birthday := make_date(1904, extract(month from new.birthday)::int, extract(day from new.birthday)::int);
  end if;
  if not v_keep and (select offers_day_on from platform_settings where id) then
    if new.marketing_opt_in and (tg_op = 'INSERT' or not old.marketing_opt_in) then
      new.offers_yes_on := coalesce(case when tg_op = 'INSERT' then new.offers_yes_on end, public.business_today(new.business_id));
      new.offers_yes_by := public.current_member_id(new.business_id);
      new.offers_stopped_on := null;
    elsif tg_op = 'UPDATE' and old.marketing_opt_in and not new.marketing_opt_in then
      new.offers_stopped_on := public.business_today(new.business_id);
    end if;
  end if;
  return new;
end;
$$;
-- After "customers_boxes" (by name), which tidies the text first.
create trigger customers_safe_way before insert or update of avoid_products, birthday, marketing_opt_in on public.customers
  for each row execute function public.customer_safe_way();

-- "They Said Yes" and "Stop Offers" on the customer's page. A yes saved before without its day can be asked and saved again.
create function public.set_offers(p_branch uuid, p_customer uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  c customers;
begin
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_yes is null or not (select offers_day_on from platform_settings where id) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_yes and c.marketing_opt_in and c.offers_yes_on is null then
    update customers set marketing_opt_in = false where id = c.id;   -- so the day is written now
  end if;
  update customers set marketing_opt_in = p_yes where id = c.id and marketing_opt_in is distinct from p_yes;
end;
$$;

-- An old allergy text goes only after the product to avoid is written, one customer at a time, by the salon itself.
create function public.remove_old_allergy(p_branch uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  c customers;
begin
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if c.avoid_products is null then
    raise exception 'avoid_first' using errcode = '22023';
  end if;
  update customers set allergies = null, risk_flags = array_remove(risk_flags, 'allergy') where id = c.id;
  -- The text itself is not written into the history.
  perform public.write_audit(m.business_id, p_branch, m.id, 'edit', 'customer', c.id, 'Removed the old allergy note of ' || c.name);
end;
$$;

select pg_temp.patch('public.client_card(uuid,uuid)',
  $o$'allergies', c.allergies, 'tags', c.tags,$o$, $n$'allergies', c.allergies, 'avoid_products', c.avoid_products, 'tags', c.tags,$n$);

-- Two customers into one: products to avoid of both stay. A "no" to offers is never lost, and the yes keeps its own day.
select pg_temp.patch('public.merge_customers(uuid,uuid,uuid)',
  $o$  update gift_cards set customer_id = k.id where customer_id = d.id;
$o$, $n$  update gift_cards set customer_id = k.id where customer_id = d.id;
  perform set_config('saloqo.keep_customer', '1', true);
$n$,
  $o$else left(k.allergies || '; ' || d.allergies, 300) end,$o$, $n$else k.allergies || '; ' || d.allergies end,$n$,
  $o$    phone = coalesce(k.phone, d.phone),
$o$, $n$    avoid_products = case when k.avoid_products is null or d.avoid_products is null or lower(k.avoid_products) = lower(d.avoid_products)
                          then coalesce(k.avoid_products, d.avoid_products) else k.avoid_products || '; ' || d.avoid_products end,
    offers_yes_on = coalesce(k.offers_yes_on, d.offers_yes_on),
    offers_yes_by = case when k.offers_yes_on is null then d.offers_yes_by else k.offers_yes_by end,
    offers_stopped_on = greatest(k.offers_stopped_on, d.offers_stopped_on),
    phone = coalesce(k.phone, d.phone),
$n$,
  $o$    marketing_opt_in = k.marketing_opt_in or d.marketing_opt_in,
$o$, $n$    marketing_opt_in = (k.marketing_opt_in or d.marketing_opt_in) and k.offers_stopped_on is null and d.offers_stopped_on is null,
$n$,
  $o$  update customers set merged_into = k.id where id = d.id;
$o$, $n$  update customers set merged_into = k.id where id = d.id;
  perform set_config('saloqo.keep_customer', '', true);
$n$,
  $o$    to_jsonb(d) - array['email', 'birthday', 'allergies'], jsonb_build_object('kept'$o$,
  $n$    to_jsonb(d) - array['email', 'birthday', 'allergies', 'avoid_products'], jsonb_build_object('kept'$n$);
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$allergies = null, tags = '{}',$o$, $n$allergies = null, avoid_products = null, offers_yes_on = null, offers_yes_by = null, tags = '{}',$n$);
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$allergies = null, tags = '{}',$o$, $n$allergies = null, avoid_products = null, offers_yes_on = null, offers_yes_by = null, tags = '{}',$n$);

-- Customers from another app: a birthday without the year, and the day of their yes.
select pg_temp.patch('public.import_customer(public.imports,uuid,integer,jsonb)',
  $o$    v_birthday := (r ->> 'birthday')::date;
$o$, $n$    v_birthday := make_date(1904, extract(month from (r ->> 'birthday')::date)::int, extract(day from (r ->> 'birthday')::date)::int);
$n$,
  $o$  if length(v_notes) > 2000$o$, $n$  if v_offers and (select offers_day_on from platform_settings where id) then
    -- The new page asks for the day. Without a real one they come in as "not asked yet".
    if not pg_input_is_valid(coalesce(r ->> 'offers_on', ''), 'date') or (r ->> 'offers_on')::date > public.business_today(i.business_id) then
      v_offers := false;
    else
      v_offers_on := (r ->> 'offers_on')::date;
    end if;
  end if;
  if length(v_notes) > 2000$n$,
  $o$  v_decision text := nullif(r ->> 'decision', '');
$o$, $n$  v_offers_on date;
  v_decision text := nullif(r ->> 'decision', '');
$n$,
  $o$risk_flags, marketing_opt_in, created_by)$o$, $n$risk_flags, marketing_opt_in, offers_yes_on, created_by)$n$,
  $o$array['allergy'] end, v_offers, p_member)$o$, $n$array['allergy'] end, v_offers, v_offers_on, p_member)$n$);
-- Undo leaves a customer alone once somebody wrote a product. Marks made before today stay the same.
select pg_temp.patch('public.import_mark(text,uuid)',
  $o$c.merged_into, c.deleted_at)::text) from customers c$o$,
  $n$c.merged_into, c.deleted_at)::text || coalesce(c.avoid_products, '')) from customers c$n$);

-- ── 2. Papers: only dates ───────────────────────────────────────────────────────────────────────────────────────────
-- A record without a copy counts as what its dates say.
select pg_temp.patch('public.compliance_status(uuid)',
  $o$              when d.evidence_path is null then 'evidence_missing'
$o$, '');
-- The new screen has no box for the number: an old one stays until the owner of Saloqo says it goes.
select pg_temp.patch('public.update_document(jsonb)',
  $o$  set number = nullif(btrim(p ->> 'number'), ''), issued_on$o$,
  $n$  set number = case when p ? 'number' then nullif(btrim(p ->> 'number'), '') else number end, issued_on$n$);
-- The hygiene log never needs a photo, also where the old setting is still on.
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
  $o$  if coalesce((public.branch_setting(v_branch, 'require_hygiene_evidence', 'false'))::text::boolean, false)
     and v_path is null then
    raise exception 'evidence_required' using errcode = '22023';
  end if;
$o$, '');

-- "Transfer sent": a tick instead of a proof. It can be taken back; an old proof stays as it is.
create function public.mark_wps_sent(p_line uuid, p_sent boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  l payroll_lines;
  m members;
begin
  select * into l from payroll_lines where id = p_line for update;
  if l.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(l.branch_id, 'payPayroll');
  if p_sent is null or l.paid_at is null or l.wps_status = 'na' or (not p_sent and l.wps_evidence_path is not null) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if (l.wps_status = 'proven') = p_sent then
    return;
  end if;
  update payroll_lines set wps_status = case when p_sent then 'proven' else 'required' end where id = l.id;
  perform public.write_audit(l.business_id, l.branch_id, m.id, 'edit', 'payroll_line', l.id,
    case when p_sent then 'Marked a WPS transfer as sent' else 'Marked a WPS transfer as not sent' end);
end;
$$;

-- ── 3. The old copies, for the owner ────────────────────────────────────────────────────────────────────────────────
-- Every file in the salon's folder of the private store, also one that belongs to no record, and every number once typed.
create function public.old_papers(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(p_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'until', (select papers_until from platform_settings where id),
    'papers', coalesce((select jsonb_agg(to_jsonb(x) order by x.added_on, x.id) from (
      select d.id::text as id, 'paper' as kind, d.doc_type, d.number, o.name as path, d.created_at::date as added_on,
             coalesce((select full_name from employees where id = d.employee_id), (select name from branches where id = d.branch_id)) as holder
      from compliance_documents d
      left join storage.objects o on o.bucket_id = 'documents' and o.name = d.evidence_path
      where d.business_id = p_business and (o.name is not null or d.number is not null)
      union all
      select o.id::text, case split_part(o.name, '/', 2) when 'hygiene' then 'hygiene' when 'wps' then 'wps' else 'other' end,
             null, null, o.name, o.created_at::date, null
      from storage.objects o
      where o.bucket_id = 'documents' and split_part(o.name, '/', 1) = p_business::text
        and not exists (select 1 from compliance_documents d where d.business_id = p_business and d.evidence_path = o.name)) x), '[]'::jsonb));
end;
$$;

revoke execute on function public.customer_safe_way() from public, anon, authenticated;
revoke execute on function public.set_offers(uuid, uuid, boolean), public.remove_old_allergy(uuid, uuid), public.mark_wps_sent(uuid, boolean), public.old_papers(uuid) from public, anon;
grant execute on function public.set_offers(uuid, uuid, boolean), public.remove_old_allergy(uuid, uuid), public.mark_wps_sent(uuid, boolean), public.old_papers(uuid) to authenticated;

create temp table _held1 as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s; drop table _clock;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ declare f text; begin
  if (select count(*) from information_schema.columns where table_schema='public' and ((table_name='customers' and column_name in ('avoid_products','offers_yes_on','offers_yes_by','offers_stopped_on')) or (table_name='platform_settings' and column_name in ('offers_day_on','papers_until')))) <> 6 then raise exception 'NOTHING SAVED, the new columns'; end if;
  if exists (select 1 from customers where avoid_products is not null or offers_yes_on is not null or offers_yes_by is not null or offers_stopped_on is not null) or (select offers_day_on or papers_until is not null from platform_settings where id) then raise exception 'NOTHING SAVED, the new columns should be empty'; end if;
  foreach f in array array['public.set_offers(uuid,uuid,boolean)','public.remove_old_allergy(uuid,uuid)','public.mark_wps_sent(uuid,boolean)','public.old_papers(uuid)'] loop
    if has_function_privilege('anon',f,'execute') or not has_function_privilege('authenticated',f,'execute') then raise exception 'NOTHING SAVED, rights of %', f; end if;
  end loop;
  if has_function_privilege('authenticated','public.customer_safe_way()','execute') or has_function_privilege('anon','public.customer_safe_way()','execute') then raise exception 'NOTHING SAVED, rights'; end if;
  if has_column_privilege('anon','public.platform_settings','papers_until','select') or has_column_privilege('authenticated','public.platform_settings','papers_until','update') or has_column_privilege('authenticated','public.customers','offers_yes_on','update') or has_column_privilege('anon','public.customers','avoid_products','update') or not has_column_privilege('authenticated','public.customers','avoid_products','update') then raise exception 'NOTHING SAVED, rights of the columns'; end if;
  return jsonb_build_object('ok', true);
end $p$;
do $after252$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'after252: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'admin_person_erase,client_card,compliance_status,customer_safe_way,delete_customer,import_customer,import_mark,mark_wps_sent,merge_customers,old_papers,remove_old_allergy,set_offers,sign_hygiene_log,update_document' then raise exception 'after252: functions that differ: %', d; end if;
  if exists (select 1 from _f f left join pg_temp.fns() g on g.k=f.k where f.rights is distinct from g.rights) then raise exception 'after252: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'after252: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'mark_wps_sent,old_papers,remove_old_allergy,set_offers' then raise exception 'after252: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after252: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after252: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'after252: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers,platform_settings' then raise exception 'after252: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers_safe_way on customers' then raise exception 'after252: triggers: %', d; end if;
  perform pg_temp.job_live();
end $after252$;
drop function pg_temp.job_live();
create temp table _clock as select clock_timestamp() as t0;
-- The Safe Way, file 2 of 2: closes the old ways. Only after the new app is live.
--   No new copy, no number of a paper, no new allergy text for a person, and a mark on a customer only with a reason from the list.
-- What is saved stays as it is: nothing is changed or deleted here. Pets keep their own "Allergies".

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

-- ── 1. No new health text about a person, and no old warning lost ────────────────────────────────────────────────────────────────
create function public.customer_no_health() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('saloqo.keep_customer', true), '') = '1' then
    return new;   -- two customers become one: both old texts stay
  end if;
  if (nullif(btrim(new.allergies), '') is not null and (tg_op = 'INSERT' or new.allergies is distinct from old.allergies))
     or ('allergy' = any (new.risk_flags) and (tg_op = 'INSERT' or not 'allergy' = any (old.risk_flags))) then
    raise exception 'allergies_closed' using errcode = '22023';
  end if;
  -- An old note, or its alert alone, goes only when a product to avoid is written: also from an app that was still open, or a
  -- direct change. A customer deleted on request takes everything along. Qatar writes no products, so nothing waits there.
  if tg_op = 'UPDATE' and nullif(btrim(new.avoid_products), '') is null and new.deleted_at is null
     and ((old.allergies is not null and nullif(btrim(new.allergies), '') is null)
          or ('allergy' = any (old.risk_flags) and not coalesce('allergy' = any (new.risk_flags), false)))
     and (select country_code from businesses where id = new.business_id) is distinct from 'QA' then
    raise exception 'avoid_first' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger customers_no_health before insert or update of allergies, risk_flags on public.customers
  for each row execute function public.customer_no_health();
revoke execute on function public.customer_no_health() from public, anon, authenticated;

-- A file from another app: the column stays out.
select pg_temp.patch('public.import_customer(public.imports,uuid,integer,jsonb)',
  $o$  v_allergies text := case when v_country <> 'QA' then nullif(btrim(coalesce(r ->> 'allergies', '')), '') end;$o$,
  $n$  v_allergies text;   -- never from a file any more$n$);

-- Undo of an import leaves an old allergy note, and its alert, where they are.
select pg_temp.patch('public.import_undo(uuid)',
  $o$      risk_flags = case when md5(allergies) = f.filled ->> 'allergies' and f.filled @> '{"flag": true}'
                        then array_remove(risk_flags, 'allergy') else risk_flags end,
      allergies = case when md5(allergies) = f.filled ->> 'allergies' then null else allergies end,
$o$, '');

-- ── 2. Marks on customers: a reason from the list ───────────────────────────────────────────────────────────────────
-- "not valid": a text written before today stays; every new one is checked.
alter table public.customer_flags add constraint customer_flags_reason_list
  check (reason in ('missed_visits', 'late_cancellation', 'other')) not valid;
select pg_temp.patch('public.set_customer_flag(uuid,uuid,text,text)',
  $o$  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
$o$, $n$  if v_reason not in ('missed_visits', 'late_cancellation', 'other') then
    raise exception 'reason_from_list' using errcode = '22023';
  end if;
$n$,
  $o$c.name || ' (' || v_reason || ')',$o$, $n$c.name || ' (' || replace(v_reason, '_', ' ') || ')',$n$);
-- The history says "missed visits" in words, so a customer deleted on request loses the words there too.
select pg_temp.patch('public.forget_flags(uuid,uuid)',
  $o$summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),$o$,
  $n$summary = replace(replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'), replace(coalesce(before ->> 'reason', after ->> 'reason'), '_', ' '), '—'),$n$);

-- ── 3. Papers: no copy, no number ───────────────────────────────────────────────────────────────────────────────────
drop policy "documents by login type: upload" on storage.objects;
create or replace function public.attach_document_evidence(p_document uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
create or replace function public.attach_wps_evidence(p_line uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
  $o$  foreach k in array$o$, $n$  if v_path is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  foreach k in array$n$);
select pg_temp.patch('public.save_document(jsonb)',
  $o$  if v_type is null or v_holder not in$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_type is null or v_holder not in$n$);
select pg_temp.patch('public.update_document(jsonb)',
  $o$  if v_expires < v_issued then$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null and btrim(p ->> 'number') is distinct from d.number then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_expires < v_issued then$n$);

-- The kind message to salons with old copies: 30 days from today. After it nothing is deleted by itself.
update public.platform_settings set papers_until = (now() at time zone 'Asia/Dubai')::date + 30 where id;

create temp table _held2 as select round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 2) as s; drop table _clock;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ declare u date; begin
  select papers_until into u from platform_settings where id;
  if u is distinct from (now() at time zone 'Asia/Dubai')::date + 30 then raise exception 'NOTHING SAVED, the date: %', u; end if;
  if (select offers_day_on from platform_settings where id) then raise exception 'NOTHING SAVED, offers'; end if;
  if exists (select 1 from pg_policies where schemaname='storage' and policyname='documents by login type: upload') or not exists (select 1 from pg_policies where schemaname='storage' and policyname='documents by login type: read') then raise exception 'NOTHING SAVED, the rules for the store'; end if;
  if (select count(*) from pg_constraint where conname='customer_flags_reason_list' and not convalidated) <> 1 then raise exception 'NOTHING SAVED, the list of reasons'; end if;
  return jsonb_build_object('download until', u);
end $p$;
do $after253$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'after253: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'admin_person_erase,attach_document_evidence,attach_wps_evidence,client_card,compliance_status,customer_no_health,customer_safe_way,delete_customer,forget_flags,import_customer,import_mark,import_undo,mark_wps_sent,merge_customers,old_papers,remove_old_allergy,save_document,set_customer_flag,set_offers,sign_hygiene_log,update_document' then raise exception 'after253: functions that differ: %', d; end if;
  if exists (select 1 from _f f left join pg_temp.fns() g on g.k=f.k where f.rights is distinct from g.rights) then raise exception 'after253: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'after253: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'mark_wps_sent,old_papers,remove_old_allergy,set_offers' then raise exception 'after253: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after253: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'after253: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'storage/objects/documents by login type: upload' then raise exception 'after253: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers,platform_settings' then raise exception 'after253: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers_no_health on customers,customers_safe_way on customers' then raise exception 'after253: triggers: %', d; end if;
  perform pg_temp.job_live();
end $after253$;
create temp table _tr (j jsonb);
do $tries$
declare b uuid; br uuid; usr uuid; mem uuid; c uuid; c2 uuid; x customers; got text; p jsonb; z record; n int := 0; copies int := 0; closed int := 0; numbers int := 0; n_ok int := 0;
begin
  select m.business_id, m.user_id, m.id into b, usr, mem from members m join businesses y on y.id=m.business_id join subscriptions s on s.business_id=y.id
    where m.role='owner' and m.active and m.user_id is not null and y.closed_at is null and y.country_code='AE' and coalesce(greatest(s.free_until, s.paid_until) >= current_date, s.access_type='comp') order by y.created_at limit 1;
  if b is null then raise exception 'no salon to try it on'; end if;
  select id into br from branches where business_id=b order by created_at limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', usr, 'role', 'authenticated')::text, true);
  -- a birthday loses its year, a product to avoid is kept
  insert into customers (business_id, name, birthday, avoid_products) values (b, 'Dry Run One', '1990-05-06', ' Ammonia dye ') returning * into x; c := x.id;
  if x.birthday <> '1904-05-06' or x.avoid_products <> 'Ammonia dye' or x.offers_yes_on is not null then raise exception 'customer: % %', x.birthday, x.avoid_products; end if; n_ok := n_ok + 1;
  perform set_config('role','authenticated',true); p := public.client_card(br, c); perform set_config('role','postgres',true);
  if p::text not like '%Ammonia dye%' then raise exception 'the card does not show the product'; end if; n_ok := n_ok + 1;
  -- closed: new allergy text, a free reason
  begin insert into customers (business_id, name, allergies) values (b, 'Dry Run Two', 'x'); got := 'saved'; exception when others then got := sqlerrm; end;
  if got <> 'allergies_closed' then raise exception 'new allergy text: %', got; end if; n_ok := n_ok + 1;
  perform set_config('role','authenticated',true);
  begin perform public.set_customer_flag(br, c, 'deposit', 'some free words'); got := 'saved'; exception when others then got := sqlerrm; end;
  if got <> 'reason_from_list' then raise exception 'a free reason: %', got; end if; n_ok := n_ok + 1;
  perform public.set_customer_flag(br, c, 'deposit', 'missed_visits'); n_ok := n_ok + 1;
  begin insert into storage.objects (bucket_id, name, owner) values ('documents', b || '/compliance/dry.pdf', usr); got := 'saved'; exception when others then got := sqlerrm; end;
  if got not like '%row-level security%' then raise exception 'a new copy: %', got; end if; n_ok := n_ok + 1;
  begin perform public.save_document(jsonb_build_object('business_id', b, 'branch_id', br, 'number', '123')); got := 'saved'; exception when others then got := sqlerrm; end;
  if got <> 'papers_closed' then raise exception 'a number: %', got; end if; n_ok := n_ok + 1;
  perform set_config('role','postgres',true);
  -- every owner sees only the old copies of the own salon; all together it is everything that is stored
  for z in select distinct on (m.business_id) m.business_id bb, m.user_id uu from members m where m.role='owner' and m.active and m.user_id is not null order by m.business_id, m.created_at loop
    perform set_config('request.jwt.claims', json_build_object('sub', z.uu, 'role', 'authenticated')::text, true); perform set_config('role','authenticated',true);
    p := public.old_papers(z.bb); perform set_config('role','postgres',true); n := n + 1;
    if exists (select 1 from jsonb_array_elements(p -> 'papers') e where e ->> 'path' is not null and split_part(e ->> 'path', '/', 1) <> z.bb::text) then raise exception 'a copy of another salon'; end if;
    copies := copies + (select count(*) from jsonb_array_elements(p -> 'papers') e where e ->> 'path' is not null); numbers := numbers + (select count(*) from jsonb_array_elements(p -> 'papers') e where e ->> 'number' is not null);
  end loop;
  perform set_config('request.jwt.claims', '', true);
  -- a salon without an active owner (a closed one) has nobody who can open the list: its copies are counted apart
  select count(*) into closed from storage.objects o where o.bucket_id='documents' and not exists (select 1 from members m where m.business_id::text = split_part(o.name, '/', 1) and m.role='owner' and m.active and m.user_id is not null);
  if copies + closed <> (select count(*) from storage.objects where bucket_id='documents') then raise exception 'copies in the lists %, of salons without an owner %, stored %', copies, closed, (select count(*) from storage.objects where bucket_id='documents'); end if;
  insert into _tr values (jsonb_build_object('tries right', n_ok, 'owners', n, 'old copies to download', copies, 'copies of salons without an owner', closed, 'numbers', numbers));
  raise exception 'UNDO THE TRIES %', (select j from _tr);
exception when raise_exception then
  if sqlerrm not like 'UNDO THE TRIES %' then raise; end if; insert into _tr values (substr(sqlerrm, 16)::jsonb);
end $tries$;
do $aftertries$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'aftertries: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'admin_person_erase,attach_document_evidence,attach_wps_evidence,client_card,compliance_status,customer_no_health,customer_safe_way,delete_customer,forget_flags,import_customer,import_mark,import_undo,mark_wps_sent,merge_customers,old_papers,remove_old_allergy,save_document,set_customer_flag,set_offers,sign_hygiene_log,update_document' then raise exception 'aftertries: functions that differ: %', d; end if;
  if exists (select 1 from _f f left join pg_temp.fns() g on g.k=f.k where f.rights is distinct from g.rights) then raise exception 'aftertries: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'aftertries: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'mark_wps_sent,old_papers,remove_old_allergy,set_offers' then raise exception 'aftertries: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'aftertries: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'aftertries: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'storage/objects/documents by login type: upload' then raise exception 'aftertries: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers,platform_settings' then raise exception 'aftertries: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers_no_health on customers,customers_safe_way on customers' then raise exception 'aftertries: triggers: %', d; end if;
  perform pg_temp.job_live();
end $aftertries$;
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
do $back253$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'back253: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from 'admin_person_erase,client_card,compliance_status,customer_safe_way,delete_customer,import_customer,import_mark,mark_wps_sent,merge_customers,old_papers,remove_old_allergy,set_offers,sign_hygiene_log,update_document' then raise exception 'back253: functions that differ: %', d; end if;
  if exists (select 1 from _f f left join pg_temp.fns() g on g.k=f.k where f.rights is distinct from g.rights) then raise exception 'back253: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'back253: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from 'mark_wps_sent,old_papers,remove_old_allergy,set_offers' then raise exception 'back253: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back253: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back253: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back253: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers,platform_settings' then raise exception 'back253: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers_safe_way on customers' then raise exception 'back253: triggers: %', d; end if;
  
end $back253$;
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
do $back252$
declare d text;
begin
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h; if d is not null then raise exception 'back252: a table differs: %', d; end if;
  select string_agg(distinct coalesce(f.n,g.n), ',' order by coalesce(f.n,g.n)) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights); if d is distinct from null then raise exception 'back252: functions that differ: %', d; end if;
  if exists (select 1 from _f f left join pg_temp.fns() g on g.k=f.k where f.rights is distinct from g.rights) then raise exception 'back252: rights of an old function differ'; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if d is not null then raise exception 'back252: a visitor may now call: %', d; end if;
  select string_agg(n, ',' order by n) into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if d is distinct from null then raise exception 'back252: a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back252: a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'back252: differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back252: rules that differ: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from 'customers,platform_settings' then raise exception 'back252: who may read a table differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ',' order by coalesce(a.k,b.k)) into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v; if d is distinct from null then raise exception 'back252: triggers: %', d; end if;
  
end $back252$;
do $end$ begin
  raise exception 'DRY RUN OK, ROLLING BACK [file 252 in % s; file 253 in % s; tables % with % rows the same; functions %; %; both ways back tried: all functions as before]', (select s from _held1), (select s from _held2), (select count(*) from _a), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select j from _tr);
end $end$;
rollback;
