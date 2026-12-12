-- The one tax calculation (brief B3) and receipt numbers (B9), in the database. The app's src/features/tax/engine.ts
-- does the same sums for the screen and the tests; this one decides what a sale charges.

-- tax: a tax receipt · no_tax: not registered, no tax at all · payment_record: country not supported yet (or Saudi
-- Arabia with VAT on): no tax, titled "Payment record, not a tax receipt".
create function public.tax_mode(p_level text, p_registered boolean) returns text
language sql immutable set search_path = public as $$
  select case when p_level is null or p_level = 'not_yet' then 'payment_record'
              when p_level = 'unregistered_only' then case when p_registered then 'payment_record' else 'no_tax' end
              when p_registered then 'tax' else 'no_tax' end
$$;

-- The tax on a base, rounded once, half up: added on top (base × rate ÷ 100) or contained (base × rate ÷ (100 + rate)).
create function public.tax_on(p_base bigint, p_rate numeric, p_inclusive boolean) returns bigint
language sql immutable set search_path = public as $$
  select case when p_rate is null or p_rate <= 0 or p_base <= 0 then 0
              when p_inclusive then round(p_base * p_rate / (100 + p_rate))
              else round(p_base * p_rate / 100) end::bigint
$$;

-- Cash rounding (Canada and Australia 0.05, New Zealand 0.10): what is due rounded to the step, half up.
create function public.cash_rounding_of(p_due bigint, p_step int) returns bigint
language sql immutable set search_path = public as $$
  select case when p_step is null or p_step <= 1 or p_due <= 0 then 0
              else (round(p_due::numeric / p_step) * p_step - p_due)::bigint end
$$;

-- India counts receipts per financial year from 1 April ("2627" for 2026-27); elsewhere one series ("all").
create function public.receipt_period(p_country text, p_date date) returns text
language sql immutable set search_path = public as $$
  select case when p_country <> 'IN' then 'all'
              else lpad((y % 100)::text, 2, '0') || lpad(((y + 1) % 100)::text, 2, '0') end
  from (select extract(year from p_date)::int - case when extract(month from p_date) < 4 then 1 else 0 end as y) x
$$;

-- DXB-000123 · CN-DXB-000004; India BLR/2627/00123 · CN/BLR/2627/0004, refused past 16 characters.
create function public.format_receipt_no(p_country text, p_prefix text, p_seq int, p_series text, p_period text)
returns text language plpgsql immutable set search_path = public as $$
declare
  v_width int := case when p_country = 'IN' then case when p_series = 'credit' then 4 else 5 end else 6 end;
  v_digits text := case when length(p_seq::text) >= v_width then p_seq::text else lpad(p_seq::text, v_width, '0') end;
  v_no text;
begin
  if p_country = 'IN' then
    v_no := concat_ws('/', case when p_series = 'credit' then 'CN' end, nullif(btrim(p_prefix), ''), p_period, v_digits);
    if length(v_no) > 16 then
      raise exception 'receipt_number_too_long' using errcode = '22023';
    end if;
    return v_no;
  end if;
  return concat_ws('-', case when p_series = 'credit' then 'CN' end, nullif(btrim(p_prefix), ''), v_digits);
end;
$$;

-- The next number in a branch's series, inside the caller's transaction: the counter row stays locked until the sale or
-- refund commits, and a failed one gives its number back, so there are never gaps.
create function public.next_receipt_no(p_branch uuid, p_series text, p_date date) returns text
language plpgsql security definer set search_path = public as $$
declare
  b branches;
  v_country text;
  v_period text;
  v_seq int;
begin
  select * into b from branches where id = p_branch;
  select country_code into v_country from businesses where id = b.business_id;
  v_period := public.receipt_period(v_country, p_date);
  insert into receipt_counters (branch_id, series, period) values (p_branch, p_series, v_period) on conflict do nothing;
  update receipt_counters set next_number = next_number + 1
  where branch_id = p_branch and series = p_series and period = v_period
  returning next_number - 1 into v_seq;
  return public.format_receipt_no(v_country, b.invoice_prefix, v_seq, p_series, v_period);
