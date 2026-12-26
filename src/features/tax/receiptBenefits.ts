/**
 * Packages, memberships and loyalty on the receipt (Release 3), from the sale's frozen copy: how each line was paid
 * ("From Package", "Stamp Card Reward") and what the customer has left ("Hair Package: 7 sessions left, valid until
 * 31 Mar 2027", "6 of 10 stamps", "Points: 340"). The same lines go into the WhatsApp text.
 * Release 3.1 (brief part E, H 27): the discount named by what it was (points, a membership's % off, the stamp card's
 * reward, the typed discount), the customer's number beside their name, and each membership's terms.
 */
import { customerNo } from '@/features/customers/number';
import type { SaleBenefits } from '@/features/sales/api';
import { formatBusinessDate, type BusinessDate } from '@/lib/dates';

/** A word in the receipt's language(s); `values(second)` gives the values for the second language. */
export type Say = (key: string, values?: (second: boolean) => Record<string, unknown>) => string;

/** How a line was paid, beside its name (a joining fee says what it is: its name is the membership's). */
export function lineBenefit(
  l: { kind?: string | null; benefit?: string | null },
  say: Say,
): string | null {
  if (l.kind === 'package_use') return say('prepaid.packages.fromPackage');
  if (l.kind === 'membership_use') return say('prepaid.checkout.fromMembership');
  if (l.kind === 'joining_fee') return say('prepaid.receipt.joiningFee');
  if (l.benefit === 'stamp_reward') return say('prepaid.receipt.stampReward');
  if (l.benefit === 'points') return say('prepaid.receipt.pointsReward');
  if (l.benefit === 'membership_off') return say('prepaid.receipt.membershipDiscount');
  return null;
}

/** A line's name on receipts: as sold, but a home visit's travel fee (Release 4) in the receipt's language. */
export const lineName = (l: NamedLine, say: Say): string => {
  if (l.kind === 'travel_fee') return say('homeVisits.travelFee');
  const pet = l.pets?.name ?? l.pet_name;
  // An add-on (Release 7) stands under its service.
  return `${l.option_of ? '+ ' : ''}${pet ? `${pet}: ${l.name_snapshot}` : l.name_snapshot}`;
};
/** The pet a line was for (Release 6): read with the sale, or as the receipt link gives it. */
export interface NamedLine {
  kind?: string | null;
  name_snapshot: string;
  pets?: { name: string } | null;
  pet_name?: string | null;
  /** The line of its service, for an add-on. */
  option_of?: string | null;
}

/** Whole rewards the points are worth, or how many more are needed for the first one. Null when points buy nothing. */
export function pointsValue(p: {
  have: number;
  reward_points?: number | null;
  reward_minor?: number | null;
  min?: number | null;
}): { worth: number } | { more: number; reward: number } | null {
  const each = p.reward_points ?? 0;
  const minor = p.reward_minor ?? 0;
  if (each <= 0 || minor <= 0) return null;
  // The first reward needs the salon's minimum too, in whole rewards.
  const first = Math.max(1, Math.ceil((p.min ?? 0) / each));
  const need = first * each;
  if (p.have < need) return { more: need - p.have, reward: first * minor };
  return { worth: Math.floor(p.have / each) * minor };
}

