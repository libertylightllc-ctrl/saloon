/** Reports: one query per report for a branch and month, and the control line (owner and accountant). */
import { useQuery } from '@tanstack/react-query';

import { fetchLeaveReport, type LeaveReportRow } from '@/features/leave/api';
import type { Database } from '@/lib/database.types';
import type { MonthKey } from '@/lib/dates';
import type { Role } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

export const REPORT_TYPES = ['monthly', 'staff', 'closing', 'stock', 'shortages', 'no_shows', 'home_visits', 'pets', 'customers', 'prepaid', 'leave', 'vat', 'tax_codes'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
/** Every report but Prepaid & Loyalty (as of today: features/prepaid/report). */
export type MonthReportType = Exclude<ReportType, 'prepaid'>;

/**
 * The reports each login type opens (brief B2): owner and accountant all; a manager sales (without the books'
 * figures), staff sales, daily closing, cash differences, stock, no-shows and who holds what; a stylist their own staff-sales line.
 */
/** The reports a login reads here; the VAT report only while the branch is registered for VAT (owner's app check F2). */
export function reportTypesFor(role: Role, branch: { vat_mode: string; home?: boolean; pets?: boolean }): readonly ReportType[] {
  // Home Visits (Release 4) once the branch has set Home Service up.
  const home: ReportType[] = branch.home ? ['home_visits'] : [];
  // The Pet Report (Release 6B) at pet grooming branches.
  const pets: ReportType[] = branch.pets ? ['pets'] : [];
  if (role === 'staff') return ['staff', ...home];
  if (role === 'manager') return ['monthly', 'staff', 'closing', 'stock', 'shortages', 'no_shows', ...home, ...pets, 'prepaid'];
  if (role === 'owner' || role === 'accountant') {
    return REPORT_TYPES.filter((r) =>
      r === 'home_visits' ? branch.home : r === 'pets' ? branch.pets : (r !== 'vat' && r !== 'tax_codes') || branch.vat_mode === 'on',
    );
  }
  return [];
}

export interface MonthlyDay {
  date: string;
  /** Without the tip (owner's app check A7). */
  sales_minor: number;
  /** Absent from servers before migration 85. */
  tips_minor?: number;
  /** Tips given back on that day. */
  tips_refunded_minor?: number;
  sales: number;
  services: number;
  refunds_minor: number;
  expenses_minor: number;
  /** Visits completed without a bill on that day (from migration 242 on). */
  no_bill?: number;
}
export interface MonthlyReport {
  month: string;
  days: MonthlyDay[];
  /** The books' figures; null for a manager (sales, not the books). */
  revenue_minor: number | null;
  costs_minor: number | null;
  prev_revenue_minor: number | null;
  prev_costs_minor: number | null;
}
export interface StaffRow {
  employee_id: string;
  full_name: string;
  services: number;
  sales_minor: number;
  revenue_minor: number;
  commission_minor: number;
  tips_minor: number;
  days_worked: number;
  late_days: number;
}
export interface ClosingRow {
  business_date: string;
  status: string;
  expected_minor: number;
  counted_minor: number | null;
  variance_minor: number | null;
  taken_out_minor: number;
  reason: string | null;
  counted_by: string | null;
  approved_by: string | null;
  /** A day before today as closing_days sees it; null when nothing happened, and for today. */
  day_state?: string | null;
  counted_with?: string | null;
}
export interface StockRow {
  item_id: string;
  name: string;
  kind: string;
  unit: string;
  opening: number;
  qty_in: number;
  qty_out: number;
  closing: number;
  value_minor: number;
}
export interface ShortageRow {
  business_date: string;
  status: string;
  variance_minor: number;
  reason: string | null;
  counted_by: string | null;
  approved_by: string | null;
}
export interface CustomerRow {
  customer_id: string;
  name: string;
  phone: string | null;
  visits: number;
  last_visit_at: string | null;
  spent_minor: number;
  month_visits: number;
  month_spent_minor: number;
}

export interface NoShowRow {
  appointment_id: string;
  business_date: string;
  scheduled_at: string;
  customer_name: string | null;
  staff_name: string | null;
  services: string | null;
  deposit_minor: number;
  deposit_status: 'none' | 'held' | 'applied' | 'forfeited' | 'refunded';
}

/** Home visits by stylist (Release 4); the totals of travel fees are the books', without tax, not for a stylist. */
export interface HomeVisitsReport {
  staff: {
    employee_id: string | null;
    full_name: string | null;
    visits: number;
    travel_fees_minor: number;
    cash_minor: number;
    /** As of now, whatever the month. */
    not_handed_in_minor: number;
  }[];
  charged_minor?: number;
  refunded_minor?: number;
}

/** A month of a pet branch (Release 6B): one visit is one pet on one day. */
export interface PetReport {
  visits: number;
  pets: number;
  by_kind: { kind: string; visits: number }[];
  by_size: { size: string | null; visits: number }[];
  /** Pets that had been here before. */
  came_back: number;
  /** Pets that came within 30 days after a reminder. */
  after_reminder: number;
  vaccinations_ending: number;
  /** As of today, whatever the month. */
  pets_due: number;
}

/** One kind of VAT entry for the month: output (sales, refunds) or input (purchases, expenses). */
export interface VatRow {
  kind: 'sales' | 'refunds' | 'purchases' | 'expenses';
  entries: number;
  taxable_minor: number;
  vat_minor: number;
  /** The second tax's part of `vat_minor` (Canada's PST, RST or QST); 0 without one. */
  tax2_minor: number;
}

/**
 * Tax by code and rate for the month, as the receipts and credit notes printed it (brief B10), grouped by the office
 * it is paid to (Canada: CRA for GST/HST, Revenu Québec for QST, the province for PST).
 */
export interface TaxCodeRow {
  office: string | null;
  tax_code: string;
  label: Record<string, string>;
  rate: number;
  taxable_minor: number;
  tax_minor: number;
  gross_minor: number;
  receipts: number;
  credit_notes: number;
  credit_tax_minor: number;
}

export type ReportData =
  | { type: 'monthly'; data: MonthlyReport }
  | { type: 'staff'; data: StaffRow[] }
  | { type: 'closing'; data: ClosingRow[] }
  | { type: 'stock'; data: StockRow[] }
  | { type: 'shortages'; data: ShortageRow[] }
  | { type: 'no_shows'; data: NoShowRow[] }
  | { type: 'home_visits'; data: HomeVisitsReport }
  | { type: 'pets'; data: PetReport }
  | { type: 'customers'; data: CustomerRow[] }
  // Staff leave (Release 2): owner and accountant, who see pay.
  | { type: 'leave'; data: LeaveReportRow[] }
  | { type: 'vat'; data: VatRow[] }
  | { type: 'tax_codes'; data: TaxCodeRow[] };

type Functions = Database['public']['Functions'];
type Returned<F extends keyof Functions> = Functions[F]['Returns'] extends (infer R)[] ? R : never;

/** The API answers at most 1,000 rows at a time: read a table-returning report page by page, so exports are whole. */
const PAGE = 1000;
async function allRows<F extends keyof Functions>(fn: F, args: Record<string, string>): Promise<Returned<F>[]> {
  const rows: Returned<F>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.rpc(fn as 'report_staff', args as { p_branch: string; p_month: string }).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as Returned<F>[]));
    if ((data ?? []).length < PAGE) return rows;
  }
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function fetchReport(type: MonthReportType, businessId: string, branchId: string, month: MonthKey): Promise<ReportData> {
  const args = { p_branch: branchId, p_month: month };
  switch (type) {
    case 'monthly': {
      const { data, error } = await supabase.rpc('report_monthly', args);
      if (error) throw error;
      const r = data as unknown as MonthlyReport;
      return {
        type,
        data: {
          ...r,
          days: r.days.map((d) => ({ ...d, sales_minor: num(d.sales_minor), tips_minor: num(d.tips_minor), tips_refunded_minor: num(d.tips_refunded_minor), refunds_minor: num(d.refunds_minor), expenses_minor: num(d.expenses_minor), services: num(d.services) })),
        },
      };
    }
    case 'staff': {
      const data = await allRows('report_staff', args);
      return {
        type,
        data: (data ?? []).map((r) => ({
          ...r,
          services: num(r.services),
          sales_minor: num(r.sales_minor),
          revenue_minor: num(r.revenue_minor),
          commission_minor: num(r.commission_minor),
          tips_minor: num(r.tips_minor),
        })),
      };
    }
    case 'closing': {
      const data = await allRows('report_closing', args);
      return {
        type,
        data: (data ?? []).map((r) => ({
          ...r,
          expected_minor: num(r.expected_minor),
          counted_minor: numOrNull(r.counted_minor),
          variance_minor: numOrNull(r.variance_minor),
          taken_out_minor: num(r.taken_out_minor),
        })),
      };
    }
    case 'stock': {
      const data = await allRows('report_stock', args);
      return {
        type,
        data: (data ?? []).map((r) => ({
          ...r,
          opening: num(r.opening),
          qty_in: num(r.qty_in),
          qty_out: num(r.qty_out),
          closing: num(r.closing),
          value_minor: num(r.value_minor),
        })),
      };
    }
    case 'shortages': {
      const data = await allRows('report_shortages', args);
      return { type, data: (data ?? []).map((r) => ({ ...r, variance_minor: num(r.variance_minor) })) };
    }
    case 'no_shows': {
      const data = await allRows('report_no_shows', args);
      return {
        type,
        data: data.map((r) => ({ ...r, deposit_minor: num(r.deposit_minor), deposit_status: r.deposit_status as NoShowRow['deposit_status'] })),
      };
    }
    case 'home_visits': {
      const { from, to } = monthBounds(month);
      const { data, error } = await supabase.rpc('report_home_visits', { p_branch: branchId, p_from: from, p_to: to });
      if (error) throw error;
      const r = data as unknown as HomeVisitsReport;
      return {
        type,
        data: {
          ...r,
          staff: r.staff.map((s) => ({
            ...s,
            visits: num(s.visits),
            travel_fees_minor: num(s.travel_fees_minor),
            cash_minor: num(s.cash_minor),
            not_handed_in_minor: num(s.not_handed_in_minor),
          })),
        },
      };
    }
    case 'pets': {
      const { data, error } = await supabase.rpc('report_pets', args);
      if (error) throw error;
      const r = data as unknown as PetReport;
      const counts = <T extends { visits: number }>(rows: T[]) => rows.map((x) => ({ ...x, visits: num(x.visits) }));
      return { type, data: { ...r, by_kind: counts(r.by_kind), by_size: counts(r.by_size) } };
    }
    case 'leave':
      return { type, data: await fetchLeaveReport(branchId, month) };
    case 'customers': {
      const data = await allRows('report_customers', { p_business: businessId, p_month: month });
      return {
        type,
        data: (data ?? []).map((r) => ({ ...r, spent_minor: num(r.spent_minor), month_spent_minor: num(r.month_spent_minor) })),
      };
    }
    case 'vat': {
      const data = await allRows('report_vat', args);
      return {
        type,
        data: data.map((r) => ({
          kind: r.kind as VatRow['kind'],
          entries: Number(r.entries),
          taxable_minor: num(r.taxable_minor),
          vat_minor: num(r.vat_minor),
          tax2_minor: num(r.tax2_minor),
        })),
      };
    }
    case 'tax_codes': {
      const { from, to } = monthBounds(month);
      const { data, error } = await supabase.rpc('report_tax', { p_branch: branchId, p_from: from, p_to: to });
      if (error) throw error;
      return {
        type,
        data: (data ?? []).map((r) => ({
          office: r.office,
          tax_code: r.tax_code,
          label: (r.label ?? {}) as Record<string, string>,
          rate: Number(r.rate),
          taxable_minor: num(r.taxable_minor),
          tax_minor: num(r.tax_minor),
          gross_minor: num(r.gross_minor),
          receipts: Number(r.receipts),
          credit_notes: Number(r.credit_notes),
          credit_tax_minor: num(r.credit_tax_minor),
        })),
      };
    }
  }
}

