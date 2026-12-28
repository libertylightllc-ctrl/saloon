/**
 * Each report as one description: summary figures, a chart, and a table. The screen, the PDF and the CSV
 * are all drawn from it, so they always show the same numbers.
 */
import type { TFunction } from 'i18next';

import { shiftMonth } from '@/lib/dates';
import type { CsvCell } from '@/lib/exportFile';
import { changeBps, formatAmount, formatBps, formatMoney, sum } from '@/lib/money';

import type { LeaveReportRow } from '@/features/leave/api';

import type { HomeVisitsReport, ReportData, TaxCodeRow, VatRow } from './api';
import { closingDayCode, closingDayStatus, quietDay } from './closingDays';
import { petReport } from './petReport';

export interface ReportKpi {
  key: string;
  label: string;
  value: string;
  /** A line under the figure saying what it counts. */
  sub?: string;
  /** vs last month, where there is one. */
  delta?: { label: string; trend: 'up' | 'down'; good: boolean };
}
export interface ReportColumn {
  label: string;
  /** Numbers line up on the end edge. */
  numeric?: boolean;
}
export interface ReportRow {
  id: string;
  cells: string[];
  /** Plain values for the CSV: money as 105.00, dates as 2026-09-25. */
  csv: CsvCell[];
  tone?: 'error' | 'warning';
  /** Opens this customer's page. */
  customerId?: string | null;
}
export interface ReportView {
  kpis: ReportKpi[];
  /** `names`: the bars are people, items or kinds, not days; each name is shown whole (BarRows). */
  chart: { title: string; bars: { label: string; value: number }[]; money: boolean; names?: boolean };
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Shown when the table is empty. */
  empty: string;
}

interface Helpers {
  t: TFunction;
  day: (date: string, pattern: string) => string;
  /** The branch's second tax, by name ("PST"), for the tax report. */
  tax2Name?: string | null;
  /** The branch's day today, for the closing report. */
  today?: string;
}

const csvMoney = (minor: number | null) => (minor === null ? '' : formatAmount(minor, undefined, { grouping: false }));
const qty = (n: number) => String(Math.round(n * 1000) / 1000);

/** "▲ 30% vs Oct"; nothing when either month is zero, the sign flipped or nothing changed (owner's app check A8). */
function change(now: number, before: number, upIsGood: boolean, vs: (pct: string) => string) {
  const bps = changeBps(now, before);
  if (!bps) return undefined;
  return { label: vs(formatBps(Math.abs(bps))), trend: bps > 0 ? ('up' as const) : ('down' as const), good: bps > 0 === upIsGood };
}

