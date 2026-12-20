/**
 * What a service line at checkout could be paid with (Release 3): package sessions left, membership visits, a
 * membership's % off. Release 3.1: why a membership can't be used today, said before saving as create_sale would say
 * it after: paused for travel until a date ("membership_held"), or an Unlimited membership's visits a day used up
 * ("daily_limit"). Pure; tested in benefitUses.test.ts.
 */
import type { TFunction } from 'i18next';

import type { CustomerBenefits, UsableMembership } from '@/features/prepaid/balances';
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

/** What this service line could be paid with: package sessions left, membership visits, a membership's % off. */
export function usesFor(
  line: BasketLine,
  b: BenefitsNow,
  lines: readonly BasketLine[],
  tr: TFunction,
): UseOption[] {
  const out: UseOption[] = [];
  if (line.use) return out;
  const usedOf = (match: (u: LineUse) => boolean) =>
    lines.filter((l) => l.use && match(l.use)).length;
  for (const p of b.packages) {
    for (const item of p.items) {
      if (item.service_id !== line.serviceId) continue;
      const left =
        item.left - usedOf((u) => u.kind === 'package' && u.customerPackageItemId === item.id);
      if (left > 0) {
        out.push({
          label: tr('prepaid.checkout.usePackageLeft', { count: left }),
          testID: 'package',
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
    if (part && left > 0) {
      out.push({
        label: tr('prepaid.checkout.usePackageLeft', { count: left }),
        testID: 'new-package',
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
      out.push({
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
      out.push({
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
  return out;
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
