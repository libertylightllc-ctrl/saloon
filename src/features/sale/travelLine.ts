/**
 * The travel fee of a home visit (Release 4) as create_sale adds it: a line of its own after every other line, outside
 * the discounts and points, taxed as the services done (split by what they cost), as any service, or not at all, as the
 * branch chose. Never sent: the server takes it from the booking. Pure; tested in travelLine.test.ts.
 */
import type { TravelTax } from '@/features/home/api';
import type { TaxLineInput } from '@/features/tax/engine';
import type { TaxCategory } from '@/features/tax/types';
import { sum, type Minor } from '@/lib/money';

import type { BasketLine, BasketTax } from './basket';
import { isPrepaidUse, lineGross, splitLast } from './benefitLines';

export interface TravelFee {
  fee: Minor;
  tax: TravelTax;
}

/** The fee's lines for the tax: one, or one for each kind of service done. */
export function travelTaxLines(
  travel: TravelFee,
  lines: readonly BasketLine[],
  engine: BasketTax,
): TaxLineInput[] {
  const whole = (category: TaxCategory): TaxLineInput[] => [
    { gross: travel.fee, discount: 0, category, gstRate: null, outside: true },
  ];
  if (travel.tax === 'none') return whole('exempt');
  if (travel.tax === 'standard') return whole('other_service');
  const usual = engine.categoryOf({ key: '', kind: 'custom', name: '', unitPriceMinor: 0, qty: 1 });
  const weights = new Map<TaxCategory, number>();
  for (const l of lines) {
    const { category } = engine.categoryOf(l);
    if (l.kind !== 'service' && (l.kind !== 'custom' || category === 'product')) continue;
    // A session or a visit costs nothing here: its usual price counts.
    const weight = isPrepaidUse(l)
      ? (engine.usualPrice?.(l.serviceId!) ?? l.unitPriceMinor)
      : lineGross(l);
    weights.set(category, (weights.get(category) ?? 0) + weight);
  }
  if (weights.size === 0) return whole(usual.category);
  const sorted = [...weights].sort(([a], [b]) => (a < b ? -1 : 1));
  const parts = splitLast(
    travel.fee,
    sorted.map(([, w]) => w),
  );
  return sorted.map(([category], i) => ({
    gross: parts[i]!,
    discount: 0,
    category,
    gstRate: null,
    outside: true,
  }));
}

/** The cash of a home visit that stays with the stylist: what is paid in cash, tip included. */
export const homeCash = (payments: readonly { method: string; amount_minor: Minor }[]): Minor =>
  sum(payments.filter((p) => p.method === 'cash').map((p) => p.amount_minor));
