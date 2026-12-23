/**
 * What a service line at checkout could be paid with (Release 3): package sessions left, membership visits, a
 * membership's % off. Release 3.1: why a membership can't be used today, said before saving as create_sale would say
 * it after: paused for travel until a date ("membership_held"), or an Unlimited membership's visits a day used up
 * ("daily_limit"). Pure; tested in benefitUses.test.ts.
 */
import type { TFunction } from 'i18next';

import type { CustomerBenefits, LoyaltyNow, UsableMembership } from '@/features/prepaid/balances';
import type { SalePet } from '@/features/pets/petSale';
import type { BusinessDate } from '@/lib/dates';

import type { BasketLine } from './basket';
import type { LineUse } from './benefitLines';

/** customer_benefits (migration 173) also says, for each membership, its pause and its visits a day. */
export type MembershipNow = UsableMembership & {
  /** The last paused day when a travel pause covers today, else null. */
  held_until?: BusinessDate | null;
  /** Unlimited: visits a day (null: no limit). */
  daily_limit?: number | null;
  /** Visits used today on earlier sales (not returned). */
  visits_today?: number | null;
};

/** customer_benefits with Release 3.1's extras: the customer's phone and each membership's pause and daily limit. */
export type BenefitsNow = Omit<CustomerBenefits, 'memberships'> & {
  phone?: string | null;
  memberships: MembershipNow[];
};

export interface UseOption {
  label: string;
  testID: string;
  use: LineUse;
  /** Sessions or visits left before this one; null: unlimited visits. A % off leaves nothing to count: undefined. */
  remaining?: number | null;
}

/** Why a membership that covers the service can't be used now, with the values its message needs. */
export interface UseBlock {
  membershipId: string;
  code: 'membership_held' | 'daily_limit';
  values: Record<string, string | number>;
}

const covers = (m: MembershipNow, serviceId: string) =>
  m.all_services || m.service_ids.includes(serviceId);

/** A membership's visits already put on this basket. */
const visitsOn = (lines: readonly BasketLine[], membershipId: string) =>
  lines.filter((l) => l.use?.kind === 'membership' && l.use.customerMembershipId === membershipId)
    .length;

/** Unlimited with a daily limit that today's visits (earlier sales and this basket) have reached. */
export function dailyLimitReached(m: MembershipNow, lines: readonly BasketLine[]): boolean {
  if (m.benefit !== 'unlimited' || m.daily_limit === null || m.daily_limit === undefined)
    return false;
  return (m.visits_today ?? 0) + visitsOn(lines, m.id) >= m.daily_limit;
}

/** Why each membership covering this line can't be used now (none when the line is already paid another way). */
export function blocksFor(
  line: BasketLine,
  b: BenefitsNow,
  lines: readonly BasketLine[],
  day: (d: BusinessDate) => string,
): UseBlock[] {
  if (line.use || !line.serviceId) return [];
  const out: UseBlock[] = [];
  for (const m of b.memberships) {
    if (!covers(m, line.serviceId)) continue;
    if (m.held_until)
      out.push({
        membershipId: m.id,
        code: 'membership_held',
        values: { date: day(m.held_until) },
      });
    else if (m.usable && dailyLimitReached(m, lines))
      out.push({ membershipId: m.id, code: 'daily_limit', values: { limit: m.daily_limit! } });
  }
  return out;
}

/** The same reason once, for all the lines it stops. */
export function uniqueBlocks(blocks: readonly UseBlock[]): UseBlock[] {
  return blocks.filter(
    (x, i) => blocks.findIndex((y) => y.membershipId === x.membershipId && y.code === x.code) === i,
  );
}

/** A package for some pet sizes only (Release 6): the line's pet must be one of them, as create_sale checks. */
const fits = (sizes: readonly string[] | null | undefined, line: BasketLine) =>
  !sizes?.length || (line.pet?.size != null && sizes.includes(line.pet.size));

/** The package ending soonest first; one without an end date last. */
const endsFirst = (a: { valid_until: string | null }, b: { valid_until: string | null }) =>
  (a.valid_until ?? '9999').localeCompare(b.valid_until ?? '9999');

/**
 * What this service line could be paid with, the one to use first first (owner, 23 Dec 2026): a membership visit, then
 * the package that ends soonest, then a package sold on this bill, then a membership's % off. Nothing is used by itself.
 */
