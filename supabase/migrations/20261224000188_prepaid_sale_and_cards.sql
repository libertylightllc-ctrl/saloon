-- Prepaid clarity, part 2 of 3: the sale, the receipt, the customer's card and the gift card page.
-- * A visit is a sale with a service done. Every purchase keeps points alive.
-- * A gift card past its last day can't be used; its money stays in "Gift cards sold" until the owner extends it.
-- * The receipt keeps what is left on the gift card, the value of points and the next payment's amount.
-- * The customer's card shows every package and running membership. A gift card has a page of its own.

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

-- ── Small helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
-- A customer with a package running (their own or shared with them), a membership, or loyalty at the salon: they have a
-- card, and its link goes on their receipts.
create function public.customer_has_prepaid(p_customer uuid, p_date date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from customer_packages k
                 where k.status = 'active' and (k.valid_until is null or k.valid_until >= p_date)
                   and (k.customer_id = p_customer
                        or (k.shareable and exists (select 1 from customer_package_users u
                                                    where u.customer_package_id = k.id and u.customer_id = p_customer))))
      or exists (select 1 from customer_memberships cm, lateral public.membership_state(cm.id, p_date) st
                 where cm.customer_id = p_customer and st.state <> 'cancelled')
      or exists (select 1 from customers c join loyalty_settings s on s.business_id = c.business_id
                 where c.id = p_customer and (s.stamps_on or s.points_on))
$$;
revoke execute on function public.customer_has_prepaid(uuid, date) from public, anon, authenticated;

-- The links a sale's receipt carries, read live (never frozen with it): the customer's card, unless the branch turned
-- it off, and the page of each gift card sold on it. A card given a new code since is left out: an old receipt must
-- not lead to the new code.
create function public.receipt_links_of(p_sale uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'card', (select k.token from customer_cards k
             where k.customer_id = public.customer_now(s.business_id, s.customer_id) and k.replaced_at is null
               and coalesce(b.settings ->> 'card_on_receipts', 'true') <> 'false'
               and public.customer_has_prepaid(k.customer_id, public.branch_today(s.branch_id))),
    'gift_cards', coalesce((select jsonb_agg(jsonb_build_object('code', g.code, 'token', g.token) order by g.created_at, g.id)
                            from gift_cards g where g.sale_id = s.id and g.status = 'active'
                              and not exists (select 1 from gift_card_links x where x.gift_card_id = g.id)), '[]'::jsonb))
  from sales s join branches b on b.id = s.branch_id where s.id = p_sale
$$;
revoke execute on function public.receipt_links_of(uuid) from public, anon, authenticated;

-- The same for the signed-in person's receipt (print, PDF, WhatsApp); makes the customer's card link when they have
-- none yet. A stylist: their own sales.
create function public.receipt_links(p_sale uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sales;
  m members;
  v_customer uuid;
begin
  select * into s from sales where id = p_sale;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(s.branch_id, 'receipts');
  if public.role_level(m.role, 'receipts') = 'own' and s.created_by is distinct from m.id
     and not exists (select 1 from employees e where e.member_id = m.id
                     and (e.id = s.employee_id
                          or e.id in (select employee_id from sale_lines where sale_id = s.id))) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_customer := public.customer_now(s.business_id, s.customer_id);
  if v_customer is not null and public.customer_has_prepaid(v_customer, public.branch_today(s.branch_id)) then
    insert into customer_cards (business_id, customer_id, created_by) values (s.business_id, v_customer, m.id)
    on conflict (customer_id) where replaced_at is null do nothing;
  end if;
  return public.receipt_links_of(s.id);
end;
$$;
revoke execute on function public.receipt_links(uuid) from public, anon;
grant execute on function public.receipt_links(uuid) to authenticated;

-- Branch settings: the customer's card on receipts, on unless turned off.
select pg_temp.patch('public.update_branch(uuid, jsonb)',
  $o$'receipt_mode', 'tax_region', 'receipt_paper'];$o$,
  $n$'receipt_mode', 'tax_region', 'receipt_paper', 'card_on_receipts'];$n$,
  $o$  -- Customer receipt after a sale: none, a simple printed/shared receipt, or sent on WhatsApp.$o$,
  $n$  if v_settings ? 'card_on_receipts' and jsonb_typeof(v_settings -> 'card_on_receipts') <> 'boolean' then
    raise exception 'unknown_setting: card_on_receipts' using errcode = '22023';
  end if;
  -- Customer receipt after a sale: none, a simple printed/shared receipt, or sent on WhatsApp.$n$);

