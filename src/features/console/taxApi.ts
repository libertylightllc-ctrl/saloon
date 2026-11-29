/**
 * Console → Settings → Tax (still-open brief of 29 Nov 2026, Part 2.3): registered for VAT yes / no, the company's TRN
 * (from Settings → Company), and a VAT rate per country for Saloqo's own invoices. Saved with a reason; the server
 * checks it and writes it to Changes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { asJson, supabase } from '@/lib/supabase';

export interface TaxRate {
  country_code: string;
  /** Basis points: 5% = 500. */
  rate_bps: number;
}

export interface TaxSettings {
  vat_registered: boolean;
  /** The company's TRN (Settings → Company); null until typed. */
  trn: string | null;
  rates: TaxRate[];
}

const taxKey = ['platform', 'tax'] as const;

export function useAdminTax() {
  return useQuery({
    queryKey: taxKey,
    queryFn: async (): Promise<TaxSettings> => {
      const { data, error } = await supabase.rpc('admin_tax');
      if (error) throw error;
      const r = data as unknown as TaxSettings;
      return { ...r, rates: (r.rates ?? []).map((x) => ({ country_code: x.country_code, rate_bps: Number(x.rate_bps) })) };
    },
  });
}

export function useSetTax() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { registered: boolean; rates: TaxRate[]; reason: string }) => {
      const { error } = await supabase.rpc('admin_set_tax', {
        p_registered: v.registered,
        p_rates: asJson(v.rates),
        p_reason: v.reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** "5" / "5.5" / "20" → basis points; null when it is not a rate from 0 to 30% with at most two decimals. */
export function percentToBps(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const bps = Math.round(Number(t) * 100);
  return bps <= 3000 ? bps : null;
}

/** 500 → "5", 550 → "5.5". */
export function bpsToPercent(bps: number): string {
  return String(bps / 100);
}