/** What the customer has left after the sale. `money` writes an amount in the receipt's currency. */
export function benefitNotes(
  b: SaleBenefits | undefined,
  say: Say,
  language: string,
  language2: string | null,
  money: (minor: number) => string,
): string[] {
  if (!b) return [];
  const date = (d: string, second: boolean) =>
    formatBusinessDate(
      d as BusinessDate,
      'dd MMM yyyy',
      second ? (language2 ?? language) : language,
    );
  return [
    ...(b.packages ?? []).map((k) =>
      k.valid_until
        ? say('prepaid.receipt.packageLeftUntil', (second) => ({
            package: k.name,
            count: k.left,
            date: date(k.valid_until!, second),
          }))
        : say('prepaid.receipt.packageLeft', () => ({ package: k.name, count: k.left })),
    ),
    ...(b.memberships ?? []).flatMap((m) => [
      ...(m.visits_left !== null && m.visits_left !== undefined
        ? [
            say('prepaid.receipt.visitsLeft', () => ({ membership: m.name, count: m.visits_left })),
          ]
        : []),
      m.price_minor
        ? say('prepaid.receipt.nextPayment', (second) => ({
            membership: m.name,
            amount: money(m.price_minor!),
            date: date(m.due_on, second),
          }))
        : say('prepaid.receipt.nextPaymentDate', (second) => ({
            membership: m.name,
            date: date(m.due_on, second),
          })),
    ]),
    ...(b.stamps
      ? [say('prepaid.receipt.stamps', () => ({ have: b.stamps!.have, needed: b.stamps!.needed }))]
      : []),
    ...(b.points ? [pointsNote(b.points, say, money)] : []),
  ];
}

