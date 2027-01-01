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
