-- Settings → Tax & receipts (brief B8), item tax categories in bulk (B2.5), sign-up with the country's tax (B11), and
-- what a new branch starts with.

-- A receipt prefix from the branch's name ("Al Barsha Gents" → "ABG", "Downtown" → "DOW"), different from the salon's
-- other branches.
create function public.prefix_from_name(p_name text) returns text
language sql immutable set search_path = public as $$
  select coalesce(nullif(left(case when array_length(w, 1) > 1 then (select string_agg(left(x, 1), '') from unnest(w) x)
                                   else left(w[1], 3) end, 3), ''), 'S')
  from (select regexp_split_to_array(btrim(regexp_replace(upper(coalesce(p_name, '')), '[^A-Z0-9 ]', '', 'g')), '\s+') as w) x
$$;
create function public.branch_prefix(p_business uuid, p_name text, p_branch uuid default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_base text := public.prefix_from_name(p_name);
  v_try text := v_base;
  n int := 1;
begin
  while exists (select 1 from branches where business_id = p_business and invoice_prefix = v_try
                and id is distinct from p_branch) loop
    n := n + 1;
    v_try := left(v_base, 5) || n::text;
  end loop;
  return v_try;
end;
$$;

-- A new branch: its own prefix; the salon's first branch's region, receipt languages and US settings until the owner
-- changes them.
create function public.branches_tax_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f branches;
begin
  if new.invoice_prefix is null then
    new.invoice_prefix := public.branch_prefix(new.business_id, new.name);
  end if;
  select * into f from branches where business_id = new.business_id order by created_at, id limit 1;
  if f.id is not null then
    new.tax_region := coalesce(new.tax_region, f.tax_region);
    new.tax_id_2 := coalesce(new.tax_id_2, f.tax_id_2);
    if new.receipt_language = 'en' then
      new.receipt_language := f.receipt_language;
    end if;
    new.receipt_language_2 := coalesce(new.receipt_language_2, f.receipt_language_2);
    new.us_combined_rate := coalesce(new.us_combined_rate, f.us_combined_rate);
    new.us_services_taxed := new.us_services_taxed or f.us_services_taxed;
    new.einvoice_turnover := new.einvoice_turnover or f.einvoice_turnover;
    new.trade_name := coalesce(new.trade_name, f.trade_name);
  end if;
  return new;
end;
$$;
create trigger branches_tax_defaults before insert on public.branches
  for each row execute function public.branches_tax_defaults();
revoke execute on function public.branches_tax_defaults(), public.branch_prefix(uuid, text, uuid)
  from public, anon, authenticated;

-- Settings → Tax & receipts (owner): registered or not, province or state, tax numbers, prices with or without tax
-- (only where the law lets the salon choose: India), receipt languages, names and address, the receipt prefix, and in
-- the US the combined rate and whether the state taxes salon services. Tax numbers that don't match the country's
-- format save with a warning (brief B7). Returns the warnings to show.
create function public.update_branch_tax(p_branch uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  b branches;
  bu businesses;
  pr tax_country_profiles;
  rg tax_regions;
  v_reg boolean;
  v_region text;
  v_tax_id text;
  v_tax_id_2 text;
  v_incl boolean;
  v_lang text;
  v_lang2 text;
  v_us_rate numeric;
  v_us_svc boolean;
  v_prefix text;
  v_warnings text[] := '{}';
  v_langs text[] := array['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'];
begin
  select * into b from branches where id = p_branch;
  select * into bu from businesses where id = b.business_id;
  select * into pr from tax_country_profiles where country_code = bu.country_code;
  v_reg := coalesce((p ->> 'registered')::boolean, b.vat_mode = 'on');
  v_region := case when p ? 'tax_region' then nullif(upper(btrim(p ->> 'tax_region')), '') else b.tax_region end;
  select * into rg from tax_regions where country_code = bu.country_code and region_code = v_region;
  if v_region is not null and rg.region_code is null then
    raise exception 'unknown_setting: tax_region' using errcode = '22023';
  end if;
  if v_reg and coalesce(pr.needs_region, false) and v_region is null then
    raise exception 'tax_region_required' using errcode = '22023';
  end if;
  v_tax_id := case when p ? 'tax_id' then nullif(upper(btrim(p ->> 'tax_id')), '') else b.trn end;
  v_tax_id_2 := case when p ? 'tax_id_2' then nullif(upper(btrim(p ->> 'tax_id_2')), '') else b.tax_id_2 end;
  if char_length(v_tax_id) > 40 or char_length(v_tax_id_2) > 40 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  v_incl := case when pr.prices_include_tax_locked then pr.prices_include_tax_default
                 else coalesce((p ->> 'prices_include_tax')::boolean, b.tax_inclusive) end;
  v_lang := coalesce(nullif(p ->> 'receipt_language', ''), b.receipt_language);
  v_lang2 := case when p ? 'receipt_language_2' then nullif(p ->> 'receipt_language_2', '') else b.receipt_language_2 end;
  if not (v_lang = any (v_langs)) or (v_lang2 is not null and not (v_lang2 = any (v_langs))) then
    raise exception 'unknown_setting: receipt_language' using errcode = '22023';
  end if;
  if v_lang2 = v_lang then
    v_lang2 := null;
  end if;
  v_us_rate := case when p ? 'us_combined_rate' then nullif(p ->> 'us_combined_rate', '')::numeric
                    when v_region is distinct from b.tax_region then coalesce(rg.default_rate, b.us_combined_rate)
                    else b.us_combined_rate end;
  if v_us_rate is not null and (v_us_rate not between 0 and 20 or v_us_rate <> round(v_us_rate, 3)) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  v_us_svc := coalesce((p ->> 'us_services_taxed')::boolean,
                       case when v_region is distinct from b.tax_region then rg.services_taxed_default end,
                       b.us_services_taxed);
  v_prefix := case when p ? 'invoice_prefix' then upper(btrim(coalesce(p ->> 'invoice_prefix', ''))) else b.invoice_prefix end;
  if v_prefix is null or v_prefix !~ '^[A-Z0-9]{1,6}$' then
    raise exception 'invalid_prefix' using errcode = '22023';
  end if;
  if bu.country_code = 'IN' and char_length(v_prefix) > 3 then
    raise exception 'receipt_number_too_long' using errcode = '22023';
  end if;
  if exists (select 1 from branches where business_id = b.business_id and id <> p_branch and invoice_prefix = v_prefix) then
    raise exception 'prefix_taken' using errcode = '23505';
  end if;
  if (p ? 'legal_name' and char_length(btrim(p ->> 'legal_name')) > 120)
     or (p ? 'trade_name' and char_length(btrim(p ->> 'trade_name')) > 120)
     or (p ? 'address' and char_length(btrim(p ->> 'address')) > 300) then
    raise exception 'too_long' using errcode = '22023';
  end if;

  if v_reg and v_tax_id is not null and pr.tax_id_pattern is not null and v_tax_id !~ pr.tax_id_pattern then
    v_warnings := array_append(v_warnings, 'tax_id_format');
  end if;
  if v_reg and v_tax_id_2 is not null and pr.tax_id_2_pattern is not null and v_tax_id_2 !~ pr.tax_id_2_pattern then
    v_warnings := array_append(v_warnings, 'tax_id_2_format');
  end if;
  if v_reg and v_tax_id is null and pr.tax_id_label is not null and pr.support_level = 'full' then
    v_warnings := array_append(v_warnings, 'tax_id_missing');
  end if;
  if v_reg and pr.support_level = 'unregistered_only' then
    v_warnings := array_append(v_warnings, 'zatca');
  end if;
  if pr.country_code is null or pr.support_level = 'not_yet' then
    v_warnings := array_append(v_warnings, 'not_supported');
  end if;

  update branches set
    vat_mode = case when v_reg then 'on' else 'off' end::vat_mode,
    tax_region = v_region,
    trn = v_tax_id,
    tax_id_2 = v_tax_id_2,
    tax_inclusive = v_incl,
    receipt_language = v_lang,
    receipt_language_2 = v_lang2,
    us_combined_rate = v_us_rate,
    us_services_taxed = v_us_svc,
    invoice_prefix = v_prefix,
    einvoice_turnover = coalesce((p ->> 'einvoice_turnover')::boolean, einvoice_turnover),
    legal_name = case when p ? 'legal_name' then nullif(btrim(p ->> 'legal_name'), '') else legal_name end,
    trade_name = case when p ? 'trade_name' then nullif(btrim(p ->> 'trade_name'), '') else trade_name end,
    address = case when p ? 'address' then nullif(btrim(p ->> 'address'), '') else address end,
    settings = settings || jsonb_build_object('tax_confirmed', true)
  where id = p_branch;
  perform public.write_audit(b.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Updated tax and receipts',
    jsonb_build_object('registered', b.vat_mode = 'on', 'tax_region', b.tax_region, 'tax_id', b.trn,
                       'prices_include_tax', b.tax_inclusive, 'prefix', b.invoice_prefix),
    jsonb_build_object('registered', v_reg, 'tax_region', v_region, 'tax_id', v_tax_id, 'prices_include_tax', v_incl,
                       'prefix', v_prefix));
  return jsonb_build_object('warnings', to_jsonb(v_warnings));
end;
$$;
revoke execute on function public.update_branch_tax(uuid, jsonb) from public, anon;

-- The tax category of services and products in bulk (owner); India also the SAC (services), HSN and GST rate
-- (products). p: {items: [{type: service|item, id, tax_category, sac_code, hsn_code, gst_rate}]}.
create function public.set_item_tax(p_business uuid, p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  x jsonb;
  v_changed int := 0;
  k int;
  v_member uuid;
begin
  if not public.has_role(p_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_member := public.current_member_id(p_business);
  for x in select * from jsonb_array_elements(coalesce(p -> 'items', '[]')) loop
    if x ? 'tax_category' and not (x ->> 'tax_category' = any (array['hair_service', 'other_service', 'product', 'exempt', 'voucher'])) then
      raise exception 'invalid_tax_category' using errcode = '22023';
    end if;
    if x ->> 'type' = 'service' then
      update services set
        tax_category = coalesce(x ->> 'tax_category', tax_category),
        sac_code = case when x ? 'sac_code' then nullif(btrim(x ->> 'sac_code'), '') else sac_code end
      where id = (x ->> 'id')::uuid and business_id = p_business;
    elsif x ->> 'type' = 'item' then
      update inventory_items set
        tax_category = coalesce(x ->> 'tax_category', tax_category),
        hsn_code = case when x ? 'hsn_code' then nullif(btrim(x ->> 'hsn_code'), '') else hsn_code end,
        gst_rate = coalesce((x ->> 'gst_rate')::smallint, gst_rate)
      where id = (x ->> 'id')::uuid and business_id = p_business;
    else
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    get diagnostics k = row_count;
    v_changed := v_changed + k;
  end loop;
  perform public.write_audit(p_business, null, v_member, 'update', 'tax_categories', null,
    'Updated the tax of ' || v_changed || ' items');
  return v_changed;
end;
$$;
revoke execute on function public.set_item_tax(uuid, jsonb) from public, anon;

-- Sign-up: the province or state, the second tax number (Quebec), the US rate and receipt languages; prices with or
-- without tax as the country's law says. Otherwise as before.
create or replace function public.create_business(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_business uuid;
  v_branch uuid;
  v_member uuid;
  v_mode salon_mode := (p ->> 'mode')::salon_mode;
  v_vat vat_mode := coalesce(nullif(p ->> 'vat_mode', ''), 'off')::vat_mode;
  v_cash bigint := coalesce((p ->> 'opening_cash_minor')::bigint, 0);
  v_code text;
  v_country text := upper(coalesce(nullif(btrim(p ->> 'country_code'), ''), 'AE'));
  v_currency text := upper(coalesce(nullif(btrim(p ->> 'currency'), ''), case when v_country = 'AE' then 'AED' end));
  v_timezone text := coalesce(nullif(btrim(p ->> 'timezone'), ''), case when v_country = 'AE' then 'Asia/Dubai' end);
  v_tax_rate numeric := coalesce((p ->> 'tax_rate_bps')::numeric, case when v_country = 'AE' then 500 else 0 end);
  v_tax2_rate numeric := coalesce((p ->> 'tax2_rate_bps')::numeric, 0);
  v_region text := coalesce(btrim(p ->> 'tax_region'), '');
  pr tax_country_profiles;
  rg tax_regions;
  v_us_rate numeric := nullif(p ->> 'us_combined_rate', '')::numeric;
  v_lang text := nullif(btrim(p ->> 'receipt_language'), '');
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  -- One setup at a time per owner: a double tap or a retry after a timeout must not create two
  -- salons (both requests would pass the check below before either had committed).
  perform pg_advisory_xact_lock(hashtextextended('create_business:' || v_user::text, 0));
  if exists (select 1 from members where user_id = v_user) then
    raise exception 'already_has_business' using errcode = '23505';
  end if;
  if v_mode is null then
    raise exception 'mode_required' using errcode = '22023';
  end if;
  if v_cash < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- Any country: its currency, time zone and sales tax (rate, name, included in prices or added on top). The UAE
  -- tax number (TRN) is 15 digits; elsewhere a tax number is optional and free-form.
  if v_country !~ '^[A-Z]{2}$' or coalesce(v_currency, '') !~ '^[A-Z]{3}$'
     or not exists (select 1 from pg_timezone_names where name = v_timezone) then
    raise exception 'invalid_country' using errcode = '22023';
  end if;
  if v_tax_rate not between 0 and 3000 or v_tax_rate <> round(v_tax_rate, 1) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  -- A second tax beside the first (Canada's PST, RST or QST) needs a name; the province picked, a two-letter code.
  if v_tax2_rate not between 0 and 3000 or v_tax2_rate <> round(v_tax2_rate, 1) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if v_tax2_rate > 0 and nullif(btrim(p ->> 'tax2_name'), '') is null then
    raise exception 'tax2_name_required' using errcode = '22023';
  end if;
  if v_region !~ '^([A-Z]{2})?$' then
    raise exception 'unknown_setting: tax_region' using errcode = '22023';
  end if;
  -- Tax by country (brief B8): the province or state where the country needs one; the US combined rate. A tax number
  -- that doesn't match its country's format is a warning in the app, never a refusal (brief B7).
  select * into pr from tax_country_profiles where country_code = v_country;
  select * into rg from tax_regions where country_code = v_country and region_code = nullif(v_region, '');
  if v_region <> '' and rg.region_code is null and pr.needs_region then
    raise exception 'unknown_setting: tax_region' using errcode = '22023';
  end if;
  if v_us_rate is not null and (v_us_rate not between 0 and 20 or v_us_rate <> round(v_us_rate, 3)) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if v_lang is not null and v_lang not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then
    raise exception 'unknown_setting: receipt_language' using errcode = '22023';
  end if;

  -- Two salons signing up at the same moment can draw the same free code; the second draws again.
  for attempt in 1..5 loop
    v_code := public.unique_business_code(p ->> 'business_name');
    begin
      insert into businesses (name, code, created_by, is_demo, country_code, currency, timezone)
      values (btrim(p ->> 'business_name'), v_code, v_user, coalesce((p ->> 'is_demo')::boolean, false) and coalesce(auth.jwt() ->> 'role', '') = 'service_role',
              v_country, v_currency, v_timezone)
      returning id into v_business;
      exit;
    exception when unique_violation then
      if attempt = 5 then
        raise;
      end if;
    end;
  end loop;

  insert into branches (business_id, name, mode, address, phone, opening_hours, vat_mode, trn, tax_name, tax_rate_bps,
                        tax_inclusive, tax_id_label, tax2_name, tax2_rate_bps, settings, tax_region, tax_id_2,
                        us_combined_rate, us_services_taxed, receipt_language, receipt_language_2)
  values (
    v_business,
    coalesce(nullif(btrim(p ->> 'branch_name'), ''), btrim(p ->> 'business_name')),
    v_mode,
    nullif(btrim(p ->> 'address'), ''),
    nullif(btrim(p ->> 'phone'), ''),
    coalesce(p -> 'opening_hours', '{"open":"09:00","close":"22:00","days":[0,1,2,3,4,5,6]}'::jsonb),
    v_vat,
    case when v_vat = 'on' then nullif(btrim(p ->> 'trn'), '') end,
    coalesce(nullif(btrim(p ->> 'tax_name'), ''), 'VAT'),
    v_tax_rate,
    -- Prices include tax: fixed by the country where the law decides (all but India), else the owner's choice.
    case when pr.prices_include_tax_locked then pr.prices_include_tax_default
         else coalesce((p ->> 'tax_inclusive')::boolean, pr.prices_include_tax_default, true) end,
    coalesce(nullif(btrim(p ->> 'tax_id_label'), ''), case when v_country = 'AE' then 'TRN' else 'Tax ID' end),
    case when v_tax2_rate > 0 then left(btrim(p ->> 'tax2_name'), 20) end,
    v_tax2_rate,
    jsonb_strip_nulls(jsonb_build_object('tax_region', nullif(v_region, ''))) || jsonb_build_object(
      'waiting_target_min', 10, 'cancel_cutoff_hours', 12, 'default_deposit_minor', 0,
      'staff_can_sell', false, 'block_insufficient_stock', false,
      'tax_confirmed', true, 'opening_cash_set', v_cash > 0
    ),
    rg.region_code,
    case when v_vat = 'on' then nullif(upper(btrim(p ->> 'tax_id_2')), '') end,
    coalesce(v_us_rate, rg.default_rate),
    coalesce((p ->> 'us_services_taxed')::boolean, rg.services_taxed_default, false),
    coalesce(v_lang, rg.receipt_language_default, pr.receipt_language_default, 'en'),
    case when v_lang is null then coalesce(rg.receipt_language_2_default, pr.receipt_language_2_default)
         else nullif(btrim(p ->> 'receipt_language_2'), '') end
  )
  returning id into v_branch;

  insert into members (business_id, user_id, role, display_name, default_branch_id)
  values (v_business, v_user, 'owner', coalesce(nullif(btrim(p ->> 'owner_name'), ''), 'Owner'), v_branch)
  returning id into v_member;
  insert into member_branches (member_id, branch_id) values (v_member, v_branch);

  perform public.seed_system_accounts(v_business);
  insert into periods (business_id, month) values (v_business, to_char(public.branch_today(v_branch), 'YYYY-MM'));
  perform public.seed_mode_catalogue(v_business, v_branch, v_mode);
  insert into sale_counters (branch_id) values (v_branch);

  if v_cash > 0 then
    perform public.post_journal(v_business, v_branch, public.branch_today(v_branch), 'opening_cash', v_branch,
      'Opening cash', v_member,
      jsonb_build_array(jsonb_build_object('account', 'cash', 'debit', v_cash),
                        jsonb_build_object('account', 'owner_equity', 'credit', v_cash)));
  end if;

  perform public.write_audit(v_business, v_branch, v_member, 'create', 'business', v_business,
    'Set up ' || btrim(p ->> 'business_name'));

  return jsonb_build_object('business_id', v_business, 'branch_id', v_branch, 'member_id', v_member, 'code', v_code);
end;
$$;

-- Changing the salon's country before any money is recorded (2026-10-06): the province or state, the second tax
-- number, the US settings and the receipt languages belonged to the old country, so the branches start again from
-- the new country's (a Quebec salon moved to the US must not keep printing French receipts for QC).
create or replace function public.change_country(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  m members;
  pr tax_country_profiles;
  v_country text := upper(nullif(btrim(p ->> 'country_code'), ''));
  v_currency text := upper(nullif(btrim(p ->> 'currency'), ''));
  v_timezone text := nullif(btrim(p ->> 'timezone'), '');
  v_tax_rate numeric := coalesce((p ->> 'tax_rate_bps')::numeric, 0);
  v_from text;
begin
  select * into b from businesses where id = (p ->> 'business_id')::uuid for update;
  if b.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into m from members where business_id = b.id and user_id = auth.uid() and active and role = 'owner';
  if m.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(v_country, '') !~ '^[A-Z]{2}$' or coalesce(v_currency, '') !~ '^[A-Z]{3}$'
     or not exists (select 1 from pg_timezone_names where name = v_timezone) then
    raise exception 'invalid_country' using errcode = '22023';
  end if;
  if v_tax_rate not between 0 and 3000 or v_tax_rate <> round(v_tax_rate, 1) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if exists (select 1 from journal_entries where business_id = b.id) then
    raise exception 'country_locked' using errcode = '22023';
  end if;
  -- Setting up is free: these corrections go through even before the plan is switched on (this transaction only).
  perform set_config('salon.plan_check', 'off', true);

  v_from := b.currency;
  if v_from <> v_currency then
    update services set price_minor = public.convert_rough(price_minor, v_from, v_currency) where business_id = b.id;
    -- Selling prices; stock costs only exist once stock has been costed, which posts to the books (locked above).
    update inventory_items set sell_price_minor = public.convert_rough(sell_price_minor, v_from, v_currency)
    where business_id = b.id and sell_price_minor is not null;
    update employees set base_salary_minor = public.convert_rough(base_salary_minor, v_from, v_currency)
    where business_id = b.id;
    update compliance_documents set renewal_cost_minor = public.convert_rough(renewal_cost_minor, v_from, v_currency)
    where business_id = b.id and renewal_cost_minor is not null;
    update appointment_services s set price_minor = public.convert_rough(s.price_minor, v_from, v_currency)
    from appointments a where a.id = s.appointment_id and a.business_id = b.id;
    update branches
    set settings = settings || jsonb_build_object('default_deposit_minor',
      public.convert_rough(coalesce((settings ->> 'default_deposit_minor')::bigint, 0), v_from, v_currency))
    where business_id = b.id;
  end if;

  update businesses set country_code = v_country, currency = v_currency, timezone = v_timezone where id = b.id;
  select * into pr from tax_country_profiles where country_code = v_country;
  update branches
  set tax_name = coalesce(nullif(btrim(p ->> 'tax_name'), ''), 'VAT'),
      tax_rate_bps = v_tax_rate,
      tax_inclusive = case when pr.prices_include_tax_locked then pr.prices_include_tax_default
                           else coalesce((p ->> 'tax_inclusive')::boolean, pr.prices_include_tax_default, true) end,
      tax_id_label = coalesce(nullif(btrim(p ->> 'tax_id_label'), ''), case when v_country = 'AE' then 'TRN' else 'Tax ID' end),
      -- No tax in the new country, or a UAE salon without a valid 15-digit TRN: tax off until the owner sets it.
      vat_mode = case when v_tax_rate = 0 or (v_country = 'AE' and coalesce(trn, '') !~ '^[0-9]{15}$') then 'off' else vat_mode end,
      tax_region = case when v_country = b.country_code then tax_region end,
      tax_id_2 = case when v_country = b.country_code then tax_id_2 end,
      us_combined_rate = case when v_country = b.country_code then us_combined_rate end,
      us_services_taxed = case when v_country = b.country_code then us_services_taxed else false end,
      receipt_language = case when v_country = b.country_code then receipt_language
                              else coalesce(pr.receipt_language_default, 'en') end,
      receipt_language_2 = case when v_country = b.country_code then receipt_language_2 else pr.receipt_language_2_default end,
      settings = case when v_country = b.country_code then settings else settings - 'tax_region' end
  where business_id = b.id;

  perform public.write_audit(b.id, null, m.id, 'edit', 'business', b.id,
    'Changed the country from ' || b.country_code || ' (' || v_from || ', ' || b.timezone || ') to ' || v_country
    || ' (' || v_currency || ', ' || v_timezone || ')');
end;
$$;
revoke execute on function public.change_country(jsonb) from public, anon;