export function buildReport(report: ReportData, { t, day, tax2Name, today }: Helpers): ReportView {
  const R = (key: string, values?: Record<string, unknown>) => t(`reports.${key}` as 'reports.title', values ?? {}) as string;
  switch (report.type) {
    case 'monthly': {
      const r = report.data;
      const tips = (d: (typeof r.days)[number]) => d.tips_minor ?? 0;
      const back = (d: (typeof r.days)[number]) => d.tips_refunded_minor ?? 0;
      const active = r.days.filter((d) => d.sales || d.refunds_minor || d.expenses_minor || back(d) || d.no_bill);
      const noBill = r.days.reduce((n, d) => n + (d.no_bill ?? 0), 0);
      const tipsBack = sum(r.days.map(back));
      const vs = (pct: string) => R('vsMonth', { pct, month: day(`${shiftMonth(r.month, -1)}-01`, 'MMM') });
      return {
        // Sales never include the tip; tips are their own figure (owner's app check A7).
        kpis: [
          { key: 'sales', label: R('kpi.sales'), value: formatMoney(sum(r.days.map((d) => d.sales_minor))) },
          // Collected, as Accounting counts it, and what was given back of it (owner's choice of 25 Dec 2026). Accounting
          // counts every branch, so this one says it is this branch's (26 Dec 2026).
          { key: 'tips', label: R('kpi.tips'), value: formatMoney(sum(r.days.map(tips))), sub: [t('common.thisBranch'), ...(tipsBack > 0 ? [R('kpi.tipsRefunded', { amount: formatMoney(tipsBack) })] : [])].join('\n') },
          // Always there, also at 0: the owner looks here for visits that may miss their bill (28 Dec 2026).
          ...(r.days[0]?.no_bill === undefined ? [] : [{ key: 'noBill', label: t('notClosed.noBill'), value: String(noBill), sub: R('kpi.noBillHint') }]),
          // The books' revenue, costs and result: not for a manager (the server leaves them out).
          ...(r.revenue_minor === null ? [] : booksKpis(r.revenue_minor, r.costs_minor ?? 0, r.prev_revenue_minor ?? 0, r.prev_costs_minor ?? 0, R, vs)),
        ],
        chart: { title: R('chart.salesByDay'), money: true, bars: r.days.map((d) => ({ label: day(d.date, 'd'), value: d.sales_minor })) },
        columns: [{ label: R('col.date') }, { label: R('col.sales'), numeric: true }, { label: R('col.tips'), numeric: true }, ...(tipsBack > 0 ? [{ label: R('col.tipsRefunded'), numeric: true }] : []), { label: R('col.services'), numeric: true }, { label: R('col.refunds'), numeric: true }, { label: R('col.expenses'), numeric: true }, ...(noBill > 0 ? [{ label: t('notClosed.noBill'), numeric: true }] : [])],
        rows: active.map((d) => ({
          id: d.date,
          cells: [day(d.date, 'EEE d MMM'), formatMoney(d.sales_minor), formatMoney(tips(d)), ...(tipsBack > 0 ? [formatMoney(back(d))] : []), qty(d.services), formatMoney(d.refunds_minor), formatMoney(d.expenses_minor), ...(noBill > 0 ? [String(d.no_bill ?? 0)] : [])],
          csv: [d.date, csvMoney(d.sales_minor), csvMoney(tips(d)), qty(d.services), csvMoney(d.refunds_minor), csvMoney(d.expenses_minor), csvMoney(back(d)), d.no_bill ?? 0],
        })),
        empty: R('empty.monthly'),
      };
    }
    case 'staff': {
      const rows = report.data;
      return {
        kpis: [
          { key: 'sales', label: R('kpi.sales'), value: formatMoney(sum(rows.map((r) => r.sales_minor))) },
          { key: 'services', label: R('kpi.services'), value: qty(rows.reduce((n, r) => n + r.services, 0)) },
          { key: 'commission', label: R('kpi.commission'), value: formatMoney(sum(rows.map((r) => r.commission_minor))) },
          { key: 'tips', label: R('kpi.tipsNet'), value: formatMoney(sum(rows.map((r) => r.tips_minor))), sub: t('common.thisBranch') },
        ],
        chart: { title: R('chart.salesByPerson'), names: true, money: true, bars: rows.map((r) => ({ label: r.full_name, value: r.sales_minor })) },
        columns: [{ label: R('col.person') }, { label: R('col.services'), numeric: true }, { label: R('col.sales'), numeric: true }, { label: R('col.revenueNet'), numeric: true }, { label: R('col.commission'), numeric: true }, { label: R('col.tipsNet'), numeric: true }, { label: R('col.days'), numeric: true }],
        rows: rows.map((r) => ({
          id: r.employee_id,
          cells: [r.full_name, qty(r.services), formatMoney(r.sales_minor), formatMoney(r.revenue_minor), formatMoney(r.commission_minor), formatMoney(r.tips_minor), R('daysLate', { count: r.days_worked, late: r.late_days })],
          csv: [r.full_name, qty(r.services), csvMoney(r.sales_minor), csvMoney(r.revenue_minor), csvMoney(r.commission_minor), csvMoney(r.tips_minor), r.days_worked, r.late_days],
        })),
        empty: R('empty.staff'),
      };
    }
    case 'closing': {
      const rows = report.data;
      const closed = rows.filter((r) => r.status === 'approved');
      // Out of the days that had something to count.
      const toClose = rows.filter((r) => quietDay(r, today) === null);
      return {
        kpis: [
          { key: 'closed', label: R('kpi.daysClosed'), value: `${closed.length} / ${toClose.length}` },
          { key: 'difference', label: R('kpi.difference'), value: formatMoney(sum(rows.map((r) => r.variance_minor ?? 0))) },
          { key: 'banked', label: R('kpi.takenOut'), value: formatMoney(sum(rows.map((r) => r.taken_out_minor))) },
        ],
        chart: { title: R('chart.differenceByDay'), money: true, bars: rows.map((r) => ({ label: day(r.business_date, 'd'), value: r.variance_minor ?? 0 })) },
        columns: [{ label: R('col.date') }, { label: R('col.status') }, { label: R('col.expected'), numeric: true }, { label: R('col.counted'), numeric: true }, { label: R('col.difference'), numeric: true }, { label: R('col.by') }],
        rows: rows
          .slice()
          .reverse()
          .map((r) => ({
            id: r.business_date,
            cells: [day(r.business_date, 'EEE d MMM'), closingDayStatus(r, today, t, day), formatMoney(r.expected_minor), r.counted_minor === null ? '—' : formatMoney(r.counted_minor), r.variance_minor === null ? '—' : formatMoney(r.variance_minor), [r.counted_by, r.approved_by].filter(Boolean).join(' → ')],
            csv: [r.business_date, closingDayCode(r, today), csvMoney(r.expected_minor), csvMoney(r.counted_minor), csvMoney(r.variance_minor), r.counted_by, r.approved_by, r.reason],
            tone: r.variance_minor ? (r.variance_minor < 0 ? 'error' : 'warning') : undefined,
          })),
        empty: R('empty.closing'),
      };
    }
    case 'stock': {
      const rows = report.data;
      return {
        kpis: [
          { key: 'items', label: R('kpi.items'), value: String(rows.length) },
          { key: 'value', label: R('kpi.stockValue'), value: formatMoney(sum(rows.map((r) => r.value_minor))) },
          { key: 'used', label: R('kpi.itemsOut'), value: String(rows.filter((r) => r.qty_out < 0).length) },
        ],
        chart: {
          title: R('chart.valueByItem'),
          names: true,
          money: true,
          bars: rows.slice().sort((a, b) => b.value_minor - a.value_minor).slice(0, 8).map((r) => ({ label: r.name, value: r.value_minor })),
        },
        columns: [{ label: R('col.item') }, { label: R('col.start'), numeric: true }, { label: R('col.in'), numeric: true }, { label: R('col.out'), numeric: true }, { label: R('col.end'), numeric: true }, { label: R('col.value'), numeric: true }],
        rows: rows.map((r) => ({
          id: r.item_id,
          cells: [r.name, qty(r.opening), `+${qty(r.qty_in)}`, qty(r.qty_out), `${qty(r.closing)} ${r.unit}`, formatMoney(r.value_minor)],
          csv: [r.name, r.kind, r.unit, qty(r.opening), qty(r.qty_in), qty(r.qty_out), qty(r.closing), csvMoney(r.value_minor)],
          tone: r.closing < 0 ? 'error' : undefined,
        })),
        empty: R('empty.stock'),
      };
    }
    case 'shortages': {
      const rows = report.data;
      const short = rows.filter((r) => r.variance_minor < 0);
      return {
        kpis: [
          { key: 'count', label: R('kpi.shortDays'), value: String(short.length) },
          { key: 'short', label: R('kpi.totalShort'), value: formatMoney(sum(short.map((r) => r.variance_minor))) },
          { key: 'over', label: R('kpi.totalOver'), value: formatMoney(sum(rows.filter((r) => r.variance_minor > 0).map((r) => r.variance_minor))) },
        ],
        chart: { title: R('chart.differenceByDay'), money: true, bars: rows.map((r) => ({ label: day(r.business_date, 'd MMM'), value: r.variance_minor })) },
        columns: [{ label: R('col.date') }, { label: R('col.difference'), numeric: true }, { label: R('col.reason') }, { label: R('col.by') }],
        rows: rows.map((r) => ({
          id: r.business_date,
          cells: [day(r.business_date, 'EEE d MMM'), formatMoney(r.variance_minor), r.reason ?? '—', [r.counted_by, r.approved_by].filter(Boolean).join(' → ')],
          csv: [r.business_date, r.status, csvMoney(r.variance_minor), r.reason, r.counted_by, r.approved_by],
          tone: r.variance_minor < 0 ? 'error' : 'warning',
        })),
        empty: R('empty.shortages'),
      };
    }
    case 'no_shows': {
      const rows = report.data;
      const kept = rows.filter((r) => r.deposit_status === 'forfeited');
      return {
        kpis: [
          { key: 'count', label: R('kpi.noShows'), value: String(rows.length) },
          { key: 'kept', label: R('kpi.depositsKept'), value: formatMoney(sum(kept.map((r) => r.deposit_minor))), sub: R('kpi.depositsKeptSub', { count: kept.length }) },
        ],
        chart: { title: R('chart.noShowsByDay'), money: false, bars: countByDay(rows.map((r) => r.business_date)).map(([d, n]) => ({ label: day(d, 'd MMM'), value: n })) },
        columns: [{ label: R('col.date') }, { label: R('col.customer') }, { label: R('col.person') }, { label: R('col.services') }, { label: R('col.deposit'), numeric: true }],
        rows: rows.map((r) => ({
          id: r.appointment_id,
          cells: [
            day(r.business_date, 'EEE d MMM'),
            r.customer_name ?? '—',
            r.staff_name ?? '—',
            r.services ?? '—',
            r.deposit_minor ? `${formatMoney(r.deposit_minor)} · ${R(`depositStatus.${r.deposit_status}`)}` : '—',
          ],
          csv: [r.business_date, r.customer_name, r.staff_name, r.services, csvMoney(r.deposit_minor), r.deposit_status],
          tone: 'warning',
        })),
        empty: R('empty.noShows'),
      };
    }
    case 'home_visits':
      return homeVisitsReport(report.data, R);
    case 'pets':
      return petReport(report.data, R, t as (key: string) => string);
    case 'leave':
      return leaveReport(report.data, R, t);
    case 'customers': {
      const rows = report.data;
      const month = rows.filter((r) => r.month_visits > 0);
      return {
        kpis: [
          { key: 'customers', label: R('kpi.customers'), value: String(rows.length) },
          { key: 'visitors', label: R('kpi.cameThisMonth'), value: String(month.length) },
          { key: 'spent', label: R('kpi.spentThisMonth'), value: formatMoney(sum(month.map((r) => r.month_spent_minor))) },
        ],
        chart: {
          title: R('chart.topCustomers'),
          names: true,
          money: true,
          bars: month.slice().sort((a, b) => b.month_spent_minor - a.month_spent_minor).slice(0, 8).map((r) => ({ label: r.name, value: r.month_spent_minor })),
        },
        columns: [{ label: R('col.customer') }, { label: R('col.visits'), numeric: true }, { label: R('col.spent'), numeric: true }, { label: R('col.thisMonth'), numeric: true }],
        rows: rows.map((r) => ({
          id: r.customer_id,
          cells: [r.phone ? `${r.name} · ${r.phone}` : r.name, String(r.visits), formatMoney(r.spent_minor), formatMoney(r.month_spent_minor)],
          csv: [r.name, r.phone, r.visits, r.last_visit_at ?? '', csvMoney(r.spent_minor), r.month_visits, csvMoney(r.month_spent_minor)],
        })),
        empty: R('empty.customers'),
      };
    }
    case 'vat':
      return vatReport(report.data, R, tax2Name);
    case 'tax_codes':
      return taxCodesReport(report.data, R);
  }
}

