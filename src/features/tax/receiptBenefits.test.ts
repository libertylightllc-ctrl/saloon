import type { SaleBenefits } from '@/features/sales/api';

import {
  benefitNotes,
  customerNumberOf,
  customerWithNo,
  discountLabel,
  discountParts,
  lineBenefit,
  lineTerms,
  pointsValue,
  type DiscountLine,
  type Say,
} from './receiptBenefits';

const say: Say = (key, values) => {
  const v = values?.(false);
  return v ? `${key}(${Object.values(v).join(',')})` : key;
};

/** Lines as create_sale writes them: discount_minor = the line's own discount + its share of the typed one. */
const line = (
  gross: number,
  discount: number,
  benefit: string | null = null,
  cm: string | null = null,
): DiscountLine => ({
  qty: 1,
  unit_price_minor: gross,
  discount_minor: discount,
  benefit,
  customer_membership_id: cm,
});

describe('the discount named by what it was (Release 3.1)', () => {
  it('a membership’s % off and a typed discount: each its own row, adding up to the total', () => {
    // Haircut 50.00 with 20% off (10.00); wax 10.00; typed 6.00 spread over what was left (40.00 and 10.00).
    const lines = [line(5000, 1000 + 480, 'membership_off', 'cm-gold'), line(1000, 120)];
    const benefits: SaleBenefits = {
      memberships: [{ id: 'cm-gold', name: 'Gold', benefit: 'percent_off', due_on: '2027-01-10' }],
    };
    const parts = discountParts({ total: 1600, subtotal: 6000, lines, benefits });
    expect(parts).toEqual([
      { kind: 'membership_off', amount: 1000, name: 'Gold' },
      { kind: 'discount', amount: 600 },
    ]);
    expect(parts.map((p) => discountLabel(p, say))).toEqual([
      'sale.membershipOffLine(Gold)',
      'sale.discount',
    ]);
  });

  it('points come from the sale’s frozen copy, with their number', () => {
    const lines = [line(5000, 417 + 250, 'points'), line(1000, 83 + 50, 'points')];
    const benefits: SaleBenefits = { points: { have: 40, earned: 6, used: 50, used_minor: 500 } };
    const parts = discountParts({ total: 800, subtotal: 6000, lines, benefits });
    expect(parts).toEqual([
      { kind: 'points', amount: 500, points: 50 },
      { kind: 'discount', amount: 300 },
    ]);
    expect(discountLabel(parts[0]!, say)).toBe('sale.pointsRewardLine(50)');
  });

  it('the stamp card’s free service', () => {
    const lines = [line(5000, 5000, 'stamp_reward'), line(1000, 100)];
    expect(discountParts({ total: 5100, subtotal: 6000, lines })).toEqual([
      { kind: 'stamp_reward', amount: 5000 },
      { kind: 'discount', amount: 100 },
    ]);
  });

  it('points without the frozen copy (older receipt link): their worth from the lines, named without a number', () => {
    const parts = discountParts({
      total: 500,
      subtotal: 6000,
      lines: [line(5000, 417, 'points'), line(1000, 83, 'points')],
    });
    expect(parts).toEqual([{ kind: 'points', amount: 500, points: null }]);
    expect(discountLabel(parts[0]!, say)).toBe('prepaid.receipt.pointsReward');
  });

  it('two memberships: a row each; one not in the copy is named in general', () => {
    const lines = [
      line(5000, 1000, 'membership_off', 'cm-a'),
      line(4000, 400, 'membership_off', 'cm-b'),
    ];
    const parts = discountParts({
      total: 1400,
      subtotal: 9000,
      lines,
      benefits: {
        memberships: [{ id: 'cm-a', name: 'Gold', benefit: 'percent_off', due_on: '2027-01-10' }],
      },
    });
    expect(parts.map((p) => [p.kind, p.amount, discountLabel(p, say)])).toEqual([
      ['membership_off', 1000, 'sale.membershipOffLine(Gold)'],
      ['membership_off', 400, 'prepaid.receipt.membershipDiscount'],
    ]);
  });

  it('no rewards, or lines that don’t say (older sales): one "Discount"', () => {
    expect(
      discountParts({ total: 700, subtotal: 6000, lines: [line(5000, 583), line(1000, 117)] }),
    ).toEqual([{ kind: 'discount', amount: 700 }]);
    expect(
      discountParts({
        total: 700,
        subtotal: 6000,
        lines: [{ qty: 1, unit_price_minor: 6000, benefit: 'points' }],
      }),
    ).toEqual([{ kind: 'discount', amount: 700 }]);
    expect(discountParts({ total: 0, subtotal: 6000, lines: [line(6000, 0)] })).toEqual([]);
  });

  it('the rows never add up to more or less than the discount', () => {
    const lines = [
      line(3333, 1111 + 77, 'membership_off', 'cm'),
      line(2222, 2222, 'stamp_reward'),
      line(1111, 99),
      line(999, 300 + 88, 'points'),
    ];
    const parts = discountParts({
      total: 1111 + 2222 + 300 + 99 + 77 + 88,
      subtotal: 7665,
      lines,
      benefits: { points: { have: 0, earned: 0, used: 30, used_minor: 300 } },
    });
    expect(parts.reduce((n, p) => n + p.amount, 0)).toBe(1111 + 2222 + 300 + 99 + 77 + 88);
  });
});

