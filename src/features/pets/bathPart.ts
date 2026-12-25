/**
 * Bather And Groomer (Release 6B): the bath's part of a pet service's time and price, worked out as the database does
 * (pet_parts, create_sale), so what the screen shows is what is booked and paid.
 */
import type { Minor } from '@/lib/money';

/** The bath's part, in basis points; null: one person does the whole service. */
export interface BathPart {
  time: number | null;
  price: number | null;
}

/** What the switch starts with. */
export const USUAL_BATH_PART: BathPart = { time: 4000, price: 4000 };
/** The least and the most the bath can be, in percent. */
export const BATH_MIN = 5;
export const BATH_MAX = 95;

const wrong = (bps: number | null) => bps === null || bps < BATH_MIN * 100 || bps > BATH_MAX * 100;
export const bathPartOk = (p: BathPart | null) => p === null || (!wrong(p.time) && !wrong(p.price));

/** Minutes of the bath in a visit, in steps of five and at least five for each person; null when nobody shares it. */
export function bathMinutes(services: readonly { minutes: number; bps: number | null }[]): number | null {
  const work = services.reduce((n, s) => n + s.minutes, 0);
  const parts = services.reduce((n, s) => n + s.minutes * (s.bps ?? 0), 0);
  if (parts <= 0 || work < 10) return null;
  return Math.max(5, Math.min(Math.round(parts / 50_000) * 5, work - 5));
}

/** The bather's part of a price, rounded down; the groomer has the rest. */
export const bathShare = (price: Minor, bps: number): Minor => Math.floor((price * bps) / 10_000);
