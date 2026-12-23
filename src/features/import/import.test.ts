import { strToU8, zipSync } from 'fflate';

import { guessColumn, guessKind, looksLikeCard, matchColumns } from './columns';
import { decodeText, findSeparator, parseCsv } from './csv';
import { excelText, setExcelReader, type ExcelCell } from './excel';
import { ARABIC, BOOKSY, FRESHA, INDIA, UK, VCF, utf8 } from './fixtures';
import { MAX_BYTES, readImportFile, type Table } from './readFile';
import { batches, bookingRow, customerRow, phoneSamples, sameInFile, serviceRow } from './rows';
import { dayOrder, excelDamaged, readBirthday, readCurrency, readDay, readMinutes, readPhone, readPrice, readTime, timePart } from './values';
import { parseVcards } from './vcard';

const AE = { country: 'AE', order: 'dmy' as const };
const read = (text: string, country = 'AE') => readImportFile(utf8(text), country);
const people = (t: Table, o = AE as Parameters<typeof customerRow>[3]) => {
  const { fields } = matchColumns('customers', t.headings, t.rows);
  return t.rows.map((r, i) => customerRow(i + 1, fields, r, o));
};
const problem = (p: Promise<unknown>) => p.then(() => 'none', (e: Error) => e.message);
/** Enough of an Excel file for its first bytes; the cells come from the reader below, as the library isn't installed. */
const xlsx = zipSync({ 'xl/workbook.xml': strToU8('<workbook/>') });
const excelGives = (rows: ExcelCell[][]) => setExcelReader(async () => rows);
afterEach(() => setExcelReader(null));

describe('files of other apps', () => {
  test('a Fresha customer list', async () => {
    const t = await read(FRESHA);
    expect(guessKind(t.headings)).toBe('customers');
    const m = matchColumns('customers', t.headings, t.rows);
    expect(m.fields).toEqual(['name', 'firstName', 'lastName', 'phone', 'email', 'birthday', 'notes', 'offers', null]);
    expect(m.refused).toEqual([{ column: 8, why: 'card' }]);
    const [aisha, omar] = people(t);
    expect(aisha).toMatchObject({ name: 'Aisha Sample', phone: '+971 50 000 0001', birthday: '1990-04-23', notes: 'Likes the window seat, tea', offers: true, problems: [] });
    expect(omar).toMatchObject({ phone: '+971 50 000 0002', email: 'omar@example.com', notes: 'Said "short on the sides"', offers: undefined, problems: [] });
  });

  test('a Booksy customer list with semicolons: reviews left out, a phone Excel has damaged is never guessed', async () => {
    const t = await read(BOOKSY);
    expect(matchColumns('customers', t.headings, t.rows).refused).toEqual([{ column: 5, why: 'review' }]);
    const [lina, yousef] = people(t);
    expect(lina).toMatchObject({ phone: '+971 50 000 0003', birthday: '1985-04-23', tags: ['VIP', 'Bride'] });
    expect(yousef).toMatchObject({ name: 'Yousef Sample', phone: undefined, problems: ['phone_excel'] });
  });

  test('Excel with Arabic names, digits and a title above the headings', async () => {
    excelGives(ARABIC as ExcelCell[][]);
    const t = await readImportFile(xlsx, 'AE');
    expect(t).toMatchObject({ kind: 'xlsx', lines: [4, 5] });
    const [noura, salem] = people(t);
    expect(noura).toMatchObject({ name: 'نورة مثال', phone: '+971 50 000 0004', birthday: '1990-04-23', notes: 'تفضل الصباح' });
    expect(salem).toMatchObject({ phone: '+971 50 000 0005', birthday: '1988-01-31', problems: [] });
  });

  test('an Indian list and a UK list keep their countries', async () => {
    const india = people(await read(INDIA, 'IN'), { ...AE, country: 'IN' });
    // All zeros is not a number.
    expect(india.map((p) => p.phone)).toEqual([undefined, '+91 900 000 0002', '+91 900 000 0003']);
    const uk = people(await read(UK, 'GB'), { ...AE, country: 'GB' });
    expect(uk.map((p) => p.phone)).toEqual(['+44 770 090 0001', '+44 770 090 0002', '+44 770 090 0003']);
    expect(uk[1]!.notes).toBe('Two\nlines');
    // The same list at a salon in the UAE: the local number is not a UAE one, so it is asked about, not turned into one.
    expect(people(await read(UK))[1]!.problems).toEqual(['invalid_phone']);
  });

  test('phone contacts', async () => {
    const [huda, noor] = parseVcards(VCF);
    expect(huda).toEqual({ name: 'Huda Sample', phones: ['+971 50 000 0006', '+971 4 000 0006'], email: 'huda@example.com', birthday: '1904-04-23', note: 'Long note that goes on, here' });
    expect(noor!.name).toBe('نور');
    const rows = people(await read(VCF));
    expect(rows[0]).toMatchObject({ phone: '+971 50 000 0006', birthday: '1904-04-23', notes: 'Long note that goes on, here\n+971 4 000 0006', problems: [] });
    expect(rows[1]).toMatchObject({ name: 'نور', phone: '+971 50 000 0007' });
  });
});

