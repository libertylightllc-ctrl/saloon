/** What the owner is asked, what is sent, and how it carries on. Every person is invented. */
import { matchColumns, type ImportKind } from './columns';
import { answerKey, findServices, findStaff, leftOut, planRows, questions, tally, toSend, unknownNames, type Answers, type ImportLists, type RowResult, type Setup } from './plan';
import { toTable } from './readFile';
import { runImport, untilOnline } from './run';

const LISTS: ImportLists = {
  business_id: 'b', country_code: 'AE', currency: 'AED', timezone: 'Asia/Dubai', today: '2027-01-01', allergies: true, categories: ['Hair'],
  services: [{ id: 'cut', name: 'Hair Cut', price_minor: 5000, duration_min: 30 }, { id: 'beard', name: 'Beard', price_minor: 3000, duration_min: 20 }],
  staff: [{ id: 'sara', name: 'Sara Sample' }, { id: 'omar', name: 'Omar Sample' }],
};
const NOW = '2027-01-01 10:00';
const make = (kind: ImportKind, cells: string[][], lists = LISTS, more: Partial<Setup> = {}) => {
  const table = toTable('csv', cells);
  const setup: Setup = { kind, fields: matchColumns(kind, table.headings, table.rows).fields, order: 'dmy', category: '', services: {}, staff: {}, ...more };
  return { table, setup, rows: planRows(table, setup, lists, NOW) };
};
const none: Answers = {};
const said = (...r: RowResult[]) => new Map(r.map((x) => [x.row, x]));

test('a damaged phone is left out unless the owner says to bring the person in without it', () => {
  const { rows } = make('customers', [['Name', 'Phone'], ['Lina Sample', '9.71E+11'], ['', '0500000001'], ['Huda Sample', '0500000002']]);
  expect(questions(rows, new Map(), none)).toMatchObject([{ row: 1, topic: 'value', reason: 'phone_excel', options: ['leave', 'without'] }]);
  expect(leftOut(rows, new Map(), none).map((o) => o.reason)).toEqual(['phone_excel', 'name_required']);
  expect(toSend(rows, new Map(), none).map((r) => r.row)).toEqual([3]);
  const answers = { [answerKey(1, 'value')]: 'without' as const };
  expect(toSend(rows, new Map(), answers)[0]).toMatchObject({ row: 1, payload: { row: 1, name: 'Lina Sample' } });
  expect(toSend(rows, new Map(), answers)[0]!.payload).not.toHaveProperty('phone');
  expect(tally(rows, new Map(), none)).toEqual({ fresh: 1, here: 0, open: 0, out: 2 });
});

test('one phone, two names: asked, whether the other is in Saloqo or in the file', () => {
  const { rows } = make('customers', [['Name', 'Phone'], ['Mona Sample', '0500000001'], ['Rana Sample', '0500000001'], ['Dana Sample', '0500000003'], ['Mona  sample', '0500000001']]);
  const results = said({ row: 1, result: 'added' }, { row: 3, result: 'ask', customer_id: 'c9', name: 'Dana Old' });
  const q = questions(rows, results, none);
  expect(q.map((x) => [x.row, x.other])).toEqual([[2, 'Mona Sample'], [3, 'Dana Old']]);
  expect(tally(rows, results, none)).toMatchObject({ open: 2 });
  const answers: Answers = { [answerKey(2, 'person')]: 'merge', [answerKey(3, 'person')]: 'merge' };
  const sent = toSend(rows, results, answers);
  expect(sent[1]).toMatchObject({ row: 2, mergeOnAsk: true });
  expect(sent[1]!.payload).not.toHaveProperty('decision');
  expect(sent[2]).toMatchObject({ mergeOnAsk: false, payload: { decision: 'merge', customer_id: 'c9' } });
  expect(toSend(rows, results, { [answerKey(2, 'person')]: 'new' })[1]!.payload).toMatchObject({ decision: 'new' });
  expect(tally(rows, results, answers)).toEqual({ fresh: 2, here: 2, open: 0, out: 0 });
});

