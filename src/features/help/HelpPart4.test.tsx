/**
 * Help A to Z, Part 4 in the app: "Did this help?" under an article, a "not yet" answer above the search results with
 * Ask For This Feature for the owner and managers only, and a search that found nothing counted once after typing
 * stops (the server side: supabase/tests for migration 178).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import type { Role } from '@/lib/permissions';
import { i18n } from '@/lib/i18n';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { resetHelpMisses } from './api';
import { HelpArticleScreen } from './HelpArticleScreen';
import { HelpScreen } from './HelpScreen';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) },
}));
let mockRole: Role = 'owner';
jest.mock('@/features/auth/session', () => ({
  useSession: () => ({ business: { id: 'b-1' }, member: { id: 'mem-1' }, role: mockRole }),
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
// After the screen is cleaned up (a test may fake the clock).
afterEach(() => jest.useRealTimers());

beforeEach(async () => {
  mockRole = 'owner';
  mockParams = {};
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: null, error: null });
  mockPush.mockReset();
  resetHelpMisses();
});

async function show(ui: ReactElement, language = 'en') {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  await renderInApp(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  if (language !== 'en') await act(async () => void (await i18n.changeLanguage(language)));
}

const calls = (fn: string) => mockRpc.mock.calls.filter((c) => c[0] === fn);

it('Did this help? sends the answer, thanks, and a second tap changes it', async () => {
  mockParams = { id: 'sell-package' };
  await show(<HelpArticleScreen />);
  expect(screen.getByTestId('help-rate')).toHaveTextContent(/Did this help\?/);
  await act(async () => fireEvent.press(screen.getByTestId('help-rate-yes')));
  expect(mockRpc).toHaveBeenCalledWith('help_rate', {
    p_business: 'b-1',
    p_article: 'sell-package',
    p_helped: true,
    p_language: 'en',
  });
  expect(screen.getByTestId('help-rate-thanks')).toHaveTextContent('Thanks for telling us.');
  expect(screen.queryByTestId('help-rate-ask-team')).toBeNull();

  await act(async () => fireEvent.press(screen.getByTestId('help-rate-no')));
  expect(calls('help_rate')[1]![1]).toMatchObject({ p_article: 'sell-package', p_helped: false });
  await act(async () => fireEvent.press(screen.getByTestId('help-rate-ask-team')));
  expect(mockPush).toHaveBeenCalledWith('/support');
});

async function search(text: string) {
  await act(async () => fireEvent.changeText(screen.getByTestId('help-search'), text));
}

it('a "not yet" search shows the answer and Ask For This Feature for the owner', async () => {
  mockRpc.mockImplementation((fn: string) =>
    Promise.resolve({ data: fn === 'help_ask_feature' ? true : null, error: null }),
  );
  await show(<HelpScreen />);
  await search('sms reminders');
  expect(screen.getByTestId('help-not-yet-title')).toHaveTextContent(
    'Text message (SMS) reminders',
  );
  expect(screen.getByTestId('help-not-yet-answer')).toHaveTextContent(
    /does not send text messages yet/,
  );
  await act(async () => fireEvent.press(screen.getByTestId('help-not-yet-ask')));
  expect(mockRpc).toHaveBeenCalledWith('help_ask_feature', {
    p_business: 'b-1',
    p_feature: 'sms_reminders',
  });
  expect(await screen.findByTestId('help-not-yet-asked')).toHaveTextContent(
    /we count every salon that asks/,
  );
});

it('tells the owner when the salon had already asked', async () => {
  mockRpc.mockResolvedValue({ data: false, error: null });
  await show(<HelpScreen />);
  await search('dark mode');
  await act(async () => fireEvent.press(screen.getByTestId('help-not-yet-ask')));
  expect(await screen.findByTestId('help-not-yet-asked')).toHaveTextContent(/already asked/);
});

it.each<Role>(['staff', 'cashier'])(
  'a %s login sees the answer but is told to ask the owner',
  async (role) => {
    mockRole = role;
    await show(<HelpScreen />);
    await search('sms reminders');
    expect(screen.getByTestId('help-not-yet')).toBeTruthy();
    expect(screen.queryByTestId('help-not-yet-ask')).toBeNull();
    expect(screen.getByTestId('help-not-yet-ask-owner')).toHaveTextContent(
      /Ask your owner or manager/,
    );
  },
);

it('finds a "not yet" answer in the reader language (Urdu)', async () => {
  await show(<HelpScreen />, 'ur');
  await search('ایس ایم ایس');
  expect(screen.getByTestId('help-not-yet-title')).toHaveTextContent(
    'ٹیکسٹ میسج (SMS) یاد دہانیاں',
  );
  expect(screen.getByTestId('help-not-yet-ask')).toBeTruthy();
  await act(async () => void (await i18n.changeLanguage('en')));
  // Searches every Urdu article: about 3 s alone, more on a busy computer.
}, 20_000);

it('a search that finds nothing is counted once, 2 seconds after typing stops', async () => {
  await show(<HelpScreen />);
  // Not when something is found (on the real clock: the article rows animate).
  await search('sell a package');
  await act(() => new Promise((done) => setTimeout(done, 2_200)));
  expect(calls('help_miss')).toHaveLength(0);

  // The clock is faked from here; the article rows go as soon as "zzqx" finds nothing (their animations would make
  // fake time slow).
  jest.useFakeTimers(); // back to the real clock after the screen is cleaned up (afterEach below)
  // Not while the person is still typing: "zzqx" is never counted, "zzqx blorf" is.
  await search('zzqx');
  await act(async () => void jest.advanceTimersByTime(1_000));
  await search('zzqx blorf');
  expect(screen.getByTestId('help-no-match')).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(1_900));
  expect(calls('help_miss')).toHaveLength(0);
  await act(async () => void jest.advanceTimersByTime(200));
  expect(calls('help_miss')).toEqual([
    [
      'help_miss',
      { p_business: 'b-1', p_question: 'zzqx blorf', p_language: 'en', p_source: 'search' },
    ],
  ]);
  // The same question again in this session is not counted twice; a short one never is.
  await search('zzqx');
  await search('zzqx blorf');
  await search('zq');
  await act(async () => void jest.advanceTimersByTime(5_000));
  expect(calls('help_miss')).toHaveLength(1);
}, 20_000);
