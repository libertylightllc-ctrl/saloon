/**
 * The visitor's plan price, as the pricing card shows it (AED in the UAE, USD elsewhere), read from the price list
 * salons are billed from (Part 2.1). Also used by the FAQ and the "under … a day" line.
 */
import { listPrice, perDayUnder, priceText } from '@/config/pricing';
import { usePublicPrices } from '@/features/plan/api';

import { useVisitorInUae } from './visitor';


export interface LandingPrice {
  price: string;
  extra: string;
  /** "Under" this a day (src/config/pricing.json: AED 2, USD 0.50). */
  perDay: string;
  people: number;
  /** A new salon's free days (Console → Settings, "Free days for a new salon"). */
  freeDays: number;
}

/** Null until both the price and the visitor's country are known. */
export function useLandingPrice(): LandingPrice | null {
  const prices = usePublicPrices();
  const uae = useVisitorInUae();
  const p = prices.data;
  if (!p || uae === null) return null;
  const currency = uae ? 'AED' : 'USD';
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