-- ── The sale ────────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.create_sale(jsonb)',
  -- A gift card past its last day.
  $o$    v_gift := coalesce((p #>> '{gift_card,amount_minor}')::bigint, 0);$o$,
  $n$    if v_card.expires_on < v_today then
      raise exception 'gift_card_expired' using errcode = '22023';
    end if;
    v_gift := coalesce((p #>> '{gift_card,amount_minor}')::bigint, 0);$n$,
  -- A package sold keeps its terms.
  $o$starts_on, valid_until, shareable, all_branches, branch_ids, created_by)
    values (b.business_id, v_branch, v_pkg.id,$o$,
  $n$starts_on, valid_until, shareable, all_branches, branch_ids, created_by, terms)
    values (b.business_id, v_branch, v_pkg.id,$n$,
  $o$            array(select branch_id from package_branches where package_id = v_pkg.id), m.id)$o$,
  $n$            array(select branch_id from package_branches where package_id = v_pkg.id), m.id, v_pkg.terms)$n$,
  -- A gift card sold: who it is from and for, the message, and its last day when the salon has one. Its line is still
  -- where the app sent it (joining fees are added after the last).
  $o$    insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id, created_by)
    values (b.business_id, v_branch, gl.gift_code, gl.net, gl.net, v_sale, v_customer.id, m.id)$o$,
  $n$    insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id, created_by,
                            from_name, recipient_name, message, expires_on)
    values (b.business_id, v_branch, gl.gift_code, gl.net, gl.net, v_sale, v_customer.id, m.id,
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'from']), 60), ''),
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'to']), 60), ''),
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'message']), 200), ''),
            public.package_valid_until(v_today, bu.gift_card_months))$n$,
  -- A visit: a service done, also one paid by a package or a membership. Any purchase keeps points alive.
  $o$    update customers set visit_count = visit_count + 1, last_visit_at = now() where id = v_customer.id;$o$,
  $n$    if exists (select 1 from _sale_lines where kind in ('service', 'package_use', 'membership_use')
                                             or (kind = 'custom' and cat is distinct from 'product')) then
      update customers set visit_count = visit_count + 1, last_visit_at = now() where id = v_customer.id;
    end if;
    update customers set last_purchase_at = now() where id = v_customer.id;$n$,
  -- What the receipt says about what is left.
  $o$    'packages', (select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'valid_until', k.valid_until,$o$,
  $n$    'packages', (select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'valid_until', k.valid_until,
                   'terms', k.terms,$n$,
  $o$'due_on', x.paid_until, 'visits_left', st.visits_left, 'terms', x.terms) order by x.created_at)$o$,
  $n$'due_on', x.paid_until, 'visits_left', st.visits_left, 'terms', x.terms,
                      'price_minor', x.monthly_price_minor) order by x.created_at)$n$,
  $o$                     'used', v_points_use, 'used_minor', v_points_minor) end));$o$,
  $n$                     'used', v_points_use, 'used_minor', v_points_minor, 'reward_points', ls.points_reward_points,
                     'reward_minor', ls.points_reward_minor, 'min', ls.points_min) end));
  if v_customer.id is not null and public.customer_has_prepaid(v_customer.id, v_today) then
    insert into customer_cards (business_id, customer_id, created_by) values (b.business_id, v_customer.id, m.id)
    on conflict (customer_id) where replaced_at is null do nothing;
  end if;
  if v_gift > 0 then
    v_snapshot := v_snapshot || jsonb_build_object('gift_card_left', v_card.balance_minor - v_gift);
  end if;
  if v_gift_sold > 0 then
    v_snapshot := v_snapshot || jsonb_build_object('gift_cards_sold',
      (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', g.code, 'amount_minor', g.initial_minor,
                                                             'expires_on', g.expires_on)) order by sl.idx)
       from _sale_lines sl join gift_cards g on g.id = sl.gift_card_id where sl.kind = 'gift_card'));
    -- The app also gets each card's private link; it is not kept with the receipt.
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', g.code, 'amount_minor', g.initial_minor,
                                                          'expires_on', g.expires_on, 'token', g.token)) order by sl.idx)
      into v_cards
    from _sale_lines sl join gift_cards g on g.id = sl.gift_card_id where sl.kind = 'gift_card';
  end if;$n$);

