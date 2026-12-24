-- Release 5B, opening balances, file 2 of 3: the three new kinds of file. Each 200 rows are saved together with their one
-- balanced entry in the books, so the books are right at every moment. Sales, profit and the cash drawer don't move.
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

-- ── Before a file starts ────────────────────────────────────────────────────────────────────────────────────────────
-- The owner's answers for the whole file, checked. Only the owner (never the Saloqo team), with a plan that has the
-- feature. The tax tick is kept with the import and in Changes. Files of part 5A have no such answers.
create function public.import_options(p jsonb, p_branch uuid, p_kind text, p_request uuid, p_mark text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_business uuid := (select business_id from branches where id = p_branch);
  v_feature text := case p_kind when 'stock' then 'stock' when 'gift_cards' then 'gift_cards' when 'packages' then 'packages' end;
  o jsonb := case when jsonb_typeof(p -> 'options') = 'object' then p -> 'options' else '{}' end;
  v_charged boolean;
  v_checked boolean := coalesce((o ->> 'tax_checked')::boolean, false);
begin
  if v_feature is null then
    return '{}';
  end if;
  if p_request is not null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.require_plan(v_business);
  if public.plan_locks_apply() and not public.plan_has(v_business, v_feature) then
    raise exception 'plan_feature: %', v_feature using errcode = 'PT402';
  end if;
  -- The very same file again would count everything twice. Undo it first, or correct the file.
  if p_mark is not null and exists (select 1 from imports x where x.business_id = v_business and x.kind = p_kind and x.status = 'done'
                                    and x.file_mark = p_mark and (p_kind <> 'stock' or x.branch_id = p_branch)) then
    raise exception 'file_already_in' using errcode = '22023';
  end if;
  if p_kind = 'stock' then
    return '{}';
  end if;
  -- "Was tax already charged?" Asked only of a salon that charges tax. A package whose tax was not charged yet, or a gift
  -- card whose tax was, needs the owner's tick "I checked this with my accountant".
  if public.tax_compute(p_branch, public.branch_today(p_branch), '[]') ->> 'mode' = 'tax' then
    v_charged := (o ->> 'tax_charged')::boolean;
    if v_charged is null then
      raise exception 'tax_answer_required' using errcode = '22023';
    elsif v_charged = (p_kind = 'gift_cards') and not v_checked then
      raise exception 'tax_check_required' using errcode = '22023';
    end if;
  end if;
  if p_kind = 'gift_cards' then
    if coalesce(o ->> 'names', 'holder') not in ('holder', 'buyer') then
      raise exception 'invalid_import' using errcode = '22023';
    end if;
    return jsonb_strip_nulls(jsonb_build_object('names', coalesce(o ->> 'names', 'holder'), 'tax_charged', v_charged,
                                                'tax_checked', v_checked));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('with_tax', coalesce((o ->> 'with_tax')::boolean, false),
    'all_branches', coalesce((o ->> 'all_branches')::boolean, true), 'tax_charged', v_charged, 'tax_checked', v_checked));
end;
$$;

select pg_temp.patch('public.import_start(jsonb)',
  $o$  i imports;
begin$o$, $n$  i imports;
  v_options jsonb;
begin$n$,
  $o$  if v_kind not in ('customers', 'services', 'bookings') or$o$,
  $n$  if v_kind not in ('customers', 'services', 'bookings', 'stock', 'gift_cards', 'packages') or$n$,
  $o$  select * into i from imports x where x.business_id = a.business and x.status = 'running';$o$,
  $n$  v_options := public.import_options(p, v_branch, v_kind, v_request, v_mark);
  select * into i from imports x where x.business_id = a.business and x.status = 'running';$n$,
  $o$i.rows_total = (p ->> 'rows')::int
$o$, $n$i.rows_total = (p ->> 'rows')::int and i.options = v_options
$n$,
  $o$rows_total, file_mark, offers_ok, created_by)$o$, $n$rows_total, file_mark, offers_ok, options, created_by)$n$,
  $o$coalesce((p ->> 'offers_ok')::boolean, false), a.member)$o$,
  $n$coalesce((p ->> 'offers_ok')::boolean, false), v_options, a.member)$n$);

