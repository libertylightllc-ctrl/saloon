-- Release 5B, opening balances, file 3 of 3: Undo, Cancel Balance, and the old code at checkout.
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

-- ── Undo ────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- Nothing is erased: an unused card or package is cancelled, a count that hasn't moved is taken out by an opposite
-- movement, and one opposite entry goes in the books, today. Whatever was used stays and is listed. Customers a balance
-- file added stay too, so the corrected file finds them again.
create function public.undo_balances(i imports, p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g gift_cards;
  k customer_packages;
  s record;
  v_value bigint := 0;
  v_gone int := 0;
  v_kept int := 0;
  v_items uuid[];
begin
  if i.kind = 'gift_cards' then
    for g in select * from gift_cards where import_id = i.id and status = 'active' order by id for update loop
      if g.balance_minor < g.initial_minor or exists (select 1 from gift_card_uses u where u.gift_card_id = g.id)
         or exists (select 1 from sales x where x.gift_card_id = g.id) then
        update import_rows set kept = 'used' where import_id = i.id and table_name = 'gift_cards' and record_id = g.id;
        v_kept := v_kept + 1;
        continue;
      end if;
      insert into gift_card_uses (gift_card_id, business_id, amount_minor, created_by) values (g.id, g.business_id, -g.balance_minor, p_member);
      update gift_cards set status = 'cancelled', balance_minor = 0 where id = g.id;
      v_value := v_value + g.balance_minor;
      v_gone := v_gone + 1;
    end loop;
  elsif i.kind = 'packages' then
    for k in select * from customer_packages where import_id = i.id and status <> 'cancelled' order by id for update loop
      if k.status <> 'active' or exists (select 1 from sale_lines x where x.customer_package_id = k.id)
         or exists (select 1 from customer_package_items y where y.customer_package_id = k.id and y.used + y.refunded + y.expired > 0) then
        update import_rows set kept = 'used' where import_id = i.id and table_name = 'customer_packages' and record_id = k.id;
        v_kept := v_kept + 1;
        continue;
      end if;
      update customer_package_items set refunded = sessions where customer_package_id = k.id;
      update customer_packages set status = 'cancelled', ended_on = public.branch_today(i.branch_id) where id = k.id;
      v_value := v_value + k.value_minor;
      v_gone := v_gone + 1;
    end loop;
  else
    for s in select m.*, x.value_minor, l.qty as level, t.avg_unit_cost_minor as avg_cost
             from stock_movements m
             join import_rows x on x.import_id = i.id and x.table_name = 'inventory_items' and x.record_id = m.item_id and x.result <> 'same'
             join inventory_items t on t.id = m.item_id
             join stock_levels l on l.item_id = m.item_id and l.branch_id = m.branch_id
             where m.ref_type = 'import' and m.ref_id = i.id order by m.item_id for update of l, t loop
      -- Still exactly as it was counted: the same quantity and cost, and nothing else happened to it in this branch.
      if s.level <> s.qty_delta or s.avg_cost <> s.unit_cost_minor
         or exists (select 1 from stock_movements z where z.item_id = s.item_id and z.branch_id = s.branch_id and z.id <> s.id
                    and not (z.ref_type is not distinct from 'import_undo')
                    and not (z.ref_type is not distinct from 'import'
                             and exists (select 1 from stock_movements r where r.item_id = z.item_id and r.branch_id = z.branch_id
                                         and r.ref_type = 'import_undo' and r.ref_id = z.ref_id))) then
        update import_rows set kept = 'used' where import_id = i.id and table_name = 'inventory_items' and record_id = s.item_id;
        v_kept := v_kept + 1;
        continue;
      end if;
      insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id, created_by)
      values (s.business_id, s.branch_id, s.item_id, -s.qty_delta, 'reversal', s.unit_cost_minor, 'import_undo', i.id, p_member);
      delete from stock_levels where item_id = s.item_id and branch_id = s.branch_id;
      v_value := v_value + s.value_minor;
      v_gone := v_gone + 1;
    end loop;
    -- Products this file made, that nothing else uses and that have no stock anywhere: off the list (their history stays).
    v_items := array(select x.record_id from import_rows x where x.import_id = i.id and x.table_name = 'inventory_items'
                     and x.result = 'added' and x.kept is null);
    update inventory_items set active = false
    where id = any (v_items) and not id = any (public.rows_used('inventory_items'::regclass, v_items, array['stock_movements']));
  end if;
  perform public.post_journal(i.business_id, i.branch_id, public.branch_today(i.branch_id), 'import_undo', i.id,
    case i.kind when 'stock' then 'Undid opening stock from a file' when 'gift_cards' then 'Undid opening gift card balances'
                else 'Undid opening package balances' end, p_member,
    case i.kind when 'stock' then jsonb_build_array(jsonb_build_object('account', 'owner_equity', 'debit', v_value),
                                                    jsonb_build_object('account', 'inventory', 'credit', v_value))
                else jsonb_build_array(jsonb_build_object('account', case i.kind when 'gift_cards' then 'gift_cards'
                                                                                 else 'prepaid_customers' end, 'debit', v_value),
                                       jsonb_build_object('account', 'owner_equity', 'credit', v_value)) end);
  return jsonb_build_object(i.kind, v_gone, 'value_minor', v_value, 'kept', v_kept);