test('allergies are not sent for a salon in Qatar', () => {
  const cells = [['Name', 'Allergies'], ['Huda Sample', 'Nuts']];
  expect(make('customers', cells).rows[0]!.payload).toHaveProperty('allergies', 'Nuts');
  expect(make('customers', cells, { ...LISTS, allergies: false }).rows[0]!.payload).not.toHaveProperty('allergies');
});

test('a service at another price is asked; without a category column one is typed for all', () => {
  const cells = [['Service', 'Price', 'Duration'], ['Hair Cut', '60', '30'], ['Facial', '120', '1h']];
  expect(make('services', cells).rows.map((r) => r.out)).toEqual(['category_required', 'category_required']);
  const { rows } = make('services', cells, LISTS, { category: 'Imported' });
  const results = said({ row: 1, result: 'ask', name: 'Hair Cut', price_minor: 5000 }, { row: 2, result: 'added' });
  expect(questions(rows, results, none)).toMatchObject([{ topic: 'price', otherPrice: 5000, options: ['keep', 'new'] }]);
  expect(toSend(rows, results, { [answerKey(1, 'price')]: 'keep' })[0]!.payload).toMatchObject({ decision: 'keep', category: 'Imported', price_minor: 6000 });
  expect(tally(rows, results, { [answerKey(1, 'price')]: 'keep' })).toEqual({ fresh: 1, here: 1, open: 0, out: 0 });
});

describe('bookings', () => {
  const cells = [
    ['Client', 'Phone', 'Date', 'Time', 'Service', 'Staff', 'Status'],
    ['Mona Sample', '0500000001', '05/01/2027', '2:30 PM', 'Hair Cut + Beard', 'Sara', 'Confirmed'],
    ['Rana Sample', '0500000002', '05/01/2026', '11:00', 'Old Colour', 'Someone', 'Completed'],
    ['Dana Sample', '0500000003', '06/01/2027', '', 'Hair Cut', '', ''],
    ['Huda Sample', '0500000004', '06/01/2027', '12:00', 'Keratin', 'Nadia', ''],
    ['Lina Sample', '0500000005', '06/01/2027', '13:00', 'Hair Cut', '', 'Cancelled'],
  ];
  test('to come and past; the names Saloqo does not know are asked once each', () => {
    const { table, setup, rows } = make('bookings', cells);
    expect(rows.map((r) => r.out)).toEqual([null, null, 'time_required', 'service_unknown', 'cancelled']);
    expect(rows[0]!.payload).toMatchObject({ at: '2027-01-05 14:30', service_ids: ['cut', 'beard'], employee_id: 'sara', customer: { name: 'Mona Sample' } });
    expect(rows[1]!.payload).toMatchObject({ at: '2026-01-05 11:00', what: 'Old Colour', staff: 'Someone' });
    expect(unknownNames(table, setup, LISTS, NOW)).toEqual({ services: ['Keratin'], staff: ['Nadia'] });
    const done = planRows(table, { ...setup, services: { Keratin: 'cut' }, staff: { Nadia: 'anyone' } }, LISTS, NOW);
    expect(done[3]).toMatchObject({ out: null, payload: { service_ids: ['cut'] } });
    expect(done[3]!.payload).not.toHaveProperty('employee_id');
    expect(planRows(table, { ...setup, services: { Keratin: 'leave' }, staff: {} }, LISTS, NOW)[3]!.out).toBe('left_out');
  });
  test('a clash: keep it anyway, or leave it out; the person is asked first', () => {
    const { rows } = make('bookings', cells.slice(0, 2));
    const results = said({ row: 1, result: 'clash', reason: 'slot_taken' });
    expect(questions(rows, results, none)).toMatchObject([{ topic: 'clash', reason: 'slot_taken', options: ['keep', 'leave'] }]);
    expect(toSend(rows, results, { [answerKey(1, 'clash')]: 'keep' })[0]!.payload).toMatchObject({ decision: 'keep' });
    expect(toSend(rows, results, { [answerKey(1, 'clash')]: 'leave' })).toEqual([]);
    const ask = said({ row: 1, result: 'ask', customer_id: 'c1', name: 'Amal Sample' });
    expect(toSend(rows, ask, { [answerKey(1, 'person')]: 'merge' })[0]!.payload).toMatchObject({ customer: { decision: 'merge', customer_id: 'c1' } });
  });
  test('names: whole, in parts, or by a first name only one person has', () => {
    expect(findServices('hair  cut', LISTS)).toEqual(['cut']);
    expect(findServices('Hair Cut, Massage', LISTS)).toBeNull();
    expect(findStaff('OMAR sample', LISTS)).toBe('omar');
    expect(findStaff('Sara', { staff: [...LISTS.staff, { id: 'x', name: 'Sara Other' }] })).toBeNull();
  });
});

