-- Release 5B, opening balances, file 1 of 3 (plan approved by the owner on 25 Dec 2026): where they are kept.
-- * A gift card or a package comes from a sale or from an import: always exactly one of the two.
-- * The old app's gift card code; a "cancelled" state for packages; what each imported row is worth in the books.
-- * What already exists learns about balances without a sale.
-- No old row is written: every gift card and package there today has its sale and keeps it.

-- As in files 197 to 204: changes a few lines of a live function, and stops if an old text is not there exactly once.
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

-- ── Where a balance came from ───────────────────────────────────────────────────────────────────────────────────────
alter table public.gift_cards alter column sale_id drop not null;
alter table public.gift_cards
  add column import_id uuid references public.imports (id),
  add column old_code text check (length(old_code) between 1 and 40 and old_code = upper(btrim(old_code)));
alter table public.gift_cards
  add constraint gift_cards_sale_or_import check (num_nonnulls(sale_id, import_id) = 1),
  add constraint gift_cards_old_code_imported check (old_code is null or import_id is not null);
-- One working card per old code and salon. A cancelled one frees its code, so an undone file can be imported again.
create unique index gift_cards_old_code on public.gift_cards (business_id, old_code) where old_code is not null and status = 'active';
create index gift_cards_import on public.gift_cards (import_id) where import_id is not null;

alter table public.customer_packages alter column sale_id drop not null;
alter table public.customer_packages add column import_id uuid references public.imports (id);
alter table public.customer_packages
  add constraint customer_packages_sale_or_import check (num_nonnulls(sale_id, import_id) = 1);
alter table public.customer_packages drop constraint customer_packages_status_check;
alter table public.customer_packages add constraint customer_packages_status_check
  check (status in ('active', 'used_up', 'expired', 'refunded', 'cancelled'));
create index customer_packages_import on public.customer_packages (import_id) where import_id is not null;

-- The three new kinds, the owner's answers for the whole file, and what a row put in the books.
alter table public.imports drop constraint imports_kind_check;
alter table public.imports add constraint imports_kind_check
  check (kind in ('customers', 'services', 'bookings', 'stock', 'gift_cards', 'packages'));
alter table public.imports add column options jsonb not null default '{}';
alter table public.import_rows drop constraint import_rows_table_name_check;
alter table public.import_rows add constraint import_rows_table_name_check
  check (table_name in ('customers', 'services', 'service_categories', 'appointments', 'old_visits',
                        'inventory_items', 'gift_cards', 'customer_packages'));
alter table public.import_rows add column value_minor bigint check (value_minor >= 0);

-- ── Small helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
-- A gift card by what is written on it: its Saloqo code, or the old app's code. A working card comes first.
create function public.gift_card_find(p_business uuid, p_code text) returns uuid
language sql stable security definer set search_path = public as $$
  select g.id from gift_cards g,
       (select upper(btrim(regexp_replace(coalesce(p_code, ''), '\s+', ' ', 'g'))) as c) x
  where g.business_id = p_business and (g.code = x.c or (g.old_code = x.c and g.status = 'active'))
  order by g.status = 'active' desc, g.code = x.c desc limit 1
$$;