/** Home visits done, travel fees, cash taken at homes and cash still with each stylist (Release 4). */
function homeVisitsReport(r: HomeVisitsReport, R: (key: string, values?: Record<string, unknown>) => string): ReportView {
  const rows = r.staff;
  const refunded = Number(r.refunded_minor ?? 0);
  // The books' total is after refunds; a stylist sees only their own line's fees.
  const fees = r.charged_minor === undefined ? sum(rows.map((s) => s.travel_fees_minor)) : Number(r.charged_minor) - refunded;
  const name = (s: (typeof rows)[number]) => s.full_name ?? '—';
  return {
    kpis: [
      { key: 'visits', label: R('kpi.homeVisits'), value: String(rows.reduce((n, s) => n + s.visits, 0)) },
      { key: 'fees', label: R('kpi.travelFees'), value: formatMoney(fees), ...(refunded ? { sub: R('kpi.travelFeesRefunded', { amount: formatMoney(refunded) }) } : {}) },
      { key: 'cash', label: R('kpi.homeCash'), value: formatMoney(sum(rows.map((s) => s.cash_minor))) },
      { key: 'held', label: R('kpi.notHandedIn'), value: formatMoney(sum(rows.map((s) => s.not_handed_in_minor))), sub: R('kpi.asOfNow') },
    ],
    chart: { title: R('chart.homeVisitsByPerson'), names: true, money: false, bars: rows.map((s) => ({ label: name(s), value: s.visits })) },
    columns: [{ label: R('col.person') }, { label: R('col.homeVisits'), numeric: true }, { label: R('col.travelFees'), numeric: true }, { label: R('col.homeCash'), numeric: true }, { label: R('col.notHandedIn'), numeric: true }],
    rows: rows.map((s) => ({
      id: s.employee_id ?? 'none',
      cells: [name(s), String(s.visits), formatMoney(s.travel_fees_minor), formatMoney(s.cash_minor), formatMoney(s.not_handed_in_minor)],
      csv: [name(s), s.visits, csvMoney(s.travel_fees_minor), csvMoney(s.cash_minor), csvMoney(s.not_handed_in_minor)],
      ...(s.not_handed_in_minor > 0 ? { tone: 'warning' as const } : {}),
    })),
    empty: R('empty.homeVisits'),
  };
}

