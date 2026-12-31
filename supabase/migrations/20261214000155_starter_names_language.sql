-- Starter names in the owner's language (Batch 2, item 8, approved by the owner on 14 Dec 2026: "written once in the
-- owner's language when the salon is made"; existing salons keep theirs). Setup sends the names of the new salon's
-- starter categories, stock items, services and rooms in the language the owner set it up in
-- (src/features/setup/starterNames.ts), keyed by the English name: { "category": { "Hair": "شعر", ... }, "item": ...,
-- "service": ..., "room": ... }. Each one is used if it is text of the right length; otherwise, or when setup sends
-- nothing (an older app), the English name as before. After that they are the salon's own names.
-- 1. starter_name: the name to use for one starter row.
-- 2. seed_mode_catalogue takes the names (a copy of 20261213000154_capital_letters.sql with only that added; the
--    services and recipes now find their category and items by the English name, whatever the language). A
--    translated name that clashes with one already made falls back to English, so setup can never fail on it.
-- 3. create_business passes setup's names on (a copy of 20261212000146_tax_settings.sql with only that changed).
-- Both stay closed to direct calls from the app, as before (20261004000033_lock_internal_functions.sql).

create function public.starter_name(p_names jsonb, p_kind text, p_english text, p_max int) returns text
language sql immutable set search_path = public as $$
  select coalesce(
    case when jsonb_typeof(p_names -> p_kind -> p_english) = 'string'
              and length(btrim(p_names -> p_kind ->> p_english)) between 1 and p_max
         then btrim(p_names -> p_kind ->> p_english) end,
    p_english)
$$;
revoke execute on function public.starter_name(jsonb, text, text, int) from public, anon, authenticated;

drop function public.seed_mode_catalogue(uuid, uuid, public.salon_mode);

CREATE FUNCTION public.seed_mode_catalogue(p_business uuid, p_branch uuid, p_mode salon_mode, p_names jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  -- [category, icon]
  cats jsonb := case p_mode
    when 'gents' then '[["Hair","scissors"],["Beard","brush"],["Colour","palette"],["Face","face"],["Massage","massage"]]'
    when 'unisex' then '[["Hair","scissors"],["Colour","palette"],["Beard","brush"],["Nails","hand"],["Treatments","sparkles"]]'
    when 'wellness' then '[["Nails","hand"],["Lashes & Brows","sparkles"],["Skincare & Facials","face"],["Massage","massage"],["Waxing","feather"]]'
    else '[["Hair","scissors"],["Colour","palette"],["Nails","hand"],["Facial","sparkles"],["Makeup","brush"],["Waxing & Threading","feather"],["Spa & Massage","flower"],["Bridal","gem"]]'
  end;
  -- [item, unit]
  items jsonb := case p_mode
    when 'gents' then '[["Blades","pcs"],["Shaving Foam","ml"],["Hair Oil","ml"],["Developer 20 Vol","ml"],["Beard Color","ml"],["Hair Color","ml"],["Gloves","pairs"],["Neck strips","pcs"],["Tissues","pcs"]]'
    when 'unisex' then '[["Neck strips","pcs"],["Styling cream","ml"],["Heat spray","ml"],["Hair Color","ml"],["Developer 20 Vol","ml"],["Gloves","pairs"],["Nail polish","ml"],["Face masks","pcs"]]'
    when 'wellness' then '[["Nail polish","ml"],["Gel polish","ml"],["Lash lift kit","pcs"],["Brow tint","ml"],["Face masks","pcs"],["Cleanser","ml"],["Massage oil","ml"],["Wax","g"],["Gloves","pairs"]]'
    else '[["Styling cream","ml"],["Heat spray","ml"],["Hair Color","ml"],["Developer 20 Vol","ml"],["Gloves","pairs"],["Nail polish","ml"],["Gel polish","ml"],["Face masks","pcs"],["Thread","pcs"],["Wax","g"],["Black soap","g"],["Massage oil","ml"]]'
  end;
  -- [service, category, price in AED fils (converted to the salon's currency), minutes, requires_room, patch_test, [[item, qty], ...]]
  svcs jsonb := case p_mode
    when 'gents' then '[
      ["Haircut","Hair",2500,30,false,false,[["Neck strips",1]]],
      ["Shave","Beard",1500,15,false,false,[["Blades",1],["Shaving Foam",10]]],
      ["Beard Trim","Beard",1000,15,false,false,[["Neck strips",1]]],
      ["Beard Color","Colour",4500,30,false,false,[["Beard Color",20],["Developer 20 Vol",20],["Gloves",1]]],
      ["Hair Color","Colour",8000,45,false,true,[["Hair Color",40],["Developer 20 Vol",40],["Gloves",1]]],
      ["Facial","Face",6000,40,false,false,[["Tissues",4]]],
      ["Head Massage","Massage",3500,20,false,false,[["Hair Oil",15]]]]'
    when 'unisex' then '[
      ["Men''s Haircut","Hair",3500,30,false,false,[["Neck strips",1]]],
      ["Women''s Haircut","Hair",8000,45,false,false,[["Styling cream",5]]],
      ["Blow-dry","Hair",6000,40,false,false,[["Heat spray",5]]],
      ["Hair Color","Colour",15000,75,false,true,[["Hair Color",50],["Developer 20 Vol",50],["Gloves",1]]],
      ["Beard Trim","Beard",2000,15,false,false,[["Neck strips",1]]],
      ["Manicure","Nails",6000,40,false,false,[["Nail polish",2]]],
      ["Facial","Treatments",12000,45,false,false,[["Face masks",1]]]]'
    when 'wellness' then '[
      ["Manicure","Nails",7000,40,false,false,[["Nail polish",2]]],
      ["Pedicure","Nails",9000,50,false,false,[["Nail polish",2]]],
      ["Gel Nails","Nails",12000,60,false,false,[["Gel polish",3]]],
      ["Lash Lift","Lashes & Brows",15000,60,false,true,[["Lash lift kit",1]]],
      ["Brow Shaping & Tint","Lashes & Brows",8000,30,false,true,[["Brow tint",2]]],
      ["Classic Facial","Skincare & Facials",20000,60,true,false,[["Cleanser",10],["Face masks",1]]],
      ["Swedish Massage","Massage",30000,60,true,false,[["Massage oil",20]]],
      ["Deep Tissue Massage","Massage",35000,60,true,false,[["Massage oil",20]]],
      ["Waxing","Waxing",6000,30,false,false,[["Wax",30],["Gloves",1]]]]'
    else '[
      ["Hair Styling","Hair",15000,60,false,false,[["Styling cream",10]]],
      ["Blow-dry","Hair",8000,45,false,false,[["Heat spray",5]]],
      ["Hair Color","Colour",25000,90,false,true,[["Hair Color",60],["Developer 20 Vol",60],["Gloves",1]]],
      ["Manicure","Nails",7000,40,false,false,[["Nail polish",2]]],
      ["Pedicure","Nails",9000,50,false,false,[["Nail polish",2]]],
      ["Gel Nails","Nails",12000,60,false,false,[["Gel polish",3]]],
      ["Facial & Eye","Facial",18000,60,false,false,[["Face masks",1]]],
      ["Threading","Waxing & Threading",2500,15,false,false,[["Thread",1]]],
      ["Waxing","Waxing & Threading",6000,30,false,false,[["Wax",30]]],
      ["Bridal Makeup","Bridal",95000,120,false,false,[]],
      ["Moroccan Bath","Spa & Massage",22000,60,true,false,[["Black soap",30]]],
      ["Swedish Massage","Spa & Massage",30000,60,true,false,[["Massage oil",20]]]]'
  end;
  c jsonb;
  s jsonb;
  r jsonb;
  i int := 0;
  v_cat uuid;
  v_item uuid;
  v_service uuid;
  v_currency text := (select currency from businesses where id = p_business);
  v_name text;
  v_cats jsonb := '{}';
  v_items jsonb := '{}';
