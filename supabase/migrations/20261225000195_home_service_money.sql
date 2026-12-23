-- Release 4, Home Service, part 4 of 4: money.
-- * The travel fee is added to the sale by the database, from the booking. It is outside discounts and points, and outside
--   commission unless the owner turned that on. Taxed as the services of the visit, or as the branch chose. Its own
--   income account, "Travel fees"; a refund takes its share back out of it.
-- * Cash paid at a home visit goes to "Cash with stylists", under the stylist's name, not to the drawer. Cash Handed In
--   moves it to the drawer.
-- * The report, and what Help checks.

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

-- ── The tax ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- A line marked "outside" takes no share of the sale's discount. Without such a line every sum is as before.
select pg_temp.patch('public.tax_calc(text, text, boolean, boolean, numeric, boolean, jsonb, date, jsonb, bigint, bigint)',
  $o$  v_spread bigint[];
$o$, $n$  v_spread bigint[];
  v_in bigint[] := '{}';   -- what the sale's discount is spread over: not a line marked "outside" (a travel fee)
$n$,
  $o$    v_before := v_before + g - d;
$o$, $n$    if coalesce((p_lines -> (i - 1) ->> 'outside')::boolean, false) then
      v_in := v_in || 0::bigint;
    else
      v_in := v_in || (g - d);
      v_before := v_before + g - d;
    end if;
$n$,
  $o$public.allocate_minor(v_disc, v_after);$o$, $n$public.allocate_minor(v_disc, v_in);$n$);

-- ── The sale ────────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_sale(jsonb)',
  $o$  v_benefits jsonb;
  pl record;
begin
$o$, $n$  v_benefits jsonb;
  pl record;
  -- Release 4: the sale of a home visit.
  hv home_visits;
  v_travel bigint := 0;        -- the travel fee, as booked
  v_travel_net bigint := 0;    -- without its tax
  v_travel_full bigint := 0;   -- as the customer pays it
  v_stylist uuid;              -- who keeps the cash until it is handed in
  v_stylist_cash bigint := 0;
begin
$n$,
  $o$  if m.role = 'staff' and not coalesce((b.settings ->> 'staff_can_sell')::boolean, false) then
$o$, $n$  if m.role = 'staff' and not coalesce((b.settings ->> 'staff_can_sell')::boolean, false)
     and not public.takes_home_payment(m.id, nullif(p ->> 'appointment_id', '')::uuid) then
$n$,
  $o$  if nullif(p ->> 'customer_id', '') is not null or a.customer_id is not null then
$o$, $n$  if a.id is not null then
    select * into hv from home_visits where appointment_id = a.id;
  end if;

  if nullif(p ->> 'customer_id', '') is not null or a.customer_id is not null then
$n$,
  $o$      v_catalog := v_service.price_minor;
$o$, $n$      v_catalog := coalesce(case when hv.appointment_id is not null then v_service.home_price_minor end, v_service.price_minor);
$n$,
  $o$  if v_needs_customer and v_customer.id is null then
$o$, $n$  -- Release 4: a package or membership the owner keeps to the salon can't pay at a home visit.
  if hv.appointment_id is not null then
    if exists (select 1 from _sale_lines u
               left join customer_package_items i on i.id = u.customer_package_item_id
               left join customer_packages k on k.id = i.customer_package_id
               left join _sale_lines f on f.idx = u.from_line
               left join packages pk on pk.id = f.package_id
               where u.kind = 'package_use' and not coalesce(k.at_home, pk.at_home, true)) then
      raise exception 'package_not_at_home' using errcode = '22023';
    end if;
    if exists (select 1 from _sale_lines u join customer_memberships x on x.id = u.customer_membership_id
               where (u.kind = 'membership_use' or u.benefit = 'membership_off') and not x.at_home) then
      raise exception 'membership_not_at_home' using errcode = '22023';
    end if;
  end if;
  if v_needs_customer and v_customer.id is null then
$n$,
  $o$  drop table if exists _tax_parts;