-- Points end after the salon's months without a purchase (they were counted from the last visit, when every purchase
-- was one).
select pg_temp.patch('public.loyalty_balance(uuid, date, boolean)',
  $o$  v_last := greatest((c.last_visit_at at time zone 'UTC')::date,$o$,
  $n$  v_last := greatest((c.last_visit_at at time zone 'UTC')::date, (c.last_purchase_at at time zone 'UTC')::date,$n$);

select pg_temp.patch('public.merge_customers(uuid, uuid, uuid)',
  $o$    last_visit_at = greatest(k.last_visit_at, d.last_visit_at),$o$,
  $n$    last_visit_at = greatest(k.last_visit_at, d.last_visit_at),
    last_purchase_at = greatest(k.last_purchase_at, d.last_purchase_at),$n$);

-- A customer's personal details deleted: the names and message on gift cards they bought go too. The cards still work.
select pg_temp.patch('public.delete_customer(uuid, uuid, text)',
  $o$  delete from customer_notes where customer_id = c.id;$o$,
  $n$  delete from customer_notes where customer_id = c.id;
  update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;$n$);
select pg_temp.patch('public.admin_person_erase(uuid, text, uuid, text, text)',
  $o$    delete from customer_notes where customer_id = c.id;$o$,
  $n$    delete from customer_notes where customer_id = c.id;
    update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;$n$);

-- ── The shared receipt ──────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.public_receipt(text)',
  $o$      'review_link', s.review_link,$o$,
  $n$      'review_link', s.review_link, 'links', public.receipt_links_of(s.id),$n$,
  $o$          'discount_minor', l.discount_minor, 'net_minor', l.net_minor,$o$,
  $n$          'package_terms', case when l.kind = 'package'
                                then (select x.terms from customer_packages x where x.id = l.customer_package_id) end,
          'discount_minor', l.discount_minor, 'net_minor', l.net_minor,$n$);

-- ── Gift cards ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- The customer's own balance: not cards bought for someone else, nor cards past their last day.
create or replace function public.customer_gift_balance(p_customer uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(g.balance_minor), 0)::bigint from gift_cards g
  where g.customer_id = p_customer and g.status = 'active' and g.recipient_name is null
    and (g.expires_on is null or g.expires_on >= public.branch_today(g.branch_id))
$$;

select pg_temp.patch('public.gift_card_balance(uuid, text)',
  $o$'status', c.status, 'created_at', c.created_at);$o$,
  $n$'status', c.status, 'created_at', c.created_at, 'expires_on', c.expires_on,
                            'expired', coalesce(c.expires_on < public.branch_today(p_branch), false));$n$);

-- The gift card's page, for whoever holds its link (no sign-in). Null: unknown link; {gone: true}: replaced.
create function public.public_gift_card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g gift_cards;
  b branches;
  bu businesses;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select * into g from gift_cards where token = p_token;
  if g.id is null then
    if exists (select 1 from gift_card_links where token = p_token) then
      return jsonb_build_object('gone', true);
    end if;
    return null;
  end if;
  select * into b from branches where id = g.branch_id;
  select * into bu from businesses where id = g.business_id;
  return jsonb_strip_nulls(jsonb_build_object(
    'salon', jsonb_build_object('name', bu.name, 'branch_name', b.name, 'logo_path', b.logo_path, 'phone', b.phone),
    'language', b.receipt_language,
    'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'code', case when g.status = 'active' then g.code end,
    'initial_minor', g.initial_minor, 'left_minor', g.balance_minor,
    'state', case when g.status <> 'active' then 'cancelled' when g.balance_minor = 0 then 'used_up'
                  when g.expires_on < public.branch_today(g.branch_id) then 'expired' else 'active' end,
    'sold_on', (select business_date from sales where id = g.sale_id), 'expires_on', g.expires_on,
    'from', g.from_name, 'to', g.recipient_name, 'message', g.message));
end;
$$;
revoke execute on function public.public_gift_card(text) from public;
grant execute on function public.public_gift_card(text) to anon, authenticated;

