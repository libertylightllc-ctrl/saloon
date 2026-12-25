/**
 * Cancel Balance (Release 5B): a gift card or package brought in from another app has no sale to refund, so the owner
 * cancels what is left and says what was given back. A gift card: at most the money left on it. A package: at most the
 * value left with tax at the rate of the package's own branch, as cancel_opening_balance works it out; shown before
 * confirming. The database decides again.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useWorkspace, type Branch } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { computeTax, taxOn } from '@/features/tax/engine';
import type { TaxCategory } from '@/features/tax/types';
import { useTaxData, type TaxData } from '@/features/tax/useTaxData';
import { branchToday } from '@/lib/branchDay';
import type { Minor } from '@/lib/money';
import { asJson, supabase } from '@/lib/supabase';

import { sessionsValue, type RefundMethod } from './balances';

export interface BalanceItem {
  sessions: number;
  used: number;
  refunded: number;
  expired: number;
  value_minor: Minor;
  category: TaxCategory;
}
export type TaxBranch = Pick<
  Branch,
  'vat_mode' | 'tax_region' | 'tax_inclusive' | 'us_combined_rate' | 'us_services_taxed' | 'tax_name' | 'tax_rate_bps' | 'tax2_name' | 'tax2_rate_bps'
>;

/** What is left, before tax, and the most that may be given back (with_tax in the database: the rates together, rounded once). */
export function mostToGiveBack(items: readonly BalanceItem[], data: TaxData, branch: TaxBranch, date: string): { value: Minor; most: Minor } {
  let value = 0;
  let most = 0;
  for (const i of items) {
    const done = i.used + i.refunded + i.expired;
    const left = sessionsValue(i.value_minor, i.sessions, done, i.sessions - done);
    const { lines } = computeTax({
      profile: data.profile,
      region: data.regions.find((r) => r.region_code === branch.tax_region) ?? null,
      rates: data.rates,
      branch: {
        registered: branch.vat_mode === 'on',
        regionCode: branch.tax_region,
        pricesIncludeTax: branch.tax_inclusive,
        usCombinedRate: branch.us_combined_rate === null ? null : Number(branch.us_combined_rate),
        usServicesTaxed: branch.us_services_taxed,
        legacy: { name: branch.tax_name, rateBps: Number(branch.tax_rate_bps), name2: branch.tax2_name, rate2Bps: Number(branch.tax2_rate_bps ?? 0) },
      },
      date,
      lines: [{ gross: left, category: i.category }],
    });
    // Thousandths of a percent, added as whole numbers.
    const rate = lines[0]!.codes.reduce((sum, c) => sum + Math.round(c.rate * 1000), 0) / 1000;
    value += left;
    most += left + taxOn(left, rate, false);
  }
  return { value, most };
}

/** A package's value left and its limit, read fresh when the sheet opens. */
export function usePackageLimit(packageId: string | null) {
  const { business } = useWorkspace();
  const tax = useTaxData(business.country_code);
  const pkg = useQuery({
    enabled: Boolean(packageId),
    queryKey: [...keys.prepaid(business.id), 'limit', packageId],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_packages')
        .select('branches(*), customer_package_items(sessions, used, refunded, expired, value_minor, services(tax_category))')
        .eq('id', packageId!)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const branch = pkg.data?.branches;
  return {
    error: pkg.error ?? tax.error,
    limit:
      pkg.data && branch && tax.data
        ? mostToGiveBack(
            pkg.data.customer_package_items.map(({ services, ...i }) => ({ ...i, value_minor: Number(i.value_minor), category: (services?.tax_category ?? 'other_service') as TaxCategory })),
            tax.data,
            branch,
            branchToday(business.timezone),
          )
        : null,
  };
}

export type BalanceRef = { gift_card_id: string } | { customer_package_id: string };

export function useCancelBalance(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: BalanceRef & { reason: string; given_back_minor: Minor; method?: RefundMethod }) => {
      const { data, error } = await supabase.rpc('cancel_opening_balance', { p: asJson({ ...input, branch_id: branchId }) });
      if (error) throw error;
      return data as unknown as { value_minor: Minor; given_back_minor: Minor };
    },
    onSuccess: () => {
      for (const queryKey of [keys.customers(businessId), keys.prepaid(businessId), ['gift-cards', businessId], keys.dashboard(branchId), keys.closing(branchId)])
        void client.invalidateQueries({ queryKey });
    },
  });
}
