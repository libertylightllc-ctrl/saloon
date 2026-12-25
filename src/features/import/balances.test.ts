/** Opening balances (Release 5B): reading stock, gift cards and packages, what is asked, and the total. Every person is invented. */
import { guessBalanceKind } from './balanceColumns';
import { aboutOpen, aboutQuestions, balanceTotal, missingCosts, optionsToSend, readCost, readNumber, visitKey, visitValues, type BalanceLists } from './balanceRows';
import { guessKind, matchColumns, type ImportKind } from './columns';
import { answerKey, leftOut, planRows, questions, tally, toSend, unknownNames, type ImportLists, type RowResult, type Setup } from './plan';
import { toTable } from './readFile';

const BALANCES: BalanceLists = {
  charges_tax: true, currency: 'AED', today: '2027-01-01', branches: 2, stock: true, gift_cards: true, packages: true,
  services: [{ id: 'cut', name: 'Hair Cut', value_minor: 4762 }, { id: 'blow', name: 'Blow Dry', value_minor: 9000 }],
};
const LISTS: ImportLists = {
  business_id: 'b', country_code: 'AE', currency: 'AED', timezone: 'Asia/Dubai', today: '2027-01-01', allergies: true, categories: [], services: [], staff: [], balances: BALANCES,
};
const NOW = '2027-01-01 10:00';
const HOW = { country: 'AE', order: 'dmy' as const, decimals: 2 };
const make = (kind: ImportKind, cells: string[][], more: Partial<Setup> = {}) => {
  const table = toTable('csv', cells);
  const match = matchColumns(kind, table.headings, table.rows);
  const setup: Setup = { kind, fields: match.fields, order: 'dmy', category: '', services: {}, staff: {}, ...more };
  return { table, setup, refused: match.refused, rows: planRows(table, setup, LISTS, NOW) };
};
const said = (...r: RowResult[]) => new Map(r.map((x) => [x.row, x]));

test('numbers: how many, and a cost finer than a fil, without floating point', () => {
  expect(['12', '1,250', '2.5', '2,5', '2.345', '0', '٣', '1,250.50', '-3', 'x', ''].map((v) => readNumber(v, 3))).toEqual(['12', '1250', '2.5', '2.5', '2.345', '0', '3', '1250.5', null, null, null]);
  expect(['12', 'AED 12.50', '2.3456', '0.05', '0'].map((v) => readCost(v, 2))).toEqual(['1200', '1250', '234.56', '5', '0']);
  expect(readCost('1.2345', 3)).toBe('1234.5');
});

test('what is in the file, by its headings; a customer list stays a customer list', () => {
  expect(guessBalanceKind(['Product', 'Quantity', 'Cost'])).toBe('stock');
  expect(guessBalanceKind(['Gift Card Number', 'Balance'])).toBe('gift_cards');
  expect(guessBalanceKind(['Customer', 'Service', 'Visits Left'])).toBe('packages');
  expect(guessKind(['Name', 'Phone', 'Balance', 'Visits'], true)).toBe('customers');
  expect(guessKind(['Product', 'Quantity'])).not.toBe('stock');
});

test('a gift card number is its code, but a payment card number is still refused', () => {
  expect(make('gift_cards', [['Gift Card Number', 'Balance'], ['OLD-77', '50']]).setup.fields).toEqual(['code', 'balance']);
  const paid = make('gift_cards', [['Card Number', 'Balance'], ['4242 4242 4242 4242', '50']]);
  expect(paid.setup.fields[0]).toBeNull();
  expect(paid.refused[0]).toMatchObject({ why: 'card' });
});

test('stock: a missing cost is asked once for each product, 0 is an answer, and a product with the same count again counts once', () => {
  const cells = [['Product', 'Quantity', 'Cost', 'Unit'], ['Shampoo', '12', '8.50', 'pcs'], ['Wax', '4', '', 'jar'], ['Gel', '3', '', ''], ['shampoo', '12', '8.50', ''], ['Tint', '0', '', '']];
  const { table, setup, rows } = make('stock', cells);
  expect(rows.map((r) => r.out)).toEqual([null, 'unit_unknown', 'cost_required', 'twice_in_file', null]);
  expect(rows[0]!.payload).toEqual({ row: 1, name: 'Shampoo', qty: '12', cost_minor: '850', unit: 'pcs' });
  expect(missingCosts(table, setup, LISTS, HOW)).toEqual([{ key: 'gel', name: 'Gel' }]);
  expect(make('stock', cells, { costs: { gel: 0 } }).rows[2]!.payload).toMatchObject({ cost_minor: '0' });
});

