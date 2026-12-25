/**
 * Help A to Z, Part 5 on an article page: "In Your Salon" lists the setup checks of that article that fail at the
 * branch open now (help_setup_checks), with Go There to the article's own screen. Nothing while loading, on an error,
 * or when none of that article's checks fail.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Role } from '@/lib/permissions';
import { i18n, loadLanguage } from '@/lib/i18n';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { HelpArticleScreen } from './HelpArticleScreen';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) },
}));
let mockRole: Role = 'owner';
let mockBranch: { id: string } | null = { id: 'br-1' };
jest.mock('@/features/plan/locks', () => ({ useLocked: () => () => mockLocked }));
let mockLocked = false;
jest.mock('@/features/auth/session', () => ({
  useSession: () => ({
    business: { id: 'b-1' },
    member: { id: 'mem-1' },
    branch: mockBranch,
    role: mockRole,
  }),
  useWorkspace: () => ({ business: { id: 'b-1' }, role: mockRole }),
}));
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    push: mockPush,
    replace: jest.fn(),
    canGoBack: () => false,
  }),
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/help',
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

function failing(checks: string[] | Error) {
  mockRpc.mockImplementation((fn: string) =>
    Promise.resolve(
      fn === 'help_setup_checks'
        ? checks instanceof Error
          ? { data: null, error: checks }
          : { data: checks, error: null }
        : { data: null, error: null },
    ),
  );
}

beforeEach(() => {
  mockLocked = false;
  mockRole = 'owner';
  mockBranch = { id: 'br-1' };
  mockRpc.mockReset();
  mockPush.mockReset();
});

async function show(id: string, language = 'en') {
  mockParams = { id };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await renderInApp(
    <QueryClientProvider client={client}>
      <HelpArticleScreen />
    </QueryClientProvider>,
  );
  if (language !== 'en') await loadLanguage(language as 'ar');
  await act(async () => void (await i18n.changeLanguage(language)));
}

it("shows only this article's failing checks, one line each, and Go There opens its screen", async () => {
  failing(['booking_off', 'staff_none', 'loyalty_off']);
  await show('booking-page');
  expect(await screen.findByTestId('help-check-booking_off')).toHaveTextContent(
    'The online booking page is off at this branch.',
  );
  expect(screen.getByTestId('help-in-your-salon')).toHaveTextContent(/In Your Salon/);
  expect(screen.queryByTestId('help-check-hours_missing')).toBeNull();
  expect(screen.queryByTestId('help-check-staff_none')).toBeNull();
  expect(mockRpc).toHaveBeenCalledWith('help_setup_checks', { p_branch: 'br-1' });
  await act(async () => fireEvent.press(screen.getByTestId('help-check-fix')));
  expect(mockPush).toHaveBeenCalledWith('/settings/branch');
});

it('shows two lines when both of the article checks fail', async () => {
  failing(['hours_missing', 'booking_off']);
  await show('booking-page');
  expect(await screen.findByTestId('help-check-booking_off')).toBeTruthy();
  expect(screen.getByTestId('help-check-hours_missing')).toHaveTextContent(
    'The usual opening hours are not set.',
  );
  expect(screen.getAllByTestId('help-check-fix')).toHaveLength(1);
});

it('shows nothing when none of the article checks fail', async () => {
  failing(['staff_none']);
  await show('booking-page');
  await act(async () => {});
  expect(screen.getByTestId('help-booking-page')).toBeTruthy();
  expect(screen.queryByTestId('help-in-your-salon')).toBeNull();
  expect(screen.queryByTestId('help-check-fix')).toBeNull();
});

it('shows nothing when the checks cannot be read', async () => {
  failing(new Error('boom'));
  await show('booking-page');
  await act(async () => {});
  expect(screen.queryByTestId('help-in-your-salon')).toBeNull();
});

it('asks nothing for a visitor (no branch)', async () => {
  mockBranch = null;
  failing(['booking_off']);
  await show('booking-page');
  await act(async () => {});
  expect(screen.queryByTestId('help-in-your-salon')).toBeNull();
  expect(mockRpc.mock.calls.filter((c) => c[0] === 'help_setup_checks')).toEqual([]);
});

it("keeps the line but not Go There for a login that can't do the task", async () => {
  mockRole = 'cashier';
  failing(['booking_off']);
  await show('booking-page');
  expect(await screen.findByTestId('help-check-booking_off')).toBeTruthy();
  expect(screen.queryByTestId('help-check-fix')).toBeNull();
});

it('is in the reader language', async () => {
  failing(['booking_off']);
  await show('booking-page', 'ar');
  expect(await screen.findByTestId('help-check-booking_off')).toHaveTextContent(
    'صفحة الحجز عبر الإنترنت متوقفة في هذا الفرع.',
  );
  expect(screen.getByTestId('help-check-fix')).toHaveTextContent(/اذهب إلى هناك/);
  await act(async () => void (await i18n.changeLanguage('en')));
});

it.each([
  ['sell-package', '/settings/packages'],
  ['sell-membership', '/settings/memberships'],
])('nothing on sale: %s sends the owner to where it is made, not to Sale', async (id, route) => {
  failing(['nothing_on_sale']);
  await show(id);
  await act(async () => fireEvent.press(await screen.findByTestId('help-check-fix')));
  expect(mockPush).toHaveBeenCalledWith(route);
});

it('says "Part Of Advanced" on a task the salon\'s plan does not include, and leaves out its setup checks', async () => {
  mockLocked = true;
  failing(['loyalty_off']);
  await show('loyalty');
  expect(await screen.findByTestId('locked-loyalty')).toHaveTextContent(/Part Of Advanced/);
  expect(screen.queryByTestId('help-in-your-salon')).toBeNull();
  expect(screen.getByTestId('help-step-1')).toBeTruthy();
});

it('says nothing about plans on a task every plan has', async () => {
  mockLocked = true;
  failing([]);
  await show('booking-page');
  expect(screen.queryByText(/Part Of Advanced/)).toBeNull();
});