end;
$$;

select pg_temp.patch('public.import_undo(uuid)',
  $o$  delete from old_visits where import_id = i.id;
$o$, $n$  if i.kind in ('stock', 'gift_cards', 'packages') then
    v_removed := public.undo_balances(i, m.id);
    update imports set status = 'undone', undone_at = now(), counts = counts || jsonb_build_object('undo', v_removed) where id = i.id;
    perform set_config('saloqo.quiet', 'off', true);
    perform public.import_tell(i);
    perform public.write_audit(i.business_id, i.branch_id, m.id, 'undo', 'import', i.id,
      'Undid an import; records in use that stayed: ' || (v_removed ->> 'kept'), i.counts, v_removed);
    return v_removed;
  end if;

  delete from old_visits where import_id = i.id;
$n$);
select pg_temp.patch('public.import_kept(uuid)',
  $o$coalesce(c.name, s.name, g.name, a.customer_name), x.kept$o$,
  $n$coalesce(c.name, s.name, g.name, a.customer_name, t.name, '…' || right(gc.code, 4),
                                                       (select cu.name || ' · ' || cp.name from customers cu where cu.id = cp.customer_id)), x.kept$n$,
  $o$    left join appointments a on x.table_name = 'appointments' and a.id = x.record_id
$o$, $n$    left join appointments a on x.table_name = 'appointments' and a.id = x.record_id
    left join inventory_items t on x.table_name = 'inventory_items' and t.id = x.record_id
    left join gift_cards gc on x.table_name = 'gift_cards' and gc.id = x.record_id
    left join customer_packages cp on x.table_name = 'customer_packages' and cp.id = x.record_id
$n$);

