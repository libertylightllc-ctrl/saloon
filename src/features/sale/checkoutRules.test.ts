import { computeTax, type TaxLineInput } from '@/features/tax/engine';
import seed from '@/features/tax/data/seed.json';
import type { SalesTaxRate, TaxProfile } from '@/features/tax/types';
import { allocate } from '@/lib/money';

import { basketTotals, type BasketLine, type BasketTax } from './basket';
import { salePayload, splitLast, type TaxPart } from './benefitLines';
import {
  joiningFees,
  needsPhone,
  noteKey,
  phoneMissing,
  phoneOf,
  prepaidOnly,
  withJoiningFees,
} from './checkoutRules';

const haircut: BasketLine = {
  key: 'h',
  kind: 'service',
  serviceId: 'svc-h',
  name: 'Haircut',
  unitPriceMinor: 5000,
  qty: 1,
};
const parts: TaxPart[] = [
  { serviceId: 'svc-h', name: 'Haircut', weight: 5000, category: null },
  { serviceId: 'svc-b', name: 'Beard', weight: 2500, category: null },
];
const gold: BasketLine = {
  key: 'm',
  kind: 'membership',
  membershipId: 'plan-gold',
  name: 'Gold',
  unitPriceMinor: 19900,
  qty: 1,
  parts,
  joiningFeeMinor: 5000,
};
const pkg: BasketLine = {
  key: 'p',
  kind: 'package',
  packageId: 'pk',
  name: 'Hair Package',
  unitPriceMinor: 40000,
  qty: 1,
};

describe('joining fee (H 31)', () => {
  it('a new membership brings its fee as a line of its own, after every line sent, taxed on the same services', () => {
    const lines = withJoiningFees([gold, haircut]);
    expect(lines.map((l) => [l.kind, l.unitPriceMinor])).toEqual([
      ['membership', 19900],
      ['service', 5000],
      ['joining_fee', 5000],
    ]);
    expect(lines[2]!.parts).toEqual(parts);
  });

  it('none for a month paid on a membership the customer holds, or a plan without a fee', () => {
    expect(joiningFees([{ ...gold, customerMembershipId: 'cm-1' }])).toEqual([]);
    expect(joiningFees([{ ...gold, joiningFeeMinor: null }])).toEqual([]);
    expect(joiningFees([{ ...gold, joiningFeeMinor: 0 }])).toEqual([]);
  });

  it('is counted in the total but not as an item, and never sent (create_sale adds it)', () => {
    const totals = basketTotals([gold, haircut], { tax: null });
    expect([totals.subtotal, totals.total, totals.due, totals.count]).toEqual([
      29900, 29900, 29900, 2,
    ]);
    const sent = salePayload([gold, haircut, ...joiningFees([gold])]);
    expect(sent.map((l) => l.kind)).toEqual(['membership', 'service']);
  });

  it('two new memberships: their fees in the order of the memberships', () => {
    const silver: BasketLine = {
      ...gold,
      key: 'm2',
      membershipId: 'plan-silver',
      name: 'Silver',
      joiningFeeMinor: 2500,
    };
    expect(joiningFees([gold, haircut, silver]).map((l) => [l.name, l.unitPriceMinor])).toEqual([
      ['Gold', 5000],
      ['Silver', 2500],
    ]);
  });
});

/** create_sale's maths for the same sale, line by line as the migration writes it (174: idx order, fee last). */
function serverTotal(o: { pointsMinor: number; typed: number; country: string }) {
  const profile =
    (seed.profiles as unknown as TaxProfile[]).find((p) => p.country_code === o.country) ?? null;
  const gross = [gold.unitPriceMinor, haircut.unitPriceMinor, gold.joiningFeeMinor!];
  // Points over the lines paid with money (membership, service, joining fee), by what is left on each, in idx order.
  const points = allocate(Math.min(o.pointsMinor, gross[0]! + gross[1]! + gross[2]!), gross);
  const weights = parts.map((p) => p.weight);
  const taxParts = (g: number, d: number): TaxLineInput[] => {
    const gp = splitLast(g, weights);
    const dp = splitLast(d, weights);
    return gp.map((x, i) => ({ gross: x, discount: dp[i]!, category: 'hair_service' }));
  };
  return computeTax({
    profile,
    region: null,
    rates: seed.rates as unknown as SalesTaxRate[],
    branch: {
      registered: true,
      regionCode: null,
      pricesIncludeTax: profile?.prices_include_tax_default ?? true,
      usCombinedRate: null,
      usServicesTaxed: false,
    },
    date: '2026-12-20',
    lines: [
      ...taxParts(gross[0]!, points[0]!),
      { gross: gross[1]!, discount: points[1]!, category: 'hair_service' },
      ...taxParts(gross[2]!, points[2]!),
    ],
    saleDiscount: o.typed,
    tip: 0,
  });
}