describe('hard files', () => {
  test('empty, or only headings', async () => {
    expect(await problem(read(''))).toBe('file_empty');
    expect(await problem(read('\n\n'))).toBe('file_empty');
    expect(await problem(read('Name,Phone\n'))).toBe('file_empty');
  });
  test('5,000 rows come in, 5,001 do not', async () => {
    const list = (n: number) => 'Name,Phone\n' + Array.from({ length: n }, (_, i) => `Person ${i},`).join('\n');
    expect((await read(list(5000))).rows).toHaveLength(5000);
    expect(await problem(read(list(5001)))).toBe('too_many_rows');
  });
  test('more than 5 MB', async () => expect(await problem(readImportFile(new Uint8Array(MAX_BYTES + 1)))).toBe('file_too_big'));
  test('two heading rows, and empty rows between', async () => {
    const t = await read('Client list\n\nName,Phone\nName,Mobile\nA Sample,\n,\nB Sample,\n');
    expect(t).toMatchObject({ headings: ['Name', 'Phone'], rows: [['A Sample', ''], ['B Sample', '']], lines: [5, 7] });
  });
  test('no known headings: the first line with more than one cell', async () => {
    expect((await read('aa,bb\n1,2\n')).headings).toEqual(['aa', 'bb']);
  });
  test('a formula comes as its result, an error as nothing', () => {
    expect([excelText('#REF!'), excelText('#N/A'), excelText(971500000005), excelText(12.5), excelText(true), excelText(null)]).toEqual(['', '', '971500000005', '12.5', 'yes', '']);
    // A formula written into a CSV stays text and is never run.
    expect(customerRow(1, ['name'], ['=1+1'], AE).name).toBe('=1+1');
  });
  test('named .xlsx but not one; an old .xls; one with a password; a web page', async () => {
    expect((await read('Name,Phone\nA Sample,\n')).kind).toBe('csv');
    const old = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]);
    expect(await problem(readImportFile(old))).toBe('old_excel');
    const locked = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...[...'EncryptedPackage'].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(await problem(readImportFile(locked))).toBe('file_locked');
    expect(await problem(read('<html><table></table></html>'))).toBe('not_a_table');
    setExcelReader(async () => { throw new Error('zip'); });
    expect(await problem(readImportFile(xlsx))).toBe('file_damaged');
    setExcelReader(null);
    expect(await problem(readImportFile(xlsx))).toBe('excel_not_ready');
  });
  test('separators, quotes and line endings', () => {
    expect(findSeparator('a;b;c\n1,5;2;3\n')).toBe(';');
    expect(findSeparator('a\tb\n1\t2\n')).toBe('\t');
    expect(parseCsv('sep=;\r\na;b\r\n1;"2;3"')).toEqual([['a', 'b'], ['1', '2;3']]);
    expect(parseCsv('a,b\r1,5" nail\r')).toEqual([['a', 'b'], ['1', '5" nail']]);
  });
  test('characters the database refuses are gone before a batch is sent', async () => {
    const t = await read(`Name,Notes\nA\u0000 Sample,ok\n`);
    expect(t.rows).toEqual([['A Sample', 'ok']]);
    expect(customerRow(1, ['name', 'tags'], ['x'.repeat(79) + '😀😀', 'y'.repeat(29) + '😀😀'], AE)).toMatchObject({ name: 'x'.repeat(79) + '😀', tags: ['y'.repeat(29) + '😀'] });
  });
  test('older text codings', () => {
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0, 0x46, 0x06]))).toBe('A\u0646');
    expect(decodeText(new Uint8Array([0xe9, 0x74, 0xe9]), 'FR')).toBe('été');
    expect(decodeText(new Uint8Array([0xc7, 0xe1]), 'AE')).toBe('ال');
  });
});

