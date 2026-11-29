import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** What turning billing on would do today (still-open brief of 29 Nov 2026, Part 2.5). */
export interface BillingPreview {
  billing_enabled: boolean;
  notice_days: number;
  /** The last free day the notice gives (Dubai's calendar). */
  notice_until: string;
  /** Real salons that would lose access today; test salons apart. */
  count: number;
  test_count: number;
  /** The first 50 by name. */
  salons: { name: string; code: string }[];
}

export type BillingWay = 'notice' | 'now';

export function useBillingPreview(enabled: boolean) {
  return useQuery({
    queryKey: ['platform', 'billing', 'preview'],
    enabled,
    queryFn: async (): Promise<BillingPreview> => {
      const { data, error } = await supabase.rpc('admin_billing_preview');
      if (error) throw error;
      return data as unknown as BillingPreview;
    },
  });
}

/** Billing on: with 14 days' notice for the salons it would shut, or now (typed BILLING); the server checks both. */
export function useTurnBillingOn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ way, confirm }: { way: BillingWay; confirm: string }) => {
      const { data, error } = await supabase.rpc('admin_turn_billing_on', { p_way: way, ...(way === 'now' ? { p_confirm: confirm.trim() } : {}) });
      if (error) throw error;
      return data as unknown as { way: BillingWay; salons: number; test_salons: number };
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** "Palm Salon, Cedar Cuts, Blue Comb and 4 more": a few names, then how many more. */
export function salonNames(p: Pick<BillingPreview, 'count' | 'salons'>, more: (names: string, count: number) => string, shown = 5): string {
  const names = p.salons.slice(0, shown).map((s) => s.name).join(', ');
  return p.count > shown ? more(names, p.count - shown) : names;
}
