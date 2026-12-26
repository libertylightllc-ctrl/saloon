import type { Service } from '@/features/catalog/api';

import { basketTotals, type BasketLine } from './basket';
import { salePayload } from './benefitLines';
import { addOnLines, saleLines, withAddOn } from './saleAddOns';

const service = {
  id: 'cut', name: 'Haircut', price_minor: 5000, duration_min: 30,
  staff_prices: [{ employee_id: 'senior', price_minor: 8000, duration_min: 45 }],
  options: [
    { id: 'len', name: 'Length', pick: 'one', required: true, items: [{ id: 'short', name: 'Short', price_minor: 0, minutes: 0 }, { id: 'long', name: 'Long', price_minor: 2000, minutes: 15 }] },
    { id: 'ex', name: 'Extras', pick: 'any', required: false, items: [{ id: 'wash', name: 'Wash', price_minor: 1000, minutes: 10 }] },
  ],
} as unknown as Service;
const cut: BasketLine = { key: 'cut', kind: 'service', serviceId: 'cut', name: 'Haircut', unitPriceMinor: 5000, qty: 1 };
const tax = { rateBps: 500, inclusive: true };

it('a basket without add-ons is untouched', () => {
  const lines = [cut, { ...cut, key: 'b', serviceId: 'other' }];
  expect(saleLines(lines, [service], null, false)).toEqual(lines);
  expect(addOnLines(lines)).toEqual([]);
  expect(salePayload([cut])).toEqual([{ kind: 'service', service_id: 'cut', qty: 1 }]);
});

it('add-ons are lines of their own after the others, for each of the quantity, and go to the server as ids', () => {
  const both = withAddOn(withAddOn(cut, service, 'wash'), service, 'long');
  expect(both.addOns!.map((o) => o.name)).toEqual(['Long', 'Wash']);
  const lines = [{ ...both, qty: 2 }, { ...cut, key: 'b' }];
  expect(addOnLines(lines).map((l) => [l.name, l.unitPriceMinor, l.qty, l.optionOf])).toEqual([['Long', 2000, 2, 'cut'], ['Wash', 1000, 2, 'cut']]);
  const totals = basketTotals(lines, { tax });
  expect([totals.total, totals.count]).toEqual([21_000, 3]);
  expect(salePayload(lines)[0]).toEqual({ kind: 'service', service_id: 'cut', qty: 2, option_ids: ['long', 'wash'] });
});

it('one of a "choose one" group replaces the other; taking the last one off leaves the line as it was', () => {
  const long = withAddOn(cut, service, 'long');
  expect(withAddOn(long, service, 'short').addOns).toEqual([{ id: 'short', name: 'Short', price_minor: 0 }]);
  expect(withAddOn(long, service, 'long')).toEqual(cut);
});

it('a package session leaves its add-ons to pay, and a booked add-on keeps its price', () => {
  const booked: BasketLine = { ...cut, booked: true, addOns: [{ id: 'long', name: 'Long', price_minor: 1500 }], use: { kind: 'package', customerPackageItemId: 'i', from: '' } };
  expect(basketTotals([booked], { tax }).total).toBe(1500);
  expect(salePayload([booked])[0]).toEqual({ kind: 'package_use', customer_package_item_id: 'i', qty: 1, option_ids: ['long'], booked: true });
  expect(withAddOn(booked, service, 'wash').addOns!.map((o) => o.price_minor)).toEqual([1500, 1000]);
});

it("the person's price, but never over a booked or typed price, or at home", () => {
  const price = (l: BasketLine, who: string | null, home = false) => saleLines([l], [service], who, home)[0]!.unitPriceMinor;
  expect([price(cut, 'senior'), price(cut, 'junior'), price(cut, null)]).toEqual([8000, 5000, 5000]);
  expect([price({ ...cut, booked: true }, 'senior'), price({ ...cut, priceChanged: true, unitPriceMinor: 100 }, 'senior'), price(cut, 'senior', true)]).toEqual([5000, 100, 5000]);
});
