/**
 * Console → Settings → Sales tax by country (brief B12): each country's support level, how many salons, the rates in
 * force and the ones still to confirm; a country's rates with their history; changing a rate (the old row ends the day
 * before, a new row starts) and a support level, each with a reason. Recorded in Changes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { SalesTaxRate, SupportLevel, TaxProfile, TaxRegion } from '@/features/tax/types';
import { asJson, supabase } from '@/lib/supabase';

export interface TaxCountry {
  country_code: string;
  support_level: SupportLevel;
  has_profile: boolean;
  last_checked: string | null;
  source_url: string | null;
  notes: string | null;
  salons: number;
  salons_registered: number;
  rates_now: number;
  to_confirm: number;
}

export interface TaxCountries {
  countries: TaxCountry[];
  /** Salons by support level. */
  levels: Partial<Record<SupportLevel, number>>;
}

export interface CountryRates {
  profile: TaxProfile | null;
  regions: TaxRegion[];
  rates: (SalesTaxRate & { id: string })[];
}

const key = ['platform', 'sales-tax'] as const;

export function useTaxCountries() {
  return useQuery({
    queryKey: key,
    queryFn: async (): Promise<TaxCountries> => {
      const { data, error } = await supabase.rpc('admin_tax_countries');
      if (error) throw error;
      const r = data as unknown as TaxCountries;
      return { countries: r.countries ?? [], levels: r.levels ?? {} };
    },
  });
}

export function useCountryRates(country: string | null) {
  return useQuery({
    enabled: Boolean(country),
    queryKey: [...key, country],
    queryFn: async (): Promise<CountryRates> => {
      const { data, error } = await supabase.rpc('admin_tax_rates', { p_country: country! });
      if (error) throw error;
      const r = data as unknown as CountryRates;
      return { ...r, rates: (r.rates ?? []).map((x) => ({ ...x, rate: x.rate === null ? null : Number(x.rate) })) };
    },
  });
}

export function useChangeRate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { rate_id: string; rate: string; valid_from: string; reason: string; confirm: string; source_url?: string }) => {
      const { error } = await supabase.rpc('admin_change_rate', { p: asJson(v) });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export function useSetSupportLevel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { country: string; level: SupportLevel; reason: string }) => {
      const { error } = await supabase.rpc('admin_set_support_level', { p_country: v.country, p_level: v.level, p_reason: v.reason.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}
