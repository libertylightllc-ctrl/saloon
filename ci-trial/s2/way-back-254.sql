-- Way back for file 254. ONLY after the owner's yes, and AFTER the app went back.
begin;
set local lock_timeout='1s';
-- The new column stays, so nothing a salon wrote is lost. The app before it does not read it.
drop function public.cancel_appointment(uuid, text, boolean, uuid, text);
drop function public.cancel_group(uuid, text, boolean, uuid, text);
drop function public.cancel_series(uuid, text, text);
drop function public.nothing_to_avoid(uuid, uuid);
CREATE OR REPLACE FUNCTION public.cancel_appointment(p_id uuid, p_reason text, p_refund_deposit boolean DEFAULT false, p_approval uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'noShowOrCancel');
  v_cutoff int := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  v_outcome text := 'none';
begin
  if a.status not in ('booked', 'waiting') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = btrim(p_reason), updated_at = now() where id = p_id;
  if a.deposit_status = 'held' then
    v_outcome := case when now() < a.scheduled_at - make_interval(hours => v_cutoff) or public.salon_changed_hours(a) then 'refund' else 'forfeit' end;
    if v_outcome = 'forfeit' and coalesce(p_refund_deposit, false) then
      perform public.give_deposit_back(a, m, p_reason, p_approval);
      v_outcome := 'refund';
    end if;
    perform public.settle_deposit(a, m.id, v_outcome);
  end if;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', p_id,
    'Cancelled ' || coalesce(a.customer_name, 'guest') || ': ' || btrim(p_reason));
  return v_outcome;
end;
$function$;
CREATE OR REPLACE FUNCTION public.cancel_group(p_group uuid, p_reason text, p_refund_deposit boolean DEFAULT false, p_approval uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  for v_id in select id from appointments where group_id = p_group and status in ('booked', 'waiting') order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason, p_refund_deposit, p_approval);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return v_out;
end;
$function$;
CREATE OR REPLACE FUNCTION public.cancel_series(p_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments := public.appointment_for_update(p_id);
  v_id uuid;
  v_one text;
  v_out text := 'none';
  n int := 0;
begin
  perform public.require_can(a.branch_id, 'noShowOrCancel');
  if a.series_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  for v_id in select id from appointments where series_id = a.series_id and scheduled_at >= a.scheduled_at and status in ('booked', 'waiting')
              order by scheduled_at, id loop
    v_one := public.cancel_appointment(v_id, p_reason);
    v_out := case when v_one <> 'none' then v_one else v_out end;
    n := n + 1;
    -- The team is told once, about the first one.
    perform set_config('saloqo.quiet_alerts', 'on', true);
  end loop;
  perform set_config('saloqo.quiet_alerts', 'off', true);
  if n = 0 then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  return jsonb_build_object('cancelled', n, 'deposit', v_out);
end;
$function$;
CREATE OR REPLACE FUNCTION public.create_branch(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members;
  f branches;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_mode salon_mode;
  v_id uuid;
begin
  select * into m from members where business_id = v_business and user_id = auth.uid() and active and role = 'owner';
  if m.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.require_plan(v_business);
  if char_length(v_name) not between 2 and 60 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if exists (select 1 from branches where business_id = v_business and lower(name) = lower(v_name)) then
    raise exception 'branch_name_taken' using errcode = '23505';
  end if;
  if (select count(*) from branches where business_id = v_business) >= 20 then
    raise exception 'too_many_branches' using errcode = '22023';
  end if;
  select * into f from branches where business_id = v_business order by created_at, id limit 1;
  v_mode := coalesce(nullif(p ->> 'mode', '')::salon_mode, f.mode);
  -- Its own moment (not the transaction's), so the salon's first branch is always the one it started with.
  insert into branches (business_id, name, mode, address, phone, opening_hours, vat_mode, trn, tax_name, tax_rate_bps,
                        tax_inclusive, tax_id_label, legal_name, tax2_name, tax2_rate_bps, logo_path, settings, created_at)
  values (v_business, v_name, v_mode, nullif(btrim(coalesce(p ->> 'address', '')), ''),
          nullif(btrim(coalesce(p ->> 'phone', '')), ''), f.opening_hours, f.vat_mode, f.trn, f.tax_name, f.tax_rate_bps,
          f.tax_inclusive, f.tax_id_label, f.legal_name, f.tax2_name, f.tax2_rate_bps, f.logo_path,
          coalesce(f.settings, '{}'::jsonb) - 'opening_cash_set' - 'opening_stock_set', clock_timestamp())
  returning id into v_id;
  insert into member_branches (member_id, branch_id) values (m.id, v_id);
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_id, m.id, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  elsif exists (select 1 from branch_week_hours w where w.branch_id = f.id) then
    perform public.first_week_hours(v_business, v_id, m.id,
      (select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'hours', w.hours)) from branch_week_hours w where w.branch_id = f.id),
      coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = f.id order by r.from_date desc limit 1), 0));
  end if;
  insert into stock_levels (item_id, branch_id, qty) select i.id, v_id, 0 from inventory_items i where i.business_id = v_business;
  insert into sale_counters (branch_id) values (v_id);
  if v_mode = 'ladies' then
    insert into rooms (business_id, branch_id, name, kind) values
      (v_business, v_id, 'Spa room 1', 'room'), (v_business, v_id, 'Spa room 2', 'room');
  elsif v_mode = 'wellness' then
    insert into rooms (business_id, branch_id, name, kind) values
      (v_business, v_id, 'Treatment room 1', 'room'), (v_business, v_id, 'Treatment room 2', 'room');
  end if;
  perform public.write_audit(v_business, v_id, m.id, 'create', 'branch', v_id, 'Added the branch ' || v_name);
  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.create_business(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_branch, v_member, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  end if;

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
$function$;
CREATE OR REPLACE FUNCTION public.public_booking_cancel(p_token text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
  v_cutoff int;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token for update;
  if a.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if a.status <> 'booked' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  v_cutoff := coalesce((public.branch_setting(a.branch_id, 'cancel_cutoff_hours', '12') #>> '{}')::int, 12);
  if now() > a.scheduled_at - make_interval(hours => v_cutoff) and not public.salon_changed_hours(a) and a.approval is distinct from 'waiting' then
    raise exception 'too_late_to_cancel' using errcode = '22023';
  end if;
  a := public.keep_group_deposit(a);
  update appointments set status = 'cancelled', cancel_reason = 'Cancelled online by the customer', updated_at = now()
  where id = a.id;
  perform public.write_audit(a.business_id, a.branch_id, null, 'update', 'appointment', a.id,
    'Cancelled online by ' || coalesce(a.customer_name, 'the customer'));
end;
$function$;
CREATE OR REPLACE FUNCTION public.wps_status(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r payroll_runs;
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into r from payroll_runs where business_id = p_business and status <> 'generated' order by period desc limit 1;
  return jsonb_build_object(
    'period', r.period,
    'required', (select count(*) from payroll_lines where run_id = r.id and wps_status <> 'na'),
    'proven', (select count(*) from payroll_lines where run_id = r.id and wps_status = 'proven'),
    'target_pct', 85);
end;
$function$;
revoke execute on function public.cancel_appointment(uuid, text, boolean, uuid) from public, anon;
grant execute on function public.cancel_appointment(uuid, text, boolean, uuid) to authenticated;
revoke execute on function public.cancel_group(uuid, text, boolean, uuid) from public, anon;
grant execute on function public.cancel_group(uuid, text, boolean, uuid) to authenticated;
revoke execute on function public.cancel_series(uuid, text) from public, anon;
grant execute on function public.cancel_series(uuid, text) to authenticated;
commit;