-- What the matching screen needs: each service with its price before tax (the suggestion for a package visit).
create function public.import_balance_lists(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  t jsonb := public.tax_compute(p_branch, public.branch_today(p_branch), '[]');
begin
  return jsonb_build_object('charges_tax', t ->> 'mode' = 'tax',
    'currency', (select currency from businesses where id = m.business_id), 'today', public.branch_today(p_branch),
    'branches', (select count(*) from branches where business_id = m.business_id),
    'stock', public.plan_has(m.business_id, 'stock'), 'gift_cards', public.plan_has(m.business_id, 'gift_cards'),
    'packages', public.plan_has(m.business_id, 'packages'),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name,
                   'value_minor', case when (t ->> 'inclusive')::boolean
                                       then public.before_tax(p_branch, s.price_minor, s.tax_category) else s.price_minor end)
                   order by s.name), '[]'::jsonb)
                 from services s where s.business_id = m.business_id and s.status = 'active'));
end;
$$;

-- ── One row of each kind ────────────────────────────────────────────────────────────────────────────────────────────
create function public.import_date(p text) returns date
language plpgsql immutable set search_path = public as $$
begin
  if coalesce(p, '') = '' then
    return null;
  elsif p !~ '^\d{4}-\d\d-\d\d$' or not pg_input_is_valid(p, 'date') then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  return p::date;
end;
$$;

-- Stock: a product by its name. Already stocked in this branch: left alone ("use a stock count"). A product Saloqo knows
-- but never stocked gets the count and keeps its price and name. 0 on hand makes the product without a count.
create function public.import_stock(i imports, p_member uuid, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g'));
  v_qty numeric;
  v_cost numeric;
  v_price bigint;
  v_reorder numeric;
  v_kind text;
  v_unit text := coalesce(nullif(r ->> 'unit', ''), 'pcs');
  v_new boolean := false;
  v_value bigint;
  t inventory_items;
begin
  if v_name = '' then
    raise exception 'name_required' using errcode = '22023';
  elsif length(v_name) > 60 then
    raise exception 'name_too_long' using errcode = '22023';
  elsif coalesce(r ->> 'qty', '') !~ '^\d{1,9}(\.\d{1,3})?$' then
    raise exception 'invalid_qty' using errcode = '22023';
  elsif coalesce(r ->> 'sell_price_minor', '0') !~ '^\d{0,12}$' or coalesce(r ->> 'cost_minor', '0') !~ '^(\d{1,10}(\.\d{1,4})?)?$'
        or coalesce(r ->> 'reorder_level', '0') !~ '^(\d{1,9}(\.\d{1,3})?)?$' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_qty := (r ->> 'qty')::numeric;
  v_cost := nullif(r ->> 'cost_minor', '')::numeric;
  v_price := nullif(r ->> 'sell_price_minor', '')::bigint;
  v_reorder := coalesce(nullif(r ->> 'reorder_level', '')::numeric, 0);
  v_kind := coalesce(nullif(r ->> 'kind', ''), case when v_price is null then 'consumable' else 'retail' end);
  if v_kind not in ('consumable', 'retail') or v_unit not in ('pcs', 'ml', 'g', 'pairs') then
    raise exception 'invalid_rows' using errcode = '22023';
  elsif v_kind = 'retail' and v_price is null then
    raise exception 'price_required' using errcode = '22023';
  elsif v_qty > 0 and v_cost is null then
    raise exception 'cost_required' using errcode = '22023';   -- 0 is an answer; nothing is not
  end if;

  select * into t from inventory_items x where x.business_id = i.business_id and lower(x.name) = lower(v_name) for update;
  if exists (select 1 from import_rows x where x.import_id = i.id and x.table_name = 'inventory_items' and x.record_id = t.id) then
    raise exception 'twice_in_file' using errcode = '22023';
  end if;
  if t.id is not null and (v_qty = 0 and t.active or public.had_stock(t.id, i.branch_id)) then
    insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'inventory_items', t.id, 'same');
    return jsonb_build_object('result', 'same', 'item_id', t.id, 'name', t.name,
                              'reason', case when public.had_stock(t.id, i.branch_id) then 'in_stock_list' end);
  end if;
  if t.id is null then
    insert into inventory_items (business_id, name, kind, unit, reorder_level, sell_price_minor)
    values (i.business_id, v_name, v_kind::item_kind, v_unit, v_reorder, v_price) returning * into t;
    v_new := true;
  elsif not t.active then
    -- Switched off by an Undo: back on, with what this file says. Switched off by someone: that stays their choice.
    if not exists (select 1 from stock_movements s where s.item_id = t.id and s.ref_type = 'import_undo')
       and not exists (select 1 from import_rows x join imports y on y.id = x.import_id
                       where x.record_id = t.id and x.result = 'added' and y.status = 'undone') then
      raise exception 'item_off' using errcode = '22023';
    end if;
    update inventory_items set active = true, name = v_name, kind = v_kind::item_kind, unit = v_unit, reorder_level = v_reorder,
      sell_price_minor = v_price where id = t.id returning * into t;
    v_new := true;
  end if;
  if v_qty > 0 then
    -- One average cost per product, for all branches: with stock in another branch it keeps the cost it has, so what is
    -- in stock and what is in the books stay equal.
    if exists (select 1 from stock_levels l where l.item_id = t.id and l.branch_id <> i.branch_id and l.qty > 0) then
      v_cost := t.avg_unit_cost_minor;
    end if;
    -- Sold before it was ever stocked: those units are costed now, as the Opening Stock screen does.
    perform public.post_stock_recost(i.business_id, i.branch_id, 'opening_stock', i.id, p_member,
                                     public.stock_in(t.id, i.branch_id, v_qty, v_cost));
    insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id, created_by)
    values (i.business_id, i.branch_id, t.id, v_qty, 'opening', v_cost, 'import', i.id, p_member);
  end if;
  v_value := coalesce(round(v_qty * v_cost), 0)::bigint;
  insert into import_rows (import_id, row_no, table_name, record_id, result, value_minor)
  values (i.id, p_row, 'inventory_items', t.id, case when v_new then 'added' else 'filled' end, v_value);
  return jsonb_build_object('result', 'added', 'item_id', t.id, 'name', t.name, 'new', v_new, 'value_minor', v_value);
