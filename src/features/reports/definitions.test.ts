import type { TFunction } from 'i18next';

import { formatMoney, setActiveCurrency } from '@/lib/money';

import { buildReport, csvHeader } from './definitions';

// A salon in the UAE: its reports show AED (the app's default before a salon is known is USD).
beforeAll(() => setActiveCurrency('AED'));
afterAll(() => setActiveCurrency(null));

const t = ((key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key)) as unknown as TFunction;
const day = (date: string) => date;

describe('buildReport', () => {
  it('home visits: by person, travel fees after refunds, cash not handed in yet', () => {
    const staff = [
      { employee_id: 'e1', full_name: 'Aisha', visits: 3, travel_fees_minor: 5_400, cash_minor: 12_390, not_handed_in_minor: 12_390 },
      { employee_id: null, full_name: null, visits: 1, travel_fees_minor: 0, cash_minor: 0, not_handed_in_minor: 0 },
    ];
    const view = buildReport({ type: 'home_visits', data: { staff, charged_minor: 5_400, refunded_minor: 400 } }, { t, day });
    expect(view.kpis.map((k) => k.value)).toEqual(['4', formatMoney(5_000), formatMoney(12_390), formatMoney(12_390)]);
    expect(view.rows[0]).toMatchObject({ cells: ['Aisha', '3', formatMoney(5_400), formatMoney(12_390), formatMoney(12_390)], tone: 'warning' });
    expect(view.rows[1]!.cells[0]).toBe('—');
    expect(csvHeader('home_visits', t)).toHaveLength(view.columns.length);
    // A stylist gets their own line without the totals of the books.
    expect(buildReport({ type: 'home_visits', data: { staff: staff.slice(0, 1) } }, { t, day }).kpis[1]!.value).toBe(formatMoney(5_400));
  });

  it('pets: visits by kind, then by size, one without a size too (Release 6B)', () => {
    const data = {
      visits: 5, pets: 4, came_back: 2, after_reminder: 1, vaccinations_ending: 3, pets_due: 6,
      by_kind: [{ kind: 'dog', visits: 4 }, { kind: 'cat', visits: 1 }],
      by_size: [{ size: 'small', visits: 4 }, { size: null, visits: 1 }],
    };
    const view = buildReport({ type: 'pets', data }, { t, day });
    expect(view.kpis.map((k) => k.value)).toEqual(['5', '4', '2', '1', '3', '6']);
    expect(view.rows.map((r) => r.cells[1])).toEqual(['pets.kind.dog', 'pets.kind.cat', 'pets.size.small', expect.stringContaining('noSize')]);
    expect(csvHeader('pets', t)).toHaveLength(view.columns.length);
  });

  it('monthly: totals the days, compares with last month, lists only active days', () => {
    const view = buildReport(
      {
        type: 'monthly',
        data: {
          month: '2026-09',
          days: [
            { date: '2026-09-01', sales_minor: 10_500, sales: 1, services: 1, refunds_minor: 0, expenses_minor: 1_500 },
            { date: '2026-09-02', sales_minor: 0, sales: 0, services: 0, refunds_minor: 0, expenses_minor: 0 },
            { date: '2026-09-03', sales_minor: 5_250, tips_minor: 1_000, sales: 1, services: 2, refunds_minor: 2_100, expenses_minor: 0 },
          ],
          revenue_minor: 13_000,
          costs_minor: 1_500,
          prev_revenue_minor: 10_000,
          prev_costs_minor: 2_000,
        },
      },
      { t, day },
    );
    expect(view.kpis.map((k) => [k.key, k.value])).toEqual([
      ['sales', 'AED\u00a0157.50'],
      ['tips', 'AED\u00a010.00'],
      ['revenue', 'AED\u00a0130.00'],
      ['costs', 'AED\u00a015.00'],
      ['result', 'AED\u00a0115.00'],
    ]);
    expect(view.kpis[2]!.delta).toEqual({ label: 'reports.vsMonth:{"pct":"30%","month":"2026-08-01"}', trend: 'up', good: true });
    expect(view.kpis[2]!.sub).toBe('reports.kpi.revenueSub:{}');
    // Lower costs are good news.
    expect(view.kpis[3]!.delta).toMatchObject({ label: 'reports.vsMonth:{"pct":"25%","month":"2026-08-01"}', trend: 'down', good: true });
    expect(view.rows.map((r) => r.id)).toEqual(['2026-09-01', '2026-09-03']);
    expect(view.rows[1]!.csv).toEqual(['2026-09-03', '52.50', '10.00', '2', '21.00', '0.00', '0.00', 0]);
    expect(view.chart.bars).toHaveLength(3);
  });

  it('monthly: no percent when either month is zero or a loss turned into a profit (owner’s app check A8)', () => {
    const month = (revenue: number, costs: number, prevRevenue: number, prevCosts: number) =>
      buildReport(
        {
          type: 'monthly',
          data: { month: '2026-11', days: [], revenue_minor: revenue, costs_minor: costs, prev_revenue_minor: prevRevenue, prev_costs_minor: prevCosts },
        },
        { t, day },
      ).kpis;
    // A new month with nothing in it yet: no "▼ 100%".
    expect(month(0, 0, 50_000, 20_000).map((k) => k.delta)).toEqual([undefined, undefined, undefined, undefined, undefined]);
    // Last month a loss (-5,000), this month a profit (+3,000): no percent for the result.
    const flipped = month(13_000, 10_000, 10_000, 15_000);
    expect(flipped[4]!.delta).toBeUndefined();
    expect(flipped[2]!.delta).toMatchObject({ trend: 'up', good: true });
    // Costs went down: good news.
    expect(flipped[3]!.delta).toMatchObject({ trend: 'down', good: true, label: 'reports.vsMonth:{"pct":"33.33%","month":"2026-10-01"}' });
  });

  it('closing: newest day first; a short day is marked as an error', () => {
    const view = buildReport(
      {
        type: 'closing',
        data: [
          { business_date: '2026-09-01', status: 'approved', expected_minor: 25_000, counted_minor: 24_500, variance_minor: -500, taken_out_minor: 0, reason: 'Coins', counted_by: 'Noor', approved_by: 'Owner' },
          { business_date: '2026-09-02', status: 'open', expected_minor: 20_000, counted_minor: null, variance_minor: null, taken_out_minor: 0, reason: null, counted_by: null, approved_by: null },
        ],
      },
      { t, day },
    );
    expect(view.rows.map((r) => r.id)).toEqual(['2026-09-02', '2026-09-01']);
    expect(view.rows[1]!.tone).toBe('error');
    expect(view.rows[1]!.cells[5]).toBe('Noor → Owner');
    expect(view.kpis[0]!.value).toBe('1 / 2');
    expect(view.rows[0]!.csv.length).toBe(csvHeader('closing', t).length);
  });

  it('closing: a day without cash, a day counted later and an empty day need no close; today still does', () => {
    const row = (business_date: string, over = {}) => ({
      business_date, status: 'open', expected_minor: 0, counted_minor: null, variance_minor: null, taken_out_minor: 0, reason: null, counted_by: null, approved_by: null,
      day_state: null, counted_with: null, ...over,
    });
    const view = buildReport(
      {
        type: 'closing',
        data: [
          row('2026-12-11', { day_state: 'counted_with', counted_with: '2026-12-14' }), row('2026-12-12'), row('2026-12-14', { status: 'approved', day_state: 'sent' }),
          row('2026-12-15', { day_state: 'open' }), row('2026-12-22', { day_state: 'no_cash' }), row('2026-12-25'),
        ],
      },
      { t, day, today: '2026-12-25' },
    );
    const status = Object.fromEntries(view.rows.map((r) => [r.id.slice(8), [r.cells[1], r.csv[1]]]));
    expect(status['11']![1]).toBe('counted_with 2026-12-14');
    expect(status['11']![0]).toContain('closing.day.counted_with');
    expect(status['12']).toEqual([expect.stringContaining('closing.day.no_cash'), 'no_cash']);
    expect(status['15']).toEqual(['reports.status.open', 'open']);
    expect(status['22']![1]).toBe('no_cash');
    expect(status['25']).toEqual(['reports.status.open', 'open']);
    // Closed out of the days that had something to count: the 14th of the 14th, 15th and today.
    expect(view.kpis[0]!.value).toBe('1 / 3');
  });

  it('monthly: tips collected, and what was given back of them in its own column', () => {
    const days = [{ date: '2026-12-02', sales_minor: 8_000, tips_minor: 5_500, tips_refunded_minor: 500, sales: 2, services: 2, refunds_minor: 500, expenses_minor: 0 }];
    const month = { month: '2026-12', revenue_minor: null, costs_minor: null, prev_revenue_minor: null, prev_costs_minor: null };
    const view = buildReport({ type: 'monthly', data: { ...month, days } }, { t, day });
    expect(view.kpis[1]).toMatchObject({ key: 'tips', value: formatMoney(5_500), sub: expect.stringMatching(/^common\.thisBranch.*\n.*kpi\.tipsRefunded/) });
    expect(view.columns).toHaveLength(7);
    expect(view.rows[0]!.cells).toHaveLength(7);
    expect(view.rows[0]!.csv.length).toBe(csvHeader('monthly', t).length);
    const none = buildReport({ type: 'monthly', data: { ...month, days: [{ ...days[0]!, tips_refunded_minor: 0 }] } }, { t, day });
    expect(none.columns).toHaveLength(6);
    // Accounting counts every branch; Reports say it is this one (owner, 26 Dec 2026).
    expect(none.kpis[1]!.sub).toMatch(/^common\.thisBranch[^\n]*$/);
    expect(none.rows[0]!.csv.length).toBe(csvHeader('monthly', t).length);
  });

  it('every CSV row has as many cells as its header', () => {
    const staff = buildReport(
      { type: 'staff', data: [{ employee_id: 'e1', full_name: 'Rafiq', services: 3, sales_minor: 15_750, revenue_minor: 15_000, commission_minor: 1_300, tips_minor: 1_000, days_worked: 20, late_days: 2 }] },
      { t, day },
    );
    expect(staff.rows[0]!.csv.length).toBe(csvHeader('staff', t).length);
    expect(staff.kpis.at(-1)).toMatchObject({ key: 'tips', sub: expect.stringMatching(/^common\.thisBranch/) });
    const customers = buildReport(
      { type: 'customers', data: [{ customer_id: 'c1', name: 'Omar', phone: null, visits: 3, last_visit_at: null, spent_minor: 8_400, month_visits: 1, month_spent_minor: 8_400 }] },
      { t, day },
    );
    expect(customers.rows[0]!.csv.length).toBe(csvHeader('customers', t).length);
  });

  it('leave (Release 2): days this month and this leave year, days left, and the days of pay lost', () => {
    const row = (over: object) => ({
      employee_id: 'e1',
      full_name: 'Rami',
      leave_type_id: 't1',
      key: 'annual' as const,
      name: null,
      month_days: 0,
      year_days: 0,
      allowance: null,
      remaining: null,
      unpaid_days: 0,
      ...over,
    });
    const view = buildReport(
      {
        type: 'leave',
        data: [
          row({ month_days: 3, year_days: 5, allowance: 30, remaining: 25 }),
          row({ leave_type_id: 't3', key: 'unpaid', month_days: 2.5, year_days: 2.5, unpaid_days: 2.5 }),
          row({ leave_type_id: 't9', key: null, name: 'Hajj', year_days: 4, allowance: 3, remaining: -1 }),
          row({ employee_id: 'e2', full_name: 'Karim Saleh', leave_type_id: 't2', key: 'sick', month_days: 0.5, year_days: 0.5, unpaid_days: 0.25 }),
        ],
      },
      { t, day },
    );
    expect(view.kpis.map((k) => [k.key, k.value])).toEqual([
      ['leaveDays', '6'],
      ['unpaid', '2.75'],
      ['people', '2'],
    ]);
    expect(view.chart.bars).toEqual([
      { label: 'Rami', value: 5.5 },
      // Whole names: each has a line of its own over its bar.
      { label: 'Karim Saleh', value: 0.5 },
    ]);
    expect(view.rows.map((r) => r.cells)).toEqual([
      ['Rami', 'leave.types.annual', '3', '5', '25', '—'],
      ['Rami', 'leave.types.unpaid', '2.5', '2.5', '—', '2.5'],
      // A type the owner named keeps its name; more days taken than allowed is marked.
      ['Rami', 'Hajj', '0', '4', '-1', '—'],
      // A morning off at half pay loses a quarter day.
      ['Karim Saleh', 'leave.types.sick', '0.5', '0.5', '—', '0.25'],
    ]);
    expect(view.rows[2]!.tone).toBe('warning');
    expect(view.rows[0]!.csv.length).toBe(csvHeader('leave', t).length);
  });

  it('vat: output less input is what is due; more input than output is money back', () => {
    const view = buildReport(
      {
        type: 'vat',
        data: [
          { kind: 'sales', entries: 3, taxable_minor: 60_000, vat_minor: 3_000, tax2_minor: 0 },
          { kind: 'refunds', entries: 1, taxable_minor: -2_000, vat_minor: -100, tax2_minor: 0 },
          { kind: 'purchases', entries: 1, taxable_minor: 4_500, vat_minor: 225, tax2_minor: 0 },
          { kind: 'expenses', entries: 1, taxable_minor: 10_000, vat_minor: 500, tax2_minor: 0 },
        ],
      },
      { t, day },
    );
    expect(view.kpis.map((k) => [k.key, k.label.split(':')[0], k.value])).toEqual([
      ['output', 'reports.kpi.vatOutput', 'AED\u00a029.00'],
      ['input', 'reports.kpi.vatInput', 'AED\u00a07.25'],
      ['due', 'reports.kpi.vatDue', 'AED\u00a021.75'],
    ]);
    expect(view.rows[1]!.csv).toEqual(['reports.vatKinds.refunds:{}', 1, '-20.00', '-1.00']);
    expect(view.rows[0]!.csv.length).toBe(csvHeader('vat', t).length);

    const refund = buildReport({ type: 'vat', data: [{ kind: 'purchases', entries: 1, taxable_minor: 4_500, vat_minor: 225, tax2_minor: 0 }] }, { t, day });
    expect(refund.kpis[2]).toMatchObject({ label: 'reports.kpi.vatRefund:{}', value: 'AED\u00a02.25' });
  });

  it('monthly: visits completed without a bill have their own number, also at 0, and their day in the list', () => {
    const base = { date: '2026-12-02', sales_minor: 0, tips_minor: 0, sales: 0, services: 1, refunds_minor: 0, expenses_minor: 0 };
    const month = { month: '2026-12', revenue_minor: null, costs_minor: null, prev_revenue_minor: null, prev_costs_minor: null };
    const of = (no_bill?: number) => buildReport({ type: 'monthly', data: { ...month, days: [{ ...base, no_bill }] } }, { t, day });
    expect(of(2).kpis.find((k) => k.key === 'noBill')).toMatchObject({ value: '2' });
    expect(of(2).rows).toHaveLength(1);
    expect(of(2).rows[0]!.cells.at(-1)).toBe('2');
    expect(of(2).columns).toHaveLength(of(2).rows[0]!.cells.length);
    expect(of(2).rows[0]!.csv.length).toBe(csvHeader('monthly', t).length);
    expect(of(0).kpis.find((k) => k.key === 'noBill')).toMatchObject({ value: '0' });
    expect(of(0).rows).toHaveLength(0);
    // A server before migration 242 does not send it.
    expect(of().kpis.some((k) => k.key === 'noBill')).toBe(false);
  });

  it('monthly for a manager: sales and tips, no revenue, costs or result (the server leaves them out)', () => {
    const view = buildReport(
      {
        type: 'monthly',
        data: {
          month: '2026-11',
          days: [{ date: '2026-11-02', sales_minor: 8_000, tips_minor: 500, sales: 2, services: 2, refunds_minor: 0, expenses_minor: 0 }],
          revenue_minor: null,
          costs_minor: null,
          prev_revenue_minor: null,
          prev_costs_minor: null,
        },
      },
      { t, day },
    );
    expect(view.kpis.map((k) => k.key)).toEqual(['sales', 'tips']);
    expect(view.rows).toHaveLength(1);
  });

  it('no-shows: counts them, totals the deposits kept, lists each with its deposit', () => {
    const row = (id: string, date: string, deposit: number, status: 'none' | 'forfeited' | 'refunded') => ({
      appointment_id: id,
      business_date: date,
      scheduled_at: `${date}T10:00:00Z`,
      customer_name: 'Walk-in',
      staff_name: 'Sami',
      services: 'Haircut',
      deposit_minor: deposit,
      deposit_status: status,
    });
    const view = buildReport(
      { type: 'no_shows', data: [row('a', '2026-11-02', 0, 'none'), row('b', '2026-11-02', 2_000, 'forfeited'), row('c', '2026-11-05', 1_000, 'refunded')] },
      { t, day },
    );
    expect(view.kpis.map((k) => [k.key, k.value])).toEqual([
      ['count', '3'],
      ['kept', 'AED\u00a020.00'],
    ]);
    expect(view.chart.bars.map((b) => b.value)).toEqual([2, 1]);
    expect(view.rows[0]!.cells[4]).toBe('—');
    expect(view.rows[1]!.cells[4]).toBe('AED\u00a020.00 · reports.depositStatus.forfeited:{}');
    expect(view.rows[2]!.csv).toEqual(['2026-11-05', 'Walk-in', 'Sami', 'Haircut', '10.00', 'refunded']);
    expect(csvHeader('no_shows', t)).toHaveLength(6);
  });

  it('vat with a second tax (British Columbia: GST + PST): how much of the output is the PST', () => {
    const view = buildReport(
      {
        type: 'vat',
        data: [
          { kind: 'sales', entries: 2, taxable_minor: 20_000, vat_minor: 2_400, tax2_minor: 1_400 },
          { kind: 'refunds', entries: 1, taxable_minor: -10_000, vat_minor: -1_200, tax2_minor: -700 },
        ],
      },
      { t, day, tax2Name: 'PST' },
    );
    expect(view.kpis.map((k) => [k.key, k.value])).toEqual([
      ['output', 'AED\u00a012.00'],
      ['tax2', 'AED\u00a07.00'],
      ['input', 'AED\u00a00.00'],
      ['due', 'AED\u00a012.00'],
    ]);
    expect(view.kpis[1]!.label).toBe('reports.kpi.tax2Output:{"name":"PST"}');
  });
});
