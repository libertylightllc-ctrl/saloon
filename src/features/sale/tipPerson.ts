/**
 * Whose a tip is (owner's choice of 25 Dec 2026: a tip always has a name). Checkout fills in the person of the sale, else
 * whoever did the most on it, as create_sale does (migration 222); one tap gives it to someone else. Pure; tested.
 */
import type { SaleInput } from '@/features/sales/api';
import { multiply, type Minor } from '@/lib/money';

import type { BasketLine } from './basket';

export function usualTipPerson(lines: readonly BasketLine[], employeeId: string | null): string | null {
  if (employeeId) return employeeId;
  const did = new Map<string, Minor>();
  for (const l of lines) {
    const who = l.employeeId ?? l.pet?.groomerId;
    if (who) did.set(who, (did.get(who) ?? 0) + multiply(l.unitPriceMinor, l.qty));
  }
  let most: string | null = null;
  // The first line wins when two did as much.
  for (const [who, amount] of did) if (most === null || amount > did.get(most)!) most = who;
  return most;
}

/** What create_sale is sent. `people` empty: a salon with no staff yet has nobody to name, so the tip waits for a name. */
export function tipPersonInput(tip: Minor, who: string | null, people: number): Pick<SaleInput, 'tip_employee_id' | 'tip_named'> {
  if (tip <= 0) return {};
  if (who) return { tip_employee_id: who, tip_named: true };
  return people ? { tip_named: true } : {};
}
