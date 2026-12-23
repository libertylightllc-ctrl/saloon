/** Real .xlsx files, made in memory, through the real library (read-excel-file). Every person and number is invented. */
import { matchColumns } from './columns';
import { setExcelReader, type ExcelReader } from './excel';
import { utf8 } from './fixtures';
import { readImportFile } from './readFile';
import { customerRow } from './rows';
import { makeXlsx, type XlsxCell } from './xlsxFixture';

const NAME = 'read-excel-file/universal-single-thread';
const installed = (() => {
  try {
    require.resolve(NAME);
    return true;
  } catch {
    return false;
  }
})();
// Left out only where the package is not installed yet; the checks on GitHub always install it, and fail without it.
const real = installed || process.env.CI ? describe : describe.skip;

const table = (rows: XlsxCell[][]) => readImportFile(makeXlsx(rows), 'AE');
const problem = (p: Promise<unknown>) => p.then(() => 'none', (e: Error) => e.message);

real('real Excel files', () => {
  // Jest cannot run import(); the library is the same one. The browser's own way is checked in e2e/113-bring-your-data.
  beforeAll(() => {
    const { readSheet } = require(NAME) as { readSheet: ExcelReader };
    setExcelReader((bytes) => readSheet(bytes));
  });
  afterAll(() => setExcelReader(null));

  test('Arabic names, long phones kept as numbers, dates, a formula and a title above the headings', async () => {
    const t = await table([
      ['قائمة العملاء'],
      [],
      ['الاسم', 'رقم الجوال', 'تاريخ الميلاد', 'ملاحظات'],
      ['نورة مثال', 971500000004, { date: '1990-04-23' }, { formula: 'A1&B1', value: 'تفضل الصباح' }],
      ['سالم مثال', { raw: '9.71500000005E+11' }, { date: '1988-01-31T00:00:00' }, { error: '#REF!' }],
      ['هدى مثال', { raw: '9.71E+11' }, null, 'x'],
      ['علي مثال', '9.71E+11', null, null],
    ]);
    expect(t).toMatchObject({ kind: 'xlsx', headings: ['الاسم', 'رقم الجوال', 'تاريخ الميلاد', 'ملاحظات'], lines: [4, 5, 6, 7] });
    const { fields } = matchColumns('customers', t.headings, t.rows);
    const people = t.rows.map((r, i) => customerRow(i + 1, fields, r, { country: 'AE', order: 'dmy' }));
    expect(people[0]).toMatchObject({ name: 'نورة مثال', phone: '+971 50 000 0004', birthday: '1990-04-23', notes: 'تفضل الصباح', problems: [] });
    // Excel writes a whole number this way too: nothing is lost here.
    expect(people[1]).toMatchObject({ phone: '+971 50 000 0005', birthday: '1988-01-31', notes: undefined, problems: [] });
    // Here the last digits are gone, as a number and as text: never guessed.
    expect(people[2]).toMatchObject({ phone: undefined, problems: ['phone_excel'] });
    expect(people[3]).toMatchObject({ phone: undefined, problems: ['phone_excel'] });
  });

  test('two heading rows, and a booking with its time', async () => {
    const t = await table([
      ['Client', 'Service', 'Start'],
      ['Name', 'Service name', 'Date'],
      ['Aisha Sample', 'Cut', { date: '2027-01-05T14:30:00' }],
    ]);
    expect(t.rows).toEqual([['Aisha Sample', 'Cut', '2027-01-05 14:30']]);
  });

  test('a file that is not Excel whatever its name says, a broken one, and one with nothing in it', async () => {
    // A CSV renamed to .xlsx is read as the CSV it is.
    expect(await readImportFile(utf8('Name,Phone\nLina Sample,0500000003\n'), 'AE')).toMatchObject({ kind: 'csv', rows: [['Lina Sample', '0500000003']] });
    const whole = makeXlsx([['Name'], ['Lina Sample']]);
    expect(await problem(readImportFile(whole.slice(0, whole.length / 2)))).toBe('file_damaged');
    expect(await problem(readImportFile(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])))).toBe('file_damaged');
    expect(await problem(table([]))).toBe('file_empty');
  });

  test('5,000 rows are read; one more is too many', async () => {
    const rows = (n: number): XlsxCell[][] => [['Name', 'Phone'], ...Array.from({ length: n }, (_, i): XlsxCell[] => [`Person ${i}`, 971500100000 + i])];
    expect((await table(rows(5000))).rows).toHaveLength(5000);
    expect(await problem(table(rows(5001)))).toBe('too_many_rows');
  });
});

test('no connection to fetch the reader is said as it is, not as a broken file', async () => {
  setExcelReader(async () => {
    throw new TypeError('Failed to fetch dynamically imported module: https://example.com/reader.js');
  });
  expect(await problem(table([['Name'], ['Lina Sample']]))).toBe('excel_not_ready');
  setExcelReader(null);
});