/** Each tax by code and rate, net of credit notes, with the office it is paid to (brief B10). */
function taxCodesReport(rows: TaxCodeRow[], R: (key: string, values?: Record<string, unknown>) => string): ReportView {
  const name = (r: TaxCodeRow) => `${r.tax_code} ${Number(r.rate.toFixed(3))}%`;
  const offices = [...new Set(rows.map((r) => r.office ?? ''))];
  return {
    kpis: [
      { key: 'tax', label: R('kpi.taxTotal'), value: formatMoney(sum(rows.map((r) => r.tax_minor))) },
      ...(offices.length > 1
        ? offices.map((o) => ({ key: `office-${o}`, label: R('kpi.taxOffice', { office: o || '—' }), value: formatMoney(sum(rows.filter((r) => (r.office ?? '') === o).map((r) => r.tax_minor))) }))
        : []),
    ],
    chart: { title: R('chart.taxByCode'), names: true, money: true, bars: rows.map((r) => ({ label: name(r), value: r.tax_minor })) },
    columns: [
      { label: R('col.office') },
      { label: R('col.tax') },
      { label: R('col.taxable'), numeric: true },
      { label: R('col.taxAmount'), numeric: true },
      { label: R('col.receipts'), numeric: true },
      { label: R('col.creditNotes'), numeric: true },
    ],
    rows: rows.map((r) => ({
      id: `${r.office}-${r.tax_code}-${r.rate}`,
      cells: [r.office ?? '—', name(r), formatMoney(r.taxable_minor), formatMoney(r.tax_minor), String(r.receipts), String(r.credit_notes)],
      csv: [r.office ?? '', r.tax_code, r.rate, csvMoney(r.taxable_minor), csvMoney(r.tax_minor), r.receipts, r.credit_notes],
    })),
    empty: R('empty.taxCodes'),
  };
}