describe('sending', () => {
  const now = async () => undefined;
  const send = (n: number) => Array.from({ length: n }, (_, i) => ({ row: i + 1, mergeOnAsk: false, payload: { row: i + 1 } }));
  const added = (rows: Record<string, unknown>[]) => rows.map((r): RowResult => ({ row: r.row as number, result: 'added' }));

  test('200 at a time; a lost connection is waited out and the same batch sent again', async () => {
    let calls = 0;
    const seen: number[] = [];
    const progress: boolean[] = [];
    const r = await runImport({
      start: async () => ({ import_id: 'i', next_row: 1 }),
      add: async (_, rows) => {
        if (++calls === 2) throw new TypeError('Failed to fetch');
        seen.push(rows.length);
        return added(rows);
      },
      finish: async () => ({ rows: 450 }),
    }, send(450), (p) => progress.push(p.waiting), () => false, now);
    expect(seen).toEqual([200, 200, 50]);
    expect(progress).toContain(true);
    expect(progress.at(-1)).toBe(false);
    expect(r).toEqual({ importId: 'i', counts: { rows: 450 }, refused: [] });
  });
  test('carries on after the last row saved, with that batch once more', async () => {
    const first: number[] = [];
    await runImport({ start: async () => ({ import_id: 'i', next_row: 401 }), add: async (_, rows) => (first.push(rows[0]!.row as number), added(rows)), finish: async () => ({}) }, send(450), () => undefined, () => false, now);
    expect(first).toEqual([201, 401]);
  });
  test('the same person twice in a file: merged once her record is known; what stays out is reported', async () => {
    const got: unknown[] = [];
    const r = await runImport({
      start: async () => ({ import_id: 'i', next_row: 1 }),
      add: async (_, rows) => {
        got.push(rows);
        return got.length === 1 ? [{ row: 1, result: 'added' }, { row: 2, result: 'ask', customer_id: 'c1' }, { row: 3, result: 'clash', reason: 'on_leave' }] : [{ row: 2, result: 'filled' }];
      },
      finish: async () => ({}),
    }, send(3).map((x) => ({ ...x, mergeOnAsk: x.row === 2 })), () => undefined, () => false, now);
    expect(got[1]).toEqual([{ row: 2, decision: 'merge', customer_id: 'c1' }]);
    expect(r.refused).toEqual([{ row: 3, result: 'clash', reason: 'on_leave' }]);
  });
  test('an answer that is not about the connection stops it; a server that stays busy too', async () => {
    await expect(untilOnline(() => Promise.reject({ message: 'plan_required' }), () => undefined, () => false, now)).rejects.toEqual({ message: 'plan_required' });
    let tries = 0;
    await expect(untilOnline(() => (tries++, Promise.reject({ message: 'statement timeout' })), () => undefined, () => false, now)).rejects.toBeTruthy();
    expect(tries).toBe(6);
  });
});
