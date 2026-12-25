/**
 * One salon's prices for "Switch on plan". The old price list per currency has no screen any more (26 Dec 2026); its
 * records stay in the database, for the invoices and changes made with it.
 */
import { useQuery } from '@tanstack/react-query';

import type { PlanKey } from '@/features/plan/api';
import type { PlanOffers, PlanProblem } from '@/features/plan/offersApi';
import type { CurrencyCode } from '@/lib/currencies';
import { supabase } from '@/lib/supabase';

/** One salon's prices for "Switch on plan": each length now, and the waiting request's amount (its price when asked). */
export interface SalonPrices {
  currency: CurrencyCode;
  lengths: { months: number; total_minor: number }[];
  request: { months: number; amount_minor: number; currency: CurrencyCode; plan?: PlanKey } | null;
  /** The new plans, once they are on: every plan and length for this salon. */
  offers?: PlanOffers | null;
}

export function useSalonPrices(businessId: string) {
  return useQuery({
    queryKey: ['platform', 'salon-prices', businessId],
    queryFn: async (): Promise<SalonPrices> => {
      const { data, error } = await supabase.rpc('admin_salon_prices', { p_business: businessId });
      if (error) throw error;
      const r = data as unknown as SalonPrices;
      return {
        currency: r.currency,
        offers: r.offers ?? null,
        lengths: (r.lengths ?? []).map((l) => ({
          months: Number(l.months),
          total_minor: Number(l.total_minor),
        })),
        request: r.request
          ? {
              months: Number(r.request.months),
              amount_minor: Number(r.request.amount_minor),
              currency: r.request.currency,
              plan: r.request.plan,
            }
          : null,
      };
    },
  });
}

/** The amount and currency "Switch on plan" starts from: the request's own when it is for these months, else today's. */
export function startingAmount(
  p: SalonPrices,
  months: number,
): { amount: number | null; currency: CurrencyCode } {
  if (p.request && p.request.months === months)
    return { amount: p.request.amount_minor, currency: p.request.currency };
  return {
    amount: p.lengths.find((l) => l.months === months)?.total_minor ?? null,
    currency: p.currency,
  };
}

/** The same for a plan (22 Dec 2026): the waiting request's own amount when it is this plan and length, else today's. */
export function planAmount(p: SalonPrices, plan: PlanKey, months: number): { amount: number | null; problem: PlanProblem | null } {
  if (p.request && p.request.plan === plan && p.request.months === months) return { amount: p.request.amount_minor, problem: null };
  const offer = p.offers?.plans.find((x) => x.plan === plan)?.lengths.find((l) => l.months === months);
  return { amount: offer ? Number(offer.due_minor) : null, problem: offer?.problem ?? null };
}
