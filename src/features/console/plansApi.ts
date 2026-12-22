/**
 * Console: the new plans (22 Dec 2026). The switch, the two price lists and the old price, the lower-price countries,
 * each salon's plan and period, and the country a salon's price follows. The server checks every change, wants a
 * reason and writes it to Changes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AdminSalon, PlanKey } from '@/features/plan/api';
import { PLAN_LENGTHS, type PlanLength } from '@/features/plan/offersApi';
import { countryOf } from '@/lib/countries';
import { functionError } from '@/lib/errors';
import { asJson, supabase } from '@/lib/supabase';

export type PriceList = 'standard' | 'lower' | 'existing';

export interface PlanPrice {
  price_list: PriceList;
  plan: PlanKey;
  months: PlanLength;
  branch_minor: number;
  person_minor: number;
  included_people: number;
}

export interface LowerCountry {
  code: string;
  dial: string;
  included: boolean;
  reason: string;
  changed_at: string;
}

export interface PlanLists {
  on: boolean;
  /** Salons whose paid time runs today: they keep the old price when the plans are switched on. */
  would_keep_old_price: number;
  prices: PlanPrice[];
  countries: LowerCountry[];
}

export type LengthPrices = Record<PlanLength, { branch_minor: number; person_minor: number }>;

/** What each price list has, in the order the Console shows them. */
export const LISTS: readonly { list: PriceList; plans: readonly PlanKey[] }[] = [
  { list: 'standard', plans: ['starter', 'advanced', 'team'] },
  { list: 'lower', plans: ['starter', 'advanced', 'team'] },
  { list: 'existing', plans: ['existing'] },
];

const listsKey = ['platform', 'plan-lists'] as const;

const read = (data: unknown): PlanLists => {
  const r = data as PlanLists;
  return {
    ...r,
    would_keep_old_price: Number(r.would_keep_old_price),
    prices: (r.prices ?? []).map((p) => ({
      ...p,
      months: Number(p.months) as PlanLength,
      branch_minor: Number(p.branch_minor),
      person_minor: Number(p.person_minor),
      included_people: Number(p.included_people),
    })),
    countries: r.countries ?? [],
  };
};

export function usePlanLists() {
  return useQuery({
    queryKey: listsKey,
    queryFn: async (): Promise<PlanLists> => {
      const { data, error } = await supabase.rpc('admin_plan_lists');
      if (error) throw error;
      return read(data);
    },
  });
}

/** One plan's three lengths, or null when the list does not have it. */
export function lengthsOf(
  lists: Pick<PlanLists, 'prices'>,
  list: PriceList,
  plan: PlanKey,
): LengthPrices | null {
  const rows = lists.prices.filter((p) => p.price_list === list && p.plan === plan);
  if (!PLAN_LENGTHS.every((m) => rows.some((r) => r.months === m))) return null;
  return Object.fromEntries(
    rows.map((r) => [r.months, { branch_minor: r.branch_minor, person_minor: r.person_minor }]),
  ) as LengthPrices;
}

/** 6 months at 10% off and 12 at 20% off, from the 3-month price, to the cent. */
export function filledFrom3(three: { branch_minor: number; person_minor: number }): LengthPrices {
  const at = (months: number, share: number) => ({
    branch_minor: Math.round((three.branch_minor / 3) * months * share),
    person_minor: Math.round((three.person_minor / 3) * months * share),
  });
  return { 3: three, 6: at(6, 0.9), 12: at(12, 0.8) };
}

/** Every change refreshes the console, and the plan page's and the website's prices. */
function useRefresh() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: ['platform'] });
    void client.invalidateQueries({ queryKey: ['plan'] });
  };
}

export function useSetNewPlans() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (v: { on: boolean; reason: string }) => {
      const { data, error } = await supabase.rpc('admin_set_new_plans', {
        p_on: v.on,
        p_reason: v.reason.trim(),
      });
      if (error) throw error;
      return data as unknown as { on: boolean; kept_old_price: number };
    },
    onSuccess: refresh,
  });
}

/** What is opened to check Creem's amounts: Starter for 3 months, one branch. */
export const CHECK = { plan: 'starter', months: 3 } as const;

/** Opens a real checkout page at a list's price, for no salon (create-checkout, platform owners only). */
export function useCheckCardPrice() {
  return useMutation({
    mutationFn: async (list: 'standard' | 'lower') => {
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { price_check: { list, ...CHECK } },
      });
      if (error) throw await functionError(error);
      const url = (data as { checkout_url?: string } | null)?.checkout_url;
      if (!url) throw new Error('no checkout');
      window.location.assign(url);
    },
  });
}

export function useSetPlanPrice() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (v: {
      list: PriceList;
      plan: PlanKey;
      lengths: LengthPrices;
      reason: string;
    }) => {
      const { error } = await supabase.rpc('admin_set_plan_price', {
        p_list: v.list,
        p_plan: v.plan,
        p_lengths: asJson(v.lengths),
        p_reason: v.reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

export function useSetLowerCountry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (v: { code: string; dial: string; included: boolean; reason: string }) => {
      const { error } = await supabase.rpc('admin_set_lower_country', {
        p_country: v.code,
        p_dial: v.dial,
        p_included: v.included,
        p_reason: v.reason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

/** A salon's plan as the console shows it. */
export interface SalonPlan {
  plan: PlanKey | null;
  period_months: number | null;
  next_plan: PlanKey | null;
  next_from: string | null;
  price_country: string;
  price_list: PriceList;
  /** The country of the card used for the last payment. */
  card_country: string | null;
}

export function useSalonPlans() {
  return useQuery({
    queryKey: ['platform', 'salon-plans'],
    queryFn: async (): Promise<Map<string, SalonPlan>> => {
      const { data, error } = await supabase.rpc('admin_salon_plans');
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.business_id, r as unknown as SalonPlan]));
    },
  });
}

/** Open salons on each plan (test salons left out), for the Overview line above the list. */
export function planCounts(
  salons: readonly Pick<AdminSalon, 'business_id' | 'status'>[],
  plans: ReadonlyMap<string, Pick<SalonPlan, 'plan'>>,
  tests: ReadonlySet<string>,
): Record<PlanKey, number> {
  const counts: Record<PlanKey, number> = { starter: 0, advanced: 0, team: 0, existing: 0 };
  for (const s of salons) {
    const plan = plans.get(s.business_id)?.plan;
    if (plan && s.status === 'paid' && !tests.has(s.business_id)) counts[plan] += 1;
  }
  return counts;
}

/** The card is from another country than the one the salon's price follows: worth a look, nothing is stopped. */
export const otherCardCountry = (
  p: Pick<SalonPlan, 'card_country' | 'price_country'> | undefined,
) => Boolean(p?.card_country && p.card_country !== p.price_country);

/**
 * The country a salon's price follows, with a reason. While nothing is in its books yet the server changes the whole
 * salon (currency, time zone and tax too), so those are sent when the country is one we know.
 */
export function useSetPriceCountry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (v: { business: string; country: string; reason: string }) => {
      const c = countryOf(v.country);
      const { error } = await supabase.rpc('admin_set_price_country', {
        p: asJson({
          business_id: v.business,
          country_code: v.country,
          reason: v.reason.trim(),
          ...(c
            ? {
                currency: c.currency,
                timezone: c.timezones[0],
                tax_name: c.tax.name,
                tax_rate_bps: c.tax.rateBps,
                tax_inclusive: c.tax.inclusive,
                tax_id_label: c.tax.idLabel,
              }
            : {}),
        }),
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}