export function usesFor(
  line: BasketLine,
  b: BenefitsNow,
  lines: readonly BasketLine[],
  tr: TFunction,
): UseOption[] {
  const visits: UseOption[] = [];
  const out: UseOption[] = [];
  const percent: UseOption[] = [];
  if (line.use) return out;
  const usedOf = (match: (u: LineUse) => boolean) =>
    lines.filter((l) => l.use && match(l.use)).length;
  const packages = b.packages
    .filter((p) => p.items.some((i) => i.service_id === line.serviceId))
    .sort(endsFirst);
  for (const p of packages) {
    for (const item of p.items) {
      if (item.service_id !== line.serviceId || !fits(item.sizes, line)) continue;
      const left =
        item.left - usedOf((u) => u.kind === 'package' && u.customerPackageItemId === item.id);
      if (left > 0) {
        out.push({
          label: [
            tr('prepaid.checkout.usePackageLeft', { count: left }),
            // Two packages with the same service: which one.
            ...(packages.length > 1 ? [p.name] : []),
          ].join(' · '),
          testID: 'package',
          remaining: left,
          use: {
            kind: 'package',
            customerPackageItemId: item.id,
            from: p.shared
              ? tr('prepaid.receipt.fromPackageOf', { name: p.holder_name })
              : tr('prepaid.packages.fromPackage'),
          },
        });
      }
    }
  }
  for (const sold of lines.filter((l) => l.kind === 'package')) {
    const part = sold.parts?.find((x) => x.serviceId === line.serviceId);
    const left =
      (part?.sessions ?? 0) -
      usedOf((u) => u.kind === 'package_new' && u.packageLineKey === sold.key);
    if (part && left > 0 && fits(part.sizes, line)) {
      out.push({
        label: tr('prepaid.checkout.usePackageLeft', { count: left }),
        testID: 'new-package',
        remaining: left,
        use: {
          kind: 'package_new',
          packageLineKey: sold.key,
          from: tr('prepaid.packages.fromPackage'),
        },
      });
    }
  }
  for (const m of b.memberships) {
    if (!m.usable || m.held_until || !line.serviceId || !covers(m, line.serviceId)) continue;
    if (m.benefit === 'percent_off') {
      percent.push({
        label: tr('prepaid.checkout.useMembership'),
        testID: 'membership-off',
        use: {
          kind: 'membership_off',
          customerMembershipId: m.id,
          bps: m.percent_bps ?? 0,
          from: tr('prepaid.receipt.membershipDiscount'),
        },
      });
      continue;
    }
    if (dailyLimitReached(m, lines)) continue;
    const left = m.visits_left === null ? null : m.visits_left - visitsOn(lines, m.id);
    if (left === null || left > 0) {
      visits.push({
        remaining: left,
        label:
          left === null
            ? tr('prepaid.checkout.useMembership')
            : tr('prepaid.checkout.useMembershipLeft', { count: left }),
        testID: 'membership',
        use: {
          kind: 'membership',
          customerMembershipId: m.id,
          from: tr('prepaid.checkout.fromMembership'),
        },
      });
    }
  }
  return [...visits, ...out, ...percent];
}

/**
 * "Prepaid · 10 left" on a service in the Sale grid: sessions and visits the chosen customer has left for it, less
 * those already on this bill. unlimited: a membership covers it without a count. Null: nothing prepaid.
 */
export function prepaidLeft(
  serviceId: string,
  b: BenefitsNow,
  lines: readonly BasketLine[],
  pet?: SalePet,
): number | 'unlimited' | null {
  const line: BasketLine = {
    key: '',
    kind: 'service',
    serviceId,
    name: '',
    unitPriceMinor: 0,
    qty: 1,
    pet,
  };
  const counted = usesFor(line, b, lines, ((key: string) => key) as unknown as TFunction).filter(
    (o) => o.remaining !== undefined,
  );
  if (!counted.length) return null;
  if (counted.some((o) => o.remaining === null)) return 'unlimited';
  return counted.reduce((n, o) => n + (o.remaining ?? 0), 0);
}

/** What the points are worth in whole rewards, once there are enough to use; null before that. */
export function pointsWorthNow(l: LoyaltyNow): number | null {
  const each = l.points_reward_points;
  if (!l.points_on || each <= 0 || l.points < Math.max(l.points_min ?? 0, each)) return null;
  return Math.floor(l.points / each) * l.points_reward_minor || null;
}

/** The values the server's own refusal needs ({{date}}, {{limit}}), from the customer's memberships. */
export function errorValues(
  b: BenefitsNow | null,
  day: (d: BusinessDate) => string,
): Record<string, string | number> {
  const held = b?.memberships.find((m) => m.held_until);
  const limited = b?.memberships.find(
    (m) => m.benefit === 'unlimited' && m.daily_limit !== null && m.daily_limit !== undefined,
  );
  return {
    ...(held?.held_until ? { date: day(held.held_until) } : {}),
    ...(limited ? { limit: limited.daily_limit! } : {}),
  };
}