$o$, $n$  -- Release 4: the travel fee, last, as it was booked. Added here, after the discounts and points were worked out, so
  -- they never reach it. It belongs to nobody, so no commission and not in a stylist's sales, unless the owner turned
  -- "Travel fee counts for commission" on.
  if coalesce(hv.fee_minor, 0) > 0 then
    v_travel := hv.fee_minor;
    v_idx := v_idx + 1;
    insert into _sale_lines (idx, kind, name, qty, unit_price, gross, catalog, employee_id, item_code)
    values (v_idx, 'travel_fee', 'Travel Fee', 1, v_travel, v_travel, v_travel,
            case when coalesce((b.settings ->> 'travel_commission')::boolean, false)
                 then coalesce(a.employee_id, v_default_employee) end,
            (select x.item_code from _sale_lines x where x.kind = 'service' and x.item_code is not null
             order by x.gross desc, x.idx limit 1));
  end if;
  drop table if exists _tax_parts;
$n$,
  $o$    net bigint, tax bigint
  ) on commit drop;
$o$, $n$    net bigint, tax bigint, outside boolean not null default false
  ) on commit drop;
$n$,
  $o$    if pl.kind in ('package', 'membership', 'joining_fee') then
      if pl.kind = 'package' then
$o$, $n$    if pl.kind = 'travel_fee' then
      -- Taxed as the services done, split by what they cost (a session or visit used: its usual price); or, as the
      -- branch chose, as any service of the country, or not at all.
      select array_agg(x.w order by x.cat), array_agg(x.cat order by x.cat) into v_weights_p, v_cat_list
      from (select coalesce(case when u.kind = 'service' or u.kind = 'custom' then u.cat else sv.tax_category end,
                            'hair_service') as cat,
                   sum(case when u.kind in ('service', 'custom') then u.gross else sv.price_minor end)::bigint as w
            from _sale_lines u left join services sv on sv.id = u.service_id
            where u.kind in ('service', 'package_use', 'membership_use')
               or (u.kind = 'custom' and u.cat is distinct from 'product')
            group by 1) x;
      if v_weights_p is null or coalesce(b.settings ->> 'travel_tax', 'as_services') <> 'as_services' then
        v_weights_p := array[1]::bigint[];
        v_cat_list := array[case b.settings ->> 'travel_tax' when 'none' then 'exempt' when 'standard' then 'other_service'
                            else case when b.mode in ('ladies', 'wellness') then 'other_service' else 'hair_service' end end];
      end if;
      v_split := public.split_last(pl.gross, v_weights_p);
      for v_n in 1..array_length(v_weights_p, 1) loop
        v_k := v_k + 1;
        insert into _tax_parts (pidx, idx, gross, discount, cat, outside)
        values (v_k, pl.idx, v_split[v_n], 0, v_cat_list[v_n], true);
      end loop;
    elsif pl.kind in ('package', 'membership', 'joining_fee') then
      if pl.kind = 'package' then
$n$,
  $o$'category', cat, 'gst_rate', gst)
$o$, $n$'category', cat, 'gst_rate', gst, 'outside', outside)
$n$,
  $o$    cat = case when sl.kind in ('package', 'membership', 'joining_fee') then$o$,
  $n$    cat = case when sl.kind in ('package', 'membership', 'joining_fee', 'travel_fee') then$n$,
  $o$    raise exception 'payment_mismatch: due % paid %', v_due + v_round, v_paid using errcode = '22023';
  end if;
$o$, $n$    raise exception 'payment_mismatch: due % paid %', v_due + v_round, v_paid using errcode = '22023';
  end if;
  -- Release 4: cash paid at a home visit is with the stylist until handed in, whoever records it. The front desk can
  -- say it is in the drawer already.
  if hv.appointment_id is not null and v_cash_count > 0
     and (m.role = 'staff' or not coalesce((p ->> 'cash_in_drawer')::boolean, false)) then
    v_stylist := coalesce(a.employee_id, v_default_employee);
    if v_stylist is null then
      raise exception 'stylist_required' using errcode = '22023';
    end if;
    select sum((x ->> 'amount_minor')::bigint) into v_stylist_cash
    from jsonb_array_elements(p -> 'payments') x where x ->> 'method' = 'cash';
  end if;
  if v_travel > 0 or v_stylist_cash > 0 then
    perform public.add_home_accounts(b.business_id);
  end if;
