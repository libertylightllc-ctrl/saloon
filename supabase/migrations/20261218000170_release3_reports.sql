-- Release 3 (docs/RELEASE-3-PLAN.md): reports and the rest of the app.
-- * Sales counted once (the owner, 17 Dec 2026): money counts in Sales on the day it is paid. Spending a gift card or
--   using a package session or membership visit later is not new sales: Sales = total − tip − paid by gift card, on
--   Home, the Monthly report and the daily digest; a visit paid only with sessions is not counted as a sale.
-- * Services done (Staff report, Home, Monthly): price-list services, typed lines with a stylist chosen, and sessions
--   and membership visits used. Typed lines with no stylist are not.
-- * VAT report: a package's value is taxed when it is sold, though it goes to Prepaid by customers.
-- * Merging customers moves gift cards, packages, memberships, stamps and points.
-- * Deleting a salon (console) also deletes its packages, memberships and loyalty rows.
-- * The receipt link knows each line's package or reward; the private booking link shows the customer's balances.

-- A line that counts as a service done: a price-list service, a session or membership visit, or a typed line with a
-- stylist chosen (the owner, 17 Dec 2026: "Walk-in service AED 30" with a stylist counts; with none, it doesn't). A typed
-- line the front desk rang up for itself has no stylist. A session or visit returned as used by mistake was not done.
create function public.is_service_done(p_kind public.sale_line_kind, p_employee uuid, p_returned date default null)
returns boolean
language sql stable set search_path = public as $$
  select p_returned is null
     and (p_kind in ('service', 'package_use', 'membership_use')
          or (p_kind = 'custom' and exists (select 1 from public.employees e
                                            where e.id = p_employee and public.takes_clients(e.role_title))))
$$;
-- A visit paid only with sessions or membership visits: a visit, not a sale.
create function public.sale_only_used(p_sale uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from sale_lines where sale_id = p_sale)
     and not exists (select 1 from sale_lines where sale_id = p_sale and kind not in ('package_use', 'membership_use'))
$$;

-- What a customer has left, for their own private link: names and counts only.
create function public.public_balances(p_customer uuid, p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c customers;
  s loyalty_settings;
  v_today date := public.branch_today(p_branch);
  lb record;
  v_out jsonb;
begin
  select * into c from customers where id = p_customer and merged_into is null and deleted_at is null;
  if c.id is null then
    return null;
  end if;
  select * into s from loyalty_settings where business_id = c.business_id;
  select * into lb from public.loyalty_balance(c.id, v_today);
  v_out := jsonb_strip_nulls(jsonb_build_object(
    'packages', (select jsonb_agg(jsonb_build_object('name', k.name, 'valid_until', k.valid_until,
                   'items', (select jsonb_agg(jsonb_build_object('name', i.name,
                                                                 'left', i.sessions - i.used - i.refunded - i.expired)
                                              order by i.name)
                             from customer_package_items i where i.customer_package_id = k.id))
                 order by k.valid_until nulls last)
                 from customer_packages k
                 where k.status = 'active' and (k.valid_until is null or k.valid_until >= v_today)
                   and (k.customer_id = c.id or (k.shareable and exists (
                         select 1 from customer_package_users u where u.customer_package_id = k.id and u.customer_id = c.id)))),
    'memberships', (select jsonb_agg(jsonb_build_object('name', cm.name, 'benefit', cm.benefit, 'state', st.state,
                      'due_on', cm.paid_until, 'visits_left', st.visits_left) order by cm.created_at)
                    from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
                    where cm.customer_id = c.id and st.state <> 'cancelled'),
    'stamps', case when s.stamps_on then jsonb_build_object('have', lb.stamps, 'needed', s.stamps_needed) end,
    'points', case when s.points_on then jsonb_build_object('have', lb.points) end));
  return case when v_out = '{}'::jsonb then null else v_out end;
end;
$$;
revoke execute on function public.public_balances(uuid, uuid) from public, anon, authenticated;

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
          'count', count(*) filter (where not public.sale_only_used(sales.id)),
          -- Sales never include the tip (owner's app check A7); the day's tips are given apart.
          'total_minor', coalesce(sum(total_minor - tip_minor - gift_card_minor), 0),
          'tips_minor', coalesce(sum(tip_minor), 0),
          'refunded_minor', coalesce((select sum(amount_minor) from refunds r
                                      where r.branch_id = p_branch and r.business_date = v_today), 0),
          'services', coalesce((select sum(sl.qty) from sale_lines sl join sales s2 on s2.id = sl.sale_id
                                where s2.branch_id = p_branch and s2.business_date = v_today and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0))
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
            (select sum(total_minor - tip_minor - gift_card_minor) from sales where branch_id = p_branch and business_date = d::date), 0))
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
            select sum(sl.qty) filter (where public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)) as services, sum(sl.net_minor) as sales_minor,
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
         where sl.employee_id = v_me and s.business_id = m.business_id and s.business_date = v_today
           and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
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

