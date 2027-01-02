/** The backup file: every table is in it or left out by name; the console's list on the server has the same files. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { backupFiles, type ReadPage } from './backup';
import { CHILD, COLUMNS, isSecret, LEFT_OUT, ORDER, OWN, SPECIAL } from './backupTables';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const folder = join(__dirname, '../../../supabase/migrations');
const migrations = readdirSync(folder)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(folder, f), 'utf8').replace(/^\s*--.*$/gm, ''));

/** Every table the migrations leave behind. */
function tables(): string[] {
  const all = new Set<string>();
  for (const sql of migrations) {
    // The closed place "night" (migration 257) holds no salon's record, only the numbers of the nightly copies.
    for (const m of sql.matchAll(/^create table (?:if not exists )?(?:public\.)?(\w+)\b(?!\.)/gim)) all.add(m[1]!);
    for (const m of sql.matchAll(/^drop table (?:if exists )?(?:public\.)?(\w+)/gim)) all.delete(m[1]!);
  }
  return [...all].sort();
}

/** The files of export_files(): its first version and every line added to it since. */
function serverFiles(): string[] {
  const all = new Set<string>();
  for (const sql of migrations) {
    if (!sql.includes('export_files')) continue;
    for (const m of sql.matchAll(/\('([a-z_]+)', (?:null|'\w+'), (?:null|'\w+'), (?:null|'\w+')\)/g)) all.add(m[1]!);
  }
  return [...all].filter((f) => tables().includes(f) || SPECIAL.some((s) => s === f)).sort();
}

const inFile: string[] = [...SPECIAL, ...OWN, ...CHILD.map((c) => c.table)];

test('every table is in the backup or left out with a reason', () => {
  const found = tables();
  expect(found.length).toBeGreaterThan(150);
  const nowhere = found.filter((t) => !inFile.includes(t) && !LEFT_OUT[t]);
  // A new table: put it in OWN or CHILD (and in export_files), or in LEFT_OUT with why.
  expect(nowhere).toEqual([]);
  expect(Object.keys(LEFT_OUT).filter((t) => inFile.includes(t))).toEqual([]);
  expect([...Object.keys(LEFT_OUT), ...inFile].filter((t) => t !== 'inventory' && !found.includes(t))).toEqual([]);
  expect(new Set(inFile).size).toBe(inFile.length);
});

test('the console’s export has the same files', () => {
  expect(serverFiles()).toEqual([...inFile].sort());
});

test('the records the check of 25 December found missing are in it', () => {
  for (const t of [
    'home_visits', 'customer_addresses', 'service_areas', 'customer_notes', 'branch_week_hours', 'branch_day_rules',
    'branch_breaks', 'special_hours', 'special_hours_staff', 'attendance_breaks', 'deliveries', 'delivery_lines',
    'booking_groups', 'membership_pauses', 'approvals', 'booking_messages', 'compliance_removals', 'stylist_cash', 'member_branches',
  ]) expect(inFile).toContain(t);
});

test('tables without an id have an order of their own', () => {
  for (const t of Object.keys(ORDER)) expect(inFile).toContain(t);
  for (const t of Object.keys(COLUMNS)) expect(COLUMNS[t]).not.toMatch(/token/);
});

test('no private link, PIN or key goes in a file', async () => {
  expect(['token', 'booking_token', 'receipt_token', 'pin', 'pin_hash', 'password'].every(isSecret)).toBe(true);
  expect(['id', 'code', 'old_code', 'opening_hours', 'shipping', 'pinned', 'receipt_no'].some(isSecret)).toBe(false);
  // Any reader, the owner's or the console's, goes through the same filter.
  const read: ReadPage = async (file) => (file === 'sales' ? [{ id: 's1', receipt_no: 'A-1', receipt_token: 'secret-link' }] : [{ id: 'x', token: 'secret-link' }]);
  const files = await backupFiles('b1', ['br1'], () => undefined, read);
  expect(files.sales).toEqual([['id', 'receipt_no'], ['s1', 'A-1']]);
  expect(JSON.stringify(files)).not.toContain('secret-link');
  expect(Object.keys(files).sort()).toEqual([...inFile].sort());
});