$n$,
  $o$coalesce(v_customer.name, a.customer_name), a.id, v_default_employee, v_subtotal,
$o$, $n$coalesce(v_customer.name, a.customer_name), a.id, v_default_employee, v_subtotal + v_travel,
$n$,
  $o$shareable, all_branches, branch_ids, created_by, terms)
$o$, $n$shareable, all_branches, branch_ids, created_by, terms, at_home)
$n$,
  $o$m.id, v_pkg.terms)
$o$, $n$m.id, v_pkg.terms, v_pkg.at_home)
$n$,
  $o$        min_months, max_pause_days)
$o$, $n$        min_months, max_pause_days, at_home)
$n$,
  $o$        v_ms.max_pause_days)
$o$, $n$        v_ms.max_pause_days, v_ms.at_home)
$n$,
  $o$  insert into sale_payments (sale_id, method, amount_minor)
$o$, $n$  if v_stylist_cash > 0 then
    insert into stylist_cash (business_id, branch_id, employee_id, sale_id, amount_minor, business_date)
    values (b.business_id, v_branch, v_stylist, v_sale, v_stylist_cash, v_today);
  end if;
  insert into sale_payments (sale_id, method, amount_minor)
$n$,
  $o$jsonb_build_object('account', public.method_account((x ->> 'method')::payment_method),
$o$, $n$jsonb_build_object('account', case when v_stylist_cash > 0 and x ->> 'method' = 'cash'
                                                               then 'stylist_cash'
                                                               else public.method_account((x ->> 'method')::payment_method) end,
$n$,
  $o$    into v_product, v_gift_sold from _sale_lines;
$o$, $n$    into v_product, v_gift_sold from _sale_lines;
  select coalesce(sum(net - vat), 0), coalesce(sum(net), 0) into v_travel_net, v_travel_full
  from _sale_lines where kind = 'travel_fee';
$n$,
  $o$'credit', v_net - v_vat - v_product - v_gift_sold - v_pkg_value + v_used_value),
$o$, $n$'credit', v_net - v_vat - v_product - v_gift_sold - v_pkg_value - v_travel_net + v_used_value),
         jsonb_build_object('account', 'travel_fees', 'credit', v_travel_net),
$n$,
  $o$      deposit_status = case when v_deposit > 0 then 'applied' else deposit_status end
    where id = a.id;
$o$, $n$      deposit_status = case when v_deposit > 0 then 'applied' else deposit_status end
    where id = a.id;
    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id;
$n$,
  $o$floor(greatest(v_net - v_gift_sold, 0)::numeric$o$, $n$floor(greatest(v_net - v_gift_sold - v_travel_full, 0)::numeric$n$,
  $o$    'benefits', v_benefits, 'repeated', false);$o$, $n$    'benefits', v_benefits, 'repeated', false)
    || case when hv.appointment_id is not null
            then jsonb_build_object('travel_fee_minor', v_travel_full, 'stylist_cash_minor', v_stylist_cash)
            else '{}'::jsonb end;$n$);

-- ── The refund ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- The travel fee's share comes back out of "Travel fees". Money goes back the way chosen, from the drawer when cash;
-- cash still with the stylist stays theirs to hand in.
select pg_temp.patch('public.refund_sale(jsonb)',
  $o$  v_pkg_part bigint := 0;
$o$, $n$  v_pkg_part bigint := 0;
  v_travel bigint;       -- Release 4: the travel fee on the sale, without its tax
  v_travel_part bigint := 0;
$n$,
  $o$  select coalesce(sum(net_minor - vat_minor), 0) into v_product from sale_lines where sale_id = s.id and kind = 'retail';
$o$, $n$  select coalesce(sum(net_minor - vat_minor), 0) into v_product from sale_lines where sale_id = s.id and kind = 'retail';
  select coalesce(sum(net_minor - vat_minor), 0) into v_travel from sale_lines where sale_id = s.id and kind = 'travel_fee';
$n$,
  $o$    v_svc := v_tb - s.vat_minor - v_product - v_gift_sold - v_pkg_sold;
$o$, $n$    v_svc := v_tb - s.vat_minor - v_product - v_gift_sold - v_pkg_sold - v_travel;
$n$,
  $o$array[greatest(v_svc, 0), v_product, v_gift_sold, v_pkg_sold]::bigint[]);
    v_pkg_part := v_rparts[4];