end;
$$;

-- A gift card: what is left on it, now. An old code in Saloqo's own format stays the card's code; any other is kept beside
-- a new one. No last day in the file: the card never ends.
create function public.import_gift_card(i imports, p_member uuid, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_old text := nullif(upper(btrim(regexp_replace(coalesce(r ->> 'code', ''), '\s+', ' ', 'g'))), '');
  v_until date := public.import_date(r ->> 'expires_on');
  v_person jsonb := case when jsonb_typeof(r -> 'customer') = 'object' then r -> 'customer' else '{}' end;
  v_someone boolean := btrim(concat(v_person ->> 'name', v_person ->> 'phone', v_person ->> 'email', v_person ->> 'decision')) <> '';
  v_balance bigint;
  v_customer uuid;
  v_from text;
  v_code text;
  c jsonb;
  g gift_cards;
begin
  if coalesce(r ->> 'balance_minor', '') !~ '^\d{1,12}$' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  v_balance := (r ->> 'balance_minor')::bigint;
  if v_balance = 0 then
    raise exception 'nothing_left' using errcode = '22023';
  elsif v_until < public.branch_today(i.branch_id) then
    raise exception 'already_ended' using errcode = '22023';
  elsif length(v_old) > 40 then
    raise exception 'code_too_long' using errcode = '22023';
  end if;
  if v_old is not null then
    select * into g from gift_cards x where x.id = public.gift_card_find(i.business_id, v_old) and x.status = 'active';
    if g.import_id = i.id then
      raise exception 'code_twice' using errcode = '22023';
    elsif g.id is not null then
      insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'gift_cards', g.id, 'same');
      return jsonb_build_object('result', 'same', 'gift_card_id', g.id, 'ending', right(g.code, 4));
    end if;
  end if;
  if v_someone and i.options ->> 'names' = 'buyer' then
    v_from := nullif(left(btrim(regexp_replace(coalesce(v_person ->> 'name', ''), '\s+', ' ', 'g')), 60), '');
  elsif v_someone then
    c := public.import_customer(i, p_member, p_row, v_person);
    if c ->> 'result' = 'ask' then
      return c;
    end if;
    v_customer := (c ->> 'customer_id')::uuid;
    -- No code to know it by: the same person with the same balance from another file is the same card, unless told otherwise.
    if v_old is null and r ->> 'decision' is distinct from 'new' then
      select * into g from gift_cards x where x.business_id = i.business_id and x.customer_id = v_customer and x.import_id <> i.id
        and x.status = 'active' and x.initial_minor = v_balance and x.old_code is null order by x.created_at, x.id limit 1;
      if g.id is not null then
        insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'gift_cards', g.id, 'same');
        return jsonb_build_object('result', 'same', 'gift_card_id', g.id, 'ending', right(g.code, 4), 'reason', 'balance_here');
      end if;
    end if;
  end if;
  if v_old ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$' and not exists (select 1 from gift_cards x where x.business_id = i.business_id and x.code = v_old)
     and not exists (select 1 from gift_card_links x where x.business_id = i.business_id and x.code = v_old) then
    v_code := v_old;
    v_old := null;
  else
    v_code := public.new_gift_card_code(i.business_id);
  end if;
  insert into gift_cards (business_id, branch_id, code, old_code, initial_minor, balance_minor, import_id, customer_id, from_name,
                          expires_on, created_by)
  values (i.business_id, i.branch_id, v_code, v_old, v_balance, v_balance, i.id, v_customer, v_from, v_until, p_member)
  returning * into g;
  insert into import_rows (import_id, row_no, table_name, record_id, result, value_minor)
  values (i.id, p_row, 'gift_cards', g.id, 'added', v_balance);
  return jsonb_build_object('result', 'added', 'gift_card_id', g.id, 'value_minor', v_balance, 'customer', c ->> 'result');
