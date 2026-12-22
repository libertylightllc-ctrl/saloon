/**
 * Console → Settings → Prices (still-open brief of 29 Nov 2026, Part 2.1): the price list per currency and billing
 * length, changed a whole currency at a time with a reason (the server checks it and writes it to Changes); and one
 * salon's prices for "Switch on plan".
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { PlanKey } from '@/features/plan/api';
import type { PlanOffers, PlanProblem } from '@/features/plan/offersApi';
import type { CurrencyCode } from '@/lib/currencies';
import { asJson, supabase } from '@/lib/supabase';

/** The currencies of the list, in the order the console shows them. AED and USD always have prices. */
export const LIST_CURRENCIES = ['AED', 'USD', 'QAR', 'SAR', 'INR', 'EUR', 'GBP', 'CAD'] as const;
export type ListCurrency = (typeof LIST_CURRENCIES)[number];
export const LIST_MONTHS = [1, 6, 12] as const;
export const REQUIRED_CURRENCIES: readonly string[] = ['AED', 'USD'];

export interface LengthPrice {
  months: number;
  branch_minor: number;
  login_minor: number;
}

export interface CurrencyPrices {
  currency: ListCurrency;
  /** Null: not on the list (salons using it are billed in USD). */
  lengths: LengthPrice[] | null;
  changed_at: string | null;
  /** Open salons that use this currency. */
  salons: number;
}

const listKey = ['platform', 'price-list'] as const;

export function useAdminPriceList() {
  return useQuery({
    queryKey: listKey,
    queryFn: async (): Promise<CurrencyPrices[]> => {
      const { data, error } = await supabase.rpc('admin_price_list');
      if (error) throw error;
      return ((data ?? []) as unknown as CurrencyPrices[]).map((c) => ({
        ...c,
        salons: Number(c.salons),
        lengths: c.lengths
          ? c.lengths.map((l) => ({
              months: Number(l.months),
              branch_minor: Number(l.branch_minor),
              login_minor: Number(l.login_minor),
            }))
          : null,
      }));
    },
  });
}

/** A currency's three lengths (null takes it off the list), with the reason. */
export function useSetPrice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      currency: ListCurrency;
      lengths: LengthPrice[] | null;
      reason: string;
    }) => {
      const lengths = v.lengths
        ? Object.fromEntries(
            v.lengths.map((l) => [
              String(l.months),
              { branch_minor: l.branch_minor, login_minor: l.login_minor },
            ]),
          )
        : null;
      const { error } = await supabase.rpc('admin_set_price', {
        p_currency: v.currency,
        p_lengths: lengths === null ? (null as unknown as string) : asJson(lengths),
        p_reason: v.reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      // The list, the salons' list prices, the website's and the plan page's prices, and Changes.
      void client.invalidateQueries({ queryKey: ['platform'] });
      void client.invalidateQueries({ queryKey: ['plan'] });
    },
  });
}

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