$o$, $n$array[greatest(v_svc, 0), v_product, v_gift_sold, v_pkg_sold]::bigint[]
      || case when v_travel > 0 then array[v_travel] else '{}'::bigint[] end);
    v_pkg_part := v_rparts[4];
    v_travel_part := coalesce(v_rparts[5], 0);
$n$,
  $o$      jsonb_build_object('account', 'product_revenue', 'debit', v_parts[2]),
$o$, $n$      jsonb_build_object('account', 'product_revenue', 'debit', v_parts[2]),
      jsonb_build_object('account', 'travel_fees', 'debit', v_travel_part),
$n$);

-- ── Cash with stylists ──────────────────────────────────────────────────────────────────────────────────────────────
-- What each stylist held at the end of a day, for the daily closing: apart from the drawer, so the count stays blind.
create function public.cash_with_stylists(p_branch uuid, p_date date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_build_object('with_stylists', jsonb_agg(x.j order by x.name, x.id)), '{}'::jsonb)
  from (select e.id, e.full_name as name, jsonb_build_object('employee_id', e.id, 'full_name', e.full_name,
                 'amount_minor', sum(k.amount_minor), 'since', min(k.business_date),
                 'visits', jsonb_agg(jsonb_build_object('id', k.id, 'sale_id', k.sale_id, 'amount_minor', k.amount_minor,
                                                        'date', k.business_date) order by k.created_at, k.id)) as j
        from stylist_cash k join employees e on e.id = k.employee_id
        where k.branch_id = p_branch and k.business_date <= p_date and (k.handed_in_on is null or k.handed_in_on > p_date)
        group by e.id, e.full_name) x
  having count(*) > 0
$$;
select pg_temp.patch('public.closing_preview(uuid, date)',
  $o$    'closing', case when c.id is null then null else to_jsonb(c) end);$o$,
  $n$    'closing', case when c.id is null then null else to_jsonb(c) end)
    -- Release 4: "With <name>", only when a stylist holds cash.
    || coalesce(public.cash_with_stylists(p_branch, v_date), '{}'::jsonb);$n$);

-- Cash Handed In: the visits' cash moves to the drawer today. The front desk, a manager or the owner; whole visits.
create function public.hand_in_cash(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'countCash');
  v_today date := public.branch_today(p_branch);
  k record;
  v_total bigint := 0;
  v_count int := 0;
  v_names text;
begin
  if cardinality(coalesce(p_ids, '{}')) = 0 then
    raise exception 'lines_required' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_ids) i where not exists (select 1 from stylist_cash x where x.id = i and x.branch_id = p_branch)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  for k in select x.*, e.full_name from stylist_cash x join employees e on e.id = x.employee_id
           where x.id = any (p_ids) order by x.id for update of x loop
    if k.handed_in_on is not null then
      raise exception 'already_handed_in' using errcode = '22023';
    end if;
    -- Nobody takes over their own cash, except the owner.
    if m.role <> 'owner' and exists (select 1 from employees e where e.id = k.employee_id and e.member_id = m.id) then
      raise exception 'own_cash' using errcode = '42501';
    end if;
    update stylist_cash set handed_in_on = v_today, handed_in_to = m.id where id = k.id;
    perform public.post_journal(m.business_id, p_branch, v_today, 'stylist_cash', k.id, 'Cash handed in by ' || k.full_name, m.id,
      jsonb_build_array(jsonb_build_object('account', 'cash', 'debit', k.amount_minor),
                        jsonb_build_object('account', 'stylist_cash', 'credit', k.amount_minor)));
    v_total := v_total + k.amount_minor;
    v_count := v_count + 1;
  end loop;
  select string_agg(distinct e.full_name, ', ') into v_names
  from stylist_cash x join employees e on e.id = x.employee_id where x.id = any (p_ids);
  perform public.write_audit(m.business_id, p_branch, m.id, 'create', 'stylist_cash', p_ids[1],
    'Cash handed in by ' || v_names || ': '
    || public.fmt_money(v_total, (select currency from businesses where id = m.business_id)), null,
    jsonb_build_object('amount_minor', v_total, 'visits', v_count));
  return jsonb_build_object('amount_minor', v_total, 'visits', v_count);