end;
$$;

-- The tax of a sale in a country (and province or state) on a date. p_lines: [{gross, discount, category, gst_rate}]
-- (gross = price × quantity). p_inclusive: whether prices include tax (null: the country's usual way). p_legacy: the
-- branch's old single tax {name, rate_bps, name2, rate2_bps}, used where the country needs a province or state and none
-- is picked yet, until the owner finishes Settings → Tax & receipts. Returns the mode, the lines after discount with their
-- tax (and each tax's share), the tax lines, and the totals. Same sums as the app's computeTax (engine.ts).
create function public.tax_calc(p_country text, p_region text, p_registered boolean, p_inclusive boolean,
                                p_us_rate numeric, p_us_services boolean, p_legacy jsonb, p_date date, p_lines jsonb,
                                p_sale_discount bigint default 0, p_tip bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pr tax_country_profiles;
  rg tax_regions;
  v_mode text;
  v_incl boolean;
  v_legacy boolean;
  n int := coalesce(jsonb_array_length(p_lines), 0);
  v_gross bigint[] := '{}';
  v_own bigint[] := '{}';
  v_after bigint[] := '{}';
  v_amt bigint[] := '{}';
  v_spread bigint[];
  v_line_tax bigint[] := '{}';
  v_codes jsonb := '[]';
  v_before bigint := 0;
  v_disc bigint;
  g bigint;
  d bigint;
  i int;
  k int;
  grp record;
  v_base bigint;
  v_w bigint[];
  v_amount bigint;
  v_shares bigint[];
  v_taxes jsonb := '[]';
  v_tax bigint := 0;
  v_taxable bigint := 0;
  v_lines jsonb := '[]';
  v_total bigint;
begin
  select * into pr from tax_country_profiles where country_code = p_country;
  select * into rg from tax_regions where country_code = p_country and region_code = p_region;
  v_mode := public.tax_mode(pr.support_level, coalesce(p_registered, false));
  v_incl := case when v_mode = 'tax' then coalesce(p_inclusive, pr.prices_include_tax_default) else true end;
  v_legacy := v_mode = 'tax' and pr.needs_region and rg.region_code is null;

  for i in 1..n loop
    g := greatest(coalesce((p_lines -> (i - 1) ->> 'gross')::bigint, 0), 0);
    d := least(greatest(coalesce((p_lines -> (i - 1) ->> 'discount')::bigint, 0), 0), g);
    v_gross := v_gross || g;
    v_own := v_own || d;
    v_after := v_after || (g - d);
    v_before := v_before + g - d;
  end loop;
  v_disc := least(greatest(coalesce(p_sale_discount, 0), 0), v_before);
  if n > 0 then
    v_spread := public.allocate_minor(v_disc, v_after);
  end if;
  for i in 1..n loop
    v_amt := v_amt || (v_after[i] - v_spread[i]);
    v_line_tax := v_line_tax || 0::bigint;
    v_codes := v_codes || '[[]]'::jsonb;
    v_taxable := v_taxable + v_after[i] - v_spread[i];
  end loop;

  if v_mode = 'tax' then
    for grp in
      with lines as (
        select (t.ord - 1)::int as i0, t.l ->> 'category' as cat, nullif(t.l ->> 'gst_rate', '')::numeric as gst
        from jsonb_array_elements(p_lines) with ordinality t(l, ord)
      ), hits as (
        select coalesce(rg.code_swap ->> r.tax_code, r.tax_code) as code,
               case when rg.code_swap ? r.tax_code then jsonb_build_object('en', rg.code_swap ->> r.tax_code)
                    else r.label end as label,
               case r.rate_source
                 when 'fixed' then r.rate
                 when 'us_combined' then case when lines.cat = 'product' or p_us_services then p_us_rate end
                 when 'item_gst_half' then lines.gst / 2 end as rate,
               r.ledger, r.office, lines.i0
        from sales_tax_rates r
        join lines on lines.cat = any (r.applies_to)
        where not v_legacy and r.country_code = p_country
          and (r.region_code is null or r.region_code = p_region)
          and r.valid_from <= p_date and (r.valid_to is null or p_date <= r.valid_to)
        union all
        -- The old single tax (and second tax) until a province or state is picked.
        select upper(left(regexp_replace(x.name, '[^A-Za-z]', '', 'g'), 10)), jsonb_build_object('en', x.name),
               x.rate, x.ledger, null, lines.i0
        from lines
        cross join (values (p_legacy ->> 'name', (p_legacy ->> 'rate_bps')::numeric / 100, 'tax1'),
                           (p_legacy ->> 'name2', (p_legacy ->> 'rate2_bps')::numeric / 100, 'tax2')) as x(name, rate, ledger)
        where v_legacy and x.name is not null and lines.cat in ('hair_service', 'other_service', 'product')
      )
      select code, trim_scale(rate) as rate, (array_agg(label))[1] as label, min(ledger) as ledger,
             min(office) as office, array_agg(distinct i0 order by i0) as idx
      from hits
      where rate > 0
      group by code, rate
      order by min(ledger), rate, code
    loop
      v_base := 0;
      v_w := '{}';
      foreach k in array grp.idx loop
        v_base := v_base + v_amt[k + 1];
        v_w := v_w || v_amt[k + 1];
      end loop;
      v_amount := public.tax_on(v_base, grp.rate, v_incl);
      v_shares := public.allocate_minor(v_amount, v_w);
      for k in 1..array_length(grp.idx, 1) loop
        i := grp.idx[k] + 1;
        v_line_tax[i] := v_line_tax[i] + v_shares[k];
        v_codes := jsonb_set(v_codes, array[(i - 1)::text], (v_codes -> (i - 1))
          || jsonb_build_array(jsonb_build_object('code', grp.code, 'rate', grp.rate, 'amount', v_shares[k])));
      end loop;
      v_taxes := v_taxes || jsonb_build_array(jsonb_build_object(
        'code', grp.code, 'label', grp.label, 'rate', grp.rate, 'base_minor', v_base, 'amount_minor', v_amount,
        'ledger', grp.ledger, 'office', grp.office));
      v_tax := v_tax + v_amount;
    end loop;
  end if;

  for i in 1..n loop
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'amount', v_amt[i], 'tax', v_line_tax[i], 'net', v_amt[i] + case when v_incl then 0 else v_line_tax[i] end,
      'codes', v_codes -> (i - 1)));
  end loop;
  v_total := case when v_incl then v_taxable else v_taxable + v_tax end;
  return jsonb_build_object(
    'mode', v_mode, 'inclusive', v_incl, 'legacy', v_legacy, 'lines', v_lines, 'taxes', v_taxes,
    'subtotal', (select coalesce(sum(x), 0) from unnest(v_gross) x),
    'discount', (select coalesce(sum(x), 0) from unnest(v_own) x) + v_disc,
    'taxable', v_taxable, 'tax', v_tax, 'total_before_tip', v_total,
    'tip', greatest(coalesce(p_tip, 0), 0), 'total', v_total + greatest(coalesce(p_tip, 0), 0));
end;
$$;

-- The tax of a sale at a branch: its country, province or state, registration and prices-include-tax setting.
create function public.tax_compute(p_branch uuid, p_date date, p_lines jsonb, p_sale_discount bigint default 0,
                                   p_tip bigint default 0) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.tax_calc(bu.country_code, b.tax_region, b.vat_mode = 'on', b.tax_inclusive, b.us_combined_rate,
                         b.us_services_taxed,
                         jsonb_build_object('name', b.tax_name, 'rate_bps', b.tax_rate_bps, 'name2', b.tax2_name,
                                            'rate2_bps', coalesce(b.tax2_rate_bps, 0)),
                         p_date, p_lines, p_sale_discount, p_tip)
  from branches b join businesses bu on bu.id = b.business_id
  where b.id = p_branch
$$;

-- What a receipt prints, frozen with the sale (brief B2.6, B5): the title, the seller block, the tax lines and the
-- country's statements, in the branch's receipt language(s), with the country's number format.
create function public.tax_snapshot_of(p_branch uuid, p_result jsonb, p_receipt_no text, p_date date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  bu businesses;
  pr tax_country_profiles;
  rg tax_regions;
  v_mode text := p_result ->> 'mode';
  v_ids jsonb := '[]';
begin
  select * into b from branches where id = p_branch;
  select * into bu from businesses where id = b.business_id;
  select * into pr from tax_country_profiles where country_code = bu.country_code;
  select * into rg from tax_regions where country_code = bu.country_code and region_code = b.tax_region;
  if v_mode = 'tax' then
    if nullif(btrim(b.trn), '') is not null then
      v_ids := v_ids || jsonb_build_array(jsonb_build_object('label',
        coalesce(pr.tax_id_label, jsonb_build_object('en', coalesce(b.tax_id_label, 'Tax ID'))), 'value', btrim(b.trn)));
    end if;
    if nullif(btrim(b.tax_id_2), '') is not null and pr.tax_id_2_label is not null and coalesce(rg.needs_tax_id_2, false) then
      v_ids := v_ids || jsonb_build_array(jsonb_build_object('label', pr.tax_id_2_label, 'value', btrim(b.tax_id_2)));
    end if;
  end if;
  return jsonb_build_object(
    'v', 1, 'kind', 'receipt', 'mode', v_mode, 'inclusive', (p_result ->> 'inclusive')::boolean,
    'legacy', coalesce((p_result ->> 'legacy')::boolean, false),
    'country', bu.country_code, 'region', b.tax_region, 'region_name', rg.name, 'gst_state_code', rg.gst_state_code,
    'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', coalesce(pr.number_format, 'en'), 'receipt_no', p_receipt_no, 'date', p_date,
    'time_zone', bu.timezone, 'language', b.receipt_language, 'language_2', b.receipt_language_2,
    'title', case
      when v_mode = 'payment_record' then jsonb_build_object('key', 'receipt.paymentRecord')
      when v_mode = 'no_tax' and pr.unregistered_title is not null then jsonb_build_object('words', pr.unregistered_title)
      when v_mode = 'no_tax' then jsonb_build_object('key', 'receipt.receipt')
      else jsonb_build_object('words', coalesce(rg.document_title, pr.document_title)) end,
    'seller', jsonb_build_object(
      'business_name', bu.name, 'trade_name', coalesce(nullif(btrim(b.trade_name), ''), bu.name),
      'legal_name', b.legal_name, 'branch_name', b.name, 'address', b.address, 'phone', b.phone, 'tax_ids', v_ids,
      'licence_label', b.licence_label, 'licence_number', b.licence_number),
    'taxes', p_result -> 'taxes',
    'statement', case when v_mode = 'tax' and (p_result ->> 'inclusive')::boolean then pr.inclusive_statement end,
    'footer_statement', case when v_mode = 'tax' then pr.footer_statement end,
    'tax_free_mark', case when v_mode = 'tax' then pr.tax_free_mark end,
    'item_codes', v_mode = 'tax' and coalesce(pr.item_codes, false),
    'notice', case when v_mode = 'payment_record' then 'not_supported' end,
    'subtotal', p_result -> 'subtotal', 'discount', p_result -> 'discount', 'taxable', p_result -> 'taxable',
    'tax', p_result -> 'tax', 'total_before_tip', p_result -> 'total_before_tip', 'tip', p_result -> 'tip',
    'total', p_result -> 'total');
end;
$$;

-- A new gift card code: 8 letters and digits that can't be misread (no O, 0, I, 1), as XXXX-XXXX.
create function public.new_gift_card_code(p_business uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
      if i = 4 then
        v_code := v_code || '-';
      end if;
    end loop;
    exit when not exists (select 1 from gift_cards where business_id = p_business and code = v_code);
  end loop;
  return v_code;
end;
$$;

revoke execute on function public.next_receipt_no(uuid, text, date), public.tax_compute(uuid, date, jsonb, bigint, bigint),
  public.tax_calc(text, text, boolean, boolean, numeric, boolean, jsonb, date, jsonb, bigint, bigint),
  public.tax_snapshot_of(uuid, jsonb, text, date), public.new_gift_card_code(uuid) from public, anon, authenticated;