describe('columns', () => {
  test('left out and said so', () => {
    for (const h of ['Card number', 'Credit card', 'CVV', 'IBAN', 'رقم البطاقة']) expect(guessColumn(h)).toEqual({ refused: 'card' });
    expect(guessColumn('Password')).toEqual({ refused: 'password' });
    expect(guessColumn('Rating')).toEqual({ refused: 'review' });
    expect(matchColumns('customers', ['Name', 'Extra'], [['A', '4111 1111 1111 1111']]).refused).toEqual([{ column: 1, why: 'card' }]);
    expect(looksLikeCard('971500000005')).toBe(false);
  });
  test('words that only look alike are not taken', () => {
    expect(guessColumn('Card holder since')).not.toEqual({ field: 'name' });
    for (const h of ['Business name', 'Gift card', 'Loyalty card notes']) expect(guessColumn(h)).toBeNull();
    expect(guessColumn('Last visit date')).toBeNull();
    expect(guessColumn('Marketing source')).toBeNull();
  });
  test('what a file is, and each field once', () => {
    expect(guessKind(['Service name', 'Category', 'Price', 'Duration'])).toBe('services');
    expect(guessKind(['Date', 'Time', 'Client', 'Service', 'Staff'])).toBe('bookings');
    expect(guessKind(['x', 'y'])).toBeNull();
    expect(matchColumns('services', ['Name', 'Name', 'Price (AED)'], []).fields).toEqual(['service', null, 'price']);
  });
});

