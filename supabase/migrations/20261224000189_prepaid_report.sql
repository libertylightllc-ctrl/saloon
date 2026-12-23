-- Prepaid clarity, part 3 of 3: who holds what (Prepaid & Loyalty), and visits counted as visits.

-- As of today, for the whole salon. A manager: what was sold at the branches they work in, without the totals. The
-- accountant: no phone numbers.
create function public.prepaid_report(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'viewPrepaid');
  v_today date := public.business_today(p_business);
  v_phones boolean := public.role_level(m.role, 'customerContacts') is not null;
  v_all boolean := m.role in ('owner', 'accountant');
  v_branches uuid[] := array(select id from branches where business_id = p_business);
  s loyalty_settings;
  v_packages jsonb;
  v_members jsonb;
  v_gifts jsonb;
  v_points jsonb;
  v_owed bigint;
  v_gift_owed bigint;
begin
  if not v_all then
    v_branches := array(select id from branches where business_id = p_business and public.can_use_branch(id));
  end if;
  select * into s from loyalty_settings where business_id = p_business;

  -- Packages running. Owed: the value of the sessions left, as the books hold it (without tax).
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'package_id', x.package_id, 'name', x.name,
           'customer_id', x.customer_id, 'customer', x.customer, 'number', x.number, 'phone', x.phone,
           'branch', x.branch, 'sold_on', x.starts_on, 'valid_until', x.valid_until, 'items', x.items, 'left', x.n_left,
           'owed_minor', case when v_all then x.owed end)
           order by x.valid_until nulls last, x.starts_on, x.id), '[]'), coalesce(sum(x.owed), 0)
    into v_packages, v_owed
  from (select k.id, k.package_id, k.name, k.customer_id, c.name as customer, c.number,
               case when v_phones then c.phone end as phone, b.name as branch, k.starts_on, k.valid_until, i.items,
               i.n_left, i.owed
        from customer_packages k join customers c on c.id = k.customer_id join branches b on b.id = k.branch_id,
             lateral (select jsonb_agg(jsonb_build_object('name', y.name, 'sessions', y.sessions,
                                'left', y.sessions - y.used - y.refunded - y.expired) order by y.name) as items,
                             sum(y.sessions - y.used - y.refunded - y.expired)::int as n_left,
                             sum(public.sessions_value(y.value_minor, y.sessions, y.used + y.refunded + y.expired,
                                   y.sessions - y.used - y.refunded - y.expired))::bigint as owed
                      from customer_package_items y where y.customer_package_id = k.id) i
        where k.business_id = p_business and k.status = 'active' and k.branch_id = any (v_branches)) x;

  -- Memberships not cancelled: the next payment first.
  select coalesce(jsonb_agg(jsonb_build_object('id', cm.id, 'membership_id', cm.membership_id, 'name', cm.name,
           'customer_id', c.id, 'customer', c.name, 'number', c.number, 'phone', case when v_phones then c.phone end,
           'branch', b.name, 'starts_on', cm.starts_on, 'due_on', cm.paid_until, 'price_minor', cm.monthly_price_minor,
           'state', st.state, 'visits_left', st.visits_left, 'visits_per_month', cm.visits_per_month)
           order by cm.paid_until, cm.created_at, cm.id), '[]')
    into v_members
  from customer_memberships cm join customers c on c.id = cm.customer_id join branches b on b.id = cm.branch_id,
       lateral public.membership_state(cm.id, v_today) st
  where cm.business_id = p_business and cm.status = 'active' and cm.branch_id = any (v_branches);

  -- Gift cards with money on them, also past their last day (the money is still owed). The code's last four only.
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'ending', right(g.code, 4), 'customer_id', g.customer_id,
           'customer', c.name, 'number', c.number, 'phone', case when v_phones then c.phone end, 'to', g.recipient_name,
           'branch', b.name, 'sold_at', g.created_at, 'expires_on', g.expires_on,
           'expired', coalesce(g.expires_on < v_today, false), 'initial_minor', g.initial_minor,
           'left_minor', g.balance_minor) order by g.created_at desc, g.id), '[]'), coalesce(sum(g.balance_minor), 0)
    into v_gifts, v_gift_owed
  from gift_cards g left join customers c on c.id = g.customer_id join branches b on b.id = g.branch_id
  where g.business_id = p_business and g.status = 'active' and g.balance_minor > 0 and g.branch_id = any (v_branches);

  -- Points and stamps, while the salon has loyalty. Customers belong to the salon, not to a branch.
  if s.business_id is not null and (s.stamps_on or s.points_on) then
    select coalesce(jsonb_agg(jsonb_build_object('customer_id', c.id, 'customer', c.name, 'number', c.number,
             'phone', case when v_phones then c.phone end, 'points', case when s.points_on then lb.points end,
             'stamps', case when s.stamps_on then lb.stamps end,
             'value_minor', case when s.points_on and s.points_reward_points > 0
                                 then (lb.points / s.points_reward_points)::bigint * s.points_reward_minor end,
             'last_purchase_at', coalesce(c.last_purchase_at, c.last_visit_at))
             order by lb.points desc, lb.stamps desc, c.name, c.id), '[]')
      into v_points
    from customers c, lateral public.loyalty_balance(c.id, v_today) lb
    where c.business_id = p_business and c.merged_into is null and c.deleted_at is null
      and exists (select 1 from loyalty_entries e where e.customer_id = c.id)
      and ((s.points_on and lb.points > 0) or (s.stamps_on and lb.stamps > 0));
  end if;

  return jsonb_build_object('today', v_today, 'packages', v_packages, 'memberships', v_members, 'gift_cards', v_gifts,
    'points', v_points,
    'loyalty', case when v_points is not null then jsonb_build_object('stamps_on', s.stamps_on, 'points_on', s.points_on,
                      'stamps_needed', s.stamps_needed, 'reward_points', s.points_reward_points,
                      'reward_minor', s.points_reward_minor) end,
    -- What is owed, and the same two accounts in the books: the report says so when they differ.
    'owed', case when v_all then jsonb_build_object(
      'packages_minor', v_owed, 'gift_cards_minor', v_gift_owed,
      'books_packages_minor', (select coalesce(sum(l.credit_minor - l.debit_minor), 0)
                               from journal_lines l join accounts a on a.id = l.account_id
                               where a.business_id = p_business and a.system_key = 'prepaid_customers'),
      'books_gift_cards_minor', (select coalesce(sum(l.credit_minor - l.debit_minor), 0)
                                 from journal_lines l join accounts a on a.id = l.account_id
                                 where a.business_id = p_business and a.system_key = 'gift_cards')) end);