end;
$$;

-- ── The report ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- By stylist: home visits done, travel fees (without tax) and cash collected in the period, and cash not handed in as of
-- now. A stylist sees their own line. The totals of travel fees are the books'.
create function public.report_home_visits(p_branch uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewReports');
  v_own boolean := public.role_level(m.role, 'viewReports') = 'own';
  v_out jsonb;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  with visits as (
    select a.employee_id, count(*) as n,
           sum(coalesce((select sum(l.net_minor - l.vat_minor) from sale_lines l
                         where l.sale_id = s.id and l.kind = 'travel_fee'), 0)) as fees
    from home_visits h join appointments a on a.id = h.appointment_id join sales s on s.id = a.sale_id
    where h.branch_id = p_branch and s.business_date between p_from and p_to
    group by a.employee_id
  ), cash as (
    select k.employee_id, coalesce(sum(k.amount_minor) filter (where k.business_date between p_from and p_to), 0) as collected,
           coalesce(sum(k.amount_minor) filter (where k.handed_in_on is null), 0) as held
    from stylist_cash k where k.branch_id = p_branch group by k.employee_id
  ), people as (
    select e.id, e.full_name, e.member_id, coalesce(v.n, 0) as n, coalesce(v.fees, 0) as fees,
           coalesce(c.collected, 0) as collected, coalesce(c.held, 0) as held
    from (select employee_id from visits union select employee_id from cash) x
    left join employees e on e.id = x.employee_id
    left join visits v on v.employee_id is not distinct from x.employee_id
    left join cash c on c.employee_id = x.employee_id
  )
  select jsonb_build_object('from', p_from, 'to', p_to,
    'staff', coalesce(jsonb_agg(jsonb_build_object('employee_id', id, 'full_name', full_name, 'visits', n, 'travel_fees_minor', fees,
                                                   'cash_minor', collected, 'not_handed_in_minor', held)
                                order by n desc, full_name) filter (where n > 0 or collected > 0 or held > 0), '[]'))
    into v_out from people where not v_own or member_id = m.id;
  if not v_own then
    v_out := v_out || (select jsonb_build_object('charged_minor', coalesce(sum(l.credit_minor), 0),
                                                 'refunded_minor', coalesce(sum(l.debit_minor), 0))
                       from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id
                       where e.branch_id = p_branch and e.business_date between p_from and p_to and a.system_key = 'travel_fees');
  end if;
  return v_out;
end;
$$;

-- ── What Help checks ────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.help_setup_checks_for(uuid, text)',
  $o$    if not public.plan_active(biz) then out := out || 'plan_inactive'::text; end if;
$o$, $n$    if not public.plan_active(biz) then out := out || 'plan_inactive'::text; end if;
    -- Home Service is on, but something it needs is missing.
    if public.home_on(p_branch) then
      if b.lat is null then
        out := out || 'home_no_pin'::text;
      elsif not exists (select 1 from service_areas where branch_id = p_branch and active) then
        out := out || 'home_no_area'::text;
      end if;
      if not exists (select 1 from services where business_id = biz and status = 'active' and place in ('home', 'both')) then
        out := out || 'home_no_service'::text;
      end if;
    end if;
$n$);

revoke execute on function public.cash_with_stylists(uuid, date) from public, anon, authenticated;
revoke execute on function public.hand_in_cash(uuid, uuid[]), public.report_home_visits(uuid, date, date) from public, anon;
grant execute on function public.hand_in_cash(uuid, uuid[]), public.report_home_visits(uuid, date, date) to authenticated;
