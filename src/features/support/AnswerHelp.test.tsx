/**
 * The help assistant's answers in the chat (Help A to Z, Part 4): an answer from an article links to it and asks "Did
 * this help?" (rated with the message); a "not yet" answer offers Ask For This Feature to the owner and managers.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Role } from '@/lib/permissions';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { AnswerHelp } from './AnswerHelp';
import type { SupportMessage } from './api';
import { ChatView } from './ChatView';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) },
}));
let mockRole: Role = 'owner';
jest.mock('@/features/auth/session', () => ({
  useSession: () => ({
    business: { id: 'b-1' },
    member: { id: 'mem-1' },
    branch: { id: 'br-1' },
    role: mockRole,
  }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    push: mockPush,
    replace: jest.fn(),
    canGoBack: () => false,
  }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

beforeEach(() => {
  mockRole = 'owner';
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: true, error: null });
  mockPush.mockReset();
});

const answer = (over: Partial<SupportMessage>): SupportMessage => ({
  id: 'm-1',
  author: 'assistant',
  body: 'Open **Sale** and tap **Sell Package**.',
  created_at: '2026-12-21T08:00:00Z',
  ...over,
});

async function chat(messages: SupportMessage[]) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: Infinity } },
  });
  await renderInApp(
    <QueryClientProvider client={client}>
      <ChatView
        messages={messages}
        mine="user"
        other="Saloqo"
        onSend={jest.fn()}
        sending={false}
        error={null}
        afterMessage={(m) => <AnswerHelp message={m} />}
        testID="support"
      />
    </QueryClientProvider>,
  );
}

it('an answer from an article links to it and is rated with its message', async () => {
  await chat([answer({ layer: 'article', article_id: 'sell-package' })]);
  expect(screen.getByTestId('chat-help-m-1-open')).toHaveTextContent('Open The Article');
  await act(async () => fireEvent.press(screen.getByTestId('chat-help-m-1-open')));
  expect(mockPush).toHaveBeenCalledWith('/help/sell-package');
  await act(async () => fireEvent.press(screen.getByTestId('chat-help-m-1-rate-yes')));
  expect(mockRpc).toHaveBeenCalledWith('help_rate', {
    p_business: 'b-1',
    p_article: 'sell-package',
    p_helped: true,
    p_language: 'en',
    p_message: 'm-1',
  });
  expect(screen.getByTestId('chat-help-m-1-rate-thanks')).toBeTruthy();
});

it('shows nothing for answers without an article, an unknown article, a tip or a person', async () => {
  await chat([
    answer({ id: 'a', layer: null, article_id: null }),
    answer({ id: 'b', layer: 'article', article_id: 'no-such-article' }),
    answer({ id: 'c', layer: 'tip', article_id: 'sell-package' }),
    answer({ id: 'd', author: 'support', layer: 'article', article_id: 'sell-package' }),
    answer({ id: 'e' }),
  ]);
  expect(screen.queryByTestId(/chat-help-/)).toBeNull();
});

it('a "not yet" answer offers Ask For This Feature to the owner', async () => {
  await chat([answer({ layer: 'not_yet', article_id: 'sms-reminders' })]);
  await act(async () => fireEvent.press(screen.getByTestId('chat-help-m-1-ask')));
  expect(mockRpc).toHaveBeenCalledWith('help_ask_feature', {
    p_business: 'b-1',
    p_feature: 'sms_reminders',
  });
  expect(await screen.findByTestId('chat-help-m-1-asked')).toBeTruthy();
});

it('a stylist is told to ask the owner instead', async () => {
  mockRole = 'staff';
  await chat([answer({ layer: 'not_yet', article_id: 'sms-reminders' })]);
  expect(screen.queryByTestId('chat-help-m-1-ask')).toBeNull();
  expect(screen.getByTestId('chat-help-m-1-ask-owner')).toBeTruthy();
});

const PACKAGE = 'Sell a package\n\n1. Open Sale.';
const WITH_LINE = `${PACKAGE}\n\nIn Your Salon:\n• No package or membership is on sale at this branch.`;
const failing = (checks: string[]) =>
  mockRpc.mockImplementation((fn: string) =>
    Promise.resolve({ data: fn === 'help_setup_checks' ? checks : true, error: null }),
  );

it('an answer with In Your Salon has Go There, to the screen that fixes it', async () => {
  failing(['nothing_on_sale']);
  await chat([answer({ body: WITH_LINE, layer: 'article', article_id: 'sell-package' })]);
  expect(await screen.findByTestId('chat-help-m-1-fix')).toHaveTextContent('Go There');
  await act(async () => fireEvent.press(screen.getByTestId('chat-help-m-1-fix')));
  expect(mockPush).toHaveBeenCalledWith('/settings/packages');
});

it.each<[string, Role, string[], string]>([
  ['a login that cannot fix it', 'cashier', ['nothing_on_sale'], WITH_LINE],
  ['a check that is set up since', 'owner', [], WITH_LINE],
  ['an answer without the line', 'owner', ['nothing_on_sale'], PACKAGE],
])('no Go There for %s', async (_, role, checks, body) => {
  mockRole = role;
  failing(checks);
  await chat([answer({ body, layer: 'article', article_id: 'sell-package' })]);
  await act(async () => {});
  expect(screen.getByTestId('chat-help-m-1-open')).toBeTruthy();
  expect(screen.queryByTestId('chat-help-m-1-fix')).toBeNull();
});
