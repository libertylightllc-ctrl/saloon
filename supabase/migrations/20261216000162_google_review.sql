-- Release 2, Part B (the owner's brief, 16 Dec 2026): asking for a Google review on receipts.
-- * Each branch keeps its own Google review link (each branch has its own Google listing) and an on/off switch, set by
--   the owner in Settings → Branch. Only Google's own links are kept: g.page, maps.app.goo.gl,
--   search.google.com/local/writereview and google.com/maps. Saving the first link switches the line on; the switch
--   can turn it off again; without a link it stays off.
-- * A receipt carries one neutral line and a QR code to the link. Every customer is asked the same way, at most once
--   every 90 days: a sale carries it when its customer's last receipt that carried it was 90 days ago or more, and a
--   sale with no customer always carries it. The app cannot see a receipt reach the customer (WhatsApp only opens
--   with the text, and printing is not reported), so a sale is decided the first time its receipt is printed, shared
--   or sent, and the decision and the link are kept on the sale: a reprint, a resend and the receipt link page then
--   show the same receipt. Sales from before the switch was turned on, sales without a frozen receipt copy (before
--   tax by country) and sales refunded in full are never asked.
-- * Google's rules are kept by the app: the wording is fixed (no gifts, discounts, stars or "rate us"), and every
--   customer is treated the same way.
-- Nothing recorded changes: new columns start empty, and no existing row is written.

-- A Google review link tidied ("https://" added, http made https), or null when it is not one of Google's.
create function public.google_review_link(p_url text) returns text
language plpgsql immutable set search_path = public as $$
declare
  v text := btrim(coalesce(p_url, ''));
begin
  if v = '' then
    return null;
  end if;
  v := regexp_replace(v, '^https?://', '', 'i');
  v := 'https://' || v;
  if length(v) > 300
     or v !~* '^https://(g\.page/|maps\.app\.goo\.gl/|search\.google\.com/local/writereview\?|(www\.)?google\.com/maps[/?])[^[:space:]"''<>\\]+$' then
    return null;
  end if;
  return v;
end;
$$;

alter table public.branches
  -- Only a Google link, as google_review_link keeps it (it answers null for any other, so "is not distinct from").
  add column google_review_url text
    check (google_review_url is null or public.google_review_link(google_review_url) is not distinct from google_review_url),
  add column google_review_on boolean not null default false,
  -- When the line was last switched on: sales made before it are never asked.
  add column google_review_since timestamptz,
  add constraint branches_google_review_needs_link check (not google_review_on or google_review_url is not null);

alter table public.sales
  -- The Google review link this sale's receipt carries, kept as it was then; null: none.
  add column review_link text,
  -- When the sale's first receipt decided it; null: not decided yet.
  add column review_checked_at timestamptz;
create index sales_review_by_customer on public.sales (customer_id, review_checked_at) where review_link is not null;

-- The owner sets the branch's link and switch. Blank takes the link off (and the line with it).
create function public.set_branch_google_review(p_branch uuid, p_url text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  b branches;
  v text := public.google_review_link(p_url);
  v_on boolean := coalesce(p_on, false);
begin
  if btrim(coalesce(p_url, '')) <> '' and v is null then
    raise exception 'invalid_review_link' using errcode = '22023';
  end if;
  if v_on and v is null then
    raise exception 'review_link_needed' using errcode = '22023';
  end if;
  select * into b from branches where id = p_branch for update;
  update branches set
    google_review_url = v,
    google_review_on = v_on,
    google_review_since = case when v_on and not b.google_review_on then now() else b.google_review_since end
  where id = p_branch;
  if v is distinct from b.google_review_url then
    if v is null then
      perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
        'Took the Google review link off');
    else
      perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
        'Google review link saved: ' || v);
    end if;
  end if;
  if v_on and not b.google_review_on then
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
      'Turned on the Google review line on receipts');
  elsif b.google_review_on and not v_on then
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
      'Turned off the Google review line on receipts');
  end if;
  return jsonb_build_object('url', v, 'on', v_on);
end;
$$;
revoke execute on function public.set_branch_google_review(uuid, text, boolean) from public, anon;