-- "New Code And Link" (owner, manager): the money stays on the card; the old code and link stop working.
create function public.gift_card_new_code(p_card uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g gift_cards;
  m members;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into g from gift_cards where id = p_card for update;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(g.branch_id, 'manageGiftCards');
  if length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if g.status <> 'active' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  insert into gift_card_links (business_id, gift_card_id, code, token, replaced_by)
  values (g.business_id, g.id, g.code, g.token, m.id);
  update gift_cards set code = public.new_gift_card_code(g.business_id),
    token = translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_')
  where id = g.id returning * into g;
  -- The log names the card by its last four letters: the code itself is as good as money.
  perform public.write_audit(g.business_id, g.branch_id, m.id, 'update', 'gift_card', g.id,
    'Gave a gift card a new code, now ending ' || right(g.code, 4) || ': ' || v_reason);
  return jsonb_build_object('code', g.code, 'token', g.token);
end;
$$;

-- A later last day, or none (owner only). A card past its day works again.
create function public.gift_card_extend(p_card uuid, p_until date, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  g gift_cards;
  m members;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into g from gift_cards where id = p_card for update;
  if g.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(g.branch_id, 'managePrepaid');
  if length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if g.status <> 'active' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if g.expires_on is null or p_until <= greatest(g.expires_on, public.branch_today(g.branch_id) - 1) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  update gift_cards set expires_on = p_until where id = g.id;
  perform public.write_audit(g.business_id, g.branch_id, m.id, 'update', 'gift_card', g.id,
    case when p_until is null then 'Removed the end date of the gift card ending ' || right(g.code, 4) || ': ' || v_reason
         else 'Extended the gift card ending ' || right(g.code, 4) || ' to ' || to_char(p_until, 'DD Mon YYYY')
              || ': ' || v_reason end);
end;
$$;

-- How long new gift cards last (owner only); null: they never end. Cards already sold keep what they have.
create function public.set_gift_card_months(p_business uuid, p_months int) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'managePrepaid');
begin
  if p_months is not null and p_months not between 1 and 120 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_months is not distinct from (select gift_card_months from businesses where id = p_business) then
    return;
  end if;
  update businesses set gift_card_months = p_months where id = p_business;
  perform public.write_audit(p_business, null, m.id, 'update', 'business', p_business,
    case when p_months is null then 'New gift cards never end'
         else 'New gift cards last ' || p_months || ' months' end);
end;
$$;
revoke execute on function public.gift_card_new_code(uuid, text), public.gift_card_extend(uuid, date, text),
  public.set_gift_card_months(uuid, int) from public, anon;
grant execute on function public.gift_card_new_code(uuid, text), public.gift_card_extend(uuid, date, text),
  public.set_gift_card_months(uuid, int) to authenticated;

-- ── The customer's page, booking link and card ──────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.customer_balances(uuid, uuid)',
  $o$    'number', c.number,$o$,
  $n$    'number', c.number,
    -- Known when they booked online: the card's WhatsApp message goes out in it.
    'language', c.language,
    'gifts_bought', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'to', g.recipient_name,
                                'initial_minor', g.initial_minor, 'left_minor', g.balance_minor, 'created_at', g.created_at)
                              order by g.created_at desc, g.id)
                              from gift_cards g where g.customer_id = c.id and g.status = 'active'
                                and g.recipient_name is not null), '[]'),$n$,
  $o$        'starts_on', k.starts_on, 'valid_until', k.valid_until, 'paid_minor', k.paid_minor,$o$,
  $n$        'starts_on', k.starts_on, 'valid_until', k.valid_until, 'terms', k.terms, 'paid_minor', k.paid_minor,$n$);
select pg_temp.patch('public.public_balances(uuid, uuid)',
  $o$'due_on', cm.paid_until, 'visits_left', st.visits_left) order by cm.created_at)$o$,
  $n$'due_on', cm.paid_until, 'visits_left', st.visits_left,
                      'price_minor', cm.monthly_price_minor) order by cm.created_at)$n$);

