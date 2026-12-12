-- Sales, refunds and receipts on the new tax data (brief B2.6, B3, B6, B9):
-- * create_sale: each line's tax category; the country's taxes for the branch's region and the salon's date
--   (tax_compute); a receipt number with the branch prefix; a frozen copy of what the receipt prints; cash rounding when
--   paid all in cash (Canada, Australia, New Zealand); gift cards sold (no tax, held as a liability until used) and used
--   to pay.
-- * refund_sale: every refund is a credit note with its own number (CN-…) and negative tax lines at the original sale's
--   rates. A void after printing is a full refund, so it is a credit note too.
-- * public_receipt, gift_card_balance, issue_tax_invoice (full tax invoice on request).

create or replace function public.create_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'sell');
  b branches;
  bu businesses;
  v_ref text := nullif(p ->> 'client_ref', '');
  v_existing sales;
  a appointments;
  v_customer customers;
  v_default_employee uuid;
  l jsonb;
  v_idx int := 0;
  v_kind text;
  v_qty numeric;
  v_name text;
  v_price bigint;
  v_service services;
  v_item inventory_items;
  v_subtotal bigint;
  v_discount bigint;
  v_net bigint;
  v_vat bigint;
  v_tax2 bigint;
  v_rate numeric;
  v_tip bigint := coalesce((p ->> 'tip_minor')::bigint, 0);
  v_total bigint;
  v_deposit bigint := 0;
  v_deposit_left bigint := 0;
  v_due bigint;
  v_paid bigint := 0;
  pay jsonb;
  v_sale uuid;
  v_number int;
  v_today date;
  v_weights bigint[];
  v_parts bigint[];
  r record;
  v_used numeric;
  v_level numeric;
  v_cost bigint := 0;
  v_cogs bigint := 0;
  v_product bigint;
  v_warnings text[] := '{}';
  v_shortages text[] := '{}';
  v_block boolean;
  v_journal jsonb := '[]';
  v_line_employee uuid;
  v_tip_employee uuid;
  v_catalog bigint;
  v_price_change bigint := 0;   -- how far prices were changed at checkout, all lines together
  v_limit int;                  -- the branch's discount limit (Controls)
  v_discount_bps int;
  v_over boolean;
  v_cap text;
  v_approvals jsonb := coalesce(p -> 'approvals', '{}');
  pr tax_country_profiles;
  v_cat text;
  v_gst numeric;
  v_code text;
  v_tax jsonb;
  v_receipt_no text;
  v_snapshot jsonb;
  v_card gift_cards;
  v_gift bigint := 0;        -- paid with a gift card
  v_gift_sold bigint := 0;   -- gift cards sold on this sale
  v_round bigint := 0;       -- cash rounding
  v_pay_count int := 0;
  v_cash_count int := 0;
  v_cards jsonb := '[]';
  gl record;
  v_card_id uuid;
