/** The travel fee at checkout (Release 4): the same totals as create_sale (supabase/tests, migration 195). */
import { basketTotals, type BasketLine } from './basket';
import { homeCash } from './travelLine';

const haircut: BasketLine = {
  key: 'h',
  kind: 'service',
  name: 'Haircut',
  unitPriceMinor: 10_000,
  qty: 1,
};
const added = { rateBps: 500, inclusive: false };

it('the plan’s example: haircut 100 + travel 18, VAT 5% added on both = AED 123.90', () => {
  const t = basketTotals([haircut], { tax: added, travel: { fee: 1800, tax: 'as_services' } });
  expect(t).toMatchObject({ subtotal: 11_800, travel: 1800, vat: 590, total: 12_390, due: 12_390 });
});

it('no discount touches the travel fee', () => {
  const t = basketTotals([haircut], {
    tax: added,
    discount: 99_999,
    travel: { fee: 1800, tax: 'as_services' },
  });
  expect(t).toMatchObject({ discount: 10_000, vat: 90, total: 1890 });
});

it('a fee without tax is charged as it is', () => {
  const t = basketTotals([haircut], { tax: added, travel: { fee: 1800, tax: 'none' } });
  expect(t).toMatchObject({ vat: 500, total: 12_300 });
});

it('an empty sale has no travel fee', () => {
  expect(basketTotals([], { tax: added, travel: { fee: 1800, tax: 'as_services' } }).total).toBe(0);
});

it('only the cash stays with the stylist', () => {
  expect(
    homeCash([
      { method: 'cash', amount_minor: 5000 },
      { method: 'card', amount_minor: 7390 },
    ]),
  ).toBe(5000);
});
