/**
 * The plan price the home page shows, in USD for every visitor (global pricing brief of 12 Dec 2026, A2), read from the
 * price list salons are billed from (Part 2.1). Also used by the FAQ and the "under … a day" line.
 */
import { listPrice, perDayUnder, priceText } from '@/config/pricing';
import { usePublicPrices } from '@/features/plan/api';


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
}

/** Null until the price list is read. */
export function useLandingPrice(): LandingPrice | null {
  const prices = usePublicPrices();
  const p = prices.data;
  if (!p) return null;
  const currency = SITE_CURRENCY;
  const month = listPrice(p.prices, currency, 1);
  if (!month) return null;
  return {
    price: priceText(month.branch_minor, currency),
    extra: priceText(month.login_minor, currency),
    perDay: priceText(perDayUnder(month.branch_minor, currency), currency),
    people: p.included_people,
    freeDays: p.public_free_days,
  };
}
