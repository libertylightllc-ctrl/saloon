/**
 * Console → Salons, owner's brief C1: the order of the list, and the list as a CSV file. "Plan requests first" is the
 * list as the server gives it (requests waiting, then the newest), kept as the first choice so a request is not
 * missed; the brief's four come after it (Name added by the brief of 28 Nov, 2.1). Revenue is what a salon has paid the
 * platform, in the reporting currency.
 */
import type { CsvCell } from '@/lib/csv';
import type { CurrencyCode } from '@/lib/currencies';
import { formatAmount } from '@/lib/money';

import type { AdminSalon } from '@/features/plan/api';

import { totalIn } from './fx';

export const SALON_SORTS = ['requests', 'newest', 'active', 'ending', 'name', 'revenue'] as const;
export type SalonSort = (typeof SALON_SORTS)[number];

/**
 * The day a running period ends: a free period or pilot, or the paid time; a paid salon with later free time runs until
 * the later day, and one whose payment is disputed only until its extra days end. Free for good, ended and closed have none.
 */
export function endsOn(s: Pick<AdminSalon, 'status' | 'free_until' | 'paid_until'> & Partial<Pick<AdminSalon, 'grace_until'>>): string | null {
  if (s.status === 'free' || s.status === 'pilot') return s.free_until;
  if (s.status !== 'paid' || !s.paid_until) return null;
  const paid = s.grace_until && s.grace_until < s.paid_until ? s.grace_until : s.paid_until;
  return s.free_until && s.free_until > paid ? s.free_until : paid;
}

/** What the salon has paid, in one currency; converted amounts make it "≈" (approx). */
export function revenueIn(s: Pick<AdminSalon, 'revenue'>, to: CurrencyCode, rates: Record<string, number>) {
  return totalIn(s.revenue, to, rates);
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : null);

/** "gents, ladies" → "Gents, Ladies" (the export is in English, as the console). */
const typeOf = (mode: string | null) => (mode ?? '').replace(/\b\w/g, (c) => c.toUpperCase());

/** Highest first; the ones without a value last, in the list's own order. */
function byDesc<T>(rows: readonly T[], value: (r: T) => number | null): T[] {
  return rows
    .map((r, i) => ({ r, i, v: value(r) }))
    .sort((a, b) => (a.v === null ? (b.v === null ? a.i - b.i : 1) : b.v === null ? -1 : b.v - a.v || a.i - b.i))
    .map((x) => x.r);
}

export function sortSalons(rows: readonly AdminSalon[], sort: SalonSort, revenue: (s: AdminSalon) => number): AdminSalon[] {
  switch (sort) {
    case 'requests':
      return [...rows];
    case 'newest':
      return byDesc(rows, (s) => time(s.created_at));
    case 'active':
      return byDesc(rows, (s) => time(s.last_active));
    case 'ending':
      // Soonest first: a day as a negative number sorts the earliest highest.
      return byDesc(rows, (s) => {
        const day = endsOn(s);
        return day ? -Date.parse(`${day}T00:00:00Z`) : null;
      });
    case 'name':
      return [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }));
    case 'revenue':
      return byDesc(rows, (s) => revenue(s) || null);
  }
}

/** Header and rows of the exported list: the same salons, in the same order, as the screen shows. */
export function salonCsv(
  rows: readonly AdminSalon[],
  o: {
    status: (s: AdminSalon) => string;
    test: (s: AdminSalon) => boolean;
    country: (code: string) => string;
    day: (iso: string | null) => string;
    revenue: (s: AdminSalon) => number;
    /** The plan's name, empty when it has none. */
    plan: (s: AdminSalon) => string;
    currency: CurrencyCode;
  },
): CsvCell[][] {
  const amount = (minor: number, currency: string) => formatAmount(minor, currency as CurrencyCode, { grouping: false });
  return [
    [
      'Salon', 'Code', 'Status', 'Test', 'Owner', 'Owner email', 'Phone', 'WhatsApp (agreed)', 'Country', 'Type', 'Branches',
      'Logins', 'List price a month', 'Billed in', 'Salon currency', 'Joined', 'Last active', 'Owner last signed in', 'Ends on',
      `Paid to date (${o.currency})`, 'Plan request (months)', 'Request first sent', 'Plan',
    ],
    ...rows.map((s) => [
      s.name,
      s.code,
      o.status(s),
      o.test(s) ? 'yes' : 'no',
      s.owner_name ?? '',
      s.email ?? '',
      s.phone ?? '',
      s.whatsapp ?? '',
      o.country(s.country_code),
      typeOf(s.mode),
      s.branches,
      s.people,
      amount(s.monthly_minor, s.plan_currency),
      s.plan_currency,
      s.local_currency,
      o.day(s.created_at),
      o.day(s.last_active),
      o.day(s.owner_last_sign_in_at),
      endsOn(s) ?? '',
      amount(o.revenue(s), o.currency),
      s.requested_at ? (s.requested_months ?? 1) : '',
      o.day(s.request_first_at),
      o.plan(s),
    ]),
  ];
}