begin
  for c in select * from jsonb_array_elements(cats) loop
    v_name := public.starter_name(p_names, 'category', c ->> 0, 40);
    if exists (select 1 from service_categories where business_id = p_business and lower(name) = lower(v_name) and not archived) then
      v_name := c ->> 0;
    end if;
    insert into service_categories (business_id, name, icon, sort) values (p_business, v_name, c ->> 1, i)
    returning id into v_cat;
    v_cats := v_cats || jsonb_build_object(c ->> 0, v_cat);
    i := i + 1;
  end loop;
  for c in select * from jsonb_array_elements(items) loop
    v_name := public.starter_name(p_names, 'item', c ->> 0, 60);
    if exists (select 1 from inventory_items where business_id = p_business and lower(name) = lower(v_name)) then
      v_name := c ->> 0;
    end if;
    insert into inventory_items (business_id, name, kind, unit, reorder_level)
    values (p_business, v_name, 'consumable', c ->> 1, 0)
    returning id into v_item;
    v_items := v_items || jsonb_build_object(c ->> 0, v_item);
    insert into stock_levels (item_id, branch_id, qty) values (v_item, p_branch, 0);
  end loop;
  for s in select * from jsonb_array_elements(svcs) loop
    v_cat := (v_cats ->> (s ->> 1))::uuid;
    insert into services (business_id, category_id, name, price_minor, duration_min, requires_room, requires_patch_test)
    values (p_business, v_cat, public.starter_name(p_names, 'service', s ->> 0, 60),
            public.starter_price((s ->> 2)::bigint, v_currency), (s ->> 3)::int, (s ->> 4)::boolean, (s ->> 5)::boolean)
    returning id into v_service;
    for r in select * from jsonb_array_elements(s -> 6) loop
      v_item := (v_items ->> (r ->> 0))::uuid;
      insert into service_recipe_items (service_id, item_id, qty) values (v_service, v_item, (r ->> 1)::numeric);
    end loop;
  end loop;
  if p_mode = 'ladies' then
    insert into rooms (business_id, branch_id, name, kind) values
      (p_business, p_branch, public.starter_name(p_names, 'room', 'Spa room 1', 60), 'room'),
      (p_business, p_branch, public.starter_name(p_names, 'room', 'Spa room 2', 60), 'room');
  elsif p_mode = 'wellness' then
    insert into rooms (business_id, branch_id, name, kind) values
      (p_business, p_branch, public.starter_name(p_names, 'room', 'Treatment room 1', 60), 'room'),
      (p_business, p_branch, public.starter_name(p_names, 'room', 'Treatment room 2', 60), 'room');
  end if;
end;
$function$;

revoke execute on function public.seed_mode_catalogue(uuid, uuid, public.salon_mode, jsonb) from public, anon, authenticated;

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
  -- The starter list in the owner's language, as setup sends it (Batch 2, item 8); English when it sends none.
  perform public.seed_mode_catalogue(v_business, v_branch, v_mode,
    case when jsonb_typeof(p -> 'starter_names') = 'object' then p -> 'starter_names' else '{}'::jsonb end);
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
