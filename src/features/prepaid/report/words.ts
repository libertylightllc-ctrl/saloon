/** What every list of the Prepaid & Loyalty report shares: its shape, its words, the customer's cells. */
import type { TFunction } from 'i18next';

import { customerNo } from '@/features/customers/number';
import type { ReportColumn, ReportKpi, ReportRow } from '@/features/reports/definitions';
import type { BusinessDate } from '@/lib/dates';
import type { CsvCell } from '@/lib/exportFile';
import { formatAmount, formatMoney, type Minor } from '@/lib/money';

import type { PrepaidReportData } from './api';

export interface PrepaidView {
  kpis: ReportKpi[];
  columns: ReportColumn[];
  rows: ReportRow[];
  empty: string;
  csvHeader: string[];
  /** Whether what is owed is what the books hold. Null: this login does not see totals, or the list has none. */
  books: { same: boolean; text: string } | null;
}

export interface Helpers {
  t: TFunction;
  day: (date: string, pattern: string) => string;
  /** A moment as the salon's date. */
  at: (iso: string) => BusinessDate;
  /** Phone numbers in the CSV: the owner's only. */
  phones: boolean;
}

export const csvMoney = (minor: Minor | null) =>
  minor === null ? '' : formatAmount(minor, undefined, { grouping: false });

export function reportWords(d: PrepaidReportData, { t, day, phones }: Helpers) {
  const W = (key: string, values?: Record<string, unknown>) =>
    t(`prepaid.report.${key}` as 'prepaid.report.title', values ?? {}) as string;
  const date = (v: BusinessDate | null, none: string) => (v ? day(v, 'd MMM yyyy') : none);
  /** The Sold cell: the day, or "Brought In" and the day for a balance from another app. */
  const sold = (v: BusinessDate, imported?: boolean) =>
    imported ? t('openingBalance.broughtIn', { date: date(v, '') }) : date(v, '');
  const who = (h: { customer: string | null; number: number | null }) =>
    h.customer
      ? h.number
        ? `${h.customer} · ${customerNo(h.number)}`
        : h.customer
      : t('giftCards.noCustomer');
  /** The customer's cells in the CSV: name, number and, for the owner, phone. */
  const person = (h: {
    customer: string | null;
    number: number | null;
    phone: string | null;
  }): CsvCell[] => [
    h.customer ?? '',
    h.number ? customerNo(h.number) : '',
    ...(phones ? [h.phone ?? ''] : []),
  ];
  const personHeader = [
    W('col.customer'),
    W('col.number'),
    ...(phones ? [t('reports.col.phone')] : []),
  ];
  const branches = new Set(
    [...d.packages, ...d.memberships, ...d.gift_cards].map((x) => x.branch),
  );
  const branchCol = branches.size > 1;
  const totals = d.owed !== null;
  const books = (owed: Minor, inBooks: Minor, account: number) =>
    owed === inBooks
      ? { same: true, text: W('booksSame', { account }) }
      : {
          same: false,
          text: W('booksDiffer', {
            account,
            books: formatMoney(inBooks),
            difference: formatMoney(Math.abs(owed - inBooks)),
          }),
        };
  return { W, date, sold, who, person, personHeader, branchCol, totals, books };
}