function engineFor(country: string): BasketTax {
  const profile =
    (seed.profiles as unknown as TaxProfile[]).find((p) => p.country_code === country) ?? null;
  return {
    categoryOf: () => ({ category: 'hair_service', gstRate: null }),
    cashStep: null,
    compute: (lines, saleDiscount, tip) =>
      computeTax({
        profile,
        region: null,
        rates: seed.rates as unknown as SalesTaxRate[],
        branch: {
          registered: true,
          regionCode: null,
          pricesIncludeTax: profile?.prices_include_tax_default ?? true,
          usCombinedRate: null,
          usServicesTaxed: false,
        },
        date: '2026-12-20',
        lines,
        saleDiscount,
        tip,
      }),
  };
}

describe('the total the app sends payments for equals what create_sale expects', () => {
  it.each([
    ['AE', 0, 0],
    ['AE', 1500, 0],
    ['AE', 1500, 700],
    ['GB', 999, 333],
    ['SA', 0, 1234],
  ])('%s, points worth %i, typed discount %i', (country, pointsMinor, typed) => {
    const app = basketTotals([gold, haircut], {
      tax: null,
      engine: engineFor(country),
      discount: typed,
      rewards: { pointsMinor },
    });
    const server = serverTotal({ pointsMinor, typed, country });
    expect(app.total).toBe(server.total);
    expect(app.vat).toBe(server.tax);
    expect(app.discount).toBe(server.discount);
  });
});

describe('who and what the basket needs', () => {
  it('only packages and memberships: no tip, no guest, "Sold By"', () => {
    expect(prepaidOnly([gold])).toBe(true);
    expect(prepaidOnly([pkg, gold, ...joiningFees([gold])])).toBe(true);
    expect(prepaidOnly([gold, haircut])).toBe(false);
    expect(prepaidOnly([])).toBe(false);
  });

  it('a package or a new membership needs a phone; a month on one held does not', () => {
    expect(needsPhone([pkg])).toBe(true);
    expect(needsPhone([gold])).toBe(true);
    expect(needsPhone([{ ...gold, customerMembershipId: 'cm-1' }])).toBe(false);
    expect(needsPhone([haircut])).toBe(false);
    expect([phoneMissing(null), phoneMissing('  '), phoneMissing('+971 50 111 0000')]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('the phone: the picked customer’s, else customer_benefits’ (an edit since the pick wins); unknown until either says', () => {
    expect(phoneOf({ phone: '+971 50 111 0000' }, null)).toBe('+971 50 111 0000');
    expect(phoneOf({ phone: null }, { phone: '+971 50 222 3344' })).toBe('+971 50 222 3344');
    expect(phoneOf({ phone: null }, null)).toBeNull();
    expect(phoneOf({}, { phone: null })).toBeNull();
    expect(phoneOf({}, null)).toBeUndefined();
    expect(phoneOf({}, {})).toBeUndefined();
  });
});

describe('the note under the total follows the payment', () => {
  const none = {};
  it('cash, or a split with some cash: expected cash changes', () => {
    expect(noteKey({ method: 'cash', split: none, due: 5000, staff: true })).toBe(
      'sale.willUpdateStaff',
    );
    expect(noteKey({ method: 'cash', split: none, due: 5000, staff: false })).toBe(
      'sale.willUpdate',
    );
    expect(
      noteKey({ method: 'split', split: { cash: 1000, card: 4000 }, due: 5000, staff: false }),
    ).toBe('sale.willUpdate');
  });

  it('card, wallet, a split without cash, or nothing left to pay: expected cash does not change', () => {
    expect(noteKey({ method: 'card', split: none, due: 5000, staff: true })).toBe(
      'sale.willRecordStaff',
    );
    expect(noteKey({ method: 'wallet', split: none, due: 5000, staff: false })).toBe(
      'sale.willRecord',
    );
    expect(
      noteKey({
        method: 'split',
        split: { card: 2000, wallet: 3000, cash: null },
        due: 5000,
        staff: false,
      }),
    ).toBe('sale.willRecord');
    expect(noteKey({ method: 'cash', split: none, due: 0, staff: false })).toBe('sale.willRecord');
  });
});
