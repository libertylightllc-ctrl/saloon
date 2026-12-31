/**
 * Packages, memberships and loyalty at the till (Release 3), worked out as create_sale works them out so the screen
 * shows what the server charges: a session or a visit costs nothing; a membership's % off, the stamp card's reward and
 * points are each line's own discount (points spread by amount over the lines paid with money); a package or a
 * membership sold is taxed on parts, its price split over its services by their normal prices with the rounding on
 * the last part. The server stays the authority.
 */
import type { Service } from '@/features/catalog/api';
import type { SaleLineInput } from '@/features/sales/api';
import type { TaxCategory } from '@/features/tax/types';
import { allocate, multiply, type Minor } from '@/lib/money';

import type { BasketLine } from './basket';
import { withServerLines } from './checkoutRules';

/** How a service line is paid with something the customer has. */
export type LineUse =
  /** A session of a package the customer has (or one shared with them). */
  | { kind: 'package'; customerPackageItemId: string; from: string }
  /** A session of the package sold on this same sale. */
  | { kind: 'package_new'; packageLineKey: string; from: string }
  /** A visit of the customer's membership. */
  | { kind: 'membership'; customerMembershipId: string; from: string }
  /** The membership's % off this service. */
  | { kind: 'membership_off'; customerMembershipId: string; bps: number; from: string };

/** One part of a package or membership sold, for tax: a service and its weight (normal price, × sessions). */
export interface TaxPart {
  serviceId: string | null;
  name: string;
  weight: number;
  /** A package's sessions of this service. */
  sessions?: number;
  /** The pet sizes a package's sessions are for (Release 6); none: every size. */
  sizes?: string[] | null;
  /** Null: the salon's usual kind of service (a % off membership on every service). */
  category: TaxCategory | null;
}

/** The stamp card's reward on one line, and points used (whole rewards only). */
export interface SaleRewards {
  reward?: { key: string; free: boolean; bps: number | null } | null;
  pointsMinor?: Minor;
}

/** A package session or a membership visit: no price at the till. */
export const isPrepaidUse = (l: BasketLine) =>
  l.use !== undefined && l.use.kind !== 'membership_off';

/** Price × quantity, or nothing for a session or a visit. */
export const lineGross = (l: BasketLine): Minor =>
  isPrepaidUse(l) ? 0 : multiply(l.unitPriceMinor, l.qty);

/**
 * Lines paid with money that points may come off (as create_sale: not gift cards sold, not sessions or visits; a new
 * membership's joining fee too, after every other line).
 */
const takesPoints = (l: BasketLine) => !isPrepaidUse(l) && l.kind !== 'gift_card';

/** Postgres round(): half away from zero. */
const roundHalfAway = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

/** Each line's own discount: a membership's % off and the stamp reward first, then points spread by amount. */
export function ownDiscounts(
  lines: readonly BasketLine[],
  rewards: SaleRewards = {},
): Map<string, Minor> {
  const own = new Map<string, Minor>();
  for (const l of lines) {
    if (l.use?.kind === 'membership_off')
      own.set(l.key, roundHalfAway((lineGross(l) * l.use.bps) / 10000));
  }
  const reward = rewards.reward;
  const rewarded = reward ? lines.find((l) => l.key === reward.key) : undefined;
  if (reward && rewarded) {
    const gross = lineGross(rewarded);
    own.set(rewarded.key, reward.free ? gross : roundHalfAway((gross * (reward.bps ?? 0)) / 10000));
  }
  const points = rewards.pointsMinor ?? 0;
  const paid = lines.filter(takesPoints);
  if (points > 0 && paid.length) {
    const weights = paid.map((l) => Math.max(lineGross(l) - (own.get(l.key) ?? 0), 0));
    const parts = allocate(
      Math.min(
        points,
        weights.reduce((a, b) => a + b, 0),
      ),
      weights,
    );
    paid.forEach((l, i) => own.set(l.key, (own.get(l.key) ?? 0) + parts[i]!));
  }
  return own;
}

/** The most points can take off: the lines paid with money (joining fees included), after their own discounts. */
export function pointsRoom(basket: readonly BasketLine[], rewards: SaleRewards = {}): Minor {
  const lines = withServerLines(basket);
  const own = ownDiscounts(lines, { reward: rewards.reward });
  return lines
    .filter(takesPoints)
    .reduce((n, l) => n + Math.max(lineGross(l) - (own.get(l.key) ?? 0), 0), 0);
}

/**
 * split_last: `total` split by `weights`, each part rounded down and the last part taking what is left, so the parts
 * add up exactly (the owner, 17 Dec 2026). All weights 0: even parts.
 */
export function splitLast(total: Minor, weights: readonly number[]): Minor[] {
  const w = weights.map((x) => Math.max(x, 0));
  const sum = w.reduce((a, b) => a + b, 0);
  const out: Minor[] = [];
  let done = 0;
  w.forEach((x, i) => {
    const part =
      i === w.length - 1
        ? total - done
        : sum === 0
          ? Math.trunc(total / w.length)
          : Number((BigInt(total) * BigInt(x)) / BigInt(sum)) -
            (total < 0 && (BigInt(total) * BigInt(x)) % BigInt(sum) !== 0n ? 1 : 0);
    out.push(part);
    done += part;
  });
  return out;
}