-- The card, as in migration 173, plus every running membership and package. `membership` stays the first of them, so a
-- card open on an older version of the page still works. kind: membership, loyalty, or package when a package is all
-- they have.
create or replace function public.public_card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  k customer_cards;
  c customers;
  bu businesses;
  b branches;
  s loyalty_settings;
  lb record;
  v_today date;
  v_loyal boolean;
  v_members jsonb;
  v_packages jsonb;
  v_branch uuid;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select * into k from customer_cards where token = p_token;
  if k.id is null then
    return null;
  end if;
  if k.replaced_at is not null then
    return jsonb_build_object('gone', true);
  end if;
  select * into c from customers where id = public.customer_now(k.business_id, k.customer_id);
  if c.id is null then
    return jsonb_build_object('gone', true);
  end if;
  select * into bu from businesses where id = c.business_id;
  v_today := public.business_today(bu.id);
  select jsonb_agg(x.j order by x.o, x.created_at desc), (array_agg(x.branch_id order by x.o, x.created_at desc))[1]
    into v_members, v_branch
  from (select cm.created_at, cm.branch_id,
               case y.state when 'active' then 0 when 'held' then 1 when 'grace' then 2 else 3 end as o,
               jsonb_build_object(
                 'name', cm.name, 'benefit', cm.benefit, 'starts_on', cm.starts_on,
                 'state', case when y.state = 'active' and cm.status = 'active'
                                    and cm.paid_until between v_today and v_today + 7 then 'due_soon' else y.state end,
                 'held_until', public.membership_held_until(cm.id, v_today),
                 'visits_per_month', cm.visits_per_month, 'visits_left', y.visits_left, 'percent_bps', cm.percent_bps,
                 'due_on', case when cm.status = 'active' then cm.paid_until end,
                 'price_minor', case when cm.status = 'active' then cm.monthly_price_minor end,
                 'cancelled', cm.status = 'cancelled',
                 'terms', cm.terms) as j
        from customer_memberships cm, lateral public.membership_state(cm.id, v_today) y
        where cm.customer_id = c.id and y.state <> 'cancelled') x;
  select jsonb_agg(jsonb_build_object('name', p.name, 'valid_until', p.valid_until, 'terms', p.terms,
                     'shared', p.customer_id <> c.id,
                     'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'sessions', i.sessions,
                                                                   'left', i.sessions - i.used - i.refunded - i.expired)
                                                order by i.name)
                               from customer_package_items i where i.customer_package_id = p.id))
                   order by p.valid_until nulls last, p.created_at)
    into v_packages
  from customer_packages p
  where p.business_id = bu.id and p.status = 'active' and (p.valid_until is null or p.valid_until >= v_today)
    and (p.customer_id = c.id or (p.shareable and exists (select 1 from customer_package_users u
                                                          where u.customer_package_id = p.id and u.customer_id = c.id)));
  select * into b from branches where id = coalesce(v_branch,
    (select branch_id from sales where customer_id = c.id order by created_at desc limit 1),
    (select id from branches where business_id = bu.id order by created_at, id limit 1));
  select * into s from loyalty_settings where business_id = bu.id;
  v_loyal := s.business_id is not null and (s.stamps_on or s.points_on);
  select * into lb from public.loyalty_balance(c.id, v_today);
  return jsonb_strip_nulls(jsonb_build_object(
    'kind', case when v_members is not null then 'membership' when v_packages is not null and not v_loyal then 'package'
                 else 'loyalty' end,
    'salon', jsonb_build_object('name', bu.name, 'branch_name', b.name, 'logo_path', b.logo_path, 'phone', b.phone),
    'language', b.receipt_language,
    'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', (select number_format from tax_country_profiles where country_code = bu.country_code),
    'today', v_today,
    'customer', jsonb_build_object('name', c.name, 'number', c.number),
    'membership', v_members -> 0,
    'memberships', v_members,
    'packages', v_packages,
    'stamps', case when v_loyal and s.stamps_on then jsonb_build_object('have', lb.stamps, 'needed', s.stamps_needed,
                     'reward', s.stamp_reward, 'reward_bps', s.stamp_reward_bps) end,
    'points', case when v_loyal and s.points_on then jsonb_build_object('have', lb.points, 'min', s.points_min,
                     'reward_points', s.points_reward_points, 'reward_minor', s.points_reward_minor) end,
    'gift_card_minor', nullif(public.customer_gift_balance(c.id), 0)));
end;
$$;
