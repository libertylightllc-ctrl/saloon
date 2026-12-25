/** The report's Packages and Memberships lists. */
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';

import type { MembershipHolder, PrepaidReportData } from './api';
import { csvMoney, reportWords, type Helpers, type PrepaidView } from './words';

/** Packages that end within this many days come first and are counted. */
export const ENDING_DAYS = 30;
const DUE_DAYS = 7;

export const membershipOverdue = (m: Pick<MembershipHolder, 'state'>) =>
  m.state === 'grace' || m.state === 'paused';
export const membershipDueSoon = (
  m: Pick<MembershipHolder, 'state' | 'due_on'>,
  today: BusinessDate,
) => !membershipOverdue(m) && m.due_on <= shiftBusinessDate(today, DUE_DAYS);

/** Memberships that are late, then those due this week, then the rest; each by its date (the order they come in). */
const lateFirst = (rows: MembershipHolder[], today: BusinessDate) => {
  const rank = (m: MembershipHolder) =>
    membershipOverdue(m) ? 0 : membershipDueSoon(m, today) ? 1 : 2;
  return [...rows].sort((a, b) => rank(a) - rank(b));
};

export function packagesView(d: PrepaidReportData, helpers: Helpers): PrepaidView {
  const { t } = helpers;
  const { W, date, sold, who, person, personHeader, branchCol, totals, books } = reportWords(d, helpers);
  const last = shiftBusinessDate(d.today, ENDING_DAYS);
  const ending = d.packages.filter((k) => k.valid_until && k.valid_until <= last);
  return {
    kpis: [
      { key: 'running', label: W('kpi.packages'), value: String(d.packages.length) },
      { key: 'ending', label: W('kpi.ending'), value: String(ending.length) },
      {
        key: 'sessions',
        label: t('prepaid.common.sessionsLeft'),
        value: String(sum(d.packages.map((k) => k.left))),
      },
      ...(d.owed
        ? [
            {
              key: 'owed',
              label: W('kpi.owedPackages'),
              value: formatMoney(d.owed.packages_minor),
              sub: W('kpi.owedPackagesSub'),
            },
          ]
        : []),
    ],
    columns: [
      { label: W('col.customer') },
      { label: W('col.package') },
      { label: W('col.left'), numeric: true },
      { label: W('col.ends') },
      { label: W('col.sold') },
      ...(branchCol ? [{ label: W('col.branch') }] : []),
      ...(totals ? [{ label: W('col.value'), numeric: true }] : []),
    ],
    rows: d.packages.map((k) => ({
      id: k.id,
      customerId: k.customer_id,
      tone: k.valid_until && k.valid_until <= last ? 'warning' : undefined,
      cells: [
        who(k),
        k.name,
        String(k.left),
        date(k.valid_until, t('prepaid.common.noExpiry')),
        sold(k.sold_on, k.imported),
        ...(branchCol ? [k.branch] : []),
        ...(totals ? [formatMoney(k.owed_minor ?? 0)] : []),
      ],
      csv: [
        ...person(k),
        k.name,
        k.left,
        k.items.map((i) => `${i.name} ${i.left}/${i.sessions}`).join('; '),
        k.valid_until ?? '',
        k.imported ? '' : k.sold_on,
        k.imported ? k.sold_on : '',
        k.branch,
        ...(totals ? [csvMoney(k.owed_minor)] : []),
      ],
    })),
    empty: W('empty.packages'),
    csvHeader: [
      ...personHeader,
      W('col.package'),
      W('col.left'),
      W('col.services'),
      W('col.ends'),
      W('col.sold'),
      t('openingBalance.column'),
      W('col.branch'),
      ...(totals ? [W('col.value')] : []),
    ],
    books: d.owed ? books(d.owed.packages_minor, d.owed.books_packages_minor, 2510) : null,
  };
}

export function membershipsView(d: PrepaidReportData, helpers: Helpers): PrepaidView {
  const { t } = helpers;
  const { W, date, who, person, personHeader, branchCol } = reportWords(d, helpers);
  const late = d.memberships.filter(membershipOverdue);
  const soon = d.memberships.filter((m) => membershipDueSoon(m, d.today));
  const status = (m: MembershipHolder) =>
    m.state === 'grace'
      ? t('prepaid.common.gracePeriod')
      : m.state === 'paused' || m.state === 'held'
        ? t('prepaid.common.paused')
        : membershipDueSoon(m, d.today)
          ? t('status.due_soon')
          : t('prepaid.common.statusActive');
  const visits = (m: MembershipHolder) =>
    m.visits_left === null ? '' : `${m.visits_left} / ${m.visits_per_month ?? m.visits_left}`;
  return {
    kpis: [
      { key: 'memberships', label: W('kpi.memberships'), value: String(d.memberships.length) },
      { key: 'due', label: W('kpi.dueWeek'), value: String(soon.length) },
      { key: 'late', label: W('kpi.overdue'), value: String(late.length) },
    ],
    columns: [
      { label: W('col.customer') },
      { label: W('col.membership') },
      { label: t('prepaid.common.nextPayment') },
      { label: W('col.amount'), numeric: true },
      { label: W('col.status') },
      { label: t('prepaid.common.visitsLeft'), numeric: true },
      ...(branchCol ? [{ label: W('col.branch') }] : []),
    ],
    rows: lateFirst(d.memberships, d.today).map((m) => ({
      id: m.id,
      customerId: m.customer_id,
      tone: membershipOverdue(m)
        ? 'error'
        : membershipDueSoon(m, d.today)
          ? 'warning'
          : undefined,
      cells: [
        who(m),
        m.name,
        date(m.due_on, ''),
        formatMoney(m.price_minor),
        status(m),
        visits(m) || '—',
        ...(branchCol ? [m.branch] : []),
      ],
      csv: [
        ...person(m),
        m.name,
        m.due_on,
        csvMoney(m.price_minor),
        status(m),
        m.visits_left ?? '',
        m.starts_on,
        m.branch,
      ],
    })),
    empty: W('empty.memberships'),
    csvHeader: [
      ...personHeader,
      W('col.membership'),
      t('prepaid.common.nextPayment'),
      W('col.amount'),
      W('col.status'),
      t('prepaid.common.visitsLeft'),
      W('col.started'),
      W('col.branch'),
    ],
    books: null,
  };
}