-- ── Cancel Balance ──────────────────────────────────────────────────────────────────────────────────────────────────
-- The owner ends what is left on a balance that came from a file, at any time and with a reason. Money given back is typed
-- in and booked as paid out. What it differs from the balance goes to Owner's Equity, where the balance came from: never to
-- sales, tax or profit. Both rows stay; only their state changes.
create function public.cancel_opening_balance(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_member(v_branch, array['owner']::member_role[]);
  v_reason text := btrim(coalesce(p ->> 'reason', ''));
  v_method payment_method := nullif(p ->> 'method', '')::payment_method;
  v_back bigint;
  v_value bigint;
  v_most bigint;
  v_what text;
  v_account text;
  v_currency text := (select currency from businesses where id = m.business_id);
  g gift_cards;
  k customer_packages;
begin
  if length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  elsif coalesce(nullif(p ->> 'given_back_minor', ''), '0') !~ '^\d{1,12}$' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_back := coalesce(nullif(p ->> 'given_back_minor', ''), '0')::bigint;
  if v_back > 0 and (v_method is null or v_method = 'bank') then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  if nullif(p ->> 'gift_card_id', '') is not null then
    select * into g from gift_cards where id = (p ->> 'gift_card_id')::uuid and business_id = m.business_id for update;
    if g.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    elsif g.import_id is null then
      raise exception 'not_opening_balance' using errcode = '22023';   -- sold in Saloqo: refund its sale
    elsif g.status <> 'active' or g.balance_minor = 0 then
      raise exception 'nothing_left' using errcode = '22023';
    elsif v_back > g.balance_minor then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_value := g.balance_minor;
    v_account := 'gift_cards';
    v_what := 'the gift card ending ' || right(g.code, 4);
    insert into gift_card_uses (gift_card_id, business_id, amount_minor, created_by) values (g.id, g.business_id, -g.balance_minor, m.id);
    update gift_cards set status = 'cancelled', balance_minor = 0 where id = g.id;
  else
    select * into k from customer_packages where id = nullif(p ->> 'customer_package_id', '')::uuid and business_id = m.business_id for update;
    if k.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    elsif k.import_id is null then
      raise exception 'not_opening_balance' using errcode = '22023';
    elsif k.status <> 'active' then
      raise exception 'nothing_left' using errcode = '22023';
    end if;
    perform 1 from customer_package_items where customer_package_id = k.id for update;
    -- The value left, and the most that may be given back: that value with tax at the rate of the package's own branch.
    select coalesce(sum(x.v), 0), coalesce(sum(public.with_tax(k.branch_id, x.v, s.tax_category)), 0) into v_value, v_most
    from (select service_id, public.sessions_value(value_minor, sessions, used + refunded + expired, sessions - used - refunded - expired) as v
          from customer_package_items where customer_package_id = k.id) x join services s on s.id = x.service_id;
    if v_back > v_most then
      raise exception 'too_much_given_back: %', v_most using errcode = '22023';
    end if;
    v_account := 'prepaid_customers';
    v_what := 'package ' || k.name || ' of ' || (select name from customers where id = k.customer_id);
    update customer_package_items set refunded = sessions - used - expired where customer_package_id = k.id;
    update customer_packages set status = 'cancelled', ended_on = public.branch_today(v_branch) where id = k.id;
  end if;
  perform public.post_journal(m.business_id, v_branch, public.branch_today(v_branch), 'balance_cancel', coalesce(g.id, k.id),
    case when g.id is not null then 'Cancelled an opening gift card balance' else 'Cancelled an opening package balance' end, m.id,
    jsonb_build_array(jsonb_build_object('account', v_account, 'debit', v_value),
                      jsonb_build_object('account', 'owner_equity', 'debit', greatest(v_back - v_value, 0)),
                      jsonb_build_object('account', 'owner_equity', 'credit', greatest(v_value - v_back, 0)),
                      jsonb_build_object('account', case when v_back > 0 then public.method_account(v_method) else 'cash' end, 'credit', v_back)));
  perform public.write_audit(m.business_id, v_branch, m.id, 'cancel', case when g.id is not null then 'gift_card' else 'customer_package' end,
    coalesce(g.id, k.id), 'Cancelled ' || v_what || ' · ' || public.fmt_money(v_value, v_currency) || ' left, '
      || public.fmt_money(v_back, v_currency) || ' given back: ' || v_reason, null,
    jsonb_build_object('value_minor', v_value, 'given_back_minor', v_back, 'method', case when v_back > 0 then v_method end));
  return jsonb_build_object('value_minor', v_value, 'given_back_minor', v_back);
end;
$$;

-- ── The old code at checkout ────────────────────────────────────────────────────────────────────────────────────────
-- The only change to the sale: where the card is looked up. The card is locked and checked as today.
select pg_temp.patch('public.create_sale(jsonb)',
  $o$    where business_id = b.business_id and code = upper(btrim(p #>> '{gift_card,code}')) for update;$o$,
  $n$    where business_id = b.business_id and id = public.gift_card_find(b.business_id, p #>> '{gift_card,code}')
      and upper(btrim(regexp_replace(p #>> '{gift_card,code}', '\s+', ' ', 'g'))) in (code, old_code) for update;$n$);
select pg_temp.patch('public.gift_card_balance(uuid, text)',
  $o$where business_id = m.business_id and code = upper(btrim(coalesce(p_code, '')));$o$,
  $n$where id = public.gift_card_find(m.business_id, p_code);$n$,
  $o$jsonb_build_object('code', c.code,$o$, $n$jsonb_build_object('code', c.code, 'old_code', c.old_code,$n$);

revoke execute on function public.undo_balances(imports, uuid), public.cancel_opening_balance(jsonb) from public, anon, authenticated;
grant execute on function public.cancel_opening_balance(jsonb) to authenticated;
