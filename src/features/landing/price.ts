/**
 * The plan price the home page shows, in USD for every visitor (global pricing brief of 12 Dec 2026, A2), read from the
 * price list salons are billed from (Part 2.1). Also used by the FAQ and the "under … a day" line.
 */
import { listPrice, perDayUnder, priceText } from '@/config/pricing';
import { usePublicPrices, type PublicPlanList } from '@/features/plan/api';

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
  /** Starter, Advanced and Team for the visitor's own country (the server decides it), once they are on sale. */
  plans: PublicPlanList | null;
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

/** Null until the prices are read. */
export function useLandingPrice(): LandingPrice | null {
  const p = usePublicPrices().data;
  if (!p) return null;
  const currency = SITE_CURRENCY;
  // The one price from before the plans: the server gives it only while the plans are not on sale.
  const month = listPrice(p.prices, currency, 1);
  if (!p.plans && !month) return null;
  return {
    price: month ? priceText(month.branch_minor, currency) : '',
    extra: month ? priceText(month.login_minor, currency) : '',
    perDay: month ? priceText(perDayUnder(month.branch_minor, currency), currency) : '',
    people: p.included_people,
    freeDays: p.public_free_days,
    plans: p.plans,
  };
}
