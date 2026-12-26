/**
 * The salon country's tax data (brief B1): its profile, provinces or states and dated rates, read from the database
 * (readable by anyone signed in; changed only from the platform console). Rarely changes, so kept for an hour.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import type { BasketLine, BasketTax } from '@/features/sale/basket';
import { branchToday } from '@/lib/branchDay';
import { supabase } from '@/lib/supabase';

import { computeTax } from './engine';
import type { SalesTaxRate, TaxCategory, TaxProfile, TaxRegion } from './types';

export interface TaxData {
  profile: TaxProfile | null;
  regions: TaxRegion[];
  rates: SalesTaxRate[];
}

export function useTaxData(country: string | null | undefined) {
  return useQuery({
    queryKey: ['tax-data', country],
    enabled: Boolean(country),
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<TaxData> => {
      const code = country!.toUpperCase();
      const [profile, regions, rates] = await Promise.all([
        supabase.from('tax_country_profiles').select('*').eq('country_code', code).maybeSingle(),
        supabase.from('tax_regions').select('*').eq('country_code', code).order('name'),
        supabase.from('sales_tax_rates').select('*').eq('country_code', code),
      ]);
      if (profile.error) throw profile.error;
      if (regions.error) throw regions.error;
      if (rates.error) throw rates.error;
      return {
        profile: (profile.data as unknown as TaxProfile | null) ?? null,
        regions: (regions.data ?? []) as unknown as TaxRegion[],
        rates: ((rates.data ?? []) as unknown as SalesTaxRate[]).map((r) => ({ ...r, rate: r.rate === null ? null : Number(r.rate) })),
      };
    },
  });
}

/** Each product's tax (category and, in India, its GST rate), by id. */
function useItemTax(businessId: string) {
  return useQuery({
    queryKey: ['item-tax', businessId],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from('inventory_items').select('id, tax_category, gst_rate').eq('business_id', businessId);
      if (error) throw error;
      return new Map((data ?? []).map((i) => [i.id, { category: i.tax_category as TaxCategory, gstRate: Number(i.gst_rate) }]));
    },
  });
}

/** The salon's usual kind of service, for lines typed at the till (as create_sale decides). */
export function typedCategory(mode: string): TaxCategory {
  return mode === 'ladies' || mode === 'wellness' || mode === 'pets' ? 'other_service' : 'hair_service';
}

/**
 * The tax checkout charges, as create_sale charges it (tax_compute): each line's category from the service list or
 * the product, the country's rates for the branch's province or state and today's date. Null until the data is in.
 */
export function useBasketTax(): BasketTax | null {
  const { business, branch } = useWorkspace();
  const data = useTaxData(business.country_code);
  const catalog = useCatalog(business.id);
  const itemTax = useItemTax(business.id);
  return useMemo(() => {
    if (!data.data) return null;
    const { profile, regions, rates } = data.data;
    const region = regions.find((r) => r.region_code === branch.tax_region) ?? null;
    const services = new Map((catalog.data?.services ?? []).map((s) => [s.id, s]));
    const items = itemTax.data ?? new Map<string, { category: TaxCategory; gstRate: number }>();
    const categoryOf = (l: BasketLine) => {
      if (l.kind === 'gift_card') return { category: 'voucher' as const, gstRate: null };
      if (l.kind === 'retail') {
        const item = l.itemId ? items.get(l.itemId) : undefined;
        return { category: item?.category ?? 'product', gstRate: item?.gstRate ?? 18 };
      }
      // An add-on is taxed as its service.
      if (l.kind === 'service' || l.optionOf) {
        const service = l.serviceId ? services.get(l.serviceId) : undefined;
        return { category: (service?.tax_category ?? typedCategory(branch.mode)) as TaxCategory, gstRate: null };
      }
      const category = l.category ?? typedCategory(branch.mode);
      return { category, gstRate: category === 'product' ? 18 : null };
    };
    return {
      categoryOf,
      usualPrice: (id: string) => services.get(id)?.price_minor,
      cashStep: profile?.cash_rounding_minor ?? null,
      compute: (lines, saleDiscount, tip) =>
        computeTax({
          profile,
          region,
          rates,
          branch: {
            registered: branch.vat_mode === 'on',
            regionCode: branch.tax_region,
            pricesIncludeTax: branch.tax_inclusive,
            usCombinedRate: branch.us_combined_rate === null ? null : Number(branch.us_combined_rate),
            usServicesTaxed: branch.us_services_taxed,
            legacy: { name: branch.tax_name, rateBps: Number(branch.tax_rate_bps), name2: branch.tax2_name, rate2Bps: Number(branch.tax2_rate_bps ?? 0) },
          },
          date: branchToday(business.timezone),
          lines,
          saleDiscount,
          tip,
        }),
    };
  }, [data.data, catalog.data, itemTax.data, branch, business.timezone]);
}