/** "Points: 79 earned, 200 used. Balance 778. Worth QAR 35 off."; nothing earned or used: "Points: 778." and its worth. */
function pointsNote(
  p: NonNullable<SaleBenefits['points']>,
  say: Say,
  money: (minor: number) => string,
): string {
  const value = pointsValue(p);
  return [
    p.earned > 0 || p.used > 0
      ? say(
          p.used > 0 ? 'prepaid.receipt.pointsEarnedUsed' : 'prepaid.receipt.pointsEarned',
          () => ({ earned: p.earned, used: p.used, have: p.have }),
        )
      : say('prepaid.receipt.pointsNow', () => ({ have: p.have })),
    value && 'worth' in value
      ? say('prepaid.receipt.pointsWorth', () => ({ amount: money(value.worth) }))
      : value
        ? say('prepaid.receipt.pointsMore', () => ({
            more: value.more,
            amount: money(value.reward),
          }))
        : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** The customer's name with their number ("Fatima Ali · C-0042"), or the name alone. */
export function customerWithNo(name: string, number: number | null | undefined): string {
  return number ? `${name} · ${customerNo(number)}` : name;
}

/** The word for the customer on a receipt: a pet salon's customers are Pet Parents (Release 6). */
export const customerWord = (sale: { branches?: { mode: string } | null }): 'pets.parent' | 'sale.customer' =>
  sale.branches?.mode === 'pets' ? 'pets.parent' : 'sale.customer';

/** The customer's number on a loaded sale (SALE_WITH_STAFF's `customer_no`) or the shared receipt (`customer_number`). */
export function customerNumberOf(sale: {
  customer_number?: number | null;
  customer_no?: { number: number | null } | null;
}): number | null {
  return sale.customer_number ?? sale.customer_no?.number ?? null;
}

/** A membership's or package's terms on its line: from the shared receipt, else the sale's frozen copy. */
export function lineTerms(
  l: {
    kind?: string | null;
    customer_membership_id?: string | null;
    customer_package_id?: string | null;
    membership_terms?: string | null;
    package_terms?: string | null;
  },
  b: SaleBenefits | undefined,
): string | null {
  const terms =
    l.kind === 'membership'
      ? (l.membership_terms ??
        b?.memberships?.find((m) => m.id === l.customer_membership_id)?.terms)
      : l.kind === 'package'
        ? (l.package_terms ?? b?.packages?.find((k) => k.id === l.customer_package_id)?.terms)
        : null;
  return terms?.trim() ? terms.trim() : null;
}

/** A sale line as the discount split reads it. */
export interface DiscountLine {
  kind?: string | null;
  qty: number | string;
  unit_price_minor: number;
  /** Every discount on the line: its own (reward, points, % off) and its share of the typed discount. */
  discount_minor?: number | null;
  benefit?: string | null;
  customer_membership_id?: string | null;
}

export type DiscountPart =
  | { kind: 'membership_off'; amount: number; name: string | null }
  | { kind: 'stamp_reward'; amount: number }
  | { kind: 'points'; amount: number; points: number | null }
  | { kind: 'discount'; amount: number };

const gross = (l: DiscountLine) => Math.round(l.unit_price_minor * Number(l.qty));
const lineDiscount = (l: DiscountLine) => Math.max(Number(l.discount_minor ?? 0), 0);

/**
 * The sale's discount (`total`: every discount together) split by what it was. The points come from the frozen copy
 * when it has them (exact). The typed discount is spread over the lines by what was left on each, so the lines with no
 * reward show its rate r: it is r × (what was left after every discount) ÷ (1 − r), and a rewarded line's own discount
 * is its discount less its share. Each named part is capped by what is left, points first, so the parts always add up
 * to the total; what no reward explains is the typed discount. Lines without `discount_minor` (older receipts) give
 * one "Discount".
 */
export function discountParts(o: {
  total: number;
  subtotal: number;
  lines: readonly DiscountLine[];
  benefits?: SaleBenefits;
}): DiscountPart[] {
  const total = Math.max(o.total, 0);
  if (total === 0) return [];
  if (!o.lines.some((l) => l.benefit) || o.lines.every((l) => l.discount_minor === undefined))
    return [{ kind: 'discount', amount: total }];
  // A travel fee takes no part in any discount.
  const travel = o.lines.filter((l) => l.kind === 'travel_fee').reduce((n, l) => n + gross(l), 0);
  const plain = o.lines.filter((l) => !l.benefit && l.kind !== 'travel_fee' && gross(l) > 0);
  const plainGross = plain.reduce((n, l) => n + gross(l), 0);
  const r = plainGross > 0 ? plain.reduce((n, l) => n + lineDiscount(l), 0) / plainGross : 0;
  const typed =
    r >= 1
      ? total
      : Math.min(Math.max(Math.round((r * Math.max(o.subtotal - travel - total, 0)) / (1 - r)), 0), total);
  const own = (ls: readonly DiscountLine[]) =>
    ls.reduce(
      (n, l) => n + (r >= 1 ? 0 : lineDiscount(l) - (r * (gross(l) - lineDiscount(l))) / (1 - r)),
      0,
    );
  let left = total - typed;
  const take = (raw: number) => {
    const amount = Math.min(Math.max(Math.round(raw), 0), left);
    left -= amount;
    return amount;
  };
  const used = o.benefits?.points;
  const points = take(
    used && used.used_minor > 0
      ? used.used_minor
      : own(o.lines.filter((l) => l.benefit === 'points')),
  );
  const stamp = take(own(o.lines.filter((l) => l.benefit === 'stamp_reward')));
  const groups = [
    ...new Set(
      o.lines
        .filter((l) => l.benefit === 'membership_off')
        .map((l) => l.customer_membership_id ?? ''),
    ),
  ];
  const memberships = groups.map((id) => ({
    kind: 'membership_off' as const,
    amount: take(
      own(
        o.lines.filter(
          (l) => l.benefit === 'membership_off' && (l.customer_membership_id ?? '') === id,
        ),
      ),
    ),
    name: o.benefits?.memberships?.find((m) => m.id === id)?.name ?? null,
  }));
  const parts: DiscountPart[] = [
    ...memberships,
    { kind: 'stamp_reward', amount: stamp },
    { kind: 'points', amount: points, points: used && used.used > 0 ? used.used : null },
    { kind: 'discount', amount: typed + left },
  ];
  return parts.filter((p) => p.amount > 0);
}

/** A discount part's label: "Points Reward (300 points)", "Membership Discount (Gold)", "Stamp Card Reward", "Discount". */
export function discountLabel(p: DiscountPart, say: Say): string {
  switch (p.kind) {
    case 'membership_off':
      return p.name
        ? say('sale.membershipOffLine', () => ({ name: p.name }))
        : say('prepaid.receipt.membershipDiscount');
    case 'stamp_reward':
      return say('prepaid.receipt.stampReward');
    case 'points':
      return p.points
        ? say('sale.pointsRewardLine', () => ({ points: p.points }))
        : say('prepaid.receipt.pointsReward');
    default:
      return say('sale.discount');
  }
}