test('one product with different counts: no row of it comes in until the file is corrected', () => {
  const { rows } = make('stock', [['Product', 'Quantity', 'Cost'], ['Shampoo', '12', '8'], ['Wax', '4', '5'], [' SHAMPOO ', '7', '8'], ['Shampoo', '12', '8']]);
  expect(rows.map((r) => r.out)).toEqual(['counts_differ', null, 'counts_differ', 'counts_differ']);
  expect(leftOut(rows, new Map(), {})).toHaveLength(3);
  expect(toSend(rows, new Map(), {}).map((s) => s.payload.name)).toEqual(['Wax']);
});

test('an old code twice: neither card comes in, not even when one of them is used up', () => {
  const { rows } = make('gift_cards', [['Code', 'Balance'], ['OLD 7', '100'], ['old  7', '0'], ['OLD 8', '50']]);
  expect(rows.map((r) => r.out)).toEqual(['code_twice', 'code_twice', null]);
  expect(toSend(rows, new Map(), {}).map((s) => s.payload.code)).toEqual(['OLD 8']);
});

test('stock that is here already is left out with its reason, not counted as added', () => {
  const { rows } = make('stock', [['Product', 'Quantity', 'Cost'], ['Shampoo', '12', '8'], ['Wax', '4', '5']]);
  const results = said({ row: 1, result: 'same', reason: 'in_stock_list' } as RowResult, { row: 2, result: 'added', value_minor: 2000 });
  expect(leftOut(rows, results, {})).toMatchObject([{ row: { title: 'Shampoo' }, reason: 'in_stock_list' }]);
  expect(tally(rows, results, {})).toMatchObject({ fresh: 1, out: 1 });
});

test('gift cards: nothing left, past its last day and a code used twice stay out; "Never" has no last day', () => {
  const { rows } = make('gift_cards', [
    ['Code', 'Balance', 'Name', 'Phone', 'Expiry'],
    ['a1', '100', 'Lina Sample', '0500000001', 'Never'], ['a2', '0', '', '', ''], ['a3', '20', '', '', '01/12/2026'], ['A1', '30', '', '', ''], ['a5', '30', '', '', 'soon'],
  ]);
  expect(rows.map((r) => r.out)).toEqual(['code_twice', 'nothing_left', 'already_ended', 'code_twice', 'invalid_date']);
  expect(rows[0]!.payload).toMatchObject({ code: 'A1', balance_minor: 10000, customer: { name: 'Lina Sample' } });
  expect(rows[0]!.payload).not.toHaveProperty('expires_on');
});

test('the buyer is only a name on the card', () => {
  const { rows } = make('gift_cards', [['Balance', 'Name', 'Phone'], ['100', 'Lina Sample', '12']], { options: { names: 'buyer' } });
  expect(rows[0]!.out).toBeNull();
  expect(rows[0]!.payload.customer).toEqual({ name: 'Lina Sample' });
});

