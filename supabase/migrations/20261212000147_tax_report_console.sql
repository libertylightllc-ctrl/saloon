-- The tax report (brief B10) and the platform console's Settings → Tax (B12).

-- Tax by code and rate for any dates, from what the receipts and credit notes printed: the taxable amount (without
-- tax), the tax and the amount with tax, how many receipts, and credit notes netted off. Grouped by the office each tax
-- is paid to (Canada: CRA for GST/HST, QC for QST, the province for PST/RST). Owner and accountant.
create function public.report_tax(p_branch uuid, p_from date, p_to date)
returns table (office text, tax_code text, label jsonb, rate numeric, taxable_minor bigint, tax_minor bigint,
               gross_minor bigint, receipts int, credit_notes int, credit_tax_minor bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'accountant']::member_role[]);
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  return query
  with docs as (
    select 'sale' as src, s.id, coalesce((s.tax_snapshot ->> 'inclusive')::boolean, true) as incl, t
    from sales s, jsonb_array_elements(s.tax_snapshot -> 'taxes') t
    where s.branch_id = p_branch and s.business_date between p_from and p_to and s.tax_snapshot is not null
    union all
    select 'credit', r.id, coalesce((r.tax_snapshot ->> 'inclusive')::boolean, true), t
    from refunds r, jsonb_array_elements(r.tax_snapshot -> 'taxes') t
    where r.branch_id = p_branch and r.business_date between p_from and p_to and r.tax_snapshot is not null
  ), amounts as (
    select src, id, incl, coalesce(t ->> 'office', '') as office, t ->> 'code' as code, t -> 'label' as label,
           (t ->> 'rate')::numeric as rate, (t ->> 'amount_minor')::bigint as tax,
           -- Credit notes for sales from before the frozen copy carry no base: worked back from the tax and rate.
           coalesce((t ->> 'base_minor')::bigint,
                    round((t ->> 'amount_minor')::numeric * (case when incl then 100 + (t ->> 'rate')::numeric else 100 end)
                          / nullif((t ->> 'rate')::numeric, 0))::bigint, 0) as base
    from docs
  )
  select a.office, a.code, (array_agg(a.label))[1], a.rate,
         sum(case when a.incl then a.base - a.tax else a.base end)::bigint,
         sum(a.tax)::bigint,
         sum(case when a.incl then a.base else a.base + a.tax end)::bigint,
         (count(distinct a.id) filter (where a.src = 'sale'))::int,
         (count(distinct a.id) filter (where a.src = 'credit'))::int,
         coalesce(sum(a.tax) filter (where a.src = 'credit'), 0)::bigint
  from amounts a
  group by a.office, a.code, a.rate
  order by a.office, a.code, a.rate;
end;
$$;
revoke execute on function public.report_tax(uuid, date, date) from public, anon;

-- India's HSN/SAC summary for the monthly GST return: per code and GST rate, the quantity, the taxable value and each
-- tax (CGST, SGST or UTGST), from the receipts of those dates.
create function public.report_tax_codes(p_branch uuid, p_from date, p_to date)
returns table (item_code text, tax_category text, gst_rate numeric, qty numeric, taxable_minor bigint, taxes jsonb)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'accountant']::member_role[]);
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  return query
  with lines as (
    select l.item_code as code, l.tax_category as cat, l.qty, l.net_minor - l.vat_minor as taxable,
           coalesce(l.tax_codes, '[]') as codes,
           (select coalesce(sum((c ->> 'rate')::numeric), 0) from jsonb_array_elements(coalesce(l.tax_codes, '[]')) c) as rate
    from sale_lines l join sales s on s.id = l.sale_id
    where s.branch_id = p_branch and s.business_date between p_from and p_to and s.tax_snapshot is not null
      and l.item_code is not null
  ), per_code as (
    select x.code, x.cat, x.rate, c ->> 'code' as tax_code, sum((c ->> 'amount')::bigint) as amount
    from lines x, jsonb_array_elements(x.codes) c
    group by x.code, x.cat, x.rate, c ->> 'code'
  )
  select x.code, x.cat, trim_scale(x.rate), sum(x.qty), sum(x.taxable)::bigint,
         coalesce((select jsonb_object_agg(pc.tax_code, pc.amount) from per_code pc
                   where pc.code = x.code and pc.cat = x.cat and pc.rate = x.rate), '{}'::jsonb)
  from lines x
  group by x.code, x.cat, x.rate
  order by x.code, x.rate;
end;
$$;
revoke execute on function public.report_tax_codes(uuid, date, date) from public, anon;

