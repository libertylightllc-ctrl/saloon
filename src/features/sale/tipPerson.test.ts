/** Whose a tip is when nobody said, and what the server is told (owner's choice of 25 Dec 2026). */
import type { BasketLine } from './basket';
import { tipPersonInput, usualTipPerson } from './tipPerson';

const line = (over: Partial<BasketLine>): BasketLine => ({ key: 'k', kind: 'service', name: 'Cut', unitPriceMinor: 5_000, qty: 1, ...over });

it('the person of the sale has the tip', () => {
  expect(usualTipPerson([line({ employeeId: 'omar' })], 'ali')).toBe('ali');
});

it('no person on the sale: whoever did the most, the first when it is even', () => {
  const lines = [line({ employeeId: 'ali' }), line({ employeeId: 'omar', qty: 2 }), line({ employeeId: 'ali', unitPriceMinor: 1_000 })];
  expect(usualTipPerson(lines, null)).toBe('omar');
  expect(usualTipPerson([line({ employeeId: 'ali' }), line({ employeeId: 'omar' })], null)).toBe('ali');
  expect(usualTipPerson([line({})], null)).toBeNull();
});

it('a tip is always sent with a name, or with the wish for one', () => {
  expect(tipPersonInput(1_000, 'ali', 3)).toEqual({ tip_employee_id: 'ali', tip_named: true });
  expect(tipPersonInput(1_000, null, 3)).toEqual({ tip_named: true });
});

it('nothing is sent without a tip, and a salon with no staff can still take one', () => {
  expect(tipPersonInput(0, 'ali', 3)).toEqual({});
  expect(tipPersonInput(1_000, null, 0)).toEqual({});
});