create or replace function public.report_monthly(p_branch uuid, p_month text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_report(p_branch);
  b record := public.month_bounds(p_month);
  prev record := public.month_bounds(to_char((p_month || '-01')::date - interval '1 month', 'YYYY-MM'));
  v_result jsonb;
begin
  with totals as (
    select a.type, sum(l.debit_minor - l.credit_minor)::bigint as bal, e.business_date
    from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id
    where e.business_id = m.business_id and (e.branch_id = p_branch or e.branch_id is null)
      and e.business_date between prev.d_from and b.d_to and a.type in ('income', 'expense')
    group by a.type, e.business_date
  )
  select jsonb_build_object(
    'month', p_month,
    'days', (select jsonb_agg(jsonb_build_object(
        'date', d::date,
        -- Sales never include the tip (owner's app check A7): the tip is the stylist's, shown apart.
        'sales_minor', coalesce((select sum(total_minor - tip_minor - gift_card_minor) from sales where branch_id = p_branch and business_date = d::date), 0),
        'tips_minor', coalesce((select sum(tip_minor) from sales where branch_id = p_branch and business_date = d::date), 0),
        'sales', (select count(*) from sales where branch_id = p_branch and business_date = d::date
                   and not public.sale_only_used(sales.id)),
        'services', coalesce((select sum(sl.qty) from sale_lines sl join sales s on s.id = sl.sale_id
                              where s.branch_id = p_branch and s.business_date = d::date and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
        'refunds_minor', coalesce((select sum(amount_minor) from refunds where branch_id = p_branch and business_date = d::date), 0),
        'expenses_minor', coalesce((select sum(amount_minor) from expenses where branch_id = p_branch
                                    and business_date = d::date and status = 'posted'), 0)) order by d)
      from generate_series(b.d_from, b.d_to, interval '1 day') d),
    'revenue_minor', coalesce((select -sum(bal) from totals where type = 'income' and business_date >= b.d_from), 0),
    'costs_minor', coalesce((select sum(bal) from totals where type = 'expense' and business_date >= b.d_from), 0),
    'prev_revenue_minor', coalesce((select -sum(bal) from totals where type = 'income' and business_date <= prev.d_to), 0),
    'prev_costs_minor', coalesce((select sum(bal) from totals where type = 'expense' and business_date <= prev.d_to), 0)
  ) into v_result;
  -- A manager sees sales, not the books: no revenue, costs or result.
  if m.role = 'manager' then
    v_result := v_result || '{"revenue_minor": null, "costs_minor": null, "prev_revenue_minor": null, "prev_costs_minor": null}';
  end if;
  return v_result;
end;
$$;

create or replace function public.report_staff(p_branch uuid, p_month text)
returns table (employee_id uuid, full_name text, services numeric, sales_minor bigint, revenue_minor bigint,
               commission_minor bigint, tips_minor bigint, days_worked int, late_days int)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewReports');
  v_own boolean := public.role_level(m.role, 'viewReports') = 'own';
  b record := public.month_bounds(p_month);
begin
  return query
    select e.id, e.full_name,
      coalesce((select sum(sl.qty) from sale_lines sl join sales s on s.id = sl.sale_id
                where sl.employee_id = e.id and s.business_date between b.d_from and b.d_to
                  and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
      coalesce((select sum(sl.net_minor) from sale_lines sl join sales s on s.id = sl.sale_id
                where sl.employee_id = e.id and s.business_date between b.d_from and b.d_to), 0)::bigint,
      -- Revenue after the refunds made this month (their share without the tip), as the books have it.
      (coalesce((select sum(sl.net_minor - sl.vat_minor
                            + case when sl.kind = 'package_use' and sl.returned_on is null
                                   then coalesce(sl.value_minor, 0) else 0 end)
                 from sale_lines sl join sales s on s.id = sl.sale_id
                 where sl.employee_id = e.id and s.business_date between b.d_from and b.d_to), 0)
       - coalesce((select sum(round(x.rev::numeric * (r.amount_minor - r.tip_minor) / nullif(s.total_minor - s.tip_minor, 0)))
                   from refunds r join sales s on s.id = r.sale_id,
                     lateral (select sum(sl.net_minor - sl.vat_minor) as rev from sale_lines sl
                              where sl.sale_id = s.id and sl.employee_id = e.id) x
                   where r.branch_id = p_branch and x.rev is not null
                     and r.customer_package_id is null and r.membership_period_id is null
                     and r.business_date between b.d_from and b.d_to), 0))::bigint,
      public.commission_for(e.id, p_month),
      -- Tips they keep: this month's tips less any tip refunded this month.
      (coalesce((select sum(s.tip_minor) from sales s where s.tip_employee_id = e.id
                 and s.business_date between b.d_from and b.d_to), 0)
       - coalesce((select sum(r.tip_minor) from refunds r join sales s on s.id = r.sale_id
                   where s.tip_employee_id = e.id and r.business_date between b.d_from and b.d_to), 0))::bigint,
      (select count(*)::int from attendance a where a.employee_id = e.id and a.business_date between b.d_from and b.d_to),
      (select count(*)::int from attendance a where a.employee_id = e.id and a.late and a.business_date between b.d_from and b.d_to)
    from employees e
    where e.branch_id = p_branch and public.takes_clients(e.role_title)
      -- A stylist sees their own line only.
      and (not v_own or e.member_id = m.id)
      and (e.active or exists (select 1 from sale_lines sl join sales s on s.id = sl.sale_id
                               where sl.employee_id = e.id and s.business_date between b.d_from and b.d_to))
    order by 4 desc, e.full_name, e.id;
end;
$$;

create or replace function public.send_daily_digests(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  b record;
  v_local timestamp;
  v_yesterday date;
  v_sales bigint;
  v_count int;
  v_pending int;
  v_low int;
  v_out int;
  n int := 0;
begin
  for b in select br.*, bu.timezone, bu.currency from branches br join businesses bu on bu.id = br.business_id loop
    v_local := p_now at time zone b.timezone;
    continue when extract(hour from v_local) <> 8;
    v_yesterday := v_local::date - 1;
    select coalesce(sum(total_minor - tip_minor - gift_card_minor), 0), count(*) filter (where not public.sale_only_used(sales.id))
      into v_sales, v_count from sales
    where branch_id = b.id and business_date = v_yesterday;
    select count(*) into v_pending from cash_closings where branch_id = b.id and status = 'pending_approval';
    -- Low and out of stock, as Inventory counts them (owner's fix list, 16 Nov).
    select count(*) filter (where x.state = 'low'), count(*) filter (where x.state = 'out')
    into v_low, v_out
    from (select public.stock_state(i.kind, i.active, coalesce(s.qty, 0), i.reorder_level) as state
          from inventory_items i left join stock_levels s on s.item_id = i.id and s.branch_id = b.id
          where i.business_id = b.business_id) x;
    n := n + public.notify(b.business_id, b.id, array['owner']::member_role[], 'daily_digest',
      'Good morning — ' || b.name,
      'Yesterday: ' || public.fmt_money(v_sales, b.currency) || ' · Sales: ' || v_count
      || case when v_pending > 0 then ' · Closes to approve: ' || v_pending else '' end
      || case when v_out > 0 then ' · Out of stock: ' || v_out else '' end
      || case when v_low > 0 then ' · Low stock: ' || v_low else '' end,
      null, null,
      jsonb_build_object('branch', b.name, 'sales_minor', v_sales, 'sales', v_count, 'pending_closes', v_pending, 'low_stock', v_low,
                         'out_of_stock', v_out,
                         'date', v_yesterday),
      'digest:' || b.id || ':' || v_local::date);
  end loop;
  return n;
end;
$$;

create or replace function public.report_vat(p_branch uuid, p_month text)
returns table (kind text, entries int, taxable_minor bigint, vat_minor bigint, tax2_minor bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'accountant']::member_role[]);
  b record := public.month_bounds(p_month);
begin
  return query
    with e as (
      select je.source_type,
             sum(case when a.system_key in ('vat_payable', 'tax2_payable') then l.credit_minor - l.debit_minor else 0 end)
               as vat_out,
             sum(case when a.system_key = 'tax2_payable' then l.credit_minor - l.debit_minor else 0 end) as tax2_out,
             sum(case when a.system_key = 'vat_receivable' then l.debit_minor - l.credit_minor else 0 end) as vat_in,
             sum(case when a.type = 'income' or a.system_key = 'prepaid_customers' then l.credit_minor - l.debit_minor else 0 end)
               as base_out,
             sum(case when a.type = 'expense' or a.system_key = 'inventory' then l.debit_minor - l.credit_minor else 0 end)
               as base_in,
             bool_or(a.system_key in ('vat_payable', 'tax2_payable', 'vat_receivable')) as has_vat
      from journal_entries je
      join journal_lines l on l.entry_id = je.id
      join accounts a on a.id = l.account_id
      where je.business_id = m.business_id and je.branch_id = p_branch
        and je.business_date between b.d_from and b.d_to
      group by je.id, je.source_type
    ),
    k(kind, sort, sources, output) as (values
      ('sales', 1, array['sale'], true), ('refunds', 2, array['refund'], true),
      ('purchases', 3, array['purchase_bill', 'purchase_bill_reversal'], false),
      ('expenses', 4, array['expense', 'expense_reversal'], false))
    select k.kind, count(e.source_type)::int,
           coalesce(sum(case when k.output then e.base_out else e.base_in end), 0)::bigint,
           coalesce(sum(case when k.output then e.vat_out else e.vat_in end), 0)::bigint,
           coalesce(sum(case when k.output then e.tax2_out else 0 end), 0)::bigint
    from k left join e on e.source_type = any (k.sources) and e.has_vat
    group by k.kind, k.sort
    order by k.sort;
end;
$$;

create or replace function public.merge_customers(p_branch uuid, p_keep uuid, p_drop uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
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
    notes = case when d.notes is null or d.notes = k.notes then k.notes
                 else concat_ws(E'\n', k.notes, d.notes) end,
    preferences = case when d.preferences is null or d.preferences = k.preferences then k.preferences
                       else concat_ws(E'\n', k.preferences, d.preferences) end,
    risk_flags = array(select distinct x from unnest(k.risk_flags || d.risk_flags) x order by x),
    visit_count = k.visit_count + d.visit_count,
    no_show_count = k.no_show_count + d.no_show_count,
    last_visit_at = greatest(k.last_visit_at, d.last_visit_at),
    preferred_employee_id = coalesce(k.preferred_employee_id, d.preferred_employee_id),
    marketing_opt_in = k.marketing_opt_in or d.marketing_opt_in,
    created_at = least(k.created_at, d.created_at)
  where id = k.id;
  update customers set merged_into = k.id where id = d.id;
  perform public.write_audit(m.business_id, p_branch, m.id, 'merge', 'customer', k.id,
    'Merged customer ' || d.name || coalesce(' (' || d.phone || ')', '') || ' into ' || k.name,
    to_jsonb(d), jsonb_build_object('kept', k.id, 'sales_moved', v_sales, 'visits_moved', v_visits));
  return jsonb_build_object('customer_id', k.id, 'sales_moved', v_sales, 'visits_moved', v_visits);
end;
$$;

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
          'benefit', l.benefit, 'customer_package_item_id', l.customer_package_item_id,
          'customer_package_id', l.customer_package_id, 'customer_membership_id', l.customer_membership_id,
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

create or replace function public.public_booking(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  b branches;
  bu businesses;
  v_cutoff int;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null then
    return null;
  end if;
  select * into b from branches where id = a.branch_id;
  select * into bu from businesses where id = a.business_id;
  v_cutoff := coalesce((b.settings ->> 'cancel_cutoff_hours')::int, 12);
  return jsonb_build_object(
    'status', a.status, 'scheduled_at', a.scheduled_at, 'duration_min', a.duration_min, 'customer_name', a.customer_name,
    'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = a.employee_id),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor))
                          from appointment_services x where x.appointment_id = a.id), '[]'),
    'can_cancel', a.status = 'booked' and now() <= a.scheduled_at - make_interval(hours => v_cutoff),
    'can_change', public.customer_may_change(a),
    -- Release 3: what the customer has left (packages, memberships, stamps and points), only on this private link.
    'balances', public.public_balances(a.customer_id, a.branch_id),
    'salon', jsonb_build_object(
      'business_name', bu.name, 'branch_name', b.name, 'mode', b.mode, 'address', b.address, 'phone', b.phone,
      'logo_path', b.logo_path, 'currency', bu.currency, 'timezone', bu.timezone, 'country_code', bu.country_code,
      'slug', case when coalesce((b.settings ->> 'online_booking')::boolean, false) then b.booking_slug end,
      'cancel_cutoff_hours', v_cutoff,
      -- For Change Time: the salon's open days and today, as on the booking page.
      'open_days', coalesce(b.opening_hours -> 'days', '[0,1,2,3,4,5,6]'::jsonb),
      'today', public.branch_today(b.id)));
end;
$$;

create or replace function public.export_files()
returns table (file text, parent text, fk text, sort text)
language sql immutable set search_path = public as $$
  select * from (values
    ('businesses', null, null, 'id'),
    ('branches', null, null, 'id'), ('members', null, null, 'id'), ('customers', null, null, 'id'),
    ('service_categories', null, null, 'id'), ('services', null, null, 'id'), ('rooms', null, null, 'id'),
    ('appointments', null, null, 'id'), ('sales', null, null, 'id'), ('refunds', null, null, 'id'),
    ('refund_requests', null, null, 'id'), ('expense_categories', null, null, 'id'), ('expenses', null, null, 'id'),
    ('suppliers', null, null, 'id'), ('purchase_bills', null, null, 'id'), ('supplier_payments', null, null, 'id'),
    ('stock_movements', null, null, 'id'), ('stock_counts', null, null, 'id'), ('rosters', null, null, 'employee_id'),
    ('attendance', null, null, 'id'), ('payroll_runs', null, null, 'id'), ('payroll_lines', null, null, 'id'),
    ('payroll_adjustments', null, null, 'id'), ('tip_payouts', null, null, 'id'), ('cash_closings', null, null, 'id'),
    ('compliance_documents', null, null, 'id'), ('hygiene_logs', null, null, 'id'), ('accounts', null, null, 'id'),
    ('journal_entries', null, null, 'id'), ('periods', null, null, 'month'), ('audit_log', null, null, 'id'),
    ('access_history', null, null, 'id'),
    -- Gift cards and full tax invoices (global tax brief, Part B).
    ('gift_cards', null, null, 'id'), ('gift_card_uses', null, null, 'id'), ('tax_invoices', null, null, 'id'),
    -- Staff leave (Release 2, Part A).
    ('leave_types', null, null, 'id'), ('leaves', null, null, 'id'), ('leave_allowances', null, null, 'employee_id'),
    ('leave_adjustments', null, null, 'employee_id'),
    -- Packages, memberships and loyalty (Release 3).
    ('packages', null, null, 'id'), ('memberships', null, null, 'id'), ('loyalty_settings', null, null, 'business_id'),
    ('loyalty_services', null, null, 'service_id'), ('loyalty_branches', null, null, 'branch_id'),
    ('customer_packages', null, null, 'id'), ('customer_memberships', null, null, 'id'),
    ('membership_periods', null, null, 'id'), ('loyalty_entries', null, null, 'id'),
    ('package_items', 'packages', 'package_id', 'service_id'), ('package_branches', 'packages', 'package_id', 'branch_id'),
    ('membership_services', 'memberships', 'membership_id', 'service_id'),
    ('membership_branches', 'memberships', 'membership_id', 'branch_id'),
    ('customer_package_items', 'customer_packages', 'customer_package_id', 'id'),
    ('customer_package_users', 'customer_packages', 'customer_package_id', 'customer_id'),
    ('sale_lines', 'sales', 'sale_id', 'id'), ('sale_payments', 'sales', 'sale_id', 'id'),
    ('appointment_services', 'appointments', 'appointment_id', 'id'),
    ('service_recipe_items', 'services', 'service_id', 'service_id'),
    ('purchase_bill_lines', 'purchase_bills', 'bill_id', 'id'), ('journal_lines', 'journal_entries', 'entry_id', 'id'),
    ('employees', null, null, null), ('inventory', null, null, null)
  ) f(file, parent, fk, sort)
$$;

create or replace function public.admin_person_export(p_business uuid, p_kind text, p_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  e employees;
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_kind = 'customer' then
    if not exists (select 1 from customers c where c.id = p_id and c.business_id = p_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'customer', (select jsonb_agg(to_jsonb(c)) from customers c where c.id = p_id),
      'customer_notes', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]'::jsonb) from customer_notes n where n.customer_id = p_id),
      'appointments', (select coalesce(jsonb_agg(to_jsonb(a) order by a.scheduled_at), '[]'::jsonb) from appointments a where a.customer_id = p_id),
      'appointment_services', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from appointment_services s
                               join appointments a on a.id = s.appointment_id where a.customer_id = p_id),
      'sales', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb) from sales s where s.customer_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l join sales s on s.id = l.sale_id where s.customer_id = p_id),
      -- Full tax invoices of their sales, and gift cards in their name (global tax brief, Part B).
      'tax_invoices', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb) from tax_invoices t
                       join sales s on s.id = t.sale_id where s.customer_id = p_id),
      'gift_cards', (select coalesce(jsonb_agg(to_jsonb(g) order by g.created_at), '[]'::jsonb) from gift_cards g where g.customer_id = p_id),
      'gift_card_uses', (select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at), '[]'::jsonb) from gift_card_uses u
                         join gift_cards g on g.id = u.gift_card_id where g.customer_id = p_id),
      -- Release 3: packages (held or shared with them), memberships, stamps and points.
      'customer_packages', (select coalesce(jsonb_agg(to_jsonb(k) order by k.created_at), '[]'::jsonb) from customer_packages k
                            where k.customer_id = p_id or k.id in (select customer_package_id from customer_package_users
                                                                   where customer_id = p_id)),
      'customer_package_items', (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from customer_package_items i
                                 join customer_packages k on k.id = i.customer_package_id where k.customer_id = p_id),
      'customer_memberships', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]'::jsonb)
                               from customer_memberships x where x.customer_id = p_id),
      'membership_periods', (select coalesce(jsonb_agg(to_jsonb(pp) order by pp.starts_on), '[]'::jsonb)
                             from membership_periods pp join customer_memberships x on x.id = pp.customer_membership_id
                             where x.customer_id = p_id),
      'loyalty_entries', (select coalesce(jsonb_agg(to_jsonb(le) order by le.created_at), '[]'::jsonb)
                          from loyalty_entries le where le.customer_id = p_id));
  elsif p_kind = 'staff' then
    select * into e from employees x where x.id = p_id and x.business_id = p_business;
    if e.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_out := jsonb_build_object(
      'employee', jsonb_build_array(to_jsonb(e)),
      'login', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'username', m.username, 'role', m.role,
                  'display_name', m.display_name, 'phone', m.phone, 'active', m.active, 'created_at', m.created_at)), '[]'::jsonb)
                from members m where m.id = e.member_id),
      'rosters', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from rosters r where r.employee_id = p_id),
      'attendance', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from attendance a where a.employee_id = p_id),
      'payroll_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from payroll_lines l where l.employee_id = p_id),
      'payroll_adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from payroll_adjustments a where a.employee_id = p_id),
      'tip_payouts', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from tip_payouts t where t.employee_id = p_id),
      'compliance_documents', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from compliance_documents d where d.employee_id = p_id),
      'sale_lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from sale_lines l where l.employee_id = p_id),
      'access_history', (select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from access_history h
                         where e.member_id is not null and h.member_id = e.member_id),
      'leaves', (select coalesce(jsonb_agg(to_jsonb(l) order by l.start_date), '[]'::jsonb) from leaves l where l.employee_id = p_id),
      'leave_allowances', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from leave_allowances a where a.employee_id = p_id),
      'leave_adjustments', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from leave_adjustments a where a.employee_id = p_id));
  else
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  perform public.platform_audit_write('data:person_export', p_business, p_kind || ' ' || left(p_id::text, 8), null,
    jsonb_build_object('kind', p_kind, 'reason', v_reason));
  return v_out;