-- Console → Settings → Tax: every country with a profile or a salon, its support level, rates in force today, the
-- last-checked date and source, rates still to confirm, and how many salons (and how many registered for tax).
create function public.admin_tax_countries() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'countries', coalesce((
      select jsonb_agg(c order by c ->> 'country_code') from (
        select jsonb_build_object(
          'country_code', k.code,
          'support_level', coalesce(p.support_level, 'not_yet'),
          'has_profile', p.country_code is not null,
          'last_checked', p.last_checked, 'source_url', p.source_url, 'notes', p.notes,
          'salons', (select count(*) from businesses bu where bu.country_code = k.code and not bu.is_demo),
          'salons_registered', (select count(distinct bu.id) from businesses bu join branches b on b.business_id = bu.id
                                where bu.country_code = k.code and not bu.is_demo and b.vat_mode = 'on'),
          'rates_now', (select count(*) from sales_tax_rates r where r.country_code = k.code
                        and r.valid_from <= current_date and (r.valid_to is null or r.valid_to >= current_date)),
          'to_confirm', (select count(*) from sales_tax_rates r where r.country_code = k.code and r.needs_confirmation
                         and (r.valid_to is null or r.valid_to >= current_date))) as c
        from (select country_code as code from tax_country_profiles
              union select country_code from businesses where not is_demo) k
        left join tax_country_profiles p on p.country_code = k.code) x), '[]'::jsonb),
    'levels', (select jsonb_object_agg(level, n) from (
        select coalesce(p.support_level, 'not_yet') as level, count(*) as n
        from businesses bu left join tax_country_profiles p on p.country_code = bu.country_code
        where not bu.is_demo group by 1) l));
end;
$$;

-- One country's profile, regions and every rate row with its history (newest first).
create function public.admin_tax_rates(p_country text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from tax_country_profiles p where p.country_code = upper(p_country)),
    'regions', coalesce((select jsonb_agg(to_jsonb(r) order by r.name) from tax_regions r
                         where r.country_code = upper(p_country)), '[]'::jsonb),
    'rates', coalesce((select jsonb_agg(to_jsonb(r) order by r.region_code nulls first, r.tax_code, r.valid_from desc)
                       from sales_tax_rates r where r.country_code = upper(p_country)), '[]'::jsonb));
end;
$$;

-- Change a rate (brief B12): the current row ends the day before the new one starts; the new row copies it with the
-- new rate. Typed confirmation ("CHANGE") and a reason; recorded in the platform audit log.
create function public.admin_change_rate(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r sales_tax_rates;
  v_rate numeric := (p ->> 'rate')::numeric;
  v_from date := (p ->> 'valid_from')::date;
  v_reason text := btrim(coalesce(p ->> 'reason', ''));
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p ->> 'confirm', '') <> 'CHANGE' then
    raise exception 'confirm_required' using errcode = '22023';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into r from sales_tax_rates where id = (p ->> 'rate_id')::uuid for update;
  if r.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.valid_to is not null or r.rate_source <> 'fixed' then
    raise exception 'rate_not_current' using errcode = '22023';
  end if;
  if v_rate is null or v_rate not between 0 and 100 or v_rate <> round(v_rate, 3) then
    raise exception 'invalid_tax_rate' using errcode = '22023';
  end if;
  if v_from is null or v_from <= r.valid_from then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  update sales_tax_rates set valid_to = v_from - 1 where id = r.id;
  insert into sales_tax_rates (country_code, region_code, tax_code, label, rate, rate_source, applies_to, valid_from,
                               ledger, office, note, source_url, created_by)
  values (r.country_code, r.region_code, r.tax_code, r.label, v_rate, 'fixed', r.applies_to, v_from, r.ledger, r.office,
          left(v_reason, 500), coalesce(nullif(btrim(p ->> 'source_url'), ''), r.source_url), auth.uid())
  returning id into v_id;
  update tax_country_profiles set last_checked = current_date, updated_at = now(), updated_by = auth.uid()
  where country_code = r.country_code;
  perform public.platform_audit_write('settings:tax_rate', null, r.country_code || coalesce('-' || r.region_code, ''),
    jsonb_build_object('id', r.id, 'tax_code', r.tax_code, 'rate', r.rate, 'valid_from', r.valid_from),
    jsonb_build_object('id', v_id, 'tax_code', r.tax_code, 'rate', v_rate, 'valid_from', v_from, 'reason', v_reason));
  return v_id;
end;
$$;

-- A country's support level (e.g. Oman to full once its data is in). A country without a profile gets one.
create function public.admin_set_support_level(p_country text, p_level text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(btrim(coalesce(p_country, '')));
  v_before text;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z]{2}$' or p_level not in ('full', 'unregistered_only', 'not_yet') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select support_level into v_before from tax_country_profiles where country_code = v_code;
  insert into tax_country_profiles (country_code, support_level, updated_by) values (v_code, p_level, auth.uid())
  on conflict (country_code) do update set support_level = excluded.support_level, updated_at = now(),
    updated_by = auth.uid();
  perform public.platform_audit_write('settings:tax_level', null, v_code,
    jsonb_build_object('support_level', coalesce(v_before, 'not_yet')),
    jsonb_build_object('support_level', p_level, 'reason', btrim(p_reason)));
end;
$$;

revoke execute on function public.admin_tax_countries(), public.admin_tax_rates(text), public.admin_change_rate(jsonb),
  public.admin_set_support_level(text, text, text) from public, anon;
