-- Tax receipts for 19 countries (brief "global tax and pricing", Part B, owner "go" 12 Dec 2026).
--
-- * tax_country_profiles: one row per country (support level, titles, tax number labels and checks, statements,
--   cash rounding, number format, amount thresholds). A country without a row is "not yet": payment records only.
-- * tax_regions: Canada's 13 provinces and territories, the 50 US states and DC, India's states and union territories.
-- * sales_tax_rates: dated rates by country and region and item category. ("tax_rates" already holds the VAT on
--   Saloqo's own plan invoices.) A rate is never edited: the old row gets an end date and a new row starts.
-- * Branch tax settings, a tax category on every service and product, a frozen copy of what each sale printed, receipt
--   numbers with a prefix, credit notes, full tax invoices, gift cards, and room for fiscal connectors (Part D).
-- Adding a country later is data only: a profile, its rates and a support level.

create table public.tax_country_profiles (
  country_code text primary key check (country_code ~ '^[A-Z]{2}$'),
  support_level text not null default 'not_yet' check (support_level in ('full', 'unregistered_only', 'not_yet')),
  currency_decimals smallint not null default 2 check (currency_decimals between 0 and 3),
  prices_include_tax_default boolean not null default true,
  prices_include_tax_locked boolean not null default true,
  needs_region boolean not null default false,
  document_title jsonb not null default '{"en": "Receipt"}',
  unregistered_title jsonb,
  full_invoice_title jsonb not null default '{"en": "VAT invoice"}',
  tax_id_label jsonb,
  tax_id_pattern text,
  tax_id_2_label jsonb,
  tax_id_2_pattern text,
  inclusive_statement jsonb,
  footer_statement jsonb,
  tax_free_mark jsonb,
  cash_rounding_minor int check (cash_rounding_minor is null or cash_rounding_minor between 2 and 100),
  number_format text not null default 'en' check (number_format in ('en', 'eu', 'space', 'in')),
  receipt_language_default text not null default 'en' check (receipt_language_default in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  receipt_language_2_default text check (receipt_language_2_default in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  item_codes boolean not null default false,
  thresholds jsonb,
  registration jsonb,
  einvoice_turnover_minor bigint,
  notes text check (char_length(notes) <= 1000),
  source_url text check (char_length(source_url) <= 300),
  last_checked date,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table public.tax_regions (
  country_code text not null references public.tax_country_profiles (country_code) on delete cascade,
  region_code text not null check (region_code ~ '^[A-Z]{2}$'),
  name text not null check (char_length(name) between 2 and 80),
  services_taxed_default boolean not null default false,
  default_rate numeric(6, 3) check (default_rate between 0 and 100),
  gst_state_code text check (gst_state_code ~ '^[0-9]{2}$'),
  code_swap jsonb,
  document_title jsonb,
  needs_tax_id_2 boolean not null default false,
  receipt_language_default text check (receipt_language_default in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  receipt_language_2_default text check (receipt_language_2_default in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  primary key (country_code, region_code)
);

create table public.sales_tax_rates (
  id uuid primary key default gen_random_uuid(),
  country_code text not null references public.tax_country_profiles (country_code),
  region_code text,
  tax_code text not null check (tax_code ~ '^[A-Z]{2,10}$'),
  label jsonb not null check (jsonb_typeof(label) = 'object' and label ? 'en'),
  rate numeric(6, 3) check (rate between 0 and 100),
  rate_source text not null default 'fixed' check (rate_source in ('fixed', 'us_combined', 'item_gst_half')),
  applies_to text[] not null check (cardinality(applies_to) > 0
                                    and applies_to <@ array['hair_service', 'other_service', 'product']),
  valid_from date not null,
  valid_to date check (valid_to >= valid_from),
  ledger text not null default 'tax1' check (ledger in ('tax1', 'tax2')),
  office text check (char_length(office) <= 40),
  needs_confirmation boolean not null default false,
  note text check (char_length(note) <= 500),
  source_url text check (char_length(source_url) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  check ((rate_source = 'fixed') = (rate is not null)),
  foreign key (country_code, region_code) references public.tax_regions (country_code, region_code)
);
create index sales_tax_rates_place on public.sales_tax_rates (country_code, region_code, valid_from);

-- Never edited in place (brief B2.3): only an end date may be added, once; notes and the "confirm" flag may change.
create function public.sales_tax_rates_kept() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'rates_are_kept' using errcode = '22023';
  end if;
  if (new.country_code, new.region_code, new.tax_code, new.rate, new.rate_source, new.applies_to, new.valid_from,
      new.ledger) is distinct from
     (old.country_code, old.region_code, old.tax_code, old.rate, old.rate_source, old.applies_to, old.valid_from,
      old.ledger)
     or (old.valid_to is not null and new.valid_to is distinct from old.valid_to) then
    raise exception 'rates_are_kept' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger sales_tax_rates_kept before update or delete on public.sales_tax_rates
  for each row execute function public.sales_tax_rates_kept();

-- Everyone signed in reads the tax data (it is public law); only the platform console changes it, through RPCs.
alter table public.tax_country_profiles enable row level security;
alter table public.tax_regions enable row level security;
alter table public.sales_tax_rates enable row level security;
create policy "signed in reads tax profiles" on public.tax_country_profiles for select to authenticated using (true);
create policy "signed in reads tax regions" on public.tax_regions for select to authenticated using (true);
create policy "signed in reads sales tax rates" on public.sales_tax_rates for select to authenticated using (true);

-- Branch tax settings (brief B2.4): on the branch, because tax numbers and provinces belong to a place. The country is
-- the salon's (one currency per salon). Kept from before: vat_mode ("Registered for tax?"), trn (the tax ID),
-- tax_inclusive ("Prices include tax"), legal_name, address, invoice_prefix (the receipt number's prefix).
alter table public.branches
  add column tax_region text check (tax_region ~ '^[A-Z]{2}$'),
  add column tax_id_2 text check (char_length(tax_id_2) <= 40),
  add column trade_name text check (char_length(trade_name) <= 120),
  add column receipt_language text not null default 'en' check (receipt_language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  add column receipt_language_2 text check (receipt_language_2 in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  add column us_combined_rate numeric(6, 3) check (us_combined_rate between 0 and 20),
  add column us_services_taxed boolean not null default false,
  -- India: turnover above ₹5 crore needs e-invoicing (IRN) for business customers, which Saloqo can't do yet.
  add column einvoice_turnover boolean not null default false,
  add constraint branches_invoice_prefix check (invoice_prefix ~ '^[A-Z0-9]{1,6}$');

-- A tax category on every service and product (brief B2.5). India: a GST rate and HSN code per product, a SAC code
-- per service. New services get theirs from their name (the owner can change it, also in bulk).
alter table public.services
  add column tax_category text not null default 'hair_service'
    check (tax_category in ('hair_service', 'other_service', 'product', 'exempt', 'voucher')),
  add column sac_code text check (sac_code ~ '^[0-9]{6}$');
alter table public.services alter column tax_category drop default;
alter table public.inventory_items
  add column tax_category text not null default 'product'
    check (tax_category in ('hair_service', 'other_service', 'product', 'exempt', 'voucher')),
  add column gst_rate smallint not null default 18 check (gst_rate in (0, 5, 18, 40)),
  add column hsn_code text check (hsn_code ~ '^[0-9]{4,8}$');
-- Items are read column by column (their costs are hidden from staff): the till needs these to work out tax.
grant select (tax_category, gst_rate, hsn_code) on public.inventory_items to authenticated;

-- What a service is for tax, from its name and category: nails, skin, waxing, massage, spa and other beauty are
-- "other services"; the rest is hair. And India's SAC code to match.
create function public.guess_tax_category(p_name text, p_category text) returns text
language sql immutable set search_path = public as $$
  select case
    when t ~ '\m(wax|thread|laser|nail|mani|pedi|facial|massage|lash|eyelash|brow|eyebrow|henna|mehndi|make ?-?up|piercing|botox|filler|reflexology)'
      then 'other_service'
    when t ~ '\m(hair|cut|fade|beard|shave|colou?r|blow|keratin|braid|perm|highlight|balayage|trim|styl|barber|scalp)'
      then 'hair_service'
    when t ~ '\m(spa|skin|body|scrub|face|mask|peel|tanning|derma|sauna|hammam|moroccan)' then 'other_service'
    else 'hair_service' end
  from (select lower(coalesce(p_name, '') || ' ' || coalesce(p_category, '')) as t) x
$$;
create function public.default_sac(p_category text, p_name text) returns text
language sql immutable set search_path = public as $$
  select case when p_category = 'hair_service' then '999721'
              when lower(coalesce(p_name, '')) ~ '(nail|mani|pedi)' then '999722'
              else '999729' end
$$;
create function public.services_tax_category() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tax_category is null then
    new.tax_category := public.guess_tax_category(new.name,
      (select c.name from service_categories c where c.id = new.category_id));
  end if;
  if new.sac_code is null then
    new.sac_code := public.default_sac(new.tax_category, new.name);
  end if;
  return new;
end;
$$;
create trigger services_tax_category before insert on public.services
  for each row execute function public.services_tax_category();
revoke execute on function public.services_tax_category() from public, anon, authenticated;

-- Receipt numbers (brief B9): per branch and series (sales, credit notes) and period (India: the financial year from
-- 1 April; elsewhere one period), counted inside the sale so there are never gaps.
create table public.receipt_counters (
  branch_id uuid not null references public.branches (id) on delete cascade,
  series text not null check (series in ('sale', 'credit')),
  period text not null check (period ~ '^(all|[0-9]{4})$'),
  next_number int not null default 1 check (next_number >= 1),
  primary key (branch_id, series, period)
);
alter table public.receipt_counters enable row level security;

-- Gift cards: sold on a sale line (no tax: a voucher), paid with later (the services and products it pays for are
-- taxed as usual). The money waits in "Gift cards sold" (a liability) until the card is used.
create table public.gift_cards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  initial_minor bigint not null check (initial_minor > 0),
  balance_minor bigint not null check (balance_minor >= 0 and balance_minor <= initial_minor),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  sale_id uuid not null references public.sales (id),
  customer_id uuid references public.customers (id) on delete set null,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (business_id, code)
);
create table public.gift_card_uses (
  id uuid primary key default gen_random_uuid(),
  gift_card_id uuid not null references public.gift_cards (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  sale_id uuid references public.sales (id),
  refund_id uuid references public.refunds (id),
  -- Taken off the card (−) or put back (+).
  amount_minor bigint not null check (amount_minor <> 0),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index gift_card_uses_card on public.gift_card_uses (gift_card_id);
alter table public.gift_cards enable row level security;
alter table public.gift_card_uses enable row level security;
create policy "sellers read gift cards" on public.gift_cards for select to authenticated
  using (business_id in (select public.my_business_ids_can('sell')));
create policy "sellers read gift card uses" on public.gift_card_uses for select to authenticated
  using (business_id in (select public.my_business_ids_can('sell')));

insert into public.accounts (business_id, code, name, type, system_key)
select b.id, '2500', 'Gift cards sold', 'liability', 'gift_cards' from public.businesses b
where not exists (select 1 from public.accounts a where a.business_id = b.id and (a.system_key = 'gift_cards' or a.code = '2500'));
create function public.on_business_gift_card_account() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into accounts (business_id, code, name, type, system_key)
  values (new.id, '2500', 'Gift cards sold', 'liability', 'gift_cards')
  on conflict do nothing;
  return new;
end;
$$;
create trigger businesses_gift_card_account after insert on public.businesses
  for each row execute function public.on_business_gift_card_account();
revoke execute on function public.on_business_gift_card_account() from public, anon, authenticated;

-- What each sale printed, frozen (brief B2.6): the receipt number, the tax lines, prices with or without tax, the
-- seller's names, address and tax numbers, the country and region. Older sales have none and print as they always did.
-- Cash rounding, a gift card used to pay, and (Part D) the fiscal connector's answer.
alter table public.sales
  add column receipt_no text,
  add column tax_snapshot jsonb,
  add column cash_rounding_minor bigint not null default 0,
  add column gift_card_id uuid references public.gift_cards (id),
  add column gift_card_minor bigint not null default 0 check (gift_card_minor >= 0),
  add column fiscal_connector text not null default 'none' check (fiscal_connector ~ '^[a-z0-9_]{2,30}$'),
  add column fiscal_status text check (fiscal_status in ('not_needed', 'pending', 'issued', 'failed')),
  add column fiscal_ids jsonb,
  add column fiscal_qr text check (char_length(fiscal_qr) <= 4000),
  add column fiscal_response jsonb;
create unique index sales_receipt_no on public.sales (branch_id, receipt_no) where receipt_no is not null;
alter table public.sale_lines
  add column tax_category text check (tax_category in ('hair_service', 'other_service', 'product', 'exempt', 'voucher')),
  -- [{code, rate, amount}]: the taxes on this line and its share of each.
  add column tax_codes jsonb,
  -- India: the SAC (services) or HSN (products) code printed on the line.
  add column item_code text,
  add column gift_card_id uuid references public.gift_cards (id);
alter table public.refunds
  add column credit_note_no text,
  add column tax_snapshot jsonb;
create unique index refunds_credit_note_no on public.refunds (branch_id, credit_note_no) where credit_note_no is not null;

-- A full tax invoice for a sale (brief B6): the customer's details on a new version that points to the sale. Amounts
-- are never edited; each version keeps what it printed.
create table public.tax_invoices (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales (id),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  version int not null check (version >= 1),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_address text check (char_length(customer_address) <= 300),
  customer_tax_id text check (char_length(customer_tax_id) <= 40),
  customer_state text check (char_length(customer_state) <= 80),
  customer_contact text check (char_length(customer_contact) <= 120),
  payment_terms text check (char_length(payment_terms) <= 120),
  snapshot jsonb not null,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (sale_id, version)
);
alter table public.tax_invoices enable row level security;
create policy "sales readers read tax invoices" on public.tax_invoices for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales'))
         and branch_id in (select public.my_branch_ids()));

-- Issued receipts are never changed (brief "How to work" 3): once a sale has its frozen copy, its money, number and
-- copy stay. Refunds (refunded_minor, status), the receipt link and the fiscal connector's answer may still be added.
-- The day it counts in (business_date) is not printed (the copy keeps its own date and time) and is left out.
create function public.sales_issued_kept() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.tax_snapshot is not null and (
       (new.receipt_no, new.tax_snapshot, new.subtotal_minor, new.discount_minor, new.vat_minor, new.tax2_minor,
        new.tip_minor, new.total_minor, new.cash_rounding_minor, new.gift_card_minor, new.number)
       is distinct from
       (old.receipt_no, old.tax_snapshot, old.subtotal_minor, old.discount_minor, old.vat_minor, old.tax2_minor,
        old.tip_minor, old.total_minor, old.cash_rounding_minor, old.gift_card_minor, old.number)) then
    raise exception 'receipt_issued' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger sales_issued_kept before update on public.sales
  for each row execute function public.sales_issued_kept();
