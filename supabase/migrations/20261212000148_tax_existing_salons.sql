-- Existing salons on the new tax data (brief B13). Nothing financial changes: old sales keep printing as they did (no
-- frozen copy), and no rows are deleted.
-- * "Registered for tax?" stays each branch's current VAT switch (owner, 12 Dec 2026: keep the current on/off). The tax
--   number (trn) is already the branch's tax ID.
-- * Prices include tax as the country's law says where it is fixed (UAE: included; Canada and the US: added).
-- * The Canadian province picked before moves from the settings into its own column.
-- * Receipt languages from the country (Luxembourg and Belgium French, Quebec French and English, else English).
-- * Each branch gets a receipt prefix from its name, and its numbers carry on from the last sale number.
-- * Services get a tax category from their names; products are "product"; India's SAC codes are filled in.
-- * Qatar and Kuwait salons (Red Rose in Doha among them) have no tax lines: their country has no VAT.

update public.services s set
  tax_category = public.guess_tax_category(s.name, c.name),
  sac_code = public.default_sac(public.guess_tax_category(s.name, c.name), s.name)
from public.services s2 left join public.service_categories c on c.id = s2.category_id
where s2.id = s.id;

update public.branches b set tax_region = b.settings ->> 'tax_region'
where b.tax_region is null and coalesce(b.settings ->> 'tax_region', '') ~ '^[A-Z]{2}$'
  and exists (select 1 from public.businesses bu join public.tax_regions r on r.country_code = bu.country_code
              where bu.id = b.business_id and r.region_code = b.settings ->> 'tax_region');

update public.branches b set
  receipt_language = coalesce((select r.receipt_language_default from public.tax_regions r
                               where r.country_code = p.country_code and r.region_code = b.tax_region),
                              p.receipt_language_default, 'en'),
  receipt_language_2 = coalesce((select r.receipt_language_2_default from public.tax_regions r
                                 where r.country_code = p.country_code and r.region_code = b.tax_region),
                                p.receipt_language_2_default),
  tax_inclusive = case when p.prices_include_tax_locked then p.prices_include_tax_default else b.tax_inclusive end,
  us_services_taxed = coalesce((select r.services_taxed_default from public.tax_regions r
                                where r.country_code = p.country_code and r.region_code = b.tax_region),
                               b.us_services_taxed),
  -- A US salon keeps the rate it charged until it picks its state.
  us_combined_rate = case when p.country_code = 'US'
                          then coalesce(b.us_combined_rate,
                                        (select r.default_rate from public.tax_regions r
                                         where r.country_code = p.country_code and r.region_code = b.tax_region),
                                        nullif(b.tax_rate_bps, 0) / 100.0) end
from public.businesses bu
join public.tax_country_profiles p on p.country_code = bu.country_code
where bu.id = b.business_id;

do $$
declare
  b record;
begin
  for b in select id, business_id, name from public.branches where invoice_prefix is null order by created_at, id loop
    update public.branches set invoice_prefix = public.branch_prefix(b.business_id, b.name, b.id) where id = b.id;
  end loop;
end;
$$;

-- Receipt numbers carry on from the old sale numbers (#1234 → ABG-001234).
insert into public.receipt_counters (branch_id, series, period, next_number)
select sc.branch_id, 'sale', public.receipt_period(bu.country_code, public.branch_today(sc.branch_id)), sc.next_number
from public.sale_counters sc
join public.branches b on b.id = sc.branch_id
join public.businesses bu on bu.id = b.business_id
on conflict do nothing;