/** Parts in the server's order (by service name, then id), so the rounding lands on the same part. */
export function sortParts(parts: TaxPart[]): TaxPart[] {
  const key = (p: TaxPart) => `${p.name}\u0000${p.serviceId ?? ''}`;
  return [...parts].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

/**
 * The lines create_sale is sent, each numbered from 1 as the server numbers them: every line but the joining fees, which
 * the server adds itself.
 */
export function salePayload(lines: readonly BasketLine[]): SaleLineInput[] {
  const sent = lines.filter((l) => l.kind !== 'joining_fee');
  return sent.map((l) => linePayload(l, (key) => sent.findIndex((x) => x.key === key) + 1));
}

/** The line as create_sale reads it; `index` gives a line's number on the sale (from 1) for a package sold on it. */
export function linePayload(l: BasketLine, index: (key: string) => number): SaleLineInput {
  return { ...linePart(l, index), ...petPart(l), ...pairPart(l), ...addOnPart(l) };
}

/** The add-ons by id (Release 7); a session of a booked service still says it was booked, for the add-ons' booked prices. */
function addOnPart(l: BasketLine): Partial<SaleLineInput> {
  if (!l.addOns?.length) return {};
  return { option_ids: l.addOns.map((o) => o.id), ...(l.booked ? { booked: true } : {}) };
}

/** Which pet the line is for (Release 6): its booking says it; without one, the pet itself or only a size. */
function petPart({ pet }: BasketLine): Partial<SaleLineInput> {
  if (!pet) return {};
  // On one bill for a group (Release 7) each guest keeps the person of their own booking.
  if (pet.appointmentId) return { appointment_id: pet.appointmentId, ...(pet.guest && pet.groomerId ? { employee_id: pet.groomerId } : {}) };
  return {
    ...(pet.petId ? { pet_id: pet.petId } : {}),
    ...(pet.size ? { pet_size: pet.size } : {}),
    ...(pet.coat ? { pet_coat: pet.coat } : {}),
  };
}

/** Who bathed and who groomed, and the bath's part, when checkout says something else than the booking (Release 6B). */
function pairPart(l: BasketLine): Partial<SaleLineInput> {
  const named = l.employeeId ?? null;
  return {
    ...(l.batherId !== undefined || named ? { bather_id: l.batherId === undefined ? (l.pet?.batherId ?? null) : l.batherId } : {}),
    ...(named ? { employee_id: named } : {}),
    ...(l.bathBps !== undefined ? { bath_bps: l.bathBps } : {}),
  };
}

function linePart(l: BasketLine, index: (key: string) => number): SaleLineInput {
  const use = l.use;
  if (use?.kind === 'package')
    return { kind: 'package_use', customer_package_item_id: use.customerPackageItemId, qty: 1 };
  if (use?.kind === 'package_new')
    return {
      kind: 'package_use',
      package_line: index(use.packageLineKey),
      service_id: l.serviceId,
      qty: 1,
    };
  if (use?.kind === 'membership')
    return {
      kind: 'membership_use',
      customer_membership_id: use.customerMembershipId,
      service_id: l.serviceId,
      qty: 1,
    };
  if (l.kind === 'package') return { kind: 'package', package_id: l.packageId, qty: 1 };
  if (l.kind === 'membership')
    return l.customerMembershipId
      ? { kind: 'membership', customer_membership_id: l.customerMembershipId, qty: 1 }
      : { kind: 'membership', membership_id: l.membershipId, qty: 1 };
  if (l.kind === 'service')
    return {
      kind: 'service',
      service_id: l.serviceId,
      qty: l.qty,
      ...(l.priceChanged ? { price_minor: l.unitPriceMinor } : {}),
      ...(l.booked ? { booked: true } : {}),
      ...(use?.kind === 'membership_off' ? { membership_off: use.customerMembershipId } : {}),
    };
  if (l.kind === 'retail') return { kind: 'retail', item_id: l.itemId, qty: l.qty };
  if (l.kind === 'gift_card')
    return {
      kind: 'gift_card',
      name: l.name,
      unit_price_minor: l.unitPriceMinor,
      qty: 1,
      ...(l.gift ? { gift: l.gift } : {}),
    };
  return {
    kind: 'custom',
    name: l.name,
    unit_price_minor: l.unitPriceMinor,
    qty: l.qty,
    ...(l.category ? { tax_category: l.category } : {}),
  };
}

/** Packages and memberships are sold to a named customer; sessions and visits are used by one. */
export const needsCustomer = (lines: readonly BasketLine[]) =>
  lines.some((l) => l.kind === 'package' || l.kind === 'membership' || l.use !== undefined);

/** What the sale takes off the shelves: products sold, and each service's recipe (a session or a visit too). */
export function stockUsed(
  lines: readonly BasketLine[],
  services: readonly Service[],
): { name: string; qty: number; unit: string }[] {
  const usage = new Map<string, { qty: number; unit: string }>();
  for (const line of lines) {
    if (line.kind === 'retail') {
      const prev = usage.get(line.name);
      usage.set(line.name, { qty: (prev?.qty ?? 0) + line.qty, unit: line.unit ?? 'pcs' });
      continue;
    }
    const service = services.find((s) => s.id === line.serviceId);
    for (const r of service?.recipe ?? []) {
      const prev = usage.get(r.name);
      usage.set(r.name, { qty: (prev?.qty ?? 0) + r.qty * line.qty, unit: r.unit });
    }
  }
  return [...usage.entries()].map(([name, u]) => ({ name, ...u }));
}