end;
$$;
revoke execute on function public.prepaid_report(uuid) from public, anon;
grant execute on function public.prepaid_report(uuid) to authenticated;

-- ── Visits ──────────────────────────────────────────────────────────────────────────────────────────────────────────
-- A saved sale that was a visit: a service done, as create_sale counts it.
create function public.sale_is_visit(p_sale uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sale_lines l where l.sale_id = p_sale
                 and (l.kind in ('service', 'package_use', 'membership_use')
                      or (l.kind = 'custom' and l.tax_category is distinct from 'product')))
$$;
revoke execute on function public.sale_is_visit(uuid) from public, anon, authenticated;

-- Reports → Customer List: as in migration 97; Visits This Month counts visits, as Visits does.
create or replace function public.report_customers(p_business uuid, p_month text)
returns table (customer_id uuid, name text, phone text, visits int, last_visit_at timestamptz, spent_minor bigint,
               month_visits int, month_spent_minor bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  b record := public.month_bounds(p_month);
  -- Phone numbers for the owner only here: the accountant has no customer contact details (B2).
  v_phones boolean := public.has_role(p_business, array['owner']::member_role[]);
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select c.id, c.name, case when v_phones then c.phone end, c.visit_count, c.last_visit_at,
           coalesce((select sum(s.total_minor - s.refunded_minor) from sales s where s.customer_id = c.id), 0)::bigint,
           (select count(*)::int from sales s where s.customer_id = c.id and s.business_date between b.d_from and b.d_to
              and public.sale_is_visit(s.id)),
           coalesce((select sum(s.total_minor - s.refunded_minor) from sales s where s.customer_id = c.id
                     and s.business_date between b.d_from and b.d_to), 0)::bigint,
           c.created_at
    from customers c
    where c.business_id = p_business and c.merged_into is null and c.deleted_at is null
    order by 6 desc, c.name, c.id;
end;
$$;

-- Once, for the past (owner's answer 3): sales that were only a purchase come off the visit count, and the last visit is
-- the last sale with a service. Only these two fields of these customers change; no sale, receipt or book entry does.
with x as (
  select s.customer_id, count(*) filter (where not public.sale_is_visit(s.id))::int as purchases,
         max(s.created_at) filter (where public.sale_is_visit(s.id)) as last_visit,
         max(s.created_at) as last_sale
  from sales s where s.customer_id is not null group by s.customer_id)
update public.customers c set
  visit_count = greatest(c.visit_count - x.purchases, 0),
  last_visit_at = case when c.last_visit_at > x.last_sale then c.last_visit_at else x.last_visit end
from x where x.customer_id = c.id and x.purchases > 0;
