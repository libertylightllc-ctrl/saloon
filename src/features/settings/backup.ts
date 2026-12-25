/**
 * Backup & recovery (owner): every table of the salon as a CSV file, all in one ZIP. Read page by page with
 * the owner's own access, so it holds exactly what the owner may see. Staff pay and item costs come from the
 * owner's functions (their columns are closed to plain reads). The platform console exports the same files.
 */
import type { CsvCell } from '@/lib/exportFile';
import { supabase } from '@/lib/supabase';

type Row = Record<string, unknown>;

/** Tables with a business_id, read directly. */
const OWN = [
  'branches', 'members', 'customers', 'service_categories', 'services', 'rooms', 'appointments', 'sales', 'refunds',
  'refund_requests', 'expense_categories', 'expenses', 'suppliers', 'purchase_bills', 'supplier_payments',
  'stock_movements', 'stock_counts', 'rosters', 'attendance', 'payroll_runs', 'payroll_lines', 'payroll_adjustments',
  'commission_payments',
  'tip_payouts', 'cash_closings', 'compliance_documents', 'hygiene_logs', 'accounts', 'journal_entries', 'periods',
  'audit_log', 'access_history', 'gift_cards', 'gift_card_uses', 'tax_invoices',
  // Staff leave (Release 2, Part A).
  'leave_types', 'leaves', 'leave_allowances', 'leave_adjustments',
  // Packages, memberships and loyalty (Release 3).
  'packages', 'memberships', 'loyalty_settings', 'loyalty_services', 'loyalty_branches', 'customer_packages',
  'customer_memberships', 'membership_periods', 'loyalty_entries',
  // Bring Your Data (Release 5): each import, and the visits from the old app.
  'imports', 'old_visits',
  // Pet Grooming (Release 6), and 6B: who shared a service, reminders and report cards.
  'pets', 'pet_vaccinations', 'pet_settings', 'service_size_prices', 'service_coat_extras', 'sale_line_shares',
  'pet_reminders', 'report_cards',
] as const;

/** Tables that belong to a business through a parent row. */
const CHILD: { table: string; parent: string }[] = [
  { table: 'sale_lines', parent: 'sales' },
  { table: 'sale_payments', parent: 'sales' },
  { table: 'appointment_services', parent: 'appointments' },
  { table: 'service_recipe_items', parent: 'services' },
  { table: 'purchase_bill_lines', parent: 'purchase_bills' },
  { table: 'journal_lines', parent: 'journal_entries' },
  { table: 'package_items', parent: 'packages' },
  { table: 'package_branches', parent: 'packages' },
  { table: 'membership_services', parent: 'memberships' },
  { table: 'membership_branches', parent: 'memberships' },
  { table: 'customer_package_items', parent: 'customer_packages' },
  { table: 'customer_package_users', parent: 'customer_packages' },
];

const PAGE = 1000;
/** A stable order for paging; most tables have an id. */
const ORDER: Record<string, string> = {
  periods: 'month',
  rosters: 'employee_id',
  service_recipe_items: 'service_id',
  leave_allowances: 'employee_id',
  leave_adjustments: 'employee_id',
  loyalty_settings: 'business_id',
  loyalty_services: 'service_id',
  loyalty_branches: 'branch_id',
  package_items: 'service_id',
  package_branches: 'branch_id',
  membership_services: 'service_id',
  membership_branches: 'branch_id',
  customer_package_users: 'customer_id',
  pet_settings: 'business_id',
  service_size_prices: 'service_id',
  service_coat_extras: 'service_id',
  sale_line_shares: 'sale_line_id',
  report_cards: 'appointment_id',
};

/** Never whole: a report card's private link is not for a file. */
const COLUMNS: Record<string, string> = {
  report_cards: 'appointment_id, business_id, branch_id, note, next_on, link_ends_at, created_by, created_at, updated_at',
};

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

async function readAll(read: ReadPage, file: string, branchId?: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await read(file, from, branchId);
    rows.push(...page);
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