-- An amount without its tax, by today's rates of the branch for this kind of service. No tax registered: the same amount.
create function public.before_tax(p_branch uuid, p_amount bigint, p_category text) returns bigint
language sql stable security definer set search_path = public as $$
  select p_amount - public.tax_on(p_amount, (
    select coalesce(sum((x ->> 'rate')::numeric), 0)
    from jsonb_array_elements(public.tax_compute(p_branch, public.branch_today(p_branch),
      jsonb_build_array(jsonb_build_object('gross', p_amount, 'category', p_category))) #> '{lines,0,codes}') x), true)
$$;

-- The other way: an amount before tax, with today's tax of the branch added. No tax registered: the same amount.
create function public.with_tax(p_branch uuid, p_amount bigint, p_category text) returns bigint
language sql stable security definer set search_path = public as $$
  select p_amount + public.tax_on(p_amount, (
    select coalesce(sum((x ->> 'rate')::numeric), 0)
    from jsonb_array_elements(public.tax_compute(p_branch, public.branch_today(p_branch),
      jsonb_build_array(jsonb_build_object('gross', p_amount, 'category', p_category))) #> '{lines,0,codes}') x), false)
$$;

-- "Had stock" now leaves out a count that was undone, so the same product can be imported again and a product with
-- nothing left after an Undo is not listed as out of stock.
create or replace function public.had_stock(p_item uuid, p_branch uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from stock_movements s where s.item_id = p_item and s.branch_id = p_branch and s.qty_delta > 0
                 and not (s.ref_type is not distinct from 'import'
                          and exists (select 1 from stock_movements r where r.item_id = p_item and r.branch_id = p_branch
                                      and r.ref_type = 'import_undo' and r.ref_id = s.ref_id)))
$$;
-- The Opening Stock screen: an undone count doesn't block a new one.
select pg_temp.patch('public.set_opening_stock(uuid, jsonb)',
  $o$s.branch_id = p_branch and s.reason = 'opening')$o$,
  $n$s.branch_id = p_branch and s.reason = 'opening'
                 and not (s.ref_type is not distinct from 'import'
                          and exists (select 1 from stock_movements r where r.item_id = s.item_id and r.branch_id = p_branch
                                      and r.ref_type = 'import_undo' and r.ref_id = s.ref_id)))$n$);
-- An import doesn't send one "Low on stock" alert for each product; the stock list shows them.
select pg_temp.patch('public.on_stock_level_changed()',
  $o$  select * into i from inventory_items where id = new.item_id;$o$,
  $n$  if current_setting('saloqo.quiet', true) = 'on' then
    return new;
  end if;
  select * into i from inventory_items where id = new.item_id;$n$);

-- ── What already exists learns the new parts ────────────────────────────────────────────────────────────────────────
-- A lost card gets a new code: its old app's code stops working too.
select pg_temp.patch('public.gift_card_new_code(uuid, text)',
  $o$  update gift_cards set code = public.new_gift_card_code(g.business_id),
    token = translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_')
  where id = g.id returning * into g;$o$,
  $n$  update gift_cards set old_code = null, code = public.new_gift_card_code(g.business_id),
    token = translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_')
  where id = g.id returning * into g;$n$);
-- No sale, so no receipt to refund: the owner uses Cancel Balance (file 207).
select pg_temp.patch('public.refund_package(jsonb)',
  $o$  -- Ended packages are not refunded$o$,
  $n$  if k.sale_id is null then
    raise exception 'opening_balance' using errcode = '22023';
  end if;
  -- Ended packages are not refunded$n$);
-- The customer's page and the Prepaid & Loyalty report can say "Brought in" instead of "Sold".
select pg_temp.patch('public.customer_balances(uuid, uuid)',
  $o$'paid_minor', k.paid_minor, 'sale_id', k.sale_id,$o$,
  $n$'paid_minor', k.paid_minor, 'sale_id', k.sale_id, 'imported', k.import_id is not null,$n$);
select pg_temp.patch('public.prepaid_report(uuid)',
  $o$'branch', x.branch, 'sold_on', x.starts_on,$o$,
  $n$'branch', x.branch, 'sold_on', x.starts_on, 'imported', x.imported,$n$,
  $o$b.name as branch, k.starts_on, k.valid_until, i.items,$o$,
  $n$b.name as branch, k.starts_on, k.import_id is not null as imported, k.valid_until, i.items,$n$,
  $o$'sold_at', g.created_at,$o$, $n$'sold_at', g.created_at, 'imported', g.import_id is not null,$n$);
-- A buyer's name from a file is on the card only, without a link to a customer: removing a customer clears it by name.
select pg_temp.patch('public.delete_customer(uuid, uuid, text)',
  $o$  update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
$o$, $n$  update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
  update gift_cards set from_name = null where business_id = c.business_id and import_id is not null and customer_id is null
    and lower(from_name) = lower(left(c.name, 60));
$n$);
select pg_temp.patch('public.admin_person_erase(uuid, text, uuid, text, text)',
  $o$    update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
$o$, $n$    update gift_cards set from_name = null, recipient_name = null, message = null where customer_id = c.id;
    update gift_cards set from_name = null where business_id = p_business and import_id is not null and customer_id is null
      and lower(from_name) = lower(left(c.name, 60));
$n$);
-- Deleting a salon's data: the imports now go with the salon itself, together with the gift cards and packages that came
-- from them. Removing the imports earlier, as today, would stop halfway.
select pg_temp.patch('public.purge_salon(uuid)', $o$  delete from imports where business_id = b.id;
$o$, '');

revoke execute on function public.gift_card_find(uuid, text), public.before_tax(uuid, bigint, text),
  public.with_tax(uuid, bigint, text) from public, anon, authenticated;
