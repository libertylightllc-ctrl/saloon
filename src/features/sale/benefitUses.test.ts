import type { TFunction } from 'i18next';

import type { BusinessDate } from '@/lib/dates';

import type { BasketLine } from './basket';
import {
  blocksFor,
  dailyLimitReached,
  errorValues,
  pointsWorthNow,
  prepaidLeft,
  uniqueBlocks,
  usesFor,
  type BenefitsNow,
  type MembershipNow,
} from './benefitUses';

const tr = ((key: string, v?: Record<string, unknown>) =>
  v?.count !== undefined ? `${key}:${String(v.count)}` : key) as unknown as TFunction;
const day = (d: BusinessDate) => `day ${d}`;

const haircut: BasketLine = {
  key: 'h',
  kind: 'service',
  serviceId: 'svc-h',
  name: 'Haircut',
  unitPriceMinor: 5000,
  qty: 1,
};
const unlimited: MembershipNow = {
  id: 'cm-u',
  name: 'Unlimited',
  benefit: 'unlimited',
  state: 'active',
  due_on: '2027-01-10' as BusinessDate,
  visits_per_month: null,
  visits_left: null,
  percent_bps: null,
  all_services: true,
  service_ids: [],
  monthly_price_minor: 30000,
  usable: true,
  daily_limit: 1,
  visits_today: 0,
  held_until: null,
};
const benefits = (memberships: MembershipNow[]): BenefitsNow => ({
  customer_id: 'c',
  packages: [],
  memberships,
  loyalty: null,
  phone: '+971501110000',
});

describe('an Unlimited membership with visits a day', () => {
  it('can be used until today’s visits (earlier sales and this basket) reach the limit', () => {
    expect(usesFor(haircut, benefits([unlimited]), [haircut], tr).map((o) => o.testID)).toEqual([
      'membership',
    ]);
    const visit: BasketLine = {
      ...haircut,
      key: 'h2',
      use: { kind: 'membership', customerMembershipId: 'cm-u', from: 'x' },
    };
    expect(dailyLimitReached(unlimited, [visit, haircut])).toBe(true);
    expect(usesFor(haircut, benefits([unlimited]), [visit, haircut], tr)).toEqual([]);
  });

  it('says why before saving, with the limit, once for every line it stops', () => {
    const used = { ...unlimited, visits_today: 1 };
    const b = benefits([used]);
    const other = { ...haircut, key: 'h3' };
    const blocks = uniqueBlocks([
      ...blocksFor(haircut, b, [haircut, other], day),
      ...blocksFor(other, b, [haircut, other], day),
    ]);
    expect(blocks).toEqual([{ membershipId: 'cm-u', code: 'daily_limit', values: { limit: 1 } }]);
  });

  it('no limit: never blocked', () => {
    expect(dailyLimitReached({ ...unlimited, daily_limit: null, visits_today: 9 }, [haircut])).toBe(
      false,
    );
  });
});

describe('a membership paused for travel', () => {
  const held = { ...unlimited, usable: false, held_until: '2027-01-05' as BusinessDate };
  it('is not offered, and says until when', () => {
    expect(usesFor(haircut, benefits([held]), [haircut], tr)).toEqual([]);
    expect(blocksFor(haircut, benefits([held]), [haircut], day)).toEqual([
      { membershipId: 'cm-u', code: 'membership_held', values: { date: 'day 2027-01-05' } },
    ]);
  });

  it('a line already paid another way, or not a service, is not blocked', () => {
    const paid: BasketLine = {
      ...haircut,
      use: { kind: 'package', customerPackageItemId: 'i', from: 'x' },
    };
    expect(blocksFor(paid, benefits([held]), [paid], day)).toEqual([]);
    expect(
      blocksFor({ ...haircut, serviceId: undefined }, benefits([held]), [haircut], day),
    ).toEqual([]);
  });

  it('a membership covering other services does not block this one', () => {
    const other = { ...held, all_services: false, service_ids: ['svc-x'] };
    expect(blocksFor(haircut, benefits([other]), [haircut], day)).toEqual([]);
  });
});

