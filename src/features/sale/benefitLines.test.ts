import { sessionsValue, unusedValue } from '@/features/prepaid/balances';

import { basketTotals, paidBy, type BasketLine } from './basket';
import { linePayload, ownDiscounts, splitLast } from './benefitLines';

const haircut: BasketLine = { key: 'h', kind: 'service', serviceId: 'svc-h', name: 'Haircut', unitPriceMinor: 5000, qty: 1 };
const wax: BasketLine = { key: 'w', kind: 'custom', name: 'Hair wax', unitPriceMinor: 1000, qty: 1, category: 'product' };

describe('split_last', () => {
  it('splits by weight, rounding down, the last part taking the rest', () => {
    expect(splitLast(1000, [1, 1, 1])).toEqual([333, 333, 334]);
    expect(splitLast(40000, [30000, 10000])).toEqual([30000, 10000]);
    expect(splitLast(1905, [3, 1])).toEqual([1428, 477]);
  });
  it('splits evenly when every weight is 0', () => {
    expect(splitLast(10, [0, 0, 0])).toEqual([3, 3, 4]);
  });
});

describe('exact session shares (the owner, 17 Dec)', () => {
  it('8 unused sessions of an AED 400, 10-session package refund exactly 320.00', () => {
    expect(sessionsValue(40000, 10, 2, 8)).toBe(32000);
    expect(unusedValue([{ id: 'i', name: 'Haircut', sessions: 10, left: 8, paid_minor: 40000 }])).toBe(32000);
  });
  it('all sessions add up to what was paid, whatever the rounding', () => {
    let sum = 0;
    for (let k = 0; k < 7; k++) sum += sessionsValue(10000, 7, k, 1);
    expect(sum).toBe(10000);
    expect(sessionsValue(10000, 7, 3, 4)).toBe(10000 - sessionsValue(10000, 7, 0, 3));
  });
});

describe('own discounts at the till', () => {
  it('a free stamp reward takes the whole line; points spread over what is paid with money', () => {
    const own = ownDiscounts([haircut, wax], { reward: { key: 'h', free: true, bps: null }, pointsMinor: 500 });
    expect(own.get('h')).toBe(5000);
    expect(own.get('w')).toBe(1500 - 1000);
  });
  it('a membership % off is on its line only', () => {
    const off: BasketLine = { ...haircut, use: { kind: 'membership_off', customerMembershipId: 'cm', bps: 2000, from: 'Membership Discount' } };
    expect(ownDiscounts([off, wax]).get('h')).toBe(1000);
  });
  it('a package session costs nothing and takes no points', () => {
    const session: BasketLine = { ...haircut, use: { kind: 'package', customerPackageItemId: 'ci', from: 'From Package' } };
    const totals = basketTotals([session, wax], { tax: null, rewards: { pointsMinor: 500 } });
    expect(totals.subtotal).toBe(1000);
    expect(totals.discount).toBe(500);
    expect(totals.total).toBe(500);
  });
  it('the bill discount sent is only what was typed: a reward goes with its line (and asks no PIN)', () => {
    const rewards = { reward: { key: 'h', free: true, bps: null } };
    const free = basketTotals([haircut], { tax: null, rewards });
    expect([free.discount, free.ownDiscount, free.total]).toEqual([5000, 5000, 0]);
    expect(free.discount - free.ownDiscount).toBe(0);
    const typed = basketTotals([haircut, wax], { tax: null, rewards, discount: 300 });
    expect([typed.discount, typed.ownDiscount, typed.discount - typed.ownDiscount]).toEqual([5300, 5000, 300]);
  });
});

describe('what create_sale is sent', () => {
  const index = (key: string) => ['k', 'h'].indexOf(key) + 1;
  it('a session of the package sold on the same sale names that line', () => {
    const line: BasketLine = { ...haircut, use: { kind: 'package_new', packageLineKey: 'k', from: 'From Package' } };
    expect(linePayload(line, index)).toEqual({ kind: 'package_use', package_line: 1, service_id: 'svc-h', qty: 1 });
  });
  it('a membership visit and a % off', () => {
    expect(linePayload({ ...haircut, use: { kind: 'membership', customerMembershipId: 'cm', from: '' } }, index)).toEqual({
      kind: 'membership_use',
      customer_membership_id: 'cm',
      service_id: 'svc-h',
      qty: 1,
    });
    expect(linePayload({ ...haircut, use: { kind: 'membership_off', customerMembershipId: 'cm', bps: 2000, from: '' } }, index)).toEqual({
      kind: 'service',
      service_id: 'svc-h',
      qty: 1,
      membership_off: 'cm',
    });
  });
  it('a month of the customer’s own membership, or a new one', () => {
    const month: BasketLine = { key: 'm', kind: 'membership', customerMembershipId: 'cm', name: 'Gold', unitPriceMinor: 30000, qty: 1 };
    expect(linePayload(month, index)).toEqual({ kind: 'membership', customer_membership_id: 'cm', qty: 1 });
    expect(linePayload({ ...month, customerMembershipId: undefined, membershipId: 'ms' }, index)).toEqual({ kind: 'membership', membership_id: 'ms', qty: 1 });
  });
});

describe('what the sale-done sheet says was paid', () => {
  it('names the payment only when one was used', () => {
    expect(paidBy({ due: 2500, giftCard: 0, depositApplied: 0 }, 'cash')).toBe('cash');
    expect(paidBy({ due: 0, giftCard: 2500, depositApplied: 0 }, 'cash')).toBe('gift_card');
    expect(paidBy({ due: 0, giftCard: 0, depositApplied: 2500 }, 'cash')).toBe('deposit');
    // A session from a package, a membership visit or a free reward: nothing was paid, so no "Paid by Deposit".
    expect(paidBy({ due: 0, giftCard: 0, depositApplied: 0 }, 'cash')).toBeNull();
  });
});
