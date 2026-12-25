/**
 * Backup & recovery (owner): every table of the salon as a CSV file, all in one ZIP. Read page by page with
 * the owner's own access, so it holds exactly what the owner may see. Staff pay and item costs come from the
 * owner's functions (their columns are closed to plain reads). The platform console exports the same files.
 */
import type { CsvCell } from '@/lib/exportFile';
import { supabase } from '@/lib/supabase';

import { CHILD, COLUMNS, isSecret, ORDER, OWN } from './backupTables';

type Row = Record<string, unknown>;

const PAGE = 1000;

/**
 * One page (up to 1,000 rows) of one file of the backup. The owner reads with their own access; the platform console
 * reads the same files through its export functions (still-open brief of 29 Nov 2026, Part 3.2).
 */
export type ReadPage = (file: string, from: number, branchId?: string) => Promise<Row[]>;

/** The owner's own reads: tables and rows as the owner may see them. */
function ownerPage(businessId: string): ReadPage {
  return async (file, from, branchId) => {
    if (file === 'businesses') {
      if (from > 0) return [];
      const { data, error } = await supabase.from('businesses').select('*').eq('id', businessId);
      if (error) throw error;
      return data as unknown as Row[];
    }
    if (file === 'employees' || file === 'inventory') {
      const fn = file === 'employees' ? 'staff_directory' : 'inventory_levels';
      const args = file === 'employees' ? { p_business: businessId } : { p_branch: branchId ?? '' };
      const { data, error } = await supabase.rpc(fn as 'staff_directory', args as { p_business: string }).range(from, from + PAGE - 1);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    }
    const parent = CHILD.find((c) => c.table === file)?.parent;
    const query = parent
      ? supabase.from(file as 'sales').select(`*, ${parent}!inner(business_id)`).eq(`${parent}.business_id` as 'business_id', businessId)
      : supabase.from(file as 'sales').select((COLUMNS[file] ?? '*') as '*').eq('business_id', businessId);
    const { data, error } = await query.order(ORDER[file] ?? 'id').range(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as unknown as Row[];
    return parent ? page.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== parent))) : page;
  };
}

/** All rows of one file, without the private links some tables have (a booking's, a receipt's, a gift card's). */
async function readAll(read: ReadPage, file: string, branchId?: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await read(file, from, branchId);
    rows.push(...page.map((r) => Object.fromEntries(Object.entries(r).filter(([column]) => !isSecret(column)))));
    if (page.length < PAGE) return rows;
  }
}

/** A table as CSV rows: a header of column names, then values (objects and lists as JSON). */
export function tableCsv(rows: Row[]): CsvCell[][] {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown): CsvCell =>
    v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : (v as string | number | boolean).toString();
  return [columns, ...rows.map((r) => columns.map((c) => cell(r[c])))];
}

/** Every file of the backup, by name: the salon, each table, staff, and stock per branch. */
export async function backupFiles(
  businessId: string,
  branchIds: string[],
  onProgress: (done: number, total: number) => void,
  read: ReadPage = ownerPage(businessId),
): Promise<Record<string, CsvCell[][]>> {
  const jobs: [name: string, file: string, branchId?: string][] = [
    ['businesses', 'businesses'],
    ...OWN.map((table): [string, string] => [table, table]),
    ...CHILD.map(({ table }): [string, string] => [table, table]),
    ['employees', 'employees'],
    ...branchIds.map((id, i): [string, string, string] => [branchIds.length > 1 ? `inventory_${i + 1}` : 'inventory', 'inventory', id]),
  ];
  const files: Record<string, CsvCell[][]> = {};
  let done = 0;
  for (const [name, file, branchId] of jobs) {
    files[name] = tableCsv(await readAll(read, file, branchId));
    onProgress(++done, jobs.length);
  }
  return files;
}
