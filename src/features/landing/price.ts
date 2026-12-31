/**
 * The plan price the home page shows, in USD for every visitor (global pricing brief of 12 Dec 2026, A2), read from the
 * price list salons are billed from (Part 2.1). Also used by the FAQ and the "under … a day" line.
 */
import { useQuery } from '@tanstack/react-query';

import { listPrice, perDayUnder, priceText } from '@/config/pricing';
import { plansFor, usePublicPrices, type PublicPlanList } from '@/features/plan/api';
import { visitorCountry } from '@/lib/geo';

/** The website's one currency (as scripts/site/page.mjs SITE_CURRENCY). */
export const SITE_CURRENCY = 'USD';

export interface LandingPrice {
  price: string;
  extra: string;
  /** "Under" this a day (src/config/pricing.json: USD 0.50). */
  perDay: string;
  people: number;
  /** A new salon's free days (Console → Settings, "Free days for a new salon"). */
  freeDays: number;
  /** Starter, Advanced and Team for the visitor's own country, once they are on sale; no other country's prices are named. */
  plans: PublicPlanList | null;
  /** The country these prices are for; null when it cannot be told (then they are the standard ones). */
  country: string | null;
}

/** "USD 9.99": a month's share of the 3-month price, for each plan, each person above Team's 10 and above Starter's 5. */
export function planFigures(list: PublicPlanList) {
  const month = (minor: number) => priceText(Math.round(minor / 3), 'USD');
  return {
    starter: month(list.starter[3].branch_minor),
    advanced: month(list.advanced[3].branch_minor),
    team: month(list.team[3].branch_minor),
    extra: month(list.team[3].person_minor),
    starterExtra: month(list.starter[3].person_minor),
  };
}

/** Null until the price list is read and the visitor's country is known, or cannot be told. */
export function useLandingPrice(): LandingPrice | null {
  const prices = usePublicPrices();
  // By connection only, as the website: unknown means the standard prices (owner, 31 Dec 2026).
  const where = useQuery({ queryKey: ['visitor-country'], queryFn: () => visitorCountry(), staleTime: Infinity });
  const p = prices.data;
  if (!p || where.isPending) return null;
  const country = where.data ?? null;
  const currency = SITE_CURRENCY;
  const month = listPrice(p.prices, currency, 1);
  if (!month) return null;
  return {
    price: priceText(month.branch_minor, currency),
    extra: priceText(month.login_minor, currency),
    perDay: priceText(perDayUnder(month.branch_minor, currency), currency),
    people: p.included_people,
    freeDays: p.public_free_days,
    plans: p.plans && plansFor(p.plans, country),
    country,
  };
}
