/**
 * Packages, memberships and loyalty on the receipt (Release 3), from the sale's frozen copy: how each line was paid
 * ("From Package", "Stamp Card Reward") and what the customer has left ("Hair Package: 7 sessions left, valid until
 * 31 Mar 2027", "6 of 10 stamps", "Points: 340"). The same lines go into the WhatsApp text.
 */
import type { SaleBenefits } from '@/features/sales/api';
import { formatBusinessDate, type BusinessDate } from '@/lib/dates';

/** A word in the receipt's language(s); `values(second)` gives the values for the second language. */
export type Say = (key: string, values?: (second: boolean) => Record<string, unknown>) => string;

/** How a line was paid, beside its name. */
export function lineBenefit(l: { kind?: string | null; benefit?: string | null }, say: Say): string | null {
  if (l.kind === 'package_use') return say('prepaid.packages.fromPackage');
  if (l.kind === 'membership_use') return say('prepaid.checkout.fromMembership');
  if (l.benefit === 'stamp_reward') return say('prepaid.receipt.stampReward');
  if (l.benefit === 'points') return say('prepaid.receipt.pointsReward');
  if (l.benefit === 'membership_off') return say('prepaid.receipt.membershipDiscount');
  return null;
}

/** What the customer has left after the sale. */
export function benefitNotes(b: SaleBenefits | undefined, say: Say, language: string, language2: string | null): string[] {
  if (!b) return [];
  const date = (d: string, second: boolean) => formatBusinessDate(d as BusinessDate, 'dd MMM yyyy', second ? (language2 ?? language) : language);
  return [
    ...(b.packages ?? []).map((k) =>
      k.valid_until
        ? say('prepaid.receipt.packageLeftUntil', (second) => ({ package: k.name, count: k.left, date: date(k.valid_until!, second) }))
        : say('prepaid.receipt.packageLeft', () => ({ package: k.name, count: k.left })),
    ),
    ...(b.memberships ?? []).map((m) =>
      m.visits_left !== null && m.visits_left !== undefined
        ? say('prepaid.receipt.membershipVisits', (second) => ({ membership: m.name, count: m.visits_left, date: date(m.due_on, second) }))
        : say('prepaid.receipt.membershipRenewsOn', (second) => ({ membership: m.name, date: date(m.due_on, second) })),
    ),
    ...(b.stamps ? [say('prepaid.receipt.stamps', () => ({ have: b.stamps!.have, needed: b.stamps!.needed }))] : []),
    ...(b.points ? [say('prepaid.receipt.points', () => ({ points: b.points!.have }))] : []),
  ];
}
