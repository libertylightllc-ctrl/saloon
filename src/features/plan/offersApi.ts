/** Choosing a plan (22 Dec 2026): every plan and length with today's price for this salon, as the server works it out. */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { LockedFeature, PlanKey } from './api';

export const PLAN_LENGTHS = [3, 6, 12] as const;
export type PlanLength = (typeof PLAN_LENGTHS)[number];

/** new: no paid time running; renew: the same plan again; now: an upgrade, today; next: after the paid time. */
export type PlanChange = 'new' | 'renew' | 'now' | 'next';

export type PlanProblem = 'too_many_people' | 'plan_change_waiting' | 'old_price_ended' | 'credit_over_price' | 'invalid_amount';

export interface PlanOffer {
  months: PlanLength;
  change: PlanChange;
  /** US cents for the whole length, every branch together, before tax. */
  price_minor: number;
  /** Unused days of the running plan, taken off an upgrade. */
  credit_minor: number;
  due_minor: number;
  starts_on: string;
  ends_on: string;
  problem: PlanProblem | null;
}

export interface PlanOffers {
  today: string;
  plan: PlanKey | null;
  /** The one to open on: the salon's own, else the cheapest that fits its people. */
  first_plan: PlanKey;
  price_list: 'standard' | 'lower';
  price_country: string;
  /** Lower prices only: the owner's mobile must be from the salon's country. */
  phone: 'ok' | 'missing' | 'other_country' | null;
  /** What this salon has used that Starter does not include. */
  used: LockedFeature[];
  branches: { branch_id: string; name: string; people: number }[];
  plans: { plan: PlanKey; lengths: PlanOffer[] }[];
}

/** Nothing (null) while the new plans are off. Under the plan's own key, so a payment refreshes both. */
export function usePlanOffers(businessId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['plan', businessId, 'offers'],
    queryFn: async (): Promise<PlanOffers | null> => {
      const { data, error } = await supabase.rpc('plan_offers', { p_business: businessId });
      if (error) throw error;
      return data as unknown as PlanOffers | null;
    },
  });
}

/** What a length costs for one month, to the cent (57.50 for 12 months is 4.79 a month). */
export function monthlyOf(offer: Pick<PlanOffer, 'price_minor' | 'months'>): number {
  return Math.round(offer.price_minor / offer.months);
}

/** The plan to show first, as the server gives it (the console's list price is the same one): the one the salon has, else
 *  the cheapest that fits its people. */
export function firstPlan(offers: PlanOffers): PlanKey {
  return (offers.plans.find((p) => p.plan === offers.first_plan) ?? offers.plans[0])?.plan ?? 'team';
}