end;
$$;

-- A package: only the visits left, at their value before tax. Rows of one customer with the same package name and last day
-- are one package with several services.
create function public.import_package(i imports, p_member uuid, p_row int, r jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(regexp_replace(coalesce(r ->> 'name', ''), '\s+', ' ', 'g'));
  v_until date := public.import_date(r ->> 'valid_until');
  v_today date := public.branch_today(i.branch_id);
  v_n int;
  v_value bigint;
  v_customer uuid;
  c jsonb;
  s services;
  k customer_packages;
begin
  if coalesce(r ->> 'sessions', '') !~ '^\d{1,4}$' or (r ->> 'sessions')::int > 1000 then
    raise exception 'invalid_qty' using errcode = '22023';
  end if;
  v_n := (r ->> 'sessions')::int;
  if v_n = 0 then
    raise exception 'nothing_left' using errcode = '22023';
  elsif v_until < v_today then
    raise exception 'already_ended' using errcode = '22023';
  end if;
  select * into s from services x where x.id = nullif(r ->> 'service_id', '')::uuid and x.business_id = i.business_id and x.status = 'active';
  if s.id is null then
    raise exception 'service_unavailable' using errcode = '22023';
  end if;
  v_name := coalesce(nullif(v_name, ''), s.name);
  if length(v_name) > 60 then
    raise exception 'name_too_long' using errcode = '22023';
  end if;
  -- The file's amount is for all the visits left, with or without tax as the owner said. Without one: the price per visit
  -- the owner gave for this package, always before tax. 0 is an answer; nothing is not.
  if coalesce(r ->> 'value_minor', '') <> '' then
    if r ->> 'value_minor' !~ '^\d{1,12}$' then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_value := (r ->> 'value_minor')::bigint;
    if coalesce((i.options ->> 'with_tax')::boolean, false) then
      v_value := public.before_tax(i.branch_id, v_value, s.tax_category);
    end if;
  elsif coalesce(r ->> 'visit_minor', '') ~ '^\d{1,9}$' then
    v_value := (r ->> 'visit_minor')::bigint * v_n;
  else
    raise exception 'value_required' using errcode = '22023';
  end if;

  c := public.import_customer(i, p_member, p_row, case when jsonb_typeof(r -> 'customer') = 'object' then r -> 'customer' else '{}' end);
  if c ->> 'result' = 'ask' then
    return c;
  end if;
  v_customer := (c ->> 'customer_id')::uuid;
  -- Brought in by another file already: the same customer, name, last day, service and visits.
  if r ->> 'decision' is distinct from 'new' then
    select x.* into k from customer_packages x join customer_package_items y on y.customer_package_id = x.id
    where x.customer_id = v_customer and x.import_id <> i.id and x.status = 'active' and lower(x.name) = lower(v_name)
      and x.valid_until is not distinct from v_until and y.service_id = s.id and y.sessions = v_n
    order by x.created_at, x.id limit 1;
    if k.id is not null then
      insert into import_rows (import_id, row_no, table_name, record_id, result) values (i.id, p_row, 'customer_packages', k.id, 'same');
      return jsonb_build_object('result', 'same', 'customer_package_id', k.id, 'name', k.name, 'reason', 'balance_here');
    end if;
  end if;
  select * into k from customer_packages x
  where x.customer_id = v_customer and x.import_id = i.id and x.status = 'active' and lower(x.name) = lower(v_name)
    and x.valid_until is not distinct from v_until
    and not exists (select 1 from customer_package_items y where y.customer_package_id = x.id and (y.service_id = s.id or y.used > 0))
  order by x.created_at, x.id limit 1 for update;
  if k.id is null then
    insert into customer_packages (business_id, branch_id, customer_id, import_id, name, paid_minor, tax_minor, value_minor,
                                   starts_on, valid_until, shareable, all_branches, branch_ids, at_home, created_by)
    values (i.business_id, i.branch_id, v_customer, i.id, v_name, v_value, 0, v_value, v_today, v_until, false,
            coalesce((i.options ->> 'all_branches')::boolean, true),
            case when coalesce((i.options ->> 'all_branches')::boolean, true) then '{}'::uuid[] else array[i.branch_id] end,
            false, p_member)
    returning * into k;
  else
    update customer_packages set paid_minor = paid_minor + v_value, value_minor = value_minor + v_value where id = k.id;
  end if;
  insert into customer_package_items (customer_package_id, service_id, name, sessions, value_minor, tax_minor, tax_codes)
  values (k.id, s.id, s.name, v_n, v_value, 0, '[]');
  insert into import_rows (import_id, row_no, table_name, record_id, result, value_minor)
  values (i.id, p_row, 'customer_packages', k.id, 'added', v_value);
  return jsonb_build_object('result', 'added', 'customer_package_id', k.id, 'name', k.name, 'sessions', v_n, 'value_minor', v_value,
                            'customer', c ->> 'result');
end;
$$;

-- ── The books ───────────────────────────────────────────────────────────────────────────────────────────────────────
-- One balanced entry for the rows just saved: something owed (or stock), and the other side Owner's Equity.
create function public.book_import_rows(i imports, p_member uuid, p_done jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v bigint;
begin
  if i.kind not in ('stock', 'gift_cards', 'packages') then
    return;
  end if;
  select coalesce(sum(x.value_minor), 0) into v from import_rows x
  where x.import_id = i.id and x.row_no in (select (y ->> 'row')::int from jsonb_array_elements(p_done) y where y ->> 'result' = 'added');
  perform public.post_journal(i.business_id, i.branch_id, public.branch_today(i.branch_id),
    case i.kind when 'stock' then 'opening_stock' else 'opening_balance' end, i.id,
    case i.kind when 'stock' then 'Opening stock, from a file' when 'gift_cards' then 'Opening gift card balances'
                else 'Opening package balances' end, p_member,
    case i.kind when 'stock' then jsonb_build_array(jsonb_build_object('account', 'inventory', 'debit', v),
                                                    jsonb_build_object('account', 'owner_equity', 'credit', v))
                else jsonb_build_array(jsonb_build_object('account', 'owner_equity', 'debit', v),
                       jsonb_build_object('account', case i.kind when 'gift_cards' then 'gift_cards' else 'prepaid_customers' end,
                                          'credit', v)) end);
  if i.kind = 'stock' then
    update branches set settings = settings || '{"opening_stock_set": true}'
    where id = i.branch_id and settings ->> 'opening_stock_set' is distinct from 'true';
  end if;
end;
$$;

select pg_temp.patch('public.import_run(imports, uuid, jsonb)',
  $o$when 'bookings' then public.import_booking(i, p_member, v_row, r) end;$o$,
  $n$when 'bookings' then public.import_booking(i, p_member, v_row, r)
                             when 'stock' then public.import_stock(i, p_member, v_row, r)
                             when 'gift_cards' then public.import_gift_card(i, p_member, v_row, r)
                             when 'packages' then public.import_package(i, p_member, v_row, r) end;$n$);
select pg_temp.patch('public.import_rows_add(uuid, jsonb)',
  $o$  v_out := public.import_run(i, a.member, p_rows);
$o$, $n$  v_out := public.import_run(i, a.member, p_rows);
  perform public.book_import_rows(i, a.member, v_out);
$n$);
select pg_temp.patch('public.import_finish(uuid)',
  $o$when 'services' then 'services' else x.table_name end$o$,
  $n$when 'services' then 'services' when 'stock' then 'inventory_items'
                                                           when 'gift_cards' then 'gift_cards'
                                                           when 'packages' then 'customer_packages' else x.table_name end$n$,
  $o$    into v from import_rows x where x.import_id = i.id;
$o$, $n$    into v from import_rows x where x.import_id = i.id;
  if i.kind in ('stock', 'gift_cards', 'packages') then
    v := v || (select jsonb_build_object('value_minor', coalesce(sum(x.value_minor), 0),
        'products_added', count(*) filter (where x.table_name = 'inventory_items' and x.result = 'added'),
        'products_counted', count(*) filter (where x.table_name = 'inventory_items' and x.result in ('added', 'filled')),
        'gift_cards_added', count(*) filter (where x.table_name = 'gift_cards' and x.result = 'added'),
        'packages_added', count(distinct x.record_id) filter (where x.table_name = 'customer_packages' and x.result = 'added'))
      from import_rows x where x.import_id = i.id);
  end if;
$n$,
  $o$                   else 'bookings: '$o$,
  $n$                   when 'stock' then 'stock: ' || (v ->> 'products_counted') || ' products · '
                                       || public.fmt_money((v ->> 'value_minor')::bigint, (select currency from businesses where id = i.business_id))
                   when 'gift_cards' then 'gift cards: ' || (v ->> 'gift_cards_added') || ' · '
                                       || public.fmt_money((v ->> 'value_minor')::bigint, (select currency from businesses where id = i.business_id))
                   when 'packages' then 'packages: ' || (v ->> 'packages_added') || ' · '
                                       || public.fmt_money((v ->> 'value_minor')::bigint, (select currency from businesses where id = i.business_id))
                   else 'bookings: '$n$,
  $o$    || ', from ' || i.rows_total || ' rows'$o$,
  $n$    || ', from ' || i.rows_total || ' rows'
    || case when i.options @> '{"tax_checked": true}' then ' · tax checked with the accountant' else '' end$n$,
  $o$'offers_ok', i.offers_ok)$o$, $n$'offers_ok', i.offers_ok) || i.options$n$);
select pg_temp.patch('public.import_tell(imports)',
  $o$  elsif i.kind = 'bookings' then$o$,
  $n$  elsif i.kind = 'stock' then
    perform realtime.send(jsonb_build_object('table', 'inventory_items', 'op', 'UPDATE'), 'change', 'business:' || i.business_id, true);
    perform realtime.send(jsonb_build_object('table', 'stock_levels', 'op', 'UPDATE'), 'change', 'branch:' || i.branch_id, true);
  elsif i.kind = 'packages' then
    perform realtime.send(jsonb_build_object('table', 'customer_packages', 'op', 'UPDATE'), 'change', 'business:' || i.business_id, true);
  elsif i.kind = 'bookings' then$n$);

revoke execute on function public.import_options(jsonb, uuid, text, uuid, text), public.import_balance_lists(uuid), public.import_date(text),
  public.import_stock(imports, uuid, int, jsonb), public.import_gift_card(imports, uuid, int, jsonb),
  public.import_package(imports, uuid, int, jsonb), public.book_import_rows(imports, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_balance_lists(uuid) to authenticated;