begin
  if v_ref is not null then
    select * into v_existing from sales where client_ref = v_ref and business_id = m.business_id;
    if v_existing.id is not null then
      return jsonb_build_object('sale_id', v_existing.id, 'number', v_existing.number, 'receipt_no', v_existing.receipt_no,
        'total_minor', v_existing.total_minor, 'vat_minor', v_existing.vat_minor,
        'deposit_applied_minor', v_existing.deposit_applied_minor, 'warnings', '[]'::jsonb, 'repeated', true);
    end if;
  end if;

  select * into b from branches where id = v_branch;
  select * into bu from businesses where id = b.business_id;
  select * into pr from tax_country_profiles where country_code = bu.country_code;
  v_today := public.branch_today(v_branch);
  if m.role = 'staff' and not coalesce((b.settings ->> 'staff_can_sell')::boolean, false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if nullif(p ->> 'appointment_id', '') is not null then
    select * into a from appointments where id = (p ->> 'appointment_id')::uuid and branch_id = v_branch for update;
    if a.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if a.status not in ('booked', 'waiting', 'in_progress') then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
  end if;

  if nullif(p ->> 'customer_id', '') is not null or a.customer_id is not null then
    -- A merged customer's sale goes to the customer kept; a deleted one is not found.
    select * into v_customer from customers
    where id = public.customer_now(b.business_id, coalesce(nullif(p ->> 'customer_id', '')::uuid, a.customer_id));
    if v_customer.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;

  v_default_employee := coalesce(nullif(p ->> 'employee_id', '')::uuid, a.employee_id,
    (select id from employees where member_id = m.id and active));
  -- A staff member's sale is always their own: the sale, every line and the tip (owner, 2026-10-19: "who is logged
  -- in, he has to only make the bill [in his name]"), whatever the app sends.
  if m.role = 'staff' then
    v_default_employee := (select id from employees where member_id = m.id and active);
    if v_default_employee is null then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  if v_default_employee is not null
     and not exists (select 1 from employees where id = v_default_employee and branch_id = v_branch) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  drop table if exists _sale_lines;
  create temp table _sale_lines (
    idx int, kind sale_line_kind, service_id uuid, item_id uuid, name text, qty numeric, unit_price bigint, gross bigint,
    discount bigint default 0, net bigint default 0, vat bigint default 0, employee_id uuid,
    commission_bps int default 0, commission bigint default 0, cat text, gst numeric, item_code text, tax_codes jsonb,
    gift_card_id uuid, gift_code text
  ) on commit drop;

  for l in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]')) loop
    v_idx := v_idx + 1;
    v_kind := coalesce(nullif(l ->> 'kind', ''), 'service');
    v_qty := coalesce((l ->> 'qty')::numeric, 1);
    if v_qty <= 0 then
      raise exception 'invalid_qty' using errcode = '22023';
    end if;
    if v_kind = 'service' then
      select * into v_service from services
      where id = (l ->> 'service_id')::uuid and business_id = b.business_id and status = 'active';
      if v_service.id is null then
        raise exception 'service_unavailable' using errcode = '22023';
      end if;
      v_name := v_service.name;
      v_catalog := v_service.price_minor;
      v_price := coalesce((l ->> 'price_minor')::bigint, v_catalog);
      v_item := null;
      v_cat := v_service.tax_category;
      v_gst := null;
      v_code := v_service.sac_code;
    elsif v_kind = 'retail' then
      select * into v_item from inventory_items
      where id = (l ->> 'item_id')::uuid and business_id = b.business_id and kind = 'retail' and active
        and sell_price_minor is not null;
      if v_item.id is null then
        raise exception 'item_unavailable' using errcode = '22023';
      end if;
      v_name := v_item.name;
      v_catalog := v_item.sell_price_minor;
      v_price := coalesce((l ->> 'price_minor')::bigint, v_catalog);
      v_service := null;
      v_cat := v_item.tax_category;
      v_gst := v_item.gst_rate;
      v_code := v_item.hsn_code;
    elsif v_kind = 'custom' then
      v_name := nullif(btrim(l ->> 'name'), '');
      v_price := (l ->> 'unit_price_minor')::bigint;
      if v_name is null or v_price is null or v_price < 0 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_service := null;
      v_item := null;
      -- A line typed at the till: what the app says it is, else the salon's usual kind of service.
      v_cat := coalesce(nullif(l ->> 'tax_category', ''),
                        case when b.mode in ('ladies', 'wellness') then 'other_service' else 'hair_service' end);
      if v_cat not in ('hair_service', 'other_service', 'product', 'exempt') then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_gst := case when v_cat = 'product' then 18 end;
      v_code := null;
    elsif v_kind = 'gift_card' then
      -- A gift card sold: its amount, no tax (a voucher), no stylist or commission; the card is made below.
      v_name := coalesce(nullif(btrim(l ->> 'name'), ''), 'Gift card');
      v_price := (l ->> 'unit_price_minor')::bigint;
      if v_price is null or v_price <= 0 or v_qty <> 1 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_service := null;
      v_item := null;
      v_cat := 'voucher';
      v_gst := null;
      v_code := null;
    else
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    if v_kind in ('service', 'retail') then
      if v_price < 0 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_price_change := v_price_change + abs(round((v_price - v_catalog) * v_qty))::bigint;
    end if;
    -- Whoever did the line works at this branch (their commission and payroll follow the line).
    v_line_employee := case when v_kind = 'gift_card' then null
                            when m.role = 'staff' then v_default_employee
                            else coalesce(nullif(l ->> 'employee_id', '')::uuid, v_default_employee) end;
    if v_line_employee is not null
       and not exists (select 1 from employees where id = v_line_employee and branch_id = v_branch) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    insert into _sale_lines (idx, kind, service_id, item_id, name, qty, unit_price, gross, employee_id, cat, gst, item_code)
    values (v_idx, v_kind::sale_line_kind, v_service.id, v_item.id, v_name, v_qty, v_price, round(v_price * v_qty)::bigint,
            v_line_employee, v_cat, v_gst, v_code);
  end loop;
  if v_idx = 0 then
    raise exception 'lines_required' using errcode = '22023';
  end if;

  select sum(gross) into v_subtotal from _sale_lines;
  if p ? 'discount_bps' and (p ->> 'discount_bps') is not null then
    if (p ->> 'discount_bps')::int not between 0 and 10000 then
      raise exception 'invalid_discount' using errcode = '22023';
    end if;
    v_discount := round(v_subtotal * (p ->> 'discount_bps')::numeric / 10000)::bigint;
  else
    v_discount := coalesce((p ->> 'discount_minor')::bigint, 0);
  end if;
  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'invalid_discount' using errcode = '22023';
  end if;
  if v_tip < 0 then
    raise exception 'invalid_tip' using errcode = '22023';
  end if;
  -- Discounts above the branch's limit (brief B2, B3): the owner any; a manager with a reason; the front desk and
  -- stylists with a manager's or the owner's PIN. A price changed at checkout: the owner; a manager with a reason; the
  -- front desk with a PIN; stylists never. Both are listed in Reports → Approvals.
  v_limit := (public.branch_control(v_branch, 'discount_limit_bps') #>> '{}')::int;
  v_over := v_discount > 0 and v_discount * 10000 > v_limit::bigint * v_subtotal;
  v_discount_bps := case when v_subtotal > 0 then ceil(v_discount * 10000.0 / v_subtotal)::int else 0 end;
  if v_over and public.role_level(m.role, 'discount') = 'reason' and length(btrim(coalesce(p ->> 'discount_reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_price_change > 0 then
    v_cap := public.role_level(m.role, 'changePrice');
    if v_cap is null then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if v_cap = 'reason' and length(btrim(coalesce(p ->> 'price_reason', ''))) < 3 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
  end if;
  v_tip_employee := case when v_tip = 0 then null
                         when m.role = 'staff' then v_default_employee
                         else coalesce(nullif(p ->> 'tip_employee_id', '')::uuid, v_default_employee) end;
  if v_tip_employee is not null and not exists (select 1 from employees where id = v_tip_employee and branch_id = v_branch) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- The tax (brief B3, tax_compute): the discount spread over the lines by amount, then each tax of the country,
  -- region and date on the lines it applies to, rounded once per receipt; added on top or contained in the prices. Added
  -- tax becomes part of each line's net, as before, so totals, the journal, commission (on net less tax) and refunds
  -- work the same way for both.
  v_tax := public.tax_compute(v_branch, v_today,
    (select jsonb_agg(jsonb_build_object('gross', gross, 'category', cat, 'gst_rate', gst) order by idx) from _sale_lines),
    v_discount, v_tip);
  update _sale_lines sl set
    discount = sl.gross - (v_tax #>> array['lines', (sl.idx - 1)::text, 'amount'])::bigint,
    net = (v_tax #>> array['lines', (sl.idx - 1)::text, 'net'])::bigint,
    vat = (v_tax #>> array['lines', (sl.idx - 1)::text, 'tax'])::bigint,
    tax_codes = v_tax #> array['lines', (sl.idx - 1)::text, 'codes']
  where true;
  v_vat := (v_tax ->> 'tax')::bigint;
  select coalesce(sum((t ->> 'amount_minor')::bigint), 0) into v_tax2
  from jsonb_array_elements(v_tax -> 'taxes') t where t ->> 'ledger' = 'tax2';
  v_net := (v_tax ->> 'total_before_tip')::bigint;
  update _sale_lines sl set
    commission_bps = coalesce(e.commission_bps, 0),
    commission = round((sl.net - sl.vat) * coalesce(e.commission_bps, 0)::numeric / 10000)::bigint
  from employees e where e.id = sl.employee_id and sl.kind not in ('retail', 'gift_card');   -- services only

  v_total := v_net + v_tip;
  if a.id is not null and a.deposit_status = 'held' and coalesce((p ->> 'use_deposit')::boolean, true) then
    v_deposit := least(a.deposit_minor, v_total);
    v_deposit_left := a.deposit_minor - v_deposit;
  end if;
  -- A gift card paying for part or all of the sale (not for other gift cards): its code and the amount taken off it.
  if nullif(btrim(p #>> '{gift_card,code}'), '') is not null then
    select * into v_card from gift_cards
    where business_id = b.business_id and code = upper(btrim(p #>> '{gift_card,code}')) for update;
    if v_card.id is null or v_card.status <> 'active' then
      raise exception 'gift_card_not_found' using errcode = 'P0002';
    end if;
    v_gift := coalesce((p #>> '{gift_card,amount_minor}')::bigint, 0);
    if v_gift <= 0 or v_gift > v_card.balance_minor or v_gift > v_total - v_deposit
       or exists (select 1 from _sale_lines where kind = 'gift_card') then
      raise exception 'gift_card_amount' using errcode = '22023';
    end if;
  end if;
  v_due := v_total - v_deposit - v_gift;

  for pay in select * from jsonb_array_elements(coalesce(p -> 'payments', '[]')) loop
    if (pay ->> 'method') not in ('cash', 'card', 'wallet') or coalesce((pay ->> 'amount_minor')::bigint, 0) <= 0 then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    v_paid := v_paid + (pay ->> 'amount_minor')::bigint;
    v_pay_count := v_pay_count + 1;
    v_cash_count := v_cash_count + case when pay ->> 'method' = 'cash' then 1 else 0 end;
  end loop;
  -- Cash rounding (brief B3.7): only when it is all paid in cash, in countries without the smallest coins; its own line,
  -- never part of the tax.
  if v_pay_count > 0 and v_cash_count = v_pay_count then
    v_round := public.cash_rounding_of(v_due, pr.cash_rounding_minor);
  end if;
  if v_paid <> v_due + v_round then
    raise exception 'payment_mismatch: due % paid %', v_due + v_round, v_paid using errcode = '22023';
  end if;

  update sale_counters set next_number = next_number + 1 where branch_id = v_branch
  returning next_number - 1 into v_number;
  -- Gift cards sold: a code for each, printed on the receipt.
  for gl in select idx from _sale_lines where kind = 'gift_card' order by idx loop
    update _sale_lines set gift_code = public.new_gift_card_code(b.business_id) where idx = gl.idx;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('code', gift_code, 'amount_minor', net) order by idx), '[]')
    into v_cards from _sale_lines where kind = 'gift_card';
  -- The receipt number (brief B9) and the frozen copy of what the receipt prints (B2.6).
  v_receipt_no := public.next_receipt_no(v_branch, 'sale', v_today);
  v_snapshot := public.tax_snapshot_of(v_branch, v_tax, v_receipt_no, v_today)
    || jsonb_build_object('cash_rounding', v_round, 'gift_card', v_gift, 'deposit', v_deposit,
                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards);

  insert into sales (business_id, branch_id, number, business_date, customer_id, customer_name, appointment_id,
                     employee_id, subtotal_minor, discount_minor, vat_minor, tip_minor, tip_employee_id,
                     total_minor, deposit_applied_minor, vat_mode, tax_rate_bps, tax_inclusive, tax2_name, tax2_rate_bps,
                     tax2_minor, note, client_ref,
                     created_by, receipt_no, tax_snapshot, cash_rounding_minor, gift_card_id, gift_card_minor)
  values (b.business_id, v_branch, v_number, v_today, v_customer.id,
          coalesce(v_customer.name, a.customer_name), a.id, v_default_employee, v_subtotal, v_discount, v_vat, v_tip,
          v_tip_employee,
          v_total, v_deposit, case when v_tax ->> 'mode' = 'tax' then 'on' else 'off' end::vat_mode,
          -- The older columns, for screens that read them: the first tax's rate and the second tax.
          coalesce((select (t ->> 'rate')::numeric * 100 from jsonb_array_elements(v_tax -> 'taxes') t
                    where t ->> 'ledger' = 'tax1' limit 1), 0),
          (v_tax ->> 'inclusive')::boolean,
          (select left(t #>> '{label,en}', 20) from jsonb_array_elements(v_tax -> 'taxes') t where t ->> 'ledger' = 'tax2' limit 1),
          coalesce((select (t ->> 'rate')::numeric * 100 from jsonb_array_elements(v_tax -> 'taxes') t
                    where t ->> 'ledger' = 'tax2' limit 1), 0),
          v_tax2,
          nullif(btrim(p ->> 'note'), ''), v_ref, m.id, v_receipt_no, v_snapshot, v_round, v_card.id, v_gift)
  returning id into v_sale;

  -- Gift cards sold: one card per line.
  for gl in select idx, net, gift_code from _sale_lines where kind = 'gift_card' order by idx loop
    insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id, created_by)
    values (b.business_id, v_branch, gl.gift_code, gl.net, gl.net, v_sale, v_customer.id, m.id)
    returning id into v_card_id;
    update _sale_lines set gift_card_id = v_card_id where idx = gl.idx;
  end loop;
  if v_gift > 0 then
    update gift_cards set balance_minor = balance_minor - v_gift where id = v_card.id;
    insert into gift_card_uses (gift_card_id, business_id, sale_id, amount_minor, created_by)
    values (v_card.id, b.business_id, v_sale, -v_gift, m.id);
  end if;

  if v_over then
    if public.role_level(m.role, 'discount') = 'limit' then
      perform public.use_approval(nullif(v_approvals ->> 'discount', '')::uuid, m.id, v_branch, 'discount', v_discount_bps,
                                  v_limit, 'sale', v_sale);
    else
      perform public.log_approval(m.id, v_branch, 'discount', v_discount_bps, v_limit, p ->> 'discount_reason', 'sale',
                                  v_sale);
    end if;
  end if;
  if v_price_change > 0 then
    if v_cap = 'pin' then
      perform public.use_approval(nullif(v_approvals ->> 'price_change', '')::uuid, m.id, v_branch, 'price_change',
                                  v_price_change, null, 'sale', v_sale);
    else
      perform public.log_approval(m.id, v_branch, 'price_change', v_price_change, null, p ->> 'price_reason', 'sale',
                                  v_sale);
    end if;
  end if;

  insert into sale_lines (sale_id, kind, service_id, item_id, name_snapshot, qty, unit_price_minor, discount_minor,
                          net_minor, vat_minor, employee_id, commission_bps, commission_minor, tax_category, tax_codes,
                          item_code, gift_card_id)
  select v_sale, kind, service_id, item_id, name, qty, unit_price, discount, net, vat, employee_id, commission_bps, commission,
         cat, tax_codes, case when coalesce(pr.item_codes, false) then item_code end, gift_card_id
  from _sale_lines order by idx;

  insert into sale_payments (sale_id, method, amount_minor)
  select v_sale, (x ->> 'method')::payment_method, (x ->> 'amount_minor')::bigint
  from jsonb_array_elements(coalesce(p -> 'payments', '[]')) x;

  -- Stock: recipe use for services, the item itself for retail. Shortage warns, or blocks when the branch
  -- setting says so.
  v_block := coalesce((b.settings ->> 'block_insufficient_stock')::boolean, false);
  for r in
    select x.item_id, i.name, i.avg_unit_cost_minor, x.reason, sum(x.used) as used
    from (select ri.item_id, 'service_use'::stock_reason as reason, ri.qty * sl.qty as used
          from _sale_lines sl join service_recipe_items ri on ri.service_id = sl.service_id
          union all
          select sl.item_id, 'retail_sale'::stock_reason, sl.qty from _sale_lines sl where sl.kind = 'retail') x
    join inventory_items i on i.id = x.item_id
    group by x.item_id, i.name, i.avg_unit_cost_minor, x.reason
  loop
    insert into stock_levels (item_id, branch_id, qty) values (r.item_id, v_branch, 0) on conflict do nothing;
    select qty into v_level from stock_levels where item_id = r.item_id and branch_id = v_branch for update;
    if v_level < r.used then
      v_shortages := v_shortages || r.name;
    end if;
    update stock_levels set qty = qty - r.used where item_id = r.item_id and branch_id = v_branch;
    insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id,
                                 created_by)
    values (b.business_id, v_branch, r.item_id, -r.used, r.reason, r.avg_unit_cost_minor, 'sale', v_sale, m.id);
    if r.reason = 'retail_sale' then
      v_cogs := v_cogs + round(r.used * r.avg_unit_cost_minor)::bigint;
    else
      v_cost := v_cost + round(r.used * r.avg_unit_cost_minor)::bigint;
    end if;
  end loop;
  if array_length(v_shortages, 1) > 0 then
    if v_block then
      raise exception 'insufficient_stock: %', array_to_string(v_shortages, ', ') using errcode = '22023';
    end if;
    v_warnings := v_warnings || ('low_stock: ' || array_to_string(v_shortages, ', '));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('account', public.method_account((x ->> 'method')::payment_method),
                                               'debit', (x ->> 'amount_minor')::bigint)), '[]')
    into v_journal
  from jsonb_array_elements(coalesce(p -> 'payments', '[]')) x;
  select coalesce(sum(net - vat) filter (where kind = 'retail'), 0), coalesce(sum(net) filter (where kind = 'gift_card'), 0)
    into v_product, v_gift_sold from _sale_lines;
  v_journal := v_journal
    || jsonb_build_array(
         jsonb_build_object('account', 'deposits_held', 'debit', v_deposit),
         -- Paid with a gift card: out of "Gift cards sold". Gift cards sold: into it (not revenue until used).
         jsonb_build_object('account', 'gift_cards', 'debit', v_gift),
         jsonb_build_object('account', 'service_revenue', 'credit', v_net - v_vat - v_product - v_gift_sold),
         jsonb_build_object('account', 'product_revenue', 'credit', v_product),
         jsonb_build_object('account', 'gift_cards', 'credit', v_gift_sold),
         -- Cash rounding: the few cents over or short, never tax.
         jsonb_build_object('account', 'cash_over_short', 'credit', greatest(v_round, 0)),
         jsonb_build_object('account', 'cash_over_short', 'debit', greatest(-v_round, 0)),
         jsonb_build_object('account', 'vat_payable', 'credit', v_vat - v_tax2),
         jsonb_build_object('account', 'tax2_payable', 'credit', v_tax2),
         jsonb_build_object('account', 'tips_payable', 'credit', v_tip),
         jsonb_build_object('account', 'consumables_used', 'debit', v_cost),
         jsonb_build_object('account', 'inventory', 'credit', v_cost),
         jsonb_build_object('account', 'cost_of_goods_sold', 'debit', v_cogs),
         jsonb_build_object('account', 'inventory', 'credit', v_cogs));
  perform public.post_journal(b.business_id, v_branch, v_today, 'sale', v_sale, 'Sale ' || v_receipt_no, m.id, v_journal);

  if v_deposit_left > 0 then
    -- Deposit larger than the bill: the rest goes back the way it came.
    perform public.post_journal(b.business_id, v_branch, v_today, 'deposit_refund', a.id, 'Deposit above bill', m.id,
      jsonb_build_array(jsonb_build_object('account', 'deposits_held', 'debit', v_deposit_left),
                        jsonb_build_object('account', public.method_account(a.deposit_method), 'credit', v_deposit_left)));
  end if;

  if v_customer.id is not null then
    update customers set visit_count = visit_count + 1, last_visit_at = now() where id = v_customer.id;
  end if;
  if a.id is not null then
    update appointments set status = 'completed', completed_at = now(), sale_id = v_sale, updated_at = now(),
      started_at = coalesce(started_at, now()),
      deposit_status = case when v_deposit > 0 then 'applied' else deposit_status end
    where id = a.id;
  end if;

  perform public.write_audit(b.business_id, v_branch, m.id, 'create', 'sale', v_sale,
    'Saved sale ' || v_receipt_no || ' · ' || public.fmt_money(v_total, bu.currency));

  return jsonb_build_object('sale_id', v_sale, 'number', v_number, 'receipt_no', v_receipt_no, 'total_minor', v_total,
    'vat_minor', v_vat, 'deposit_applied_minor', v_deposit, 'gift_card_minor', v_gift, 'cash_rounding_minor', v_round,
    'due_minor', v_due + v_round, 'gift_cards', v_cards, 'mode', v_tax ->> 'mode', 'warnings', to_jsonb(v_warnings),
    'repeated', false);
end;
$$;


create or replace function public.refund_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_tax2 bigint;
  s sales;
  m members;
  bu businesses;
  v_amount bigint := (p ->> 'amount_minor')::bigint;
  v_method payment_method := (p ->> 'method')::payment_method;
  v_key text := nullif(p ->> 'idempotency_key', '');
  v_existing refunds;
  v_parts bigint[];
  v_refund uuid;
  v_today date;
  v_product bigint;
  v_restock boolean := coalesce((p ->> 'restock')::boolean, false);
  v_back bigint := 0;
  r record;
  v_level numeric;
  v_recost bigint := 0;
  v_refund_tip boolean := coalesce((p ->> 'refund_tip')::boolean, false);
  v_rest bigint;      -- what is left of the sale without the tip
  v_tip_part bigint;  -- the tip in this refund: only what goes past the rest, and only when asked
  v_cap text;
  v_own boolean;
  b branches;
  v_snap jsonb;          -- the sale's frozen copy (null for sales from before it existed)
  v_tb bigint;           -- the sale's total before the tip
  v_tparts bigint[];
  v_rparts bigint[];
  v_svc bigint;
  v_gift_sold bigint;
  v_gift_part bigint := 0;
  v_taxes jsonb := '[]';
  t record;
  v_credit_no text;
  v_credit jsonb;
begin
  select * into s from sales where id = (p ->> 'sale_id')::uuid for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(s.branch_id, 'refund');
  if v_key is not null then
    select * into v_existing from refunds where idempotency_key = v_key and business_id = m.business_id;
    if v_existing.id is not null then
      return jsonb_build_object('refund_id', v_existing.id, 'credit_note_no', v_existing.credit_note_no,
        'refunded_minor', s.refunded_minor,
        'status', s.status, 'repeated', true);
    end if;
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_amount is null or v_amount <= 0 or v_amount > s.total_minor - s.refunded_minor then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- The tip is the stylist's (owner, 9 Nov 2026): a refund comes out of the services and products first, and out of the
  -- tip only past them, when the person refunding chose to refund the tip too.
  v_rest := s.total_minor - s.tip_minor
            - (s.refunded_minor - (select coalesce(sum(tip_minor), 0) from refunds where sale_id = s.id));
  v_tip_part := greatest(v_amount - v_rest, 0);
  if v_tip_part > 0 and not v_refund_tip then
    raise exception 'tip_not_refunded' using errcode = '22023';
  end if;
  if v_method is null or v_method = 'bank' then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  -- Retail items go back to stock only when the whole sale is refunded (a part refund cannot say which items).
  if v_restock and (v_amount - v_tip_part < v_rest
                    or not exists (select 1 from sale_lines where sale_id = s.id and kind = 'retail')) then
    raise exception 'invalid_restock' using errcode = '22023';
  end if;
  select * into bu from businesses where id = s.business_id;
  select * into b from branches where id = s.branch_id;
  v_today := public.branch_today(s.branch_id);
  v_snap := s.tax_snapshot;
  -- Gift cards sold on the sale: refunded only with the whole sale and while every card is unused; the cards end.
  select coalesce(sum(net_minor), 0) into v_gift_sold from sale_lines where sale_id = s.id and kind = 'gift_card';
  if v_gift_sold > 0 then
    if v_amount - v_tip_part < v_rest then
      raise exception 'gift_card_refund_whole' using errcode = '22023';
    end if;
    if exists (select 1 from gift_cards where sale_id = s.id and (status <> 'active' or balance_minor < initial_minor)) then
      raise exception 'gift_card_used' using errcode = '22023';
    end if;
  end if;

  select coalesce(sum(net_minor - vat_minor), 0) into v_product from sale_lines where sale_id = s.id and kind = 'retail';
  if v_snap is not null then
    -- A credit note (brief B9): the part without the tip spread over the sale's revenue and each of its taxes, at the
    -- rates the sale charged (never today's), so a full refund gives back every tax exactly. Same sums as the app's
    -- creditNoteTaxes.
    v_tb := (v_snap ->> 'total_before_tip')::bigint;
    v_tparts := public.allocate_minor(v_amount - v_tip_part,
      array[greatest(v_tb - s.vat_minor, 0)]
      || coalesce((select array_agg((x ->> 'amount_minor')::bigint order by o) from jsonb_array_elements(v_snap -> 'taxes')
                   with ordinality y(x, o)), '{}'::bigint[]));
    v_svc := v_tb - s.vat_minor - v_product - v_gift_sold;
    v_rparts := public.allocate_minor(v_tparts[1], array[greatest(v_svc, 0), v_product, v_gift_sold]::bigint[]);
    v_tax2 := 0;
    for t in select x, o from jsonb_array_elements(v_snap -> 'taxes') with ordinality y(x, o) order by o loop
      v_taxes := v_taxes || jsonb_build_array(t.x || jsonb_build_object(
        'base_minor', -round((t.x ->> 'base_minor')::numeric * (v_amount - v_tip_part) / greatest(v_tb, 1))::bigint,
        'amount_minor', -v_tparts[t.o + 1]));
      if t.x ->> 'ledger' = 'tax2' then
        v_tax2 := v_tax2 + v_tparts[t.o + 1];
      end if;
    end loop;
    v_parts := array[v_rparts[1], v_rparts[2], v_amount - v_tip_part - v_tparts[1], v_tip_part]::bigint[];
    v_gift_part := v_rparts[3];
  else
    -- A sale from before the frozen copy: as before, pro-rata over service revenue, product revenue (ex VAT) and VAT,
    -- the second tax in proportion; the tip on its own.
    v_parts := public.allocate_minor(v_amount - v_tip_part,
      array[s.total_minor - s.vat_minor - s.tip_minor - v_product, v_product, s.vat_minor]::bigint[]) || v_tip_part;
    v_tax2 := case when s.vat_minor = 0 then 0 else round(v_parts[3] * s.tax2_minor::numeric / s.vat_minor)::bigint end;
    if v_parts[3] > 0 then
      v_taxes := jsonb_build_array(jsonb_build_object('code', upper(left(regexp_replace(b.tax_name, '[^A-Za-z]', '', 'g'), 10)),
        'label', jsonb_build_object('en', b.tax_name), 'rate', trim_scale(s.tax_rate_bps / 100.0),
        'amount_minor', -(v_parts[3] - v_tax2), 'ledger', 'tax1'));
      if v_tax2 > 0 then
        v_taxes := v_taxes || jsonb_build_array(jsonb_build_object('code', upper(left(regexp_replace(s.tax2_name, '[^A-Za-z]', '', 'g'), 10)),
          'label', jsonb_build_object('en', s.tax2_name), 'rate', trim_scale(s.tax2_rate_bps / 100.0),
          'amount_minor', -v_tax2, 'ledger', 'tax2'));
      end if;
    end if;
  end if;

  -- Its number in the branch's credit note series (CN-…), and what it prints, frozen.
  v_credit_no := public.next_receipt_no(s.branch_id, 'credit', v_today);
  v_credit := jsonb_build_object(
    'v', 1, 'kind', 'credit_note', 'credit_note_no', v_credit_no,
    'original_receipt_no', coalesce(s.receipt_no, '#' || s.number), 'original_date', s.business_date, 'date', v_today,
    'reason', btrim(p ->> 'reason'), 'method', v_method, 'amount', v_amount, 'tip', v_tip_part, 'taxes', v_taxes,
    'title', jsonb_build_object('key', 'receipt.creditNote'),
    'inclusive', coalesce((v_snap ->> 'inclusive')::boolean, s.tax_inclusive),
    'country', bu.country_code, 'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', coalesce(v_snap ->> 'number_format',
                              (select number_format from tax_country_profiles where country_code = bu.country_code), 'en'),
    'time_zone', bu.timezone, 'language', coalesce(v_snap ->> 'language', b.receipt_language),
    'language_2', coalesce(v_snap ->> 'language_2', b.receipt_language_2),
    'seller', coalesce(v_snap -> 'seller', jsonb_build_object('business_name', bu.name, 'trade_name', bu.name,
      'legal_name', b.legal_name, 'branch_name', b.name, 'address', b.address, 'phone', b.phone,
      'tax_ids', case when s.vat_mode = 'on' and b.trn is not null
                      then jsonb_build_array(jsonb_build_object('label', jsonb_build_object('en', b.tax_id_label), 'value', b.trn))
                      else '[]'::jsonb end)));

  insert into refunds (sale_id, business_id, branch_id, business_date, amount_minor, tip_minor, method, reason, restock,
                       idempotency_key, created_by, credit_note_no, tax_snapshot)
  values (s.id, s.business_id, s.branch_id, v_today, v_amount, v_parts[4], v_method, btrim(p ->> 'reason'),
          v_restock, v_key, m.id, v_credit_no, v_credit)
  returning id into v_refund;

  if v_gift_sold > 0 then
    insert into gift_card_uses (gift_card_id, business_id, refund_id, amount_minor, created_by)
    select id, business_id, v_refund, -balance_minor, m.id from gift_cards where sale_id = s.id and balance_minor > 0;
    update gift_cards set status = 'cancelled', balance_minor = 0 where sale_id = s.id;
  end if;

  -- Who may refund (brief B2, rule 3): the owner; a manager with a reason, but not a sale they rang up or served (that
  -- needs a second person's PIN); the front desk with a manager's or the owner's PIN. Every refund is in Approvals.
  v_cap := public.role_level(m.role, 'refund');
  v_own := s.created_by = m.id
           or exists (select 1 from employees e where e.member_id = m.id
                      and (e.id = s.employee_id or e.id in (select employee_id from sale_lines where sale_id = s.id)));
  if v_cap = 'pin' or (v_cap = 'reason' and v_own) then
    perform public.use_approval(nullif(p ->> 'approval_id', '')::uuid, m.id, s.branch_id, 'refund', v_amount, null,
                                'refund', v_refund);
  else
    perform public.log_approval(m.id, s.branch_id, 'refund', v_amount, null, p ->> 'reason', 'refund', v_refund);
  end if;

  if v_restock then
    -- Back in at the cost they went out at; the average cost takes them in like a purchase.
    for r in
      select sm.item_id, -sum(sm.qty_delta) as qty, max(sm.unit_cost_minor) as cost
      from stock_movements sm
      where sm.ref_type = 'sale' and sm.ref_id = s.id and sm.reason = 'retail_sale'
      group by sm.item_id
    loop
      v_recost := v_recost + public.stock_in(r.item_id, s.branch_id, r.qty, r.cost);
      insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id,
                                   note, created_by)
      values (s.business_id, s.branch_id, r.item_id, r.qty, 'reversal', r.cost, 'refund', v_refund,
              btrim(p ->> 'reason'), m.id);
      v_back := v_back + round(r.qty * r.cost)::bigint;
    end loop;
  end if;

  perform public.post_journal(s.business_id, s.branch_id, v_today, 'refund', v_refund,
    'Credit note ' || v_credit_no || ' for ' || coalesce(s.receipt_no, 'sale #' || s.number), m.id,
    jsonb_build_array(
      jsonb_build_object('account', 'service_revenue', 'debit', v_parts[1]),
      jsonb_build_object('account', 'gift_cards', 'debit', v_gift_part),
      jsonb_build_object('account', 'product_revenue', 'debit', v_parts[2]),
      jsonb_build_object('account', 'vat_payable', 'debit', v_parts[3] - v_tax2),
      jsonb_build_object('account', 'tax2_payable', 'debit', v_tax2),
      jsonb_build_object('account', 'tips_payable', 'debit', v_parts[4]),
      jsonb_build_object('account', public.method_account(v_method), 'credit', v_amount),
      jsonb_build_object('account', 'inventory', 'debit', v_back),
      jsonb_build_object('account', 'cost_of_goods_sold', 'credit', v_back)));

  perform public.post_stock_recost(s.business_id, s.branch_id, 'refund', v_refund, m.id, v_recost);

  update sales set
    refunded_minor = refunded_minor + v_amount,
    -- Refunded once nothing but a kept tip is left.
    status = case when refunded_minor + v_amount >= total_minor or v_amount - v_tip_part >= v_rest
                  then 'refunded' else 'partially_refunded' end::sale_status
  where id = s.id;

  perform public.write_audit(s.business_id, s.branch_id, m.id, 'refund', 'sale', s.id,
    'Refunded ' || public.fmt_money(v_amount, bu.currency) || ' on ' || coalesce(s.receipt_no, 'sale #' || s.number)
    || ' (' || v_credit_no || '): ' || btrim(p ->> 'reason'));

  select * into s from sales where id = s.id;
  return jsonb_build_object('refund_id', v_refund, 'credit_note_no', v_credit_no, 'refunded_minor', s.refunded_minor,
    'status', s.status, 'repeated', false);
end;
$$;

-- The receipt link page (saloqo.com/r/<token>): also the receipt number, the frozen copy and each line's taxes, so it
-- prints exactly what the till printed. Older sales: as before.
create or replace function public.public_receipt(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s sales;
  b branches;
  bu businesses;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into s from sales where receipt_token = p_token;
  if s.id is null then
    return null;
  end if;
  select * into b from branches where id = s.branch_id;
  select * into bu from businesses where id = s.business_id;
  return jsonb_build_object(
    'sale', jsonb_build_object(
      'number', s.number, 'receipt_no', s.receipt_no, 'tax_snapshot', s.tax_snapshot,
      'created_at', s.created_at, 'customer_name', s.customer_name,
      'subtotal_minor', s.subtotal_minor, 'discount_minor', s.discount_minor, 'vat_mode', s.vat_mode,
      'vat_minor', s.vat_minor, 'tax_rate_bps', s.tax_rate_bps, 'tax_inclusive', s.tax_inclusive,
      'tax2_name', s.tax2_name, 'tax2_rate_bps', s.tax2_rate_bps, 'tax2_minor', s.tax2_minor,
      'tip_minor', s.tip_minor, 'total_minor', s.total_minor, 'deposit_applied_minor', s.deposit_applied_minor,
      'gift_card_minor', s.gift_card_minor, 'cash_rounding_minor', s.cash_rounding_minor,
      'refunded_minor', s.refunded_minor, 'fiscal_qr', s.fiscal_qr, 'fiscal_ids', s.fiscal_ids,
      'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = s.employee_id),
      'sale_lines', coalesce((select jsonb_agg(jsonb_build_object(
          'kind', l.kind, 'qty', l.qty, 'name_snapshot', l.name_snapshot, 'unit_price_minor', l.unit_price_minor,
          'discount_minor', l.discount_minor, 'net_minor', l.net_minor, 'vat_minor', l.vat_minor,
          'tax_category', l.tax_category, 'tax_codes', l.tax_codes, 'item_code', l.item_code,
          'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = l.employee_id)))
          from sale_lines l where l.sale_id = s.id), '[]'),
      'sale_payments', coalesce((select jsonb_agg(jsonb_build_object('method', p.method, 'amount_minor', p.amount_minor))
          from sale_payments p where p.sale_id = s.id), '[]')),
    'seller', jsonb_build_object(
      'business_name', bu.name, 'country_code', bu.country_code, 'currency', bu.currency, 'timezone', bu.timezone,
      'branch_name', b.name, 'address', b.address, 'phone', b.phone,
      'trn', case when s.vat_mode = 'on' then b.trn end, 'tax_name', b.tax_name, 'tax_id_label', b.tax_id_label,
      'legal_name', b.legal_name, 'licence_label', b.licence_label, 'licence_number', b.licence_number,
      'logo_path', b.logo_path));
end;
$$;

-- A gift card's balance, for whoever sells (checkout asks before taking it as payment).
create function public.gift_card_balance(p_branch uuid, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'sell');
  c gift_cards;
begin
  select * into c from gift_cards where business_id = m.business_id and code = upper(btrim(coalesce(p_code, '')));
  if c.id is null then
    raise exception 'gift_card_not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object('code', c.code, 'balance_minor', c.balance_minor, 'initial_minor', c.initial_minor,
                            'status', c.status, 'created_at', c.created_at);
end;
$$;
revoke execute on function public.gift_card_balance(uuid, text) from public, anon;

-- A full tax invoice for a sale (brief B6): the customer's name, address and tax number (India: state; Canada: payment
-- terms; New Zealand: a contact) on a new version of the sale's receipt that points to it. Amounts never change.
-- India: salons above ₹5 crore turnover can't issue business invoices here (they need e-invoicing, not supported yet).
create function public.issue_tax_invoice(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sales;
  m members;
  b branches;
  pr tax_country_profiles;
  v_name text := nullif(btrim(p ->> 'customer_name'), '');
  v_tax_id text := nullif(upper(btrim(p ->> 'customer_tax_id')), '');
  v_version int;
  v_id uuid;
  v_snapshot jsonb;
begin
  select * into s from sales where id = (p ->> 'sale_id')::uuid;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(s.branch_id, 'sell');
  if s.tax_snapshot is null or s.tax_snapshot ->> 'mode' <> 'tax' then
    raise exception 'not_a_tax_receipt' using errcode = '22023';
  end if;
  select * into b from branches where id = s.branch_id;
  select * into pr from tax_country_profiles where country_code = s.tax_snapshot ->> 'country';
  if v_name is null then
    raise exception 'customer_name_required' using errcode = '22023';
  end if;
  if pr.einvoice_turnover_minor is not null and b.einvoice_turnover and v_tax_id is not null then
    raise exception 'einvoice_required' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(pr.thresholds -> 'asks', '[]')) a
             where a = 'customer_address' and nullif(btrim(p ->> 'customer_address'), '') is null)
     and coalesce(pr.thresholds ->> 'kind', '') = 'full_invoice' then
    raise exception 'customer_address_required' using errcode = '22023';
  end if;
  perform 1 from sales where id = s.id for update;
  select coalesce(max(version), 0) + 1 into v_version from tax_invoices where sale_id = s.id;
  v_snapshot := s.tax_snapshot || jsonb_build_object(
    'kind', 'full_invoice', 'version', v_version, 'title', jsonb_build_object('words', pr.full_invoice_title),
    'buyer', jsonb_strip_nulls(jsonb_build_object(
      'name', v_name, 'address', nullif(btrim(p ->> 'customer_address'), ''), 'tax_id', v_tax_id,
      'state', nullif(btrim(p ->> 'customer_state'), ''), 'contact', nullif(btrim(p ->> 'customer_contact'), ''),
      'payment_terms', nullif(btrim(p ->> 'payment_terms'), ''))));
  insert into tax_invoices (sale_id, business_id, branch_id, version, customer_name, customer_address, customer_tax_id,
                            customer_state, customer_contact, payment_terms, snapshot, created_by)
  values (s.id, s.business_id, s.branch_id, v_version, left(v_name, 120), left(nullif(btrim(p ->> 'customer_address'), ''), 300),
          left(v_tax_id, 40), left(nullif(btrim(p ->> 'customer_state'), ''), 80),
          left(nullif(btrim(p ->> 'customer_contact'), ''), 120), left(nullif(btrim(p ->> 'payment_terms'), ''), 120),
          v_snapshot, m.id)
  returning id into v_id;
  perform public.write_audit(s.business_id, s.branch_id, m.id, 'create', 'tax_invoice', v_id,
    'Full tax invoice v' || v_version || ' for ' || coalesce(s.receipt_no, 'sale #' || s.number));
  return jsonb_build_object('id', v_id, 'version', v_version, 'snapshot', v_snapshot);
end;
$$;
revoke execute on function public.issue_tax_invoice(jsonb) from public, anon;
