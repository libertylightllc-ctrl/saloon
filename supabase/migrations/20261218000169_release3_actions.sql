-- Release 3 (docs/RELEASE-3-PLAN.md): what the salon does with what customers hold.
-- * refund_package: the owner refunds a package's unused sessions at their share of what was paid, with a credit note
--   at the sale's tax rates. cancel_membership: stops it renewing; the owner may refund the current month.
-- * extend_package: the owner gives a package more time, also after it ended (its sessions come back).
-- * set_package_users: who else may use a shared package (a family).
-- * adjust_loyalty: stamps or points added or taken by hand: the front desk with a manager's or the owner's PIN, a
--   manager or the owner with a reason; listed in Approvals and the activity log.
-- * expire_customer_packages (every hour): a package past its date ends; what is left moves from Prepaid by customers
--   to Service revenue, on that day (the books' label for Other income says "deposits kept"). Nothing is refunded.

-- Approvals can be for stamps and points.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.approvals'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%clock_other%' loop
    execute format('alter table public.approvals drop constraint %I', c);
  end loop;
end $$;
alter table public.approvals add constraint approvals_action_check
  check (action in ('discount', 'price_change', 'refund', 'deposit_refund', 'petty_cash', 'clock_other', 'loyalty'));

create or replace function public.approve_with_pin(p_branch uuid, p_approver uuid, p_pin text, p_action text,
                                                   p_amount bigint default null, p_reason text default null,
                                                   p_details jsonb default '{}')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me members;
  a members;
  v text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  select mem.* into me from members mem join branches b on b.business_id = mem.business_id
  where b.id = p_branch and mem.user_id = auth.uid() and mem.active;
  if me.id is null or not public.can_use_branch(p_branch) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_action not in ('discount', 'price_change', 'refund', 'deposit_refund', 'petty_cash', 'clock_other', 'loyalty') then
    raise exception 'unknown_action' using errcode = '22023';
  end if;
  select * into a from members where id = p_approver and business_id = me.business_id and active;
  if a.id is null or a.id = me.id
     or not (a.role = 'owner'
             or (a.role = 'manager' and exists (select 1 from member_branches mb
                                                where mb.member_id = a.id and mb.branch_id = p_branch))) then
    raise exception 'not_an_approver' using errcode = '42501';
  end if;
  v := public.pin_attempt(a.id, p_pin);
  if v = 'none' then
    return jsonb_build_object('ok', false, 'error', 'no_pin');
  elsif v = 'locked' then
    perform public.write_audit(me.business_id, p_branch, me.id, 'deny', 'approval', a.id,
      'Manager approval: ' || a.display_name || '''s PIN is locked (asked by ' || me.display_name || ')');
    return jsonb_build_object('ok', false, 'error', 'pin_locked');
  elsif v = 'wrong' then
    return jsonb_build_object('ok', false, 'error', 'wrong_pin',
      'tries_left', 5 - (select failed_count from member_pins where member_id = a.id));
  end if;
  insert into approvals (business_id, branch_id, action, method, amount, reason, requested_by, requested_name,
                         approved_by, approved_name, details, expires_at)
  values (me.business_id, p_branch, p_action, 'pin', p_amount, nullif(btrim(p_reason), ''), me.id, me.display_name,
          a.id, a.display_name, coalesce(p_details, '{}'), now() + interval '5 minutes')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'approval_id', v_id, 'approved_name', a.display_name);
end;
$$;

-- A credit note for money given back on a package or membership: its number in the branch's series (CN-…), what it
-- prints (frozen), the refund row on the original sale, and the books (the value out of Prepaid by customers for a
-- package, out of Service revenue for a membership; the tax out of what is owed). p_taxes: [{code, rate, amount, base}]
-- as positive numbers.
create function public.prepaid_refund(p_member uuid, p_branch uuid, p_sale uuid, p_value bigint, p_taxes jsonb,
                                      p_method payment_method, p_reason text, p_account text,
                                      p_package uuid, p_period uuid, p_key text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sales;
  b branches;
  bu businesses;
  v_today date := public.branch_today(p_branch);
  v_snap jsonb;
  v_taxes jsonb := '[]';
  v_tax1 bigint := 0;
  v_tax2 bigint := 0;
  v_amount bigint;
  v_credit_no text;
  v_credit jsonb;
  v_refund uuid;
  t jsonb;
  st jsonb;
begin
  select * into s from sales where id = p_sale for update;
  select * into b from branches where id = p_branch;
  select * into bu from businesses where id = s.business_id;
  v_snap := s.tax_snapshot;
  for t in select * from jsonb_array_elements(coalesce(p_taxes, '[]')) loop
    if (t ->> 'amount')::bigint > 0 then
      select x into st from jsonb_array_elements(v_snap -> 'taxes') x
      where x ->> 'code' = t ->> 'code' and (x ->> 'rate')::numeric = (t ->> 'rate')::numeric limit 1;
      v_taxes := v_taxes || jsonb_build_array(jsonb_build_object('code', t ->> 'code',
        'label', coalesce(st -> 'label', jsonb_build_object('en', t ->> 'code')), 'rate', (t ->> 'rate')::numeric,
        'base_minor', -(t ->> 'base')::bigint, 'amount_minor', -(t ->> 'amount')::bigint,
        'ledger', coalesce(st ->> 'ledger', 'tax1')));
      if coalesce(st ->> 'ledger', 'tax1') = 'tax2' then
        v_tax2 := v_tax2 + (t ->> 'amount')::bigint;
      else
        v_tax1 := v_tax1 + (t ->> 'amount')::bigint;
      end if;
    end if;
  end loop;
  v_amount := p_value + v_tax1 + v_tax2;
  if v_amount <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_credit_no := public.next_receipt_no(p_branch, 'credit', v_today);
  v_credit := jsonb_build_object(
    'v', 1, 'kind', 'credit_note', 'credit_note_no', v_credit_no,
    'original_receipt_no', coalesce(s.receipt_no, '#' || s.number), 'original_date', s.business_date, 'date', v_today,
    'reason', btrim(p_reason), 'method', p_method, 'amount', v_amount, 'tip', 0, 'taxes', v_taxes,
    'title', jsonb_build_object('key', 'receipt.creditNote'),
    'inclusive', coalesce((v_snap ->> 'inclusive')::boolean, s.tax_inclusive),
    'country', bu.country_code, 'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', coalesce(v_snap ->> 'number_format',
                              (select number_format from tax_country_profiles where country_code = bu.country_code), 'en'),
    'time_zone', bu.timezone, 'language', coalesce(v_snap ->> 'language', b.receipt_language),
    'language_2', coalesce(v_snap ->> 'language_2', b.receipt_language_2),
    'seller', coalesce(v_snap -> 'seller', jsonb_build_object('business_name', bu.name, 'trade_name', bu.name,
      'legal_name', b.legal_name, 'branch_name', b.name, 'address', b.address, 'phone', b.phone, 'tax_ids', '[]'::jsonb)));
  insert into refunds (sale_id, business_id, branch_id, business_date, amount_minor, tip_minor, method, reason, restock,
                       idempotency_key, created_by, credit_note_no, tax_snapshot, customer_package_id, membership_period_id)
  values (s.id, s.business_id, p_branch, v_today, v_amount, 0, p_method, btrim(p_reason), false, p_key, p_member,
          v_credit_no, v_credit, p_package, p_period)
  returning id into v_refund;
  update sales set refunded_minor = refunded_minor + v_amount,
    status = case when refunded_minor + v_amount >= total_minor then 'refunded' else 'partially_refunded' end::sale_status
  where id = s.id;
  perform public.log_approval(p_member, p_branch, 'refund', v_amount, null, p_reason, 'refund', v_refund);
  perform public.post_journal(s.business_id, p_branch, v_today, 'refund', v_refund,
    'Credit note ' || v_credit_no || ' for ' || coalesce(s.receipt_no, '#' || s.number), p_member,
    jsonb_build_array(
      jsonb_build_object('account', p_account, 'debit', p_value),
      jsonb_build_object('account', 'vat_payable', 'debit', v_tax1),
      jsonb_build_object('account', 'tax2_payable', 'debit', v_tax2),
      jsonb_build_object('account', public.method_account(p_method), 'credit', v_amount)));
  return jsonb_build_object('refund_id', v_refund, 'credit_note_no', v_credit_no, 'amount_minor', v_amount);
end;
$$;
revoke execute on function public.prepaid_refund(uuid, uuid, uuid, bigint, jsonb, payment_method, text, text, uuid, uuid,
  text) from public, anon, authenticated;

-- Refund a package's unused sessions (owner): {branch_id, customer_package_id, method, reason, idempotency_key?}.
-- Each part's unused sessions at their value, and their share of its tax; the package ends.
create function public.refund_package(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'managePrepaid');
  k customer_packages;
  i record;
  v_today date := public.branch_today(v_branch);
  v_key text := nullif(p ->> 'idempotency_key', '');
  v_method payment_method := nullif(p ->> 'method', '')::payment_method;
  v_value bigint := 0;
  v_sessions int := 0;
  v_u int;
  v_v bigint;
  v_t bigint;
  v_shares bigint[];
  v_taxes jsonb := '{}';
  v_list jsonb := '[]';
  v_incl boolean;
  v_out jsonb;
  c record;
  n int;
begin
  if v_key is not null and exists (select 1 from refunds where idempotency_key = v_key and business_id = m.business_id) then
    return (select jsonb_build_object('refund_id', id, 'credit_note_no', credit_note_no, 'amount_minor', amount_minor,
                                      'repeated', true)
            from refunds where idempotency_key = v_key and business_id = m.business_id);
  end if;
  select * into k from customer_packages where id = (p ->> 'customer_package_id')::uuid and business_id = m.business_id
    for update;
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  -- Ended packages are not refunded (Arafath: "expired sessions are not refunded").
  if k.status <> 'active' or k.valid_until < v_today then
    raise exception 'package_ended' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_method is null or v_method = 'bank' then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  v_incl := coalesce((select (tax_snapshot ->> 'inclusive')::boolean from sales where id = k.sale_id), true);
  for i in select * from customer_package_items where customer_package_id = k.id order by name for update loop
    v_u := i.sessions - i.used - i.refunded - i.expired;
    continue when v_u <= 0;
    v_v := public.sessions_value(i.value_minor, i.sessions, i.used + i.refunded + i.expired, v_u);
    v_t := case when v_u = i.sessions then i.tax_minor else round(i.tax_minor::numeric * v_u / i.sessions)::bigint end;
    -- This part's tax, over its codes.
    n := coalesce(jsonb_array_length(i.tax_codes), 0);
    if v_t > 0 and n > 0 then
      v_shares := public.allocate_minor(v_t, array(select (x ->> 'amount')::bigint
                                                    from jsonb_array_elements(i.tax_codes) x));
      for c in select x, o from jsonb_array_elements(i.tax_codes) with ordinality y(x, o) loop
        v_taxes := jsonb_set(v_taxes, array[(c.x ->> 'code') || '|' || (c.x ->> 'rate')], jsonb_build_object(
          'code', c.x ->> 'code', 'rate', (c.x ->> 'rate')::numeric,
          'amount', coalesce((v_taxes #>> array[(c.x ->> 'code') || '|' || (c.x ->> 'rate'), 'amount'])::bigint, 0)
                    + v_shares[c.o],
          'base', coalesce((v_taxes #>> array[(c.x ->> 'code') || '|' || (c.x ->> 'rate'), 'base'])::bigint, 0)
                  + v_v + case when v_incl then v_t else 0 end));
      end loop;
    end if;
    update customer_package_items set refunded = refunded + v_u where id = i.id;
    v_value := v_value + v_v;
    v_sessions := v_sessions + v_u;
    v_list := v_list || jsonb_build_array(jsonb_build_object('name', i.name, 'sessions', v_u));
  end loop;
  if v_sessions = 0 then
    raise exception 'nothing_left' using errcode = '22023';
  end if;
  update customer_packages set status = 'refunded', ended_on = v_today where id = k.id;
  v_out := public.prepaid_refund(m.id, v_branch, k.sale_id, v_value,
    (select coalesce(jsonb_agg(value), '[]') from jsonb_each(v_taxes)), v_method, p ->> 'reason', 'prepaid_customers',
    k.id, null, v_key);
  perform public.write_audit(m.business_id, v_branch, m.id, 'refund', 'customer_package', k.id,
    'Refunded ' || v_sessions::int || ' unused sessions of package ' || k.name || ' for '
    || (select name from customers where id = k.customer_id) || ' · '
    || public.fmt_money((v_out ->> 'amount_minor')::bigint, (select currency from businesses where id = m.business_id)),
    null, jsonb_build_object('sessions', v_list, 'refund', v_out));
  return v_out || jsonb_build_object('sessions', v_sessions, 'repeated', false);
end;
$$;

-- More time for a package (owner): {customer_package_id, valid_until}. One that already ended gets its unused sessions
-- back, and their value goes back from Service revenue to Prepaid by customers.
create function public.extend_package(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  k customer_packages;
  m members;
  v_until date := nullif(p ->> 'valid_until', '')::date;
  v_back bigint;
  v_today date;
begin
  select * into k from customer_packages where id = (p ->> 'customer_package_id')::uuid for update;
  if k.id is null or k.status not in ('active', 'expired') then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(k.branch_id, 'managePrepaid');
  v_today := public.branch_today(k.branch_id);
  if k.valid_until is null or v_until is null or v_until < v_today or v_until <= coalesce(k.valid_until, v_until - 1) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  if k.status = 'expired' then
    select coalesce(sum(public.sessions_value(value_minor, sessions, used + refunded, expired)), 0) into v_back
    from customer_package_items where customer_package_id = k.id;
    update customer_package_items set expired = 0 where customer_package_id = k.id;
    perform public.post_journal(k.business_id, k.branch_id, v_today, 'package_expiry', k.id,
      'Package extended: ' || k.name, m.id,
      jsonb_build_array(jsonb_build_object('account', 'service_revenue', 'debit', v_back),
                        jsonb_build_object('account', 'prepaid_customers', 'credit', v_back)));
  end if;
  update customer_packages set valid_until = v_until, status = 'active', ended_on = null where id = k.id;
  perform public.write_audit(k.business_id, k.branch_id, m.id, 'update', 'customer_package', k.id,
    'Extended package ' || k.name || ' for ' || (select name from customers where id = k.customer_id) || ' to '
    || to_char(v_until, 'DD Mon YYYY'),
    jsonb_build_object('valid_until', k.valid_until, 'status', k.status), jsonb_build_object('valid_until', v_until));
end;
$$;

-- Who else may use a shared package: {branch_id, customer_package_id, customer_ids}.
create function public.set_package_users(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'manageCustomers');
  k customer_packages;
  v_before jsonb;
begin
  select * into k from customer_packages where id = (p ->> 'customer_package_id')::uuid and business_id = m.business_id
    for update;
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not k.shareable then
    raise exception 'not_shareable' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(p -> 'customer_ids', '[]')) x
             where not exists (select 1 from customers c where c.id = x::uuid and c.business_id = m.business_id
                               and c.merged_into is null and c.deleted_at is null)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select coalesce(jsonb_agg(customer_id order by customer_id), '[]') into v_before
  from customer_package_users where customer_package_id = k.id;
  delete from customer_package_users where customer_package_id = k.id;
  insert into customer_package_users (customer_package_id, customer_id)
  select distinct k.id, x::uuid from jsonb_array_elements_text(coalesce(p -> 'customer_ids', '[]')) x
  where x::uuid <> k.customer_id;
  perform public.write_audit(k.business_id, v_branch, m.id, 'update', 'customer_package', k.id,
    'Changed who can use package ' || k.name || ' of ' || (select name from customers where id = k.customer_id),
    jsonb_build_object('customer_ids', v_before),
    jsonb_build_object('customer_ids', (select coalesce(jsonb_agg(customer_id order by customer_id), '[]')
                                        from customer_package_users where customer_package_id = k.id)));
end;
$$;

-- Cancel a membership (owner): {branch_id, customer_membership_id, reason, refund?, method?}. It stops renewing; the
-- month paid runs to its end, unless the owner refunds it (the whole month, with a credit note), when it ends now.
create function public.cancel_membership(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'managePrepaid');
  cm customer_memberships;
  pr membership_periods;
  sl sale_lines;
  v_today date := public.branch_today(v_branch);
  v_refund boolean := coalesce((p ->> 'refund')::boolean, false);
  v_method payment_method := nullif(p ->> 'method', '')::payment_method;
  v_out jsonb;
  v_incl boolean;
  v_shares bigint[];
begin
  select * into cm from customer_memberships where id = (p ->> 'customer_membership_id')::uuid
    and business_id = m.business_id for update;
  if cm.id is null or cm.status <> 'active' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_refund then
    if v_method is null or v_method = 'bank' then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    select * into pr from membership_periods where customer_membership_id = cm.id and not refunded
      and starts_on <= v_today and v_today < ends_on for update;
    if pr.id is null then
      raise exception 'nothing_to_refund' using errcode = '22023';
    end if;
    select * into sl from sale_lines where membership_period_id = pr.id and kind = 'membership';
    v_incl := coalesce((select (tax_snapshot ->> 'inclusive')::boolean from sales where id = pr.sale_id), true);
    v_out := public.prepaid_refund(m.id, v_branch, pr.sale_id, pr.value_minor,
      (select coalesce(jsonb_agg(jsonb_build_object('code', x ->> 'code', 'rate', (x ->> 'rate')::numeric,
                                                    'amount', (x ->> 'amount')::bigint,
                                                    'base', case when sl.vat_minor = 0 then 0 else
                                                      round((case when v_incl then sl.net_minor else sl.net_minor - sl.vat_minor end)
                                                            * (x ->> 'amount')::numeric / sl.vat_minor)::bigint end)), '[]')
       from jsonb_array_elements(coalesce(sl.tax_codes, '[]')) x),
      v_method, p ->> 'reason', 'service_revenue', null, pr.id, nullif(p ->> 'idempotency_key', ''));
    update membership_periods set refunded = true where id = pr.id;
    -- Later months paid ahead are refunded the same way, one by one, by the owner; this month ends today.
    update customer_memberships set paid_until = v_today where id = cm.id;
  end if;
  update customer_memberships set status = 'cancelled', cancelled_on = v_today where id = cm.id;
  perform public.write_audit(cm.business_id, v_branch, m.id, 'update', 'customer_membership', cm.id,
    'Cancelled membership ' || cm.name || ' for ' || (select name from customers where id = cm.customer_id) || ': '
    || btrim(p ->> 'reason'), null, jsonb_build_object('refund', v_out));
  return coalesce(v_out, '{}'::jsonb) || jsonb_build_object('cancelled', true);
end;
$$;

-- Stamps or points by hand: {branch_id, customer_id, kind: stamps | points, delta (+ adds, − takes away), reason,
-- approval_id?}. Front desk: a manager's or the owner's PIN; a manager or the owner: a reason.
create function public.adjust_loyalty(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'adjustLoyalty');
  c customers;
  ls loyalty_settings;
  v_kind text := p ->> 'kind';
  v_delta int := nullif(p ->> 'delta', '')::int;
  v_today date := public.branch_today(v_branch);
  v_bal record;
  v_level text := public.role_level(m.role, 'adjustLoyalty');
  v_appr uuid;
begin
  select * into c from customers where id = public.customer_now(m.business_id, (p ->> 'customer_id')::uuid);
  select * into ls from loyalty_settings where business_id = m.business_id;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_kind not in ('stamps', 'points') or v_delta is null or v_delta = 0 or abs(v_delta) > 100000
     or not coalesce(case when v_kind = 'stamps' then ls.stamps_on else ls.points_on end, false) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into v_bal from public.loyalty_balance(c.id, v_today, true);
  if v_delta < 0 and -v_delta > (case when v_kind = 'stamps' then v_bal.stamps else v_bal.points end) then
    raise exception 'not_enough' using errcode = '22023';
  end if;
  if v_level = 'pin' then
    v_appr := (public.use_approval(nullif(p ->> 'approval_id', '')::uuid, m.id, v_branch, 'loyalty', abs(v_delta), null,
                                   'customer', c.id)).id;
  else
    v_appr := public.log_approval(m.id, v_branch, 'loyalty', abs(v_delta), null, p ->> 'reason', 'customer', c.id,
                                  jsonb_build_object('kind', v_kind, 'delta', v_delta));
  end if;
  insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, expires_on,
                               approval_id, note, created_by)
  values (m.business_id, v_branch, c.id, v_kind, v_delta, case when v_delta > 0 then 'added' else 'taken' end, v_today,
          case when v_kind = 'stamps' and v_delta > 0
               then (v_today + make_interval(months => ls.stamp_expiry_months))::date end,
          v_appr, btrim(p ->> 'reason'), m.id);
  if v_kind = 'stamps' and v_delta > 0 then
    perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'loyalty', c.id,
      'Added ' || v_delta::int || ' stamps for ' || c.name || ': ' || btrim(p ->> 'reason'));
  elsif v_kind = 'stamps' then
    perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'loyalty', c.id,
      'Took away ' || (-v_delta)::int || ' stamps from ' || c.name || ': ' || btrim(p ->> 'reason'));
  elsif v_delta > 0 then
    perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'loyalty', c.id,
      'Added ' || v_delta::int || ' points for ' || c.name || ': ' || btrim(p ->> 'reason'));
  else
    perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'loyalty', c.id,
      'Took away ' || (-v_delta)::int || ' points from ' || c.name || ': ' || btrim(p ->> 'reason'));
  end if;
  select * into v_bal from public.loyalty_balance(c.id, v_today);
  return jsonb_build_object('stamps', v_bal.stamps, 'points', v_bal.points);
end;
$$;

revoke execute on function public.refund_package(jsonb), public.extend_package(jsonb), public.set_package_users(jsonb),
  public.cancel_membership(jsonb), public.adjust_loyalty(jsonb) from public, anon;
grant execute on function public.refund_package(jsonb), public.extend_package(jsonb), public.set_package_users(jsonb),
  public.cancel_membership(jsonb), public.adjust_loyalty(jsonb) to authenticated;

-- Every hour: packages past their date end. What is left of them moves from Prepaid by customers to Service revenue on the
-- branch's day; each part's sessions left count as expired. Nothing is refunded; the owner can extend.
create function public.expire_customer_packages() returns int
language plpgsql security definer set search_path = public as $$
declare
  k customer_packages;
  v_today date;
  v_left bigint;
  n int := 0;
begin
  for k in select * from customer_packages
           where status = 'active' and valid_until is not null and valid_until < public.branch_today(branch_id)
           for update skip locked loop
    v_today := public.branch_today(k.branch_id);
    select coalesce(sum(public.sessions_value(value_minor, sessions, used + refunded + expired,
                                              sessions - used - refunded - expired)), 0)
      into v_left
    from customer_package_items where customer_package_id = k.id;
    update customer_package_items set expired = sessions - used - refunded where customer_package_id = k.id;
    update customer_packages set status = 'expired', ended_on = v_today where id = k.id;
    perform public.post_journal(k.business_id, k.branch_id, v_today, 'package_expiry', k.id, 'Package ended: ' || k.name,
      null, jsonb_build_array(jsonb_build_object('account', 'prepaid_customers', 'debit', v_left),
                              jsonb_build_object('account', 'service_revenue', 'credit', v_left)));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.expire_customer_packages() from public, anon, authenticated;
select cron.schedule('package-expiry', '7 * * * *', $$select public.expire_customer_packages()$$);