describe('values', () => {
  test('phones', () => {
    expect(readPhone('00971 50 000 0001', 'GB').value).toBe('+971 50 000 0001');
    expect(readPhone("'0500000001", 'AE').value).toBe('+971 50 000 0001');
    expect(readPhone('500000001.0', 'AE').value).toBe('+971 50 000 0001');
    expect(readPhone('07700900001', 'AE', '+44').value).toBe('+44 770 090 0001');
    expect(readPhone('', 'AE')).toEqual({ value: null });
    expect(['9.71E+11', '9,71501E+11', '9E11'].every(excelDamaged)).toBe(true);
    expect(phoneSamples(['', '0500000001', 'x'], 'AE')).toEqual([{ before: '0500000001', after: '+971 50 000 0001' }, { before: 'x', after: null }]);
  });
  test('day or month first is asked only when the dates do not tell', () => {
    expect(dayOrder(['03/04/2026', '23/04/2026'])).toBe('dmy');
    expect(dayOrder(['03/04/2026', '04/23/2026'])).toBe('mdy');
    expect(dayOrder(['03/04/2026'])).toBe('ask');
    expect(dayOrder(['23/04/2026', '04/23/2026'])).toBe('ask');
    expect(dayOrder(['2026-04-03', '3 April 2026', '05/05/2026'])).toBeNull();
  });
  test('days', () => {
    expect([readDay('03/04/2026', 'dmy'), readDay('03/04/2026', 'mdy'), readDay('3 Apr 2026', 'mdy'), readDay('Fri, April 3rd, 2026', 'dmy')]).toEqual(['2026-04-03', '2026-03-04', '2026-04-03', '2026-04-03']);
    expect(readDay('30/02/2026', 'dmy')).toBeNull();
    expect(readDay('3 April', 'dmy')).toBeNull();
    expect(readBirthday('3 April', 'dmy').value).toBe('1904-04-03');
    expect(readBirthday('03.04.90', 'dmy').value).toBe('1990-04-03');
    expect(readBirthday('01/01/2099', 'dmy').problem).toBe('invalid_birthday');
  });
  test('times', () => {
    expect(['14:30', '2:30 PM', '12:05 am', '٢:٣٠ م', '14:30:00', '9am'].map(readTime)).toEqual(['14:30', '14:30', '00:05', '14:30', '14:30', '09:00']);
    expect(['25:00', '13 PM', 'noon'].map(readTime)).toEqual([null, null, null]);
    expect(['03/04/2026 14:30', '2026-04-03T09:15:00', '3 Apr 2026, 2:30pm', '03/04/2026'].map(timePart)).toEqual(['14:30', '09:15', '14:30', null]);
  });
  test('prices never go through a decimal number', () => {
    expect(['50', 'AED 1,250.50', '1.250,50', '1,250', '12,5', '٥٠٫٢٥', 'Free', '1,234,567'].map((p) => readPrice(p).value)).toEqual([5000, 125050, 125050, 125000, 1250, 5025, 0, 123456700]);
    expect(['12.345', 'ask', '1.2.3', '-5'].map((p) => readPrice(p).value)).toEqual([1234500, null, null, null]);
    expect(readPrice('1.250', 3).value).toBe(1250);
    expect([readCurrency('AED 50'), readCurrency('£5'), readCurrency('$5'), readCurrency('Price')]).toEqual(['AED', 'GBP', null, null]);
  });
  test('minutes', () => {
    expect(['45', '45 min', '1h 30min', '1:30', '1.5 hours', '2h'].map((m) => readMinutes(m).value)).toEqual([45, 45, 90, 90, 90, 120]);
    expect([readMinutes('3').problem, readMinutes('long').problem]).toEqual(['invalid_duration', 'invalid_duration']);
  });
});

describe('rows for the database', () => {
  test('services', () => {
    const f = ['service', 'price', 'duration'] as const;
    expect(serviceRow(1, f, ['Haircut', '50', '30 min'], AE, 'Hair')).toEqual({ row: 1, name: 'Haircut', category: 'Hair', price_minor: 5000, duration_min: 30, problems: [] });
    expect(serviceRow(2, f, ['', '', ''], AE).problems).toEqual(['name_required', 'category_required', 'price_required']);
  });
  test('bookings: a cancelled one is not a visit', () => {
    const f = ['date', 'name', 'phone', 'service', 'staff', 'status', 'notes'] as const;
    const line = (status: string) => bookingRow(1, f, ['03/04/2026 2:30 PM', 'Aisha Sample', '0500000001', 'Haircut', 'Sami', status, 'Fringe'], AE);
    expect(line('Confirmed')).toMatchObject({ at: '2026-04-03 14:30', customer: { name: 'Aisha Sample', phone: '+971 50 000 0001', notes: undefined }, what: 'Haircut', staff: 'Sami', notes: 'Fringe', problems: [] });
    expect(['Cancelled', 'No-show', 'ملغي'].map((s) => line(s).problems)).toEqual([['cancelled'], ['cancelled'], ['cancelled']]);
  });
  test('the same person twice in one file', () => {
    expect(sameInFile([{ row: 1, name: 'A', phone: '+971 1' }, { row: 2, name: 'B', phone: '+971 1' }, { row: 3, name: 'a', email: 'x@y.z', phone: '+9711' }])).toEqual([
      { row: 2, first: 1, sameName: false }, { row: 3, first: 1, sameName: true }]);
  });
  test('200 at a time, carrying on after the last saved row', () => {
    const rows = Array.from({ length: 450 }, (_, i) => ({ row: i + 1 }));
    expect(batches(rows).map((b) => b.length)).toEqual([200, 200, 50]);
    expect(batches(rows, 401).map((b) => b[0]!.row)).toEqual([401]);
  });
});