test('packages: an unknown service is chosen once; a visit is worth the service price before tax unless typed', () => {
  const cells = [['Customer', 'Phone', 'Package', 'Service', 'Visits Left'], ['Lina Sample', '0500000001', 'Ten Cuts', 'Hair Cut', '6'], ['Huda Sample', '0500000002', 'Ten Cuts', 'Classic Cut', '4'], ['Mona Sample', '0500000003', 'Ten Cuts', 'Hair Cut', '2 of 10']];
  const { table, setup, rows } = make('packages', cells);
  expect(unknownNames(table, setup, LISTS, NOW).services).toEqual(['Classic Cut']);
  expect(rows.map((r) => r.out)).toEqual([null, 'service_unknown', 'invalid_qty']);
  expect(rows[0]!.payload).toMatchObject({ name: 'Ten Cuts', service_id: 'cut', sessions: 6, visit_minor: 4762 });
  const chosen = { ...setup, services: { 'Classic Cut': 'cut' } };
  expect(visitValues(table, chosen, LISTS, HOW)).toEqual([{ key: visitKey('Ten Cuts', 'cut'), name: 'Ten Cuts', service: 'Hair Cut', suggested: 4762, visits: 10 }]);
  const typed = planRows(table, { ...chosen, visits: { [visitKey('Ten Cuts', 'cut')]: 4000 } }, LISTS, NOW);
  expect(typed.slice(0, 2).map((r) => r.payload.visit_minor)).toEqual([4000, 4000]);
  expect(planRows(table, { ...chosen, services: { 'Classic Cut': 'leave' } }, LISTS, NOW)[1]!.out).toBe('left_out');
});

test('the questions about the file: only what matters, and the accountant tick for the unusual answer', () => {
  expect(aboutQuestions('gift_cards', ['balance', 'code'], LISTS)).toEqual(['tax']);
  expect(aboutQuestions('gift_cards', ['balance', 'name'], { ...LISTS, balances: { ...BALANCES, charges_tax: false } })).toEqual(['names']);
  expect(aboutQuestions('packages', ['name', 'service', 'visits', 'value'], LISTS)).toEqual(['tax', 'with_tax', 'branches']);
  expect(aboutQuestions('stock', ['product', 'qty'], LISTS)).toEqual([]);
  expect(aboutOpen('gift_cards', ['tax'], {})).toBe(1);
  expect(aboutOpen('gift_cards', ['tax'], { tax_charged: false })).toBe(0);
  expect(aboutOpen('gift_cards', ['tax'], { tax_charged: true })).toBe(1);
  expect(aboutOpen('gift_cards', ['tax'], { tax_charged: true, tax_checked: true })).toBe(0);
  expect(aboutOpen('packages', ['tax'], { tax_charged: true })).toBe(0);
  expect(aboutOpen('packages', ['tax'], { tax_charged: false })).toBe(1);
  expect(optionsToSend('gift_cards', ['balance'], LISTS, { tax_charged: false })).toEqual({ names: 'holder', tax_charged: false, tax_checked: false });
  expect(optionsToSend('stock', [], LISTS, {})).toBeUndefined();
});

test('the same balance from an earlier file: kept out unless the owner says it is another one', () => {
  const { rows } = make('gift_cards', [['Balance', 'Name', 'Phone'], ['100', 'Lina Sample', '0500000001'], ['50', 'Huda Sample', '0500000002']]);
  const results = said({ row: 1, result: 'same', reason: 'balance_here' } as RowResult, { row: 2, result: 'added', value_minor: 5000 });
  expect(questions(rows, results, {})).toMatchObject([{ row: 1, topic: 'balance', options: ['keep', 'new'] }]);
  expect(tally(rows, results, {})).toMatchObject({ fresh: 1, here: 1, open: 0 });
  const sent = toSend(rows, results, { [answerKey(1, 'balance')]: 'new' });
  expect(sent[0]!.payload).toMatchObject({ decision: 'new' });
});

test('the total: what goes into the books and the largest; one package with two services counts once', () => {
  const cells = [['Customer', 'Phone', 'Package', 'Service', 'Visits Left'], ['Lina Sample', '0500000001', 'Bridal', 'Hair Cut', '2'], ['Lina Sample', '0500000001', 'Bridal', 'Blow Dry', '3'], ['Huda Sample', '0500000002', 'Bridal', 'Blow Dry', '1']];
  const { rows } = make('packages', cells);
  const results = said({ row: 1, result: 'added', value_minor: 9524 }, { row: 2, result: 'added', value_minor: 27000 }, { row: 3, result: 'added', value_minor: 9000 });
  expect(balanceTotal('packages', rows, results, toSend(rows, results, {}))).toEqual({ count: 2, visits: 6, value: 45524, largest: { title: 'Lina Sample', value: 27000 } });
});