/** Revenue (after refunds and discounts), costs and the result, each against last month. */
function booksKpis(
  revenue: number,
  costs: number,
  prevRevenue: number,
  prevCosts: number,
  R: (key: string, values?: Record<string, unknown>) => string,
  vs: (pct: string) => string,
): ReportKpi[] {
  const result = revenue - costs;
  return [
    { key: 'revenue', label: R('kpi.revenue'), value: formatMoney(revenue), sub: R('kpi.revenueSub'), delta: change(revenue, prevRevenue, true, vs) },
    { key: 'costs', label: R('kpi.costs'), value: formatMoney(costs), delta: change(costs, prevCosts, false, vs) },
    { key: 'result', label: R('kpi.result'), value: formatMoney(result), delta: change(result, prevRevenue - prevCosts, true, vs) },
  ];
}

/** [day, how many] in date order. */
/** Leave (Release 2): days this month and this leave year per person and type, days left, and days of pay lost. */
function leaveReport(rows: LeaveReportRow[], R: (key: string, values?: Record<string, unknown>) => string, t: TFunction): ReportView {
  // Two decimals: a half day at half pay loses a quarter day (2.25, not 2.3).
  const days = (n: number) => String(Math.round(n * 100) / 100);
  // Days, not money: half days are fine here (money's sum takes whole minor units only).
  const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const typeName = (r: LeaveReportRow) => r.name ?? (r.key ? (t(`leave.types.${r.key}`) as string) : '—');
  const byPerson = new Map<string, { name: string; days: number }>();
  for (const r of rows) {
    if (r.month_days <= 0) continue;
    const p = byPerson.get(r.employee_id) ?? { name: r.full_name, days: 0 };
    byPerson.set(r.employee_id, { ...p, days: p.days + r.month_days });
  }
  return {
    kpis: [
      { key: 'leaveDays', label: R('kpi.leaveDays'), value: days(total(rows.map((r) => r.month_days))) },
      { key: 'unpaid', label: R('kpi.unpaidDays'), value: days(total(rows.map((r) => r.unpaid_days))) },
      { key: 'people', label: R('kpi.onLeave'), value: String(byPerson.size) },
    ],
    chart: {
      title: R('chart.leaveByPerson'),
          names: true,
      money: false,
      bars: [...byPerson.values()].sort((a, b) => b.days - a.days).slice(0, 8).map((p) => ({ label: p.name, value: p.days })),
    },
    columns: [
      { label: R('col.person') },
      { label: R('col.leaveType') },
      { label: R('col.thisMonth'), numeric: true },
      { label: R('col.leaveYear'), numeric: true },
      { label: R('col.daysLeft'), numeric: true },
      { label: R('col.unpaidDays'), numeric: true },
    ],
    rows: rows.map((r) => ({
      id: `${r.employee_id}:${r.leave_type_id}`,
      cells: [
        r.full_name,
        typeName(r),
        days(r.month_days),
        days(r.year_days),
        r.remaining === null ? '—' : days(r.remaining),
        r.unpaid_days ? days(r.unpaid_days) : '—',
      ],
      csv: [r.full_name, typeName(r), r.month_days, r.year_days, r.allowance ?? '', r.remaining ?? '', r.unpaid_days],
      ...(r.remaining !== null && r.remaining < 0 ? { tone: 'warning' as const } : {}),
    })),
    empty: R('empty.leave'),
  };
}