describe('receipt lines and the customer', () => {
  it('a joining fee says what it is; package and membership uses say how they were paid', () => {
    expect(lineBenefit({ kind: 'joining_fee' }, say)).toBe('prepaid.receipt.joiningFee');
    expect(lineBenefit({ kind: 'package_use' }, say)).toBe('prepaid.packages.fromPackage');
    expect(lineBenefit({ kind: 'service', benefit: null }, say)).toBeNull();
  });

  it('the customer’s number beside their name, from either source', () => {
    expect(customerWithNo('Fatima Ali', 42)).toBe('Fatima Ali · C-0042');
    expect(customerWithNo('Fatima Ali', null)).toBe('Fatima Ali');
    expect(customerNumberOf({ customer_no: { number: 7 } })).toBe(7);
    expect(customerNumberOf({ customer_number: 12345 })).toBe(12345);
    expect(customerNumberOf({ customer_no: null })).toBeNull();
  });

  it('a membership line’s terms: the shared receipt’s, else the frozen copy’s', () => {
    const b: SaleBenefits = {
      memberships: [
        {
          id: 'cm',
          name: 'Gold',
          benefit: 'unlimited',
          due_on: '2027-01-10',
          terms: 'One visit a day',
        },
      ],
    };
    expect(lineTerms({ kind: 'membership', customer_membership_id: 'cm' }, b)).toBe(
      'One visit a day',
    );
    expect(lineTerms({ kind: 'membership', membership_terms: ' Not shared ' }, b)).toBe(
      'Not shared',
    );
    expect(lineTerms({ kind: 'membership', customer_membership_id: 'other' }, b)).toBeNull();
    expect(lineTerms({ kind: 'service', customer_membership_id: 'cm' }, b)).toBeNull();
  });
});

describe('what the customer has left (prepaid clarity)', () => {
  const money = (n: number) => `AED ${n / 100}`;
  const rule = { reward_points: 100, reward_minor: 500, min: 0 };

  it('points: whole rewards only, or how many more are needed, the salon’s minimum included', () => {
    expect(pointsValue({ have: 778, ...rule })).toEqual({ worth: 3500 });
    expect(pointsValue({ have: 40, ...rule })).toEqual({ more: 60, reward: 500 });
    expect(pointsValue({ have: 220, ...rule, min: 250 })).toEqual({ more: 80, reward: 1500 });
    expect(pointsValue({ have: 300, ...rule, min: 250 })).toEqual({ worth: 1500 });
    expect(pointsValue({ have: 778 })).toBeNull();
  });

  it('a membership names its next payment; an older sale without the amount keeps to the date', () => {
    const m = { id: 'm', name: 'Club', benefit: 'visits', due_on: '2027-01-22' };
    expect(
      benefitNotes(
        { memberships: [{ ...m, visits_left: 2, price_minor: 24900 }, m] },
        say,
        'en',
        null,
        money,
      ),
    ).toEqual([
      'prepaid.receipt.visitsLeft(Club,2)',
      'prepaid.receipt.nextPayment(Club,AED 249,22 Jan 2027)',
      'prepaid.receipt.nextPaymentDate(Club,22 Jan 2027)',
    ]);
  });

  it('a package’s terms print on its line', () => {
    expect(lineTerms({ kind: 'package', package_terms: ' One a week ' }, undefined)).toBe(
      'One a week',
    );
    expect(lineTerms({ kind: 'package_use', package_terms: 'One a week' }, undefined)).toBeNull();
  });
});