/** The first and last day of a month ('2026-12' → 2026-12-01, 2026-12-31). */
export function monthBounds(month: MonthKey): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

export function useReport(type: MonthReportType, businessId: string, branchId: string, month: MonthKey, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['reports', branchId, type, month],
    queryFn: () => fetchReport(type, businessId, branchId, month),
  });
}

export interface DayNoteRow {
  day: string;
  state: 'counted_with' | 'no_cash';
  counted_with: string | null;
  /** A day without cash: how it was paid. */
  card_minor: number;
  wallet_minor: number;
  gift_card_minor: number;
  deposit_minor: number;
}

export interface OwnerControl {
  last_close_date: string | null;
  last_close_variance_minor: number | null;
  /** Days before today, newest first, whose cash is still to be counted (last 30 days). */
  unclosed_days: string[];
  /** Days of the last 30 with sales or cash that need no close of their own, newest first. */
  day_notes: DayNoteRow[];
  supplier_owed_minor: number;
  low_items: number;
  /** Owner and manager; null for the accountant. */
  compliance_issues: number | null;
}

export function useOwnerControl(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['reports', branchId, 'control'],
    queryFn: async (): Promise<OwnerControl> => {
      const { data, error } = await supabase.rpc('owner_control', { p_branch: branchId });
      if (error) throw error;
      const r = data as unknown as Record<string, unknown>;
      return {
        last_close_date: (r.last_close_date as string | null) ?? null,
        last_close_variance_minor: numOrNull(r.last_close_variance_minor),
        unclosed_days: Array.isArray(r.unclosed_days) ? (r.unclosed_days as string[]) : [],
        day_notes: ((r.day_notes ?? []) as DayNoteRow[]).map((n) => ({
          ...n,
          card_minor: num(n.card_minor),
          wallet_minor: num(n.wallet_minor),
          gift_card_minor: num(n.gift_card_minor),
          deposit_minor: num(n.deposit_minor),
        })),
        supplier_owed_minor: num(r.supplier_owed_minor),
        low_items: num(r.low_items),
        compliance_issues: numOrNull(r.compliance_issues),
      };
    },
  });
}