function countByDay(days: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d, (counts.get(d) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/**
 * Output VAT (sales less refunds), input VAT (purchases and expenses) and what is due for the month; with a second
 * tax (Canada's PST, paid to the province), how much of the output is that tax.
 */
function vatReport(rows: VatRow[], R: (key: string, values?: Record<string, unknown>) => string, tax2Name?: string | null): ReportView {
  const vatOf = (kinds: VatRow['kind'][]) => sum(rows.filter((r) => kinds.includes(r.kind)).map((r) => r.vat_minor));
  const output = vatOf(['sales', 'refunds']);
  const input = vatOf(['purchases', 'expenses']);
  const due = output - input;
  const tax2 = sum(rows.filter((r) => r.kind === 'sales' || r.kind === 'refunds').map((r) => r.tax2_minor));
  return {
    kpis: [
      { key: 'output', label: R('kpi.vatOutput'), value: formatMoney(output) },
      ...(tax2 ? [{ key: 'tax2', label: R('kpi.tax2Output', { name: tax2Name || R('kpi.tax2Generic') }), value: formatMoney(tax2) }] : []),
      { key: 'input', label: R('kpi.vatInput'), value: formatMoney(input) },
      { key: 'due', label: R(due >= 0 ? 'kpi.vatDue' : 'kpi.vatRefund'), value: formatMoney(Math.abs(due)) },
    ],
    chart: { title: R('chart.vatByKind'), names: true, money: true, bars: rows.map((r) => ({ label: R(`vatKinds.${r.kind}`), value: r.vat_minor })) },
    columns: [{ label: R('col.kind') }, { label: R('col.entries'), numeric: true }, { label: R('col.taxable'), numeric: true }, { label: R('col.vat'), numeric: true }],
    rows: rows.map((r) => ({
      id: r.kind,
      cells: [R(`vatKinds.${r.kind}`), String(r.entries), formatMoney(r.taxable_minor), formatMoney(r.vat_minor)],
      csv: [R(`vatKinds.${r.kind}`), r.entries, csvMoney(r.taxable_minor), csvMoney(r.vat_minor)],
    })),
    empty: R('empty.vat'),
  };
}

/** CSV header row: the CSV sometimes carries more columns than the screen (reasons, both names, kind). */
export function csvHeader(type: ReportData['type'], t: TFunction): string[] {
  const C = (key: string) => t(`reports.col.${key}` as 'reports.title') as string;
  switch (type) {
    case 'monthly':
      return [C('date'), C('sales'), C('tips'), C('services'), C('refunds'), C('expenses'), C('tipsRefunded'), t('notClosed.noBill')];
    case 'staff':
      return [C('person'), C('services'), C('sales'), C('revenue'), C('commission'), C('tipsNet'), C('daysWorked'), C('lateDays')];
    case 'closing':
      return [C('date'), C('status'), C('expected'), C('counted'), C('difference'), C('countedBy'), C('approvedBy'), C('reason')];
    case 'stock':
      return [C('item'), C('kind'), C('unit'), C('start'), C('in'), C('out'), C('end'), C('value')];
    case 'shortages':
      return [C('date'), C('status'), C('difference'), C('reason'), C('countedBy'), C('approvedBy')];
    case 'no_shows':
      return [C('date'), C('customer'), C('person'), C('services'), C('deposit'), C('depositStatus')];
    case 'home_visits':
      return [C('person'), C('homeVisits'), C('travelFees'), C('homeCash'), C('notHandedIn')];
    case 'pets':
      return ['pets.by', 'pets.group', 'pets.visits'].map((k) => t(`reports.${k}` as 'reports.title'));
    case 'leave':
      return [C('person'), C('leaveType'), C('thisMonth'), C('leaveYear'), C('daysPerYear'), C('daysLeft'), C('unpaidDays')];
    case 'customers':
      return [C('customer'), C('phone'), C('visits'), C('lastVisit'), C('spent'), C('visitsThisMonth'), C('thisMonth')];
    case 'vat':
      return [C('kind'), C('entries'), C('taxable'), C('vat')];
    case 'tax_codes':
      return [C('office'), C('tax'), C('rate'), C('taxable'), C('taxAmount'), C('receipts'), C('creditNotes')];
  }
}
