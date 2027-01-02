/**
 * The Overview's salon card (owner, 2026-11-08): its groups — paid, free, pilot, free for good and ended — add up to
 * the salon total, and closed salons are named apart. A salon whose period is over says "Ended on <date>" in the lists.
 */
import { fireEvent, screen } from '@testing-library/react-native';

import type { AdminSalon } from '@/features/plan/api';
import { i18n } from '@/lib/i18n';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { accessLabel, isDisputed } from './AccessForm';
import type { Overview } from './api';
import { HealthCard, healthPill } from './HealthCard';
import { OverviewTab } from './OverviewTab';
import type { Health } from './overviewApi';
import { endsOn } from './salonSort';

// Its own list and its own test (OwnerEmails.test.tsx).
jest.mock('./OwnerEmails', () => ({ OwnerEmails: () => null }));
jest.mock('./NightCopy', () => ({ NightCopy: () => null }));

// The live numbers on 8 Nov 2026: 8 open salons, 3 of them ended, and 2 closed.
const mockOverview: Overview = {
  salons: 8,
  salons_closed: 2,
  salons_plan_active: 0,
  salons_trial: 4,
  salons_pilot: 1,
  salons_comp: 0,
  salons_ended: 3,
  salons_test: 4,
  billing_enabled: false,
  pilot_places_left: 14,
  pilot_applications_new: 0,
  plan_requests_open: 2,
  branches: 10,
  accounts: 20,
  accounts_active: 16,
  accounts_off: 2,
  accounts_deleted: 2,
  accounts_test: 11,
  owners: 10,
  staff_logins: 5,
  no_salon: 2,
  new_salons_7d: 0,
  new_salons_30d: 3,
  salons_signed_in_7d: 2,
  signed_in_7d: 4,
  countries: [{ code: 'AE', salons: 10 }],
  sales_month: [],
  plan_income: [{ currency: 'AED', total_minor: 9900 }, { currency: 'USD', total_minor: 4299 }],
  plan_income_month: [],
};
jest.mock('./api', () => ({
  useOverview: () => ({ data: mockOverview, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  usePayments: () => ({ data: [], isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useMarkPayment: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
  useRecordRefund: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
}));
// Part B's business numbers: two currencies converted to USD, one salon that stopped paying.
const mockFx = {
  reporting_currency: 'USD',
  day: '2026-11-25',
  fixed: ['AED', 'BHD', 'JOD', 'OMR', 'QAR', 'SAR', 'USD'],
  rates: { USD: 1, AED: 3.6725, QAR: 3.64 },
};
const mockRevenue = {
  month: '2026-11-01',
  paying: 3,
  paying_unpriced: 1,
  mrr: [
    { currency: 'AED', minor: 82_500 },
    { currency: 'USD', minor: 1_699 },
  ],
  paying_prev: 1,
  mrr_prev: [{ currency: 'AED', minor: 36_725 }],
  conversion: { ended: 4, paid: 1 },
  churn: [{ business_id: 'b-9', name: 'Palm Salon', code: 'palm22', stopped_on: '2026-11-12', status: 'ended', currency: 'QAR', minor: 4_900 }],
};
const quiet = { last_ok_at: null, last_fail_at: null, last_fail: null, ok_24h: 0, fails_24h: 0 };
const mockHealth = {
  email: { last_ok_at: '2026-11-24T08:00:00Z', last_fail_at: '2026-11-25T07:00:00Z', last_fail: 'Plan request: email service answered 500', ok_24h: 3, fails_24h: 1 },
  card_webhook: { ...quiet, last_ok_at: '2026-11-25T05:00:00Z', ok_24h: 2 },
  rates: quiet,
  card_payments: 'test',
  rates_day: '2026-11-25',
  app_errors_24h: 1,
  app_errors: [{ at: '2026-11-25T09:00:00Z', detail: 'Cannot read properties of undefined', screen: '/sale', salon: 'Palm Salon', code: 'palm22' }],
};
const ok = (data: unknown) => ({ data, isPending: false, isError: false, error: null, refetch: jest.fn() });
const mockActivity = {
  open: 8,
  active_7d: 2,
  active_30d: 5,
  at_risk_count: 3,
  at_risk: [
    { business_id: 'b-1', name: 'Cedar Cuts', code: 'cedarcuts', status: 'free', country_code: 'AE', timezone: 'Asia/Dubai', last_active: null },
    { business_id: 'b-2', name: 'Blue Comb', code: 'bluecomb', status: 'paid', country_code: 'QA', timezone: 'Asia/Qatar', last_active: '2026-10-28T21:30:00Z' },
  ],
};
// The company licence card (still-open brief of 29 Nov 2026, Part 1.3) has its own test; no date here.
jest.mock('@/features/company/api', () => ({ useAdminCompany: () => ({ data: undefined }) }));
jest.mock('./overviewApi', () => ({
  useFxRates: () => ok(mockFx),
  useRevenue: () => ok(mockRevenue),
  useSalonActivity: () => ok(mockActivity),
  useComingUp: () => ok({ ending: [], requests: [] }),
  useSupportStats: () =>
    ok({
      open: 12,
      waiting: 2,
      oldest_waiting_at: '2026-11-25T06:00:00Z',
      oldest_waiting_minutes: 135,
      replied_30d: 9,
      first_reply_seconds: 1_500,
      rated: 8,
      happy: 6,
    }),
  useHealth: () => ok(mockHealth),
  useSignups: () =>
    ok({
      weeks: ['2026-11-09', '2026-11-16', '2026-11-23'],
      counts: [
        { week: '2026-11-16', country_code: 'AE', salons: 4 },
        { week: '2026-11-23', country_code: 'AE', salons: 2 },
        { week: '2026-11-23', country_code: 'QA', salons: 1 },
      ],
    }),
  useLogContact: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
}));
// The bottom sheet's animation library does not load in tests; none is opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('the salon groups add up to the total, with "ended" among them and closed salons named apart', async () => {
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  expect(screen.getByTestId('console-salons-value')).toHaveTextContent('8');
  expect(screen.getByTestId('console-salons-sub')).toHaveTextContent(
    '0 paid · 4 free · 1 pilot · 0 free for good · 3 ended. Not counted: 2 closed',
  );
  const o = mockOverview;
  expect(o.salons_plan_active + o.salons_trial + o.salons_pilot + o.salons_comp + o.salons_ended).toBe(o.salons);
});

it('a salon whose period is over says "Ended on <date>" in place of "Free until" or "Paid until"', async () => {
  await renderInApp(<></>);
  const t = i18n.getFixedT('en');
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const salon = (s: Partial<AdminSalon>) =>
    ({ access_type: 'paid', free_until: null, paid_until: null, status: 'paid', ended_on: null, ...s }) as AdminSalon;
  expect(accessLabel(salon({ paid_until: '2026-11-05', status: 'ended', ended_on: '2026-11-05' }), t, day)).toBe('Ended On 5 Nov 2026');
  expect(accessLabel(salon({ access_type: 'trial', free_until: '2026-11-05', status: 'ended', ended_on: '2026-11-05' }), t, day)).toBe(
    'Ended On 5 Nov 2026',
  );
  expect(accessLabel(salon({ paid_until: '2026-12-05' }), t, day)).toBe('Paid Until 5 Dec 2026');
  expect(accessLabel(salon({ access_type: 'trial', free_until: '2026-11-18', status: 'free' }), t, day)).toBe('Free Until 18 Nov 2026');
  // What it has today decides (owner's Console check, 26 Dec 2026): free now after a paid time, and both when paid now.
  expect(accessLabel(salon({ access_type: 'paid', paid_until: '2026-11-05', free_until: '2026-12-15', status: 'free' }), t, day)).toBe('Free Until 15 Dec 2026');
  expect(accessLabel(salon({ access_type: 'pilot', free_until: '2026-12-15', status: 'pilot' }), t, day)).toBe('Pilot · Until 15 Dec 2026');
  expect(accessLabel(salon({ access_type: 'paid', paid_until: '2026-12-05', free_until: '2026-12-15' }), t, day)).toBe('Paid Until 5 Dec 2026 · Free Until 15 Dec 2026');
  expect(accessLabel(salon({ access_type: 'paid', paid_until: '2026-12-05', free_until: '2026-11-15' }), t, day)).toBe('Paid Until 5 Dec 2026');
  expect(accessLabel(salon({ access_type: 'comp', status: 'comp', free_until: '2026-11-15' }), t, day)).toBe('Free For Good');
  // A disputed card payment: until its extra days end, in the words the owner reads in the app.
  expect(accessLabel(salon({ access_type: 'paid', paid_until: '2027-03-01', grace_until: '2026-12-05' }), t, day)).toBe('Payment Failed · Access Until 5 Dec 2026');
  expect(endsOn(salon({ access_type: 'paid', paid_until: '2027-03-01', grace_until: '2026-12-05' }))).toBe('2026-12-05');
  expect(isDisputed(salon({ access_type: 'paid', paid_until: '2027-03-01', grace_until: '2026-12-05' }))).toBe(true);
  expect(isDisputed(salon({ access_type: 'paid', paid_until: '2027-03-01', grace_until: null }))).toBe(false);
  expect(endsOn(salon({ access_type: 'paid', paid_until: '2026-12-05', free_until: '2026-12-15' }))).toBe('2026-12-15');
  // No period ever recorded: as before.
  expect(accessLabel(salon({ access_type: null, status: 'ended' }), t, day)).toBe('No Free Time');
});

it('while billing is off, ended salons say they still work, and the Overview warns before billing goes on (owner’s brief A7)', async () => {
  const onOpenSalons = jest.fn();
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={onOpenSalons} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  expect(screen.getByTestId('console-ended-warning')).toHaveTextContent(/3 ended · they lose access when billing is switched on/);
  fireEvent.press(screen.getByTestId('console-ended-warning'));
  expect(onOpenSalons).toHaveBeenCalledWith('ended');
  const t = i18n.getFixedT('en');
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const ended = { access_type: 'trial', free_until: '2026-11-05', paid_until: null, status: 'ended', ended_on: '2026-11-05' } as AdminSalon;
  expect(accessLabel(ended, t, day, { billingOff: true })).toBe('Ended On 5 Nov 2026 (still working: billing is off)');
  expect(accessLabel(ended, t, day, { billingOff: false })).toBe('Ended On 5 Nov 2026');
});

it('a closed salon shows only the day it closed, not its free period (owner’s brief A6)', async () => {
  await renderInApp(<></>);
  const t = i18n.getFixedT('en');
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const closed = { access_type: 'trial', free_until: '2026-12-04', paid_until: null, status: 'closed', ended_on: null, closed_at: '2026-11-20T09:00:00Z' } as AdminSalon;
  expect(accessLabel(closed, t, day)).toBe('Closed On 20 Nov 2026');
});

it('one rule for the numbers, accounts with their split, new salons, and plan payments by period (owner’s brief A3–A4)', async () => {
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  expect(screen.getByTestId('console-rule')).toHaveTextContent('Test and closed salons are left out.');
  expect(screen.getByTestId('console-accounts-value')).toHaveTextContent('20');
  expect(screen.getByTestId('console-accounts-sub')).toHaveTextContent(/16 active · 2 switched off · 2 deleted/);
  expect(screen.getByTestId('console-new-salons-value')).toHaveTextContent('0');
  expect(screen.getByTestId('console-new-salons-sub')).toHaveTextContent('3 in the last 30 days');
  // Signing in is part of the Active salons card (owner's brief B3).
  expect(screen.getByTestId('console-active-sub')).toHaveTextContent(/4 accounts active this week/);
  expect(screen.getByTestId('console-plan-income-month')).toHaveTextContent(/This Month.*Nothing yet\./);
  expect(screen.getByTestId('console-plan-income-all')).toHaveTextContent(/All Time.*AED 99\.00 · USD 42\.99/);
});

it('money: monthly income in the reporting currency, the year at that rate, last month, conversion and churn', async () => {
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  // AED 825.00 a month is about USD 224.64; with USD 16.99, about USD 241.63.
  expect(screen.getByTestId('console-mrr-value')).toHaveTextContent('≈ USD 241.63');
  expect(screen.getByTestId('console-mrr-sub')).toHaveTextContent(
    '≈ USD 2,899.56 a year (ARR) 3 paying salons End of last month: ≈ USD 100.00 1 switched on without a payment (adds nothing)',
  );
  expect(screen.getByTestId('console-mrr')).toHaveTextContent(/▲ 141\.63%/);
  expect(screen.getByTestId('console-conversion-value')).toHaveTextContent('25%');
  expect(screen.getByTestId('console-conversion-sub')).toHaveTextContent(
    '1 of 4 salons whose free period or pilot ended in the last 90 days paid Billing is off, so nobody has had to pay yet.',
  );
  expect(screen.getByTestId('console-churn-value')).toHaveTextContent('1');
  expect(screen.getByTestId('console-churn-sub')).toHaveTextContent('≈ USD 13.46 a month lost');
  expect(screen.getByTestId('console-fx-note')).toHaveTextContent('≈ converted at the exchange rates of 25 Nov 2026. Rates by Exchange Rate API');
});

it('salons by status: each group with its number opens Salons on that group (owner’s brief B2)', async () => {
  const onOpenSalons = jest.fn();
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={onOpenSalons} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  const groups = ['paid', 'free', 'pilot', 'comp', 'ended', 'closed'].map((g) => screen.getByTestId(`console-status-${g}-value`).props.children);
  expect(groups).toEqual(['0', '4', '1', '0', '3', '2']);
  await fireEvent.press(screen.getByTestId('console-status-comp'));
  expect(onOpenSalons).toHaveBeenCalledWith('comp');
});

it('active salons in the last 7 and 30 days, and those at risk (owner’s brief B3, B7)', async () => {
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  expect(screen.getByTestId('console-active-value')).toHaveTextContent('2');
  expect(screen.getByTestId('console-active-sub')).toHaveTextContent('of 8 open salons · 5 in the last 30 days 4 accounts active this week');
  expect(screen.getByTestId('console-at-risk-value')).toHaveTextContent('3');
});

it('new salons each week by country, with the 12 weeks’ totals (owner’s brief B8)', async () => {
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={jest.fn()} />);
  expect(screen.getByTestId('console-signups')).toHaveTextContent(/Last 12 weeks: 7 · by country/);
  expect(screen.getByTestId('console-signups-legend')).toHaveTextContent(/United Arab Emirates · 6.*Qatar · 1/);
});

it('alerts that could not be sent show as a problem with the reason (owner’s job, 27 Dec 2026)', async () => {
  const push = { ...quiet, last_ok_at: '2026-11-25T05:00:00Z', ok_24h: 4 };
  const base = mockHealth as unknown as Health;
  const first = await renderInApp(<HealthCard health={{ ...base, push }} />);
  expect(screen.getByTestId('console-health-push')).toHaveTextContent(/Alerts To Phones And BrowsersWorking.*Last 24 h: 4 OK, 0 failed/);
  first.unmount();
  const failed = { ...push, last_fail_at: '2026-11-25T06:00:00Z', last_fail: '2 not sent (online_booking): HTTP 500', fails_24h: 1 };
  await renderInApp(<HealthCard health={{ ...base, push: failed }} />);
  expect(screen.getByTestId('console-health-push')).toHaveTextContent(/Problem.*2 not sent \(online_booking\): HTTP 500/);
});

it('support: waiting for a person, the oldest wait, the first reply; and the system’s health (owner’s brief B9, B10)', async () => {
  const onOpenSupport = jest.fn();
  await renderInApp(<OverviewTab onOpenPilot={jest.fn()} onOpenSalons={jest.fn()} onOpenSalon={jest.fn()} onOpenSupport={onOpenSupport} />);
  expect(screen.getByTestId('console-support-value')).toHaveTextContent('2');
  expect(screen.getByTestId('console-support-sub')).toHaveTextContent(/Open conversations: 12\s*Oldest waiting: 2 h 15 min/);
  expect(screen.getByTestId('console-first-reply-value')).toHaveTextContent('25 min');
  // "Did this solve it?" (28 Nov, 1.3): 6 of 8 answers were 👍.
  expect(screen.getByTestId('console-happy-value')).toHaveTextContent('75%');
  expect(screen.getByTestId('console-happy-sub')).toHaveTextContent('Conversations answered: 8');
  await fireEvent.press(screen.getByTestId('console-support'));
  expect(onOpenSupport).toHaveBeenCalled();
  expect(screen.getByTestId('console-health-email')).toHaveTextContent(/Problem/);
  expect(screen.getByTestId('console-health-email')).toHaveTextContent(/Last 24 h: 3 OK, 1 failed/);
  expect(screen.getByTestId('console-health-email')).toHaveTextContent(/Plan request: email service answered 500/);
  expect(screen.getByTestId('console-health-card_webhook')).toHaveTextContent(/Working.*Card payments: Test/);
  expect(screen.getByTestId('console-health-rates')).toHaveTextContent(/Nothing Fetched Yet.*Latest rates: 25 Nov 2026/);
  expect(screen.getByTestId('console-health-rates')).not.toHaveTextContent(/Last 24 h|not yet OK/);
  expect(screen.getByTestId('console-health-app')).toHaveTextContent(/Last 24 h: 1.*Palm Salon · \/sale · Cannot read properties/);
  // Before the first daily copy there is none, and no page to open.
  expect(screen.getByTestId('console-health-backup')).toHaveTextContent(/There is no automatic backup yet/);
});

it('says nothing has been sent or received yet before the first email or card notice (owner’s brief, item 7)', () => {
  expect(healthPill('email', quiet)).toEqual({ tone: 'neutral', label: 'console.health.nothingSent' });
  expect(healthPill('card_webhook', quiet)).toEqual({ tone: 'neutral', label: 'console.health.nothingReceived' });
  expect(healthPill('email', { ...quiet, last_fail_at: '2026-11-20T08:00:00Z', last_fail: 'x' }).label).toBe('console.health.problem');
  expect(healthPill('card_webhook', { ...quiet, last_ok_at: '2026-11-25T05:00:00Z' }).label).toBe('console.health.ok');
});

it('card requests that were not from Creem are safe; the last daily copy with its time and size (owner, 26 Dec 2026)', async () => {
  const health = (over: Partial<Health>) => ({ ...(mockHealth as unknown as Health), ...over });
  const cards = { ...quiet, last_ok_at: '2026-11-25T05:00:00Z', ok_24h: 2, refused_24h: 1, last_refused_at: '2026-11-25T06:00:00Z' };
  expect(healthPill('card_webhook', cards).label).toBe('console.health.ok');
  const first = await renderInApp(<HealthCard health={health({ card_webhook: cards })} />);
  expect(screen.getByTestId('console-health-card_webhook')).toHaveTextContent(/Working.*Last 24 h: 2 OK, 0 failed.*Refused 1 request that wasn't from Creem \(safe\)$/);
  first.unmount();
  const recent = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const second = await renderInApp(
    <HealthCard
      health={health({
        card_webhook: { ...cards, refused_24h: 0 },
        backup: { ...quiet, last_ok_at: recent, last_ok: '1.4 MB, 10753 rows, 14 files' },
      })}
    />,
  );
  expect(screen.getByTestId('console-health-card_webhook-refused')).toHaveTextContent("Last refused request: 25 Nov 2026 · 10:00. It wasn't from Creem (safe).");
  expect(screen.getByTestId('console-health-backup')).toHaveTextContent(/Database BackupsWorkingLast copy .* · 1\.4 MB, 10,753 rows, 14 files$/);
  second.unmount();
  await renderInApp(<HealthCard health={health({ backup: { ...quiet, last_ok_at: '2026-11-20T00:00:00Z', last_ok: '1.4 MB, 10753 rows, 14 files' } })} />);
  expect(screen.getByTestId('console-health-backup')).toHaveTextContent(/Problem.*20 Nov 2026 · 04:00.*No new copy for more than a day$/);
});
