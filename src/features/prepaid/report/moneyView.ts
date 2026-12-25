/** The report's Gift Cards and Points lists. */
import { formatMoney, sum } from '@/lib/money';

import type { PrepaidReportData } from './api';
import { csvMoney, reportWords, type Helpers, type PrepaidView } from './words';

export function giftCardsView(d: PrepaidReportData, helpers: Helpers): PrepaidView {
  const { t, at } = helpers;
  const { W, date, sold, who, person, personHeader, branchCol, books } = reportWords(d, helpers);
  return {
    kpis: [
      { key: 'cards', label: W('kpi.cards'), value: String(d.gift_cards.length) },
      ...(d.owed
        ? [
            {
              key: 'owed',
              label: W('kpi.owedCards'),
              value: formatMoney(d.owed.gift_cards_minor),
            },
          ]
        : []),
    ],
    columns: [
      { label: W('col.boughtBy') },
      { label: W('col.ending') },
      { label: W('col.for') },
      { label: W('col.moneyLeft'), numeric: true },
      { label: W('col.soldFor'), numeric: true },
      { label: W('col.sold') },
      { label: W('col.ends') },
      ...(branchCol ? [{ label: W('col.branch') }] : []),
    ],
    rows: d.gift_cards.map((g) => ({
      id: g.id,
      customerId: g.customer_id,
      tone: g.expired ? 'error' : undefined,
      cells: [
        // A card brought in was not bought here: its customer is who it is for.
        g.imported ? '—' : who(g),
        g.ending,
        g.to ?? (g.imported && g.customer ? who(g) : '—'),
        formatMoney(g.left_minor),
        g.imported ? '—' : formatMoney(g.initial_minor),
        sold(at(g.sold_at), g.imported),
        date(g.expires_on, t('prepaid.common.noExpiry')),
        ...(branchCol ? [g.branch] : []),
      ],
      csv: [
        ...person(g),
        g.ending,
        g.to ?? '',
        csvMoney(g.left_minor),
        g.imported ? '' : csvMoney(g.initial_minor),
        g.imported ? '' : at(g.sold_at),
        g.imported ? at(g.sold_at) : '',
        g.expires_on ?? '',
        g.branch,
      ],
    })),
    empty: W('empty.gift_cards'),
    csvHeader: [
      ...personHeader,
      W('col.ending'),
      W('col.for'),
      W('col.moneyLeft'),
      W('col.soldFor'),
      W('col.sold'),
      t('openingBalance.column'),
      W('col.ends'),
      W('col.branch'),
    ],
    books: d.owed ? books(d.owed.gift_cards_minor, d.owed.books_gift_cards_minor, 2500) : null,
  };
}

export function pointsView(d: PrepaidReportData, helpers: Helpers): PrepaidView {
  const { at } = helpers;
  const { W, date, who, person, personHeader, totals } = reportWords(d, helpers);
  const rows = d.points ?? [];
  const points = d.loyalty?.points_on ?? false;
  const stamps = d.loyalty?.stamps_on ?? false;
  return {
    kpis: [
      { key: 'customers', label: W('kpi.withPoints'), value: String(rows.length) },
      // An estimate: only whole rewards count, and points can still end.
      ...(totals && points
        ? [
            {
              key: 'worth',
              label: W('kpi.pointsWorth'),
              value: formatMoney(sum(rows.map((r) => r.value_minor ?? 0))),
              sub: W('kpi.pointsWorthSub'),
            },
          ]
        : []),
    ],
    columns: [
      { label: W('col.customer') },
      ...(points
        ? [
            { label: W('col.points'), numeric: true },
            { label: W('col.worth'), numeric: true },
          ]
        : []),
      ...(stamps ? [{ label: W('col.stamps'), numeric: true }] : []),
      { label: W('col.lastPurchase') },
    ],
    rows: rows.map((r) => ({
      id: r.customer_id ?? '',
      customerId: r.customer_id,
      cells: [
        who(r),
        ...(points ? [String(r.points ?? 0), formatMoney(r.value_minor ?? 0)] : []),
        ...(stamps ? [`${r.stamps ?? 0} / ${d.loyalty?.stamps_needed ?? 0}`] : []),
        r.last_purchase_at ? date(at(r.last_purchase_at), '') : '—',
      ],
      csv: [
        ...person(r),
        ...(points ? [r.points ?? 0, csvMoney(r.value_minor ?? 0)] : []),
        ...(stamps ? [r.stamps ?? 0] : []),
        r.last_purchase_at ? at(r.last_purchase_at) : '',
      ],
    })),
    empty: W('empty.points'),
    csvHeader: [
      ...personHeader,
      ...(points ? [W('col.points'), W('col.worth')] : []),
      ...(stamps ? [W('col.stamps')] : []),
      W('col.lastPurchase'),
    ],
    books: null,
  };
}
