/**
 * The live summary card of the package and membership forms (Release 3.1, part C), as numbers: money in integer minor
 * units, the saving in whole percent. The saving is left out when the price is not lower than the normal value (or
 * saves less than 1%): the card then shows the value and the price only.
 */
import { percentOf } from '@/lib/money';

/** Whole percent saved by paying `price` for what normally costs `normal`; null when there is no saving to show. */
export function savedPercent(normal: number, price: number): number | null {
  if (normal <= 0 || price <= 0 || price >= normal) return null;
  const percent = Math.min(99, Math.round(((normal - price) * 100) / normal));
  return percent >= 1 ? percent : null;
}

export interface PackageSummary {
  /** The sessions at the services' normal prices. */
  value: number;
  price: number;
  savedPercent: number | null;
  /** The price of one session (the price over all sessions, rounded to the minor unit). */
  each: number;
}

/** A package: its sessions at their normal prices against the price charged; null until a session and a price exist. */
export function packageSummary(
  lines: readonly { sessions: number; price_minor: number }[],
  price: number,
): PackageSummary | null {
  const counted = lines.filter((l) => l.sessions > 0);
  const sessions = counted.reduce((n, l) => n + l.sessions, 0);
  if (sessions <= 0 || price <= 0) return null;
  const value = counted.reduce((n, l) => n + l.sessions * l.price_minor, 0);
  return {
    value,
    price,
    savedPercent: savedPercent(value, price),
    each: Math.round(price / sessions),
  };
}

export interface VisitsSummary {
  count: number;
  /** One visit's normal price (the first service chosen). */
  each: number;
  /** The month's visits at that price. */
  value: number;
  savedPercent: number | null;
}

/** A membership of visits a month, against the normal price of the first service chosen. */
export function visitsSummary(
  visits: number | null,
  servicePrice: number | null,
  monthly: number,
): VisitsSummary | null {
  if (!visits || visits <= 0 || servicePrice === null || servicePrice <= 0 || monthly <= 0)
    return null;
  const value = visits * servicePrice;
  return { count: visits, each: servicePrice, value, savedPercent: savedPercent(value, monthly) };
}

/** A % off membership: what the first service chosen costs with it. */
export function percentSummary(
  servicePrice: number | null,
  bps: number | null,
): { price: number; amount: number } | null {
  if (servicePrice === null || servicePrice <= 0 || bps === null || bps <= 0 || bps > 10_000)
    return null;
  return { price: servicePrice, amount: servicePrice - percentOf(servicePrice, bps) };
}

/** The parts of a summary sentence are separated by "·" or ";" (Arabic and Urdu "؛"), in every language. */
const SEPARATOR = /(\s*[·;؛]\s*)/;

/**
 * The sentence without the part that holds `marker` (with its separator): "Normal value 100 · You charge 120 · Customer
 * saves ⁂ · 12 per session" → "Normal value 100 · You charge 120 · 12 per session". Unchanged when no part holds it.
 */
export function dropPart(text: string, marker: string): string {
  const pieces = text.split(SEPARATOR);
  const at = pieces.findIndex((p, i) => i % 2 === 0 && p.includes(marker));
  if (at < 0) return text;
  pieces.splice(at === 0 ? 0 : at - 1, pieces.length === 1 ? 1 : 2);
  return pieces.join('');
}
