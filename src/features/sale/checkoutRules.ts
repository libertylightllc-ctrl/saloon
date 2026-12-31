/**
 * Checkout's choices for Release 3.1 (the owner's brief part E; H 28 and 31), decided as create_sale decides them so the
 * screen says beforehand what the server would refuse. Pure; tested in checkoutRules.test.ts.
 */
import type { PaymentMethod } from '@/features/sales/api';
import type { Minor } from '@/lib/money';

import type { BasketLine } from './basket';
import { addOnLines } from './saleAddOns';

/**
 * Each new membership's joining fee (H 31) as create_sale adds it: a line of its own after every line the app sends,
 * in the order of their memberships, taxed like the month (on the same services, so the same parts). A month paid on a
 * membership already held has none. Never sent: the server adds it from the plan.
 */
export function joiningFees(lines: readonly BasketLine[]): BasketLine[] {
  return lines
    .filter(
      (l) => l.kind === 'membership' && !l.customerMembershipId && (l.joiningFeeMinor ?? 0) > 0,
    )
    .map((l) => ({
      key: `${l.key}-joining-fee`,
      kind: 'joining_fee' as const,
      ...(l.membershipId ? { membershipId: l.membershipId } : {}),
      name: l.name,
      unitPriceMinor: l.joiningFeeMinor!,
      qty: 1,
      ...(l.parts ? { parts: l.parts } : {}),
    }));
}

/** The lines, their add-ons, then the joining fees (as the server orders them); those already there are made again. */
export function withServerLines(lines: readonly BasketLine[]): BasketLine[] {
  const own = lines.filter((l) => l.kind !== 'joining_fee' && !l.optionOf);
  return [...own, ...addOnLines(own), ...joiningFees(own)];
}

/**
 * Only packages and memberships (and their joining fees): no tip, no guest name, and the staff chooser says "Sold By"
 * (nobody earns commission on them).
 */
export const prepaidOnly = (lines: readonly BasketLine[]) =>
  lines.length > 0 &&
  lines.every((l) => l.kind === 'package' || l.kind === 'membership' || l.kind === 'joining_fee');

/** A package or a new membership is sold only to a customer with a phone (H 28); a month paid on one held is not. */
export const needsPhone = (lines: readonly BasketLine[]) =>
  lines.some((l) => l.kind === 'package' || (l.kind === 'membership' && !l.customerMembershipId));

/** No phone on the customer's record (blank counts as none). */
export const phoneMissing = (phone: string | null | undefined) => (phone ?? '').trim() === '';

/**
 * The customer's phone as checkout knows it: the picked customer's (from the book or quick add), else what
 * customer_benefits says (a customer opened from a link or an appointment). Undefined: not known yet, so not blocked.
 */
export function phoneOf(
  picked: { phone?: string | null },
  benefits: { phone?: string | null } | null,
): string | null | undefined {
  if (picked.phone !== undefined && picked.phone !== null && picked.phone.trim() !== '')
    return picked.phone;
  if (benefits && 'phone' in benefits) return benefits.phone ?? null;
  return picked.phone === undefined ? undefined : picked.phone;
}

export type NoteKey =
  | 'sale.willUpdate'
  | 'sale.willUpdateStaff'
  | 'sale.willRecord'
  | 'sale.willRecordStaff';

/**
 * The note under the total: paid (even in part) in cash, the sale moves the drawer's expected cash; paid any other way
 * (card, wallet, a gift card or deposit for all of it, or nothing to pay) it doesn't. `staff`: someone's commission is
 * recorded too.
 */
export function noteKey(o: {
  method: PaymentMethod | 'split';
  split: Partial<Record<PaymentMethod, Minor | null>>;
  due: Minor;
  staff: boolean;
  /** A home visit's cash stays with the stylist (Release 4): the drawer is not touched. */
  cashStays?: boolean;
}): NoteKey {
  const cash =
    !o.cashStays &&
    o.due > 0 && (o.method === 'cash' || (o.method === 'split' && (o.split.cash ?? 0) > 0));
  if (cash) return o.staff ? 'sale.willUpdateStaff' : 'sale.willUpdate';
  return o.staff ? 'sale.willRecordStaff' : 'sale.willRecord';
}