end;
$$;

create or replace function public.purge_salon(p_deletion uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d salon_deletions;
  b businesses;
  v_staff int := 0;
begin
  select * into d from salon_deletions where id = p_deletion and ended_at is null for update;
  if d.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into b from businesses where id = d.business_id for update;
  if b.id is null or b.closed_at is null then
    update salon_deletions set ended_at = now(), outcome = 'reopened' where id = d.id;
    return jsonb_build_object('code', d.code, 'deleted', false);
  end if;
  perform set_config('saloqo.data_request', 'on', true);
  -- Saloqo's own money records stay, with the code; a test salon's payments stay out of the totals.
  update plan_events set deleted_salon = b.code where business_id = b.id;
  update card_payments set deleted_salon = b.code where business_id = b.id;
  if exists (select 1 from test_salons t where t.business_id = b.id and t.test) then
    insert into payment_marks (event_id, mark, reason)
    select e.id, 'test', 'Test salon; its data was deleted' from plan_events e
    where e.business_id = b.id and e.kind = 'activate'
    on conflict (event_id) do nothing;
  end if;
  -- Its staff logins (theirs only) can never sign in again and no longer carry a name.
  update auth.users u set email = 'erased-' || u.id || '@erased.staff.internal', raw_user_meta_data = '{}'::jsonb,
                          phone = null, banned_until = 'infinity', updated_at = now()
  where u.id in (select m.user_id from members m where m.business_id = b.id and m.role <> 'owner')
    and u.email like '%.staff.internal'
    and not exists (select 1 from members o where o.user_id = u.id and o.business_id <> b.id);
  get diagnostics v_staff = row_count;
  update auth.identities i set identity_data = i.identity_data || jsonb_build_object('email', 'erased-' || i.user_id || '@erased.staff.internal')
  where i.provider = 'email' and i.user_id in (select u.id from auth.users u where u.email = 'erased-' || u.id || '@erased.staff.internal');
  delete from auth.sessions s where s.user_id in (select m.user_id from members m where m.business_id = b.id and m.role <> 'owner');
  -- Earlier lines in Changes about the salon stay (what the console did), with its code in place of its name.
  if char_length(btrim(b.name)) >= 3 then
    update platform_audit set subject = case when subject = b.name then b.code else subject end,
                              before = jsonb_scrub(before, b.name, b.code), after = jsonb_scrub(after, b.name, b.code)
    where business_id = b.id;
  end if;
  -- Everything else of the salon. Rows that point at another of its rows without "delete with it" go first, the
  -- rest goes with the salon.
  delete from journal_lines where entry_id in (select j.id from journal_entries j where j.business_id = b.id);
  delete from sale_lines where sale_id in (select s.id from sales s where s.business_id = b.id);
  delete from appointment_services where appointment_id in (select a.id from appointments a where a.business_id = b.id);
  delete from service_recipe_items where service_id in (select s.id from services s where s.business_id = b.id);
  delete from purchase_bill_lines where bill_id in (select p.id from purchase_bills p where p.business_id = b.id);
  delete from delivery_lines where business_id = b.id;
  delete from deliveries where business_id = b.id;
  delete from supplier_payments where business_id = b.id;
  delete from stock_movements where business_id = b.id;
  delete from expenses where business_id = b.id;
  delete from tip_payouts where business_id = b.id;
  delete from payroll_adjustments where business_id = b.id;
  delete from payroll_lines where business_id = b.id;
  delete from compliance_documents where business_id = b.id;
  -- Release 3: what points at its services, customers or sales without "delete with it".
  delete from customer_package_items where customer_package_id in (select k.id from customer_packages k where k.business_id = b.id);
  delete from customer_package_users where customer_package_id in (select k.id from customer_packages k where k.business_id = b.id);
  delete from package_items where package_id in (select k.id from packages k where k.business_id = b.id);
  delete from membership_services where membership_id in (select k.id from memberships k where k.business_id = b.id);
  delete from loyalty_entries where business_id = b.id;
  delete from services where business_id = b.id;
  delete from expense_categories where business_id = b.id;
  delete from purchase_bills where business_id = b.id;
  delete from businesses where id = b.id;
  update salon_deletions set business_id = null, reason = null, ended_at = now(), outcome = 'deleted' where id = d.id;
  insert into platform_audit (actor, action, business_id, subject, before, after)
  values (null, 'salon:data_deleted', null, d.code, null,
          jsonb_build_object('deleted_on', (now() at time zone 'Asia/Dubai')::date, 'source', d.source));
  return jsonb_build_object('code', d.code, 'deleted', true, 'staff_logins', v_staff);
end;
$$;