describe('the server’s own refusal gets its values', () => {
  it('the pause’s last day and the daily limit', () => {
    const held = { ...unlimited, id: 'cm-h', held_until: '2027-01-05' as BusinessDate };
    expect(errorValues(benefits([held, { ...unlimited, daily_limit: 2 }]), day)).toEqual({
      date: 'day 2027-01-05',
      limit: 1,
    });
    expect(errorValues(null, day)).toEqual({});
  });
});

describe('visits a month and % off (Release 3, unchanged)', () => {
  it('visits left count this basket’s visits; % off is offered on each covered line', () => {
    const monthly: MembershipNow = {
      ...unlimited,
      id: 'cm-m',
      benefit: 'visits',
      visits_left: 1,
      daily_limit: null,
    };
    const visit: BasketLine = {
      ...haircut,
      key: 'h2',
      use: { kind: 'membership', customerMembershipId: 'cm-m', from: 'x' },
    };
    expect(usesFor(haircut, benefits([monthly]), [haircut], tr).map((o) => o.label)).toEqual([
      'prepaid.checkout.useMembershipLeft:1',
    ]);
    expect(usesFor(haircut, benefits([monthly]), [visit, haircut], tr)).toEqual([]);
    const off: MembershipNow = {
      ...unlimited,
      id: 'cm-o',
      benefit: 'percent_off',
      percent_bps: 2000,
      daily_limit: null,
    };
    expect(usesFor(haircut, benefits([off]), [haircut], tr).map((o) => o.testID)).toEqual([
      'membership-off',
    ]);
  });
});

describe('what to use first (owner, 23 Dec 2026)', () => {
  const pack = (id: string, valid_until: string | null, left: number) => ({
    id,
    name: `Pack ${id}`,
    valid_until: valid_until as BusinessDate | null,
    holder_id: 'c',
    holder_name: 'Customer',
    shared: false,
    items: [{ id: `i-${id}`, service_id: 'svc-h', name: 'Haircut', sessions: 10, left }],
  });
  const off = { ...unlimited, id: 'cm-off', benefit: 'percent_off' as const, percent_bps: 2000 };
  const b: BenefitsNow = {
    ...benefits([off, { ...unlimited, benefit: 'visits', visits_left: 3, daily_limit: null }]),
    packages: [pack('open', null, 4), pack('late', '2027-06-01', 2), pack('soon', '2027-01-05', 1)],
  };

  it('a visit, then the package ending soonest (no end date last), then the % off', () => {
    expect(usesFor(haircut, b, [haircut], tr).map((o) => o.label)).toEqual([
      'prepaid.checkout.useMembershipLeft:3',
      'prepaid.checkout.usePackageLeft:1 · Pack soon',
      'prepaid.checkout.usePackageLeft:2 · Pack late',
      'prepaid.checkout.usePackageLeft:4 · Pack open',
      'prepaid.checkout.useMembership',
    ]);
  });

  it('counts what is left for a service in the grid, less what this bill already uses', () => {
    expect(prepaidLeft('svc-h', b, [])).toBe(10);
    const used: BasketLine = {
      ...haircut,
      key: 'u',
      use: { kind: 'package', customerPackageItemId: 'i-soon', from: 'x' },
    };
    expect(prepaidLeft('svc-h', b, [used])).toBe(9);
    expect(prepaidLeft('svc-h', benefits([unlimited]), [])).toBe('unlimited');
    // A % off is a discount, not something prepaid; another service has nothing.
    expect(prepaidLeft('svc-h', benefits([off]), [])).toBeNull();
    expect(prepaidLeft('svc-x', { ...b, memberships: [] }, [])).toBeNull();
  });

  it('says what points are worth in whole rewards, once they can be used', () => {
    const l = {
      stamps_on: false,
      stamps: 0,
      stamps_needed: 10,
      next_stamp_expiry: null,
      points_on: true,
      points: 899,
      points_min: 200,
      points_reward_points: 200,
      points_reward_minor: 1000,
    };
    expect(pointsWorthNow(l)).toBe(4000);
    expect(pointsWorthNow({ ...l, points: 199 })).toBeNull();
    expect(pointsWorthNow({ ...l, points_min: 1000 })).toBeNull();
    expect(pointsWorthNow({ ...l, points_on: false })).toBeNull();
  });
});