-- The Google review link a sale's receipt carries, or null. Decided the first time anyone who may see the sale prints,
-- shares or sends its receipt, then kept, so every later copy is the same.
create function public.receipt_review_link(p_sale uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  s sales;
  b branches;
  v_ask boolean;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  select * into s from sales where id = p_sale for update;
  -- The same people who may read the sale (policy "members read sales"); an unknown answer (a sale with no stylist)
  -- counts as no, as it does there.
  if s.id is null
     or not coalesce(s.branch_id in (select public.my_branch_ids())
                     and (s.business_id in (select public.my_business_ids_at('viewSales', 'yes'))
                          or s.employee_id in (select public.my_employee_ids())), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if s.review_checked_at is not null then
    return s.review_link;
  end if;
  select * into b from branches where id = s.branch_id;
  -- Not asked (and nothing kept): the line is off, the sale is from before it was turned on, the sale has no frozen
  -- receipt copy, or it was refunded in full.
  if not b.google_review_on or b.google_review_url is null or s.created_at < coalesce(b.google_review_since, 'infinity'::timestamptz)
     or s.tax_snapshot is null or (s.total_minor > 0 and s.refunded_minor >= s.total_minor) then
    return null;
  end if;
  if s.customer_id is null then
    v_ask := true;
  else
    -- One decision at a time per customer, so two receipts printed together don't both ask.
    perform 1 from customers where id = s.customer_id for update;
    v_ask := not exists (
      select 1 from sales x
      where x.customer_id = s.customer_id and x.id <> s.id
        and x.review_link is not null and x.review_checked_at > now() - interval '90 days');
  end if;
  update sales set review_checked_at = now(), review_link = case when v_ask then b.google_review_url end
  where id = s.id;
  return case when v_ask then b.google_review_url end;
end;
$$;
revoke execute on function public.receipt_review_link(uuid) from public, anon;

-- The receipt link page (/r/…) shows the same review line and QR as the printed receipt: the sale's frozen link.
-- public_receipt is as in migration 145 otherwise.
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
      'review_link', s.review_link,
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

-- Home's Finish Setting Up gains a step: "add your Google review link". dashboard_today is as in migration 157
-- otherwise (the live copy is compared with it before this is applied).
create or replace function public.dashboard_today(p_branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager', 'cashier', 'staff', 'accountant']::member_role[]);
  b branches;
  v_today date := public.branch_today(p_branch);
  v_front boolean := m.role in ('owner', 'manager', 'cashier', 'accountant');
  v_me uuid;
  out jsonb := '{}';
begin
  select * into b from branches where id = p_branch;
  out := jsonb_build_object('business_date', v_today, 'role', m.role);

  if v_front then
    out := out || jsonb_build_object(
      -- Money out today: expenses (not reversed) and supplier payments (tables from migration …011).
      'money_out', jsonb_build_object(
          'expenses_minor', coalesce((select sum(amount_minor) from expenses
                                      where branch_id = p_branch and business_date = v_today and status = 'posted'), 0),
          'supplier_payments_minor', coalesce((select sum(amount_minor) from supplier_payments
                                               where branch_id = p_branch and business_date = v_today), 0)),
      -- Cash closing (tables from migration …012): today's status, closes waiting for the owner, and
      -- earlier days in the last week that had cash but were never submitted.
      'closing', jsonb_build_object(
          'today_status', coalesce((select status from cash_closings
                                    where branch_id = p_branch and business_date = v_today), 'open'),
          'pending_approval', (select count(*) from cash_closings
                               where branch_id = p_branch and status = 'pending_approval'),
          'pending', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'business_date', c.business_date,
                                 'variance_minor', c.variance_minor) order by c.business_date)
                               from cash_closings c where c.branch_id = p_branch and c.status = 'pending_approval'), '[]'),
          'unclosed_days', coalesce((select jsonb_agg(d.day order by d.day) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date between v_today - 7 and v_today - 1
                                 -- a day before the latest close can no longer be closed on its own
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                v_today - 8)) d), '[]'),
          -- The day of the last approved count: approving resets the expected cash to the counted cash. Null: none.
          'last_count', (select max(c.business_date) from cash_closings c
                         where c.branch_id = p_branch and c.status = 'approved'),
          -- Whether the expected cash carries a day before today that no approved count has reset.
          'earlier_cash', exists (select 1 from journal_entries e
                                  join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                                  where e.branch_id = p_branch and e.business_date < v_today
                                    and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                    where c.branch_id = p_branch and c.status = 'approved'),
                                                                   '-infinity'::date)),
          -- Days older than the last week that had cash and were never closed (A-to-Z answers, 14 Dec 2026): how
          -- many, and the oldest, so an open day cannot stay hidden. The last week's (1 to 7 days back) are in
          -- unclosed_days, by the same rule.
          'unclosed_older', (select jsonb_build_object('count', count(*), 'oldest', min(d.day)) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date < v_today - 7
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                '-infinity'::date)) d)),
      -- Stock, counted as Inventory counts it (owner's fix list, 16 Nov): low is above zero and at or below the
      -- reorder level; out of stock is zero or below; below zero needs a stock count. Tools that need a service
      -- within a week.
      'stock', (select jsonb_build_object(
          'low', count(*) filter (where x.state = 'low'),
          'low_items', coalesce(jsonb_agg(x.name order by x.qty) filter (where x.state = 'low'), '[]'),
          'out', count(*) filter (where x.state = 'out'),
          'out_items', coalesce(jsonb_agg(x.name order by x.qty) filter (where x.state = 'out'), '[]'),
          'count_needed', count(*) filter (where x.state = 'out' and x.qty < 0),
          'tools_due', count(*) filter (where x.kind = 'tool' and (x.condition = 'needs_service'
                                          or x.next_service_date <= v_today + 7)))
        from (select i.name, i.kind, i.condition, i.next_service_date, coalesce(sl.qty, 0) as qty,
                     public.stock_state(i.kind, i.active, coalesce(sl.qty, 0), i.reorder_level) as state
              from inventory_items i
              left join stock_levels sl on sl.item_id = i.id and sl.branch_id = p_branch
              where i.business_id = b.business_id and i.active) x),
      -- Blind count: hidden from the front desk until today's count is in (null = hidden).
      'expected_cash', case when public.cash_visible(p_branch, v_today, m.role)
                            then public.drawer_cash_on(p_branch, v_today) end,
      'expected_cash_yesterday', case when public.cash_visible(p_branch, v_today - 1, m.role)
                                      then public.drawer_cash_on(p_branch, v_today - 1) end,
      'sales', (select jsonb_build_object(
          'count', count(*),
          -- Sales never include the tip (owner's app check A7); the day's tips are given apart.
          'total_minor', coalesce(sum(total_minor - tip_minor), 0),
          'tips_minor', coalesce(sum(tip_minor), 0),
          'refunded_minor', coalesce((select sum(amount_minor) from refunds r
                                      where r.branch_id = p_branch and r.business_date = v_today), 0),
          'services', coalesce((select sum(sl.qty) from sale_lines sl join sales s2 on s2.id = sl.sale_id
                                where s2.branch_id = p_branch and s2.business_date = v_today and sl.kind = 'service'), 0))
        from sales where branch_id = p_branch and business_date = v_today),
      'payment_mix', (select jsonb_build_object(
          'cash', coalesce(sum(sp.amount_minor) filter (where sp.method = 'cash'), 0),
          'card', coalesce(sum(sp.amount_minor) filter (where sp.method = 'card'), 0),
          'wallet', coalesce(sum(sp.amount_minor) filter (where sp.method = 'wallet'), 0),
          'deposits', coalesce((select sum(deposit_applied_minor) from sales
                                where branch_id = p_branch and business_date = v_today), 0))
        from sale_payments sp join sales s on s.id = sp.sale_id
        where s.branch_id = p_branch and s.business_date = v_today),
      -- The week's revenue: not for the front desk, whose Home is today only (owner's fix list, 16 Nov).
      'revenue_7d', case when m.role <> 'cashier' then (select jsonb_agg(jsonb_build_object('date', d::date, 'total_minor', coalesce(
            (select sum(total_minor - tip_minor) from sales where branch_id = p_branch and business_date = d::date), 0))
            order by d)
        from generate_series(v_today - 6, v_today, interval '1 day') d) end,
      'top_services', coalesce((select jsonb_agg(t order by t.revenue_minor desc) from (
          select sl.name_snapshot as name, sum(sl.qty) as count, sum(sl.net_minor) as revenue_minor
          from sale_lines sl join sales s on s.id = sl.sale_id
          where s.branch_id = p_branch and s.business_date > v_today - 7 and sl.kind = 'service'
          group by sl.name_snapshot order by sum(sl.net_minor) desc limit 5) t), '[]'),
      'staff_today', coalesce((select jsonb_agg(jsonb_build_object(
            'employee_id', e.id, 'name', e.full_name, 'colour', e.colour,
            'services', coalesce(x.services, 0), 'sales_minor', coalesce(x.sales_minor, 0),
            'commission_minor', case when m.role in ('cashier', 'manager') then null else coalesce(x.commission_minor, 0) end,
            'busy', exists (select 1 from appointments ap where ap.employee_id = e.id and ap.status = 'in_progress'
                            and ap.business_date = v_today and ap.branch_id = p_branch),
            -- Today from the roster and the clock (owner's app check A5): on shift, on a break, done, day off, not in
            -- yet, late and not in, absent; "available" only for someone with no roster at all who has not clocked in.
            'status', case when ad.status = 'not_in' and not exists (select 1 from rosters r where r.employee_id = e.id)
                           then 'available' else coalesce(ad.status, 'available') end,
            'late_minutes', case when ad.late then ad.late_minutes end,
            'shift_start', ad.shift_start, 'shift_end', ad.shift_end)
            order by coalesce(x.sales_minor, 0) desc, e.full_name)
          from employees e
          left join (select * from public.attendance_day(p_branch)) ad on ad.employee_id = e.id
          left join lateral (
            select sum(sl.qty) filter (where sl.kind = 'service') as services, sum(sl.net_minor) as sales_minor,
                   sum(sl.commission_minor) as commission_minor
            from sale_lines sl join sales s on s.id = sl.sale_id
            where sl.employee_id = e.id and s.business_date = v_today and s.branch_id = p_branch) x on true
          where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)), '[]'),
      -- Supplier bills due within a week or overdue (owner and accountant; cashiers see no balances).
      'bills', case when m.role in ('owner', 'accountant') then (select jsonb_build_object(
          'overdue_count', count(*) filter (where due_date < v_today),
          'overdue_minor', coalesce(sum(total_minor - paid_minor) filter (where due_date < v_today), 0),
          'due_soon_count', count(*) filter (where due_date between v_today and v_today + 7),
          'due_soon_minor', coalesce(sum(total_minor - paid_minor) filter (where due_date between v_today and v_today + 7), 0))
        from purchase_bills where business_id = b.business_id and status in ('unpaid', 'partial')) end,
      -- Payroll (…016): a month waiting for approval, and paid WPS payslips still without the transfer proof.
      'payroll', case when m.role in ('owner', 'accountant') then jsonb_build_object(
          'pending_period', (select period from payroll_runs where business_id = b.business_id and status = 'generated'
                             order by period desc limit 1),
          'wps_missing', (select count(*) from payroll_lines l join payroll_runs r on r.id = l.run_id
                          where r.business_id = b.business_id and l.wps_status = 'required' and l.paid_at is not null)) end,
      -- Compliance (…017): readiness and records needing attention (owner and manager, who look after the records,
      -- as the control summary gives them); today's hygiene log (owner, manager, cashier).
      'compliance', case when m.role in ('owner', 'manager') then (select jsonb_build_object(
          'readiness', public.compliance_readiness(b.business_id),
          'attention', count(*) filter (where status <> 'valid'),
          -- One count per real status (owner's app check A4): "expired" only once the date has passed, and the days
          -- to the nearest expiry inside its reminder window.
          'expired', count(*) filter (where status = 'expired'),
          'missing', count(*) filter (where status = 'missing'),
          'missing_date', count(*) filter (where status = 'missing_date'),
          'evidence_missing', count(*) filter (where status = 'evidence_missing'),
          'due_soon', count(*) filter (where status = 'due_soon'),
          'soonest_days', min(days_left) filter (where status in ('due_soon', 'evidence_missing')
                                                   and days_left between 0 and reminder_days))
        from public.compliance_status(b.business_id)) end,
      -- Shifts on earlier days with no clock-out (owner's app check D1), for those who fix them (owner, manager).
      'missed_clock_outs', case when public.role_level(m.role, 'fixAttendance') is not null then
          (select count(*) from attendance a where a.branch_id = p_branch and a.business_date < v_today
             and (a.clock_out is null or a.no_clock_out)) end,
      'hygiene_signed', case when m.role in ('owner', 'manager', 'cashier')
          then exists (select 1 from hygiene_logs where branch_id = p_branch and business_date = v_today) end,
      -- History is for the owner (and the read-only accountant), not the front desk.
      'activity', case when m.role in ('owner', 'accountant') then coalesce((select jsonb_agg(jsonb_build_object(
            'summary', al.summary, 'at', al.created_at, 'actor', mem.display_name) order by al.created_at desc)
          from (select * from audit_log
                where business_id = b.business_id and (branch_id = p_branch or branch_id is null)
                order by created_at desc limit 6) al
          left join members mem on mem.id = al.actor_member_id), '[]') end
    );
  end if;

  if m.role in ('owner', 'manager', 'cashier', 'staff') then
    out := out || jsonb_build_object('appointments', (select jsonb_build_object(
        'completed', count(*) filter (where status = 'completed'),
        'waiting', count(*) filter (where status = 'waiting'),
        'in_progress', count(*) filter (where status = 'in_progress'),
        'booked', count(*) filter (where status = 'booked'),
        'no_show', count(*) filter (where status = 'no_show'))
      from appointments where branch_id = p_branch and business_date = v_today));
  end if;

  if m.role = 'owner' then
    out := out || jsonb_build_object('setup', jsonb_build_object(
      'services', exists (select 1 from services where business_id = b.business_id and status = 'active'),
      'staff', exists (select 1 from members where business_id = b.business_id and role <> 'owner'),
      'tax', coalesce((b.settings ->> 'tax_confirmed')::boolean, false),
      'opening_cash', coalesce((b.settings ->> 'opening_cash_set')::boolean, false),
      -- M2 steps (01-PRODUCT §3.1): opening stock counted, suppliers added.
      'opening_stock', coalesce((b.settings ->> 'opening_stock_set')::boolean, false),
      'suppliers', exists (select 1 from suppliers where business_id = b.business_id),
      -- Release 2 Part B: the branch's Google review link added.
      'google_review', b.google_review_url is not null));
  end if;

  if m.role = 'staff' then
    select id into v_me from employees where member_id = m.id;
    out := out || jsonb_build_object('me', jsonb_build_object(
      'services_today', coalesce((select sum(sl.qty) from sale_lines sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me and s.business_id = m.business_id and s.business_date = v_today and sl.kind = 'service'), 0),
      'sales_today_minor', coalesce((select sum(sl.net_minor) from sale_lines sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me and s.business_id = m.business_id and s.business_date = v_today), 0),
      -- The same figure payroll uses (after refunds, never on the tip).
      'commission_month_minor', public.commission_for(v_me, to_char(v_today, 'YYYY-MM')),
      -- Their tips today (brief B8), less any tip refunded today, as the staff report counts them.
      'tips_today_minor', coalesce((select sum(s.tip_minor) from sales s
         where s.tip_employee_id = v_me and s.branch_id = p_branch and s.business_date = v_today), 0)
        - coalesce((select sum(r.tip_minor) from refunds r join sales s on s.id = r.sale_id
         where s.tip_employee_id = v_me and r.branch_id = p_branch and r.business_date = v_today), 0)));
  end if;

  return out;
end;
$$;
