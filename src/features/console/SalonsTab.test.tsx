/**
 * The console's Salons list draws 50 salons at a time (owner's fix list #12): hundreds of rows at once made the tab
 * slow. "Show More" adds the next 50, and search looks through every salon, not only the ones drawn. Salons that look
 * like the same owner are marked, naming the others (final brief C4). Branches are counted in words (E4). Test salons
 * are labelled "Test" (E1). A status filter shows one group at a time, with the search (owner, 2026-11-08). The
 * console brief's C1: sort and "Export CSV" of the list as shown; C2: what the price is.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';

import type { AdminSalon } from '@/features/plan/api';
import { i18n } from '@/lib/i18n';
import arabic from '@/locales/ar.json';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SalonsTab } from './SalonsTab';

const mockSalons: AdminSalon[] = Array.from({ length: 60 }, (_, i) => ({
  business_id: `b-${i}`,
  name: `Salon ${i}`,
  code: `salon${i}`,
  created_at: '2026-10-01T08:00:00Z',
  owner_name: i === 20 ? null : `Owner ${i}`,
  owner_email: null,
  branches: i === 2 ? 2 : 1,
  paid_until: null,
  active: true,
  requested_at: null,
  requested_months: null,
  request_note: null,
  country_code: 'AE',
  timezone: 'Asia/Dubai',
  people: 1,
  monthly_minor: 5000,
  plan_currency: 'AED',
  trial: true,
  access_type: 'trial',
  free_until: '2026-12-01',
  pilot_code: null,
  admin_note: null,
  staff: 0,
  last_active: null,
  // One of each group; the rest in a free period. Salon 5 is a test salon whose period is over.
  status: ({ 5: 'ended', 10: 'ended', 11: 'paid', 12: 'closed', 13: 'comp', 14: 'pilot' } as const)[i] ?? 'free',
  ended_on: i === 5 ? '2026-10-30' : i === 10 ? '2026-11-05' : null,
  // Salon 20's owner deleted their account (owner's brief A1).
  owner_deleted_at: i === 20 ? '2026-11-03T10:00:00Z' : null,
  closed_at: i === 12 ? '2026-11-20T09:00:00Z' : null,
  close_note: i === 12 ? 'Opened twice by mistake' : null,
  closed_by_name: i === 12 ? 'Saloqo team' : null,
  local_currency: 'AED',
  // Paid the platform: salon 11 AED 990, salon 7 USD 50 (≈ AED 183.63 at the rate below).
  revenue: i === 11 ? [{ currency: 'AED', minor: 99000 }] : i === 7 ? [{ currency: 'USD', minor: 5000 }] : [],
  email: null,
  whatsapp: null,
  whatsapp_ok_at: null,
  language: 'en',
  contacted_at: null,
  request_first_at: null,
  request_times: 0,
  // Salon 11's owner gave a phone number (no WhatsApp OK) and signed in on 27 Nov; salon 2 has a ladies branch too.
  phone: i === 11 ? '+971501112233' : null,
  owner_last_sign_in_at: i === 11 ? '2026-11-27T08:00:00Z' : null,
  mode: i === 2 ? 'gents, ladies' : 'gents',
  grace_until: null,
}));
// Salon 7 is in Qatar: billed in US dollars, sells in riyals, 5 logins.
mockSalons[7] = { ...mockSalons[7]!, country_code: 'QA', timezone: 'Asia/Qatar', plan_currency: 'USD', local_currency: 'QAR', monthly_minor: 1698, people: 5 };
// Salons 30 to 39 joined a day apart from 2 Oct; salons 3 and 4 were last active.
for (let i = 30; i < 40; i++) mockSalons[i] = { ...mockSalons[i]!, created_at: `2026-10-${String(i - 28).padStart(2, '0')}T08:00:00Z` };
mockSalons[3] = { ...mockSalons[3]!, last_active: '2026-11-20T08:00:00Z' };
mockSalons[4] = { ...mockSalons[4]!, last_active: '2026-11-21T08:00:00Z' };
// Ending: salon 0's free period on 29 Nov, the other free ones on 1 Dec, salon 11's paid time on 2 Dec, salon 14's pilot on 3 Dec.
mockSalons[0] = { ...mockSalons[0]!, free_until: '2026-11-29' };
mockSalons[11] = { ...mockSalons[11]!, paid_until: '2026-12-02', free_until: null };
mockSalons[14] = { ...mockSalons[14]!, free_until: '2026-12-03' };

jest.mock('@/features/plan/api', () => ({
  useAdminSalons: () => ({ data: mockSalons, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useAdminPlanAction: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));
let mockStatsFailed = false;
const mockRefetchStats = jest.fn();
jest.mock('./api', () => ({
  useSalonStats: () =>
    mockStatsFailed
      ? { data: undefined, isError: true, error: { message: 'canceling statement due to statement timeout' }, refetch: mockRefetchStats }
      : { data: new Map(), isError: false, error: null, refetch: mockRefetchStats },
  useCloseSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useSalonDuplicates: () => ({
    data: new Map([
      ['b-3', { name: [{ name: 'Salon 7', code: 'salon7' }], phone: [{ name: 'Salon 7', code: 'salon7' }, { name: 'Salon 9', code: 'salon9' }] }],
      // Two other salons with the same name (owner's brief A2).
      ['b-6', { name: [{ name: 'Salon 8', code: 'salon8' }, { name: 'Salon 8', code: 'salon8b' }] }],
    ]),
  }),
  useTestSalons: () => ({ data: new Set(['b-5']) }),
  useBillingSettings: () => ({ data: { billing_enabled: false } }),
  useSetTestSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));
jest.mock('./AccessForm', () => ({ isDisputed: () => false, AccessForm: () => null, accessLabel: () => 'Free until 1 Dec 2026' }));
// The bottom sheet's animation library does not load in tests; no sheet is opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('./overviewApi', () => ({
  useFxRates: () => ({ data: { reporting_currency: 'AED', day: '2026-11-28', fixed: ['AED'], rates: { USD: 1, AED: 3.6725, QAR: 3.64 } } }),
}));
const mockShareCsv = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/exportFile', () => ({ shareCsv: (...a: unknown[]) => mockShareCsv(...a) }));

warmUpRendering();

// Export runs as a mutation: the list needs a query client.
const show = () =>
  renderInApp(
    <QueryClientProvider client={new QueryClient()}>
      <SalonsTab onHistory={jest.fn()} />
    </QueryClientProvider>,
  );

const rows = () => screen.queryAllByTestId(/^admin-salon-salon\d+$/);

// Drawing 50+ rows takes a few seconds in the test renderer when every test file runs at once.
jest.setTimeout(30_000);

it('draws 50 salons, then the rest on "Show More"', async () => {
  await show();
  expect(rows()).toHaveLength(50);
  expect(screen.getByTestId('console-salons-showing')).toHaveTextContent('Showing 50 of 60');
  await fireEvent.press(screen.getByTestId('console-salons-more'));
  expect(rows()).toHaveLength(60);
  expect(screen.queryByTestId('console-salons-more')).toBeNull();
});

it('search finds a salon past the first 50, and a new search starts from the top again', async () => {
  await show();
  await fireEvent.changeText(screen.getByTestId('console-salon-search'), 'salon59');
  expect(rows()).toHaveLength(1);
  expect(screen.getByTestId('admin-salon-salon59')).toBeTruthy();
  expect(screen.queryByTestId('console-salons-more')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('console-salon-search'), 'Owner 1');
  // Owner 1 and 10–19: 11, all drawn.
  expect(rows()).toHaveLength(11);
  await fireEvent.changeText(screen.getByTestId('console-salon-search'), '');
  expect(rows()).toHaveLength(50);
});

it('when the activity lines fail to load, it says so and offers to try again; the salons still show', async () => {
  mockStatsFailed = true;
  await show();
  expect(screen.getByTestId('console-stats-error')).toBeTruthy();
  expect(rows()).toHaveLength(50);
  await fireEvent.press(screen.getByTestId('console-stats-retry'));
  expect(mockRefetchStats).toHaveBeenCalled();
  mockStatsFailed = false;
});

it('marks a likely duplicate and names the other salons', async () => {
  await show();
  const row = screen.getByTestId('admin-salon-salon3');
  expect(row).toHaveTextContent(/Possible Duplicate/);
  expect(row).toHaveTextContent(/Same owner name as Salon 7/);
  expect(row).toHaveTextContent(/Same number as Salon 7, Salon 9/);
  expect(screen.getByTestId('admin-salon-salon4')).not.toHaveTextContent(/Possible Duplicate/);
  // Two others with one name: each with its code.
  expect(screen.getByTestId('admin-salon-salon6')).toHaveTextContent(/Same owner name as Salon 8 \(salon8\), Salon 8 \(salon8b\)/);
});

it('a closed salon says why and who closed it (owner’s brief A6)', async () => {
  await show();
  expect(screen.getByTestId('admin-salon-salon12')).toHaveTextContent(/Opened twice by mistake · by Saloqo team/);
});

it('a deleted owner shows as the date their account was deleted, never the scrambled email (owner’s brief A1)', async () => {
  await show();
  expect(screen.getByTestId('admin-salon-salon20')).toHaveTextContent(/Owner account deleted on 3 Nov 2026/);
  expect(screen.getByTestId('admin-salon-salon21')).toHaveTextContent(/Owner 21/);
});

it('counts branches in words: "1 branch", "2 branches", and Arabic’s own forms (final brief E4)', async () => {
  await show();
  expect(screen.getByTestId('admin-salon-salon0')).toHaveTextContent(/Code salon0 · 1 branch · joined 1 Oct 2026/);
  expect(screen.getByTestId('admin-salon-salon2')).toHaveTextContent(/Code salon2 · 2 branches · joined 1 Oct 2026/);
  if (!i18n.hasResourceBundle('ar', 'translation')) i18n.addResourceBundle('ar', 'translation', arabic);
  const ar = i18n.getFixedT('ar');
  const branches = (count: number) => ar('console.salons.branches', { count });
  expect([1, 2, 3, 11, 100].map(branches)).toEqual([
    expect.stringMatching(/^فرع واحد$/),
    expect.stringMatching(/^فرعان$/),
    expect.stringMatching(/3\S* فروع$/),
    expect.stringMatching(/11\S* فرعًا$/),
    expect.stringMatching(/100\S* فرع$/),
  ]);
});

it('labels a test salon "Test", and only that one (final brief E1)', async () => {
  await show();
  expect(screen.getByTestId('admin-salon-salon5')).toHaveTextContent(/Test/);
  expect(screen.getByTestId('admin-salon-salon4')).not.toHaveTextContent(/Test/);
});

it('the status filter counts each group and shows only its salons; a test salon is only under All and Test', async () => {
  await show();
  const pill = (f: string) => screen.getByTestId(`console-salon-filter-${f}`);
  expect(pill('all')).toHaveTextContent('All 60');
  expect(pill('paid')).toHaveTextContent('Paid 1');
  // Free for good is a group of its own (salon 13).
  expect(pill('free')).toHaveTextContent('Free 54');
  expect(pill('comp')).toHaveTextContent('Free For Good 1');
  expect(pill('pilot')).toHaveTextContent('Pilot 1');
  expect(pill('ended')).toHaveTextContent('Ended 1');
  expect(pill('closed')).toHaveTextContent('Closed 1');
  expect(pill('test')).toHaveTextContent('Test 1');

  await fireEvent.press(pill('ended'));
  expect(rows().map((r) => r.props.testID)).toEqual(['admin-salon-salon10']);
  await fireEvent.press(pill('test'));
  expect(rows().map((r) => r.props.testID)).toEqual(['admin-salon-salon5']);
  await fireEvent.press(pill('free'));
  expect(rows()).toHaveLength(50);
  expect(screen.getByTestId('console-salons-showing')).toHaveTextContent('Showing 50 of 54');

  // With a search: the counts follow it, and a group with none of its salons says so.
  await fireEvent.changeText(screen.getByTestId('console-salon-search'), 'salon1');
  expect(pill('all')).toHaveTextContent('All 11');
  expect(pill('ended')).toHaveTextContent('Ended 1');
  expect(pill('test')).toHaveTextContent('Test 0');
  await fireEvent.press(pill('test'));
  expect(rows()).toHaveLength(0);
  expect(screen.getByText('No salons here.')).toBeTruthy();
  await fireEvent.press(pill('all'));
  expect(rows()).toHaveLength(11);
  expect(screen.queryByText('No salons here.')).toBeNull();
});

const order = () => rows().map((r) => String(r.props.testID).replace('admin-salon-', ''));

it('sorts by newest, last active, ending soon, name and revenue (C1, 2.1)', async () => {
  await show();
  // Plan requests first is the list as the server gives it.
  expect(order().slice(0, 3)).toEqual(['salon0', 'salon1', 'salon2']);
  await fireEvent.press(screen.getByTestId('console-salon-sort-newest'));
  expect(order().slice(0, 3)).toEqual(['salon39', 'salon38', 'salon37']);
  await fireEvent.press(screen.getByTestId('console-salon-sort-active'));
  expect(order().slice(0, 3)).toEqual(['salon4', 'salon3', 'salon0']);
  // The soonest end first; ended, closed and free for good (no end) last.
  await fireEvent.press(screen.getByTestId('console-salon-sort-ending'));
  expect(order()[0]).toBe('salon0');
  await fireEvent.press(screen.getByTestId('console-salons-more'));
  expect(order().slice(-6)).toEqual(['salon11', 'salon14', 'salon5', 'salon10', 'salon12', 'salon13']);
  // By name, numbers in their order: Salon 0, Salon 1, Salon 2 … (not Salon 10 after Salon 1).
  await fireEvent.press(screen.getByTestId('console-salon-sort-name'));
  expect(order().slice(0, 4)).toEqual(['salon0', 'salon1', 'salon2', 'salon3']);
  // Revenue in the reporting currency: AED 990 before USD 50 (≈ AED 183.63), then those that paid nothing.
  await fireEvent.press(screen.getByTestId('console-salon-sort-revenue'));
  expect(order().slice(0, 3)).toEqual(['salon11', 'salon7', 'salon0']);
  expect(screen.getByTestId('admin-salon-salon7')).toHaveTextContent(/Paid to date: ≈ AED\s183\.63/);
});

it('exports the list as shown, filtered, searched and sorted (C1)', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('console-salon-filter-paid'));
  await fireEvent.press(screen.getByTestId('console-salon-export'));
  expect(mockShareCsv).toHaveBeenCalledTimes(1);
  const [name, csv] = mockShareCsv.mock.calls[0] as [string, unknown[][]];
  expect(name).toBe('salons-paid');
  expect(csv[0]).toEqual(expect.arrayContaining(['Salon', 'Code', 'Status', 'List price a month', 'Billed in', 'Salon currency', 'Paid to date (AED)']));
  expect(csv).toHaveLength(2);
  expect(csv[1]).toEqual(expect.arrayContaining(['Salon 11', 'salon11', 'Paid', '50.00', 'AED', '990.00', '2026-12-02']));
  // The brief of 28 Nov (2.1): phone, type, when the owner last signed in, and Test yes / no.
  const col = (name: string) => csv[1]![csv[0]!.indexOf(name)];
  expect([col('Phone'), col('Type'), col('Owner last signed in'), col('Test')]).toEqual(['+971501112233', 'Gents', '2026-11-27', 'no']);
});

it('says what the price is, and the currency it is billed in when the salon sells in another (C2)', async () => {
  await show();
  expect(screen.getByTestId('admin-salon-salon7')).toHaveTextContent(/List price: USD\s16\.98 \/ month \(1 branch, 5 logins\)/);
  expect(screen.getByTestId('admin-salon-salon7')).toHaveTextContent(/Billed in USD · the salon uses QAR/);
  expect(screen.getByTestId('admin-salon-salon2')).toHaveTextContent(/List price: AED\s50\.00 \/ month \(2 branches, 1 login\)/);
  expect(screen.getByTestId('admin-salon-salon2')).not.toHaveTextContent(/Billed in/);
});
