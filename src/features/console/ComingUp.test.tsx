/**
 * B6 Coming up (owner's brief, Part B): free periods and pilots ending in the next 7 days with Extend and Message
 * owner, and plan requests waiting with their age. The message is written in the owner's language (Arabic here, in
 * an English console), WhatsApp only when the owner agreed, and it is logged before anything opens.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { ComingUp } from './ComingUp';
import type { ComingUp as Data, EndingSalon } from './overviewApi';

const DAY = 24 * 60 * 60 * 1000;
const ending = (s: Partial<EndingSalon>): EndingSalon => ({
  business_id: 'b-1',
  name: 'Palm Salon',
  code: 'palm22',
  timezone: 'Asia/Dubai',
  status: 'free',
  ends_on: '2026-11-28',
  days_left: 3,
  owner_name: 'Omar',
  email: 'owner@palm.test',
  whatsapp: '+971 50 123 4567',
  language: 'ar',
  contacted_at: null,
  ...s,
});
const mockData: Data = {
  ending: [
    ending({}),
    ending({ business_id: 'b-2', name: 'Cedar Cuts', code: 'cedarcuts', status: 'pilot', days_left: 0, ends_on: '2026-11-25', whatsapp: null, language: 'en', owner_name: null }),
  ],
  requests: [
    {
      business_id: 'b-3',
      name: 'Blue Comb',
      code: 'bluecomb',
      timezone: 'Asia/Dubai',
      first_asked_at: new Date(Date.now() - 35.5 * DAY).toISOString(),
      last_asked_at: new Date(Date.now() - 3 * DAY).toISOString(),
      waiting_days: 35,
      times: 2,
      months: 12,
    },
  ],
};
const mockLog = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: () => 'mail-1' }));
let mockLogError: Error | null = null;
jest.mock('./overviewApi', () => ({
  useComingUp: () => ({ data: mockData, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useLogContact: () => ({
    mutateAsync: async (v: unknown) => {
      mockLog(v);
      if (mockLogError) throw mockLogError;
    },
    isPending: false,
    error: mockLogError,
  }),
}));
const mockSend = jest.fn();
let mockMails = { to: 'owner@palm.test' as string | null, marketing_ok: false, left: 20, messages: [] };
jest.mock('./ownerMessagesApi', () => ({
  useOwnerMails: () => ({ data: mockMails, error: null }),
  useSendOwnerMail: () => ({ mutate: (v: unknown, o: { onSuccess: () => void }) => { mockSend(v); o.onSuccess(); }, reset: jest.fn(), isPending: false, error: null }),
}));
jest.mock('@/ui/BottomSheet', () => ({
  BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? children : null),
}));

warmUpRendering();

let opened: string[] = [];
beforeEach(() => {
  opened = [];
  mockLog.mockReset();
  mockSend.mockReset();
  mockLogError = null;
  mockMails = { to: 'owner@palm.test', marketing_ok: false, left: 20, messages: [] };
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url: string) => {
    opened.push(url);
    return true;
  });
});

async function show(onOpenSalon = jest.fn()) {
  // No clean-up timers (gcTime), so the test run can end.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await renderInApp(
    <QueryClientProvider client={client}>
      <ComingUp onOpenSalon={onOpenSalon} />
    </QueryClientProvider>,
  );
  return onOpenSalon;
}

it('lists what ends soon and the plan requests waiting, each opening its salon', async () => {
  const onOpenSalon = await show();
  expect(screen.getByText('Free Periods And Pilots Ending In The Next 7 Days: 2')).toBeTruthy();
  expect(screen.getByTestId('console-ending-palm22')).toHaveTextContent(/In Free Period · ends 28 Nov 2026, in 3 days/);
  expect(screen.getByTestId('console-ending-palm22')).toHaveTextContent(/Omar · العربية/);
  expect(screen.getByTestId('console-ending-palm22')).toHaveTextContent(/WhatsApp \+971 50 123 4567 \(agreed\)/);
  expect(screen.getByTestId('console-ending-cedarcuts')).toHaveTextContent(/Pilot · ends today/);
  expect(screen.getByTestId('console-request-bluecomb')).toHaveTextContent(/waiting 35 days · 12 Months · asked 2 times/);
  await fireEvent.press(screen.getByTestId('console-extend-palm22'));
  expect(onOpenSalon).toHaveBeenLastCalledWith('palm22');
  await fireEvent.press(screen.getByTestId('console-request-bluecomb'));
  expect(onOpenSalon).toHaveBeenLastCalledWith('bluecomb');
});

it('writes to the owner in their language, logs it, then opens WhatsApp', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('console-message-palm22'));
  await waitFor(() => expect(screen.getByTestId('console-message-text').props.value).toMatch(/مرحبًا/));
  expect(screen.getByTestId('console-message-text').props.value).toMatch(/Palm Salon/);
  expect(screen.getByTestId('console-message-sheet')).toHaveTextContent(/To the owner of Palm Salon, in العربية/);
  await act(async () => fireEvent.press(screen.getByTestId('console-message-whatsapp')));
  expect(mockLog).toHaveBeenCalledWith({ business: 'b-1', channel: 'whatsapp' });
  expect(opened).toHaveLength(1);
  expect(opened[0]).toMatch(/^https:\/\/wa\.me\/971501234567\?text=/);
  expect(decodeURIComponent(opened[0]!.split('text=')[1]!)).toMatch(/Saloqo/);
});

it('no WhatsApp without the owner’s OK: an email from the team, asked about once more, with the words as they were changed', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('console-message-cedarcuts'));
  await waitFor(() => expect(screen.getByTestId('console-message-text').props.value).toMatch(/^Hello,/));
  expect(screen.queryByTestId('console-message-whatsapp')).toBeNull();
  expect(screen.getByTestId('console-mail-from')).toHaveTextContent(/Team Saloqo <hello@saloqo\.com>/);
  expect(screen.getByTestId('console-mail-no-marketing')).toBeTruthy();
  expect(screen.getByTestId('console-mail-left')).toHaveTextContent('Emails left today: 20 of 20');
  await fireEvent.changeText(screen.getByTestId('console-message-text'), 'Hello, your pilot ends today.');
  await fireEvent.press(screen.getByTestId('console-message-email'));
  // Nothing went yet: the address and the subject are shown first.
  expect(mockSend).not.toHaveBeenCalled();
  expect(screen.getByTestId('console-mail-sure')).toHaveTextContent(/owner@palm\.test.*Your Saloqo pilot ends on 25 November 2026/s);
  await act(async () => fireEvent.press(screen.getByTestId('console-mail-yes')));
  expect(mockSend).toHaveBeenCalledWith({
    id: 'mail-1',
    business: 'b-2',
    to: 'owner@palm.test',
    subject: 'Your Saloqo pilot ends on 25 November 2026',
    body: 'Hello, your pilot ends today.',
  });
  expect(opened).toHaveLength(0);
});

it('a mistyped address is pointed out; with 20 emails sent today only copying is left', async () => {
  mockMails = { to: 'omar@gami.com', marketing_ok: true, left: 0, messages: [] };
  await show();
  await fireEvent.press(screen.getByTestId('console-message-cedarcuts'));
  await waitFor(() => expect(screen.getByTestId('console-email-typo')).toHaveTextContent(/It may be omar@gmail\.com/));
  expect(screen.queryByTestId('console-mail-no-marketing')).toBeNull();
  expect(screen.getByTestId('console-message-email')).toBeDisabled();
  expect(screen.getByTestId('console-mail-left')).toHaveTextContent(/20 emails were sent today/);
  expect(screen.getByTestId('console-message-copy')).toBeEnabled();
});

it('if it cannot be logged, nothing opens', async () => {
  mockLogError = new Error('not_allowed');
  await show();
  await fireEvent.press(screen.getByTestId('console-message-palm22'));
  await waitFor(() => expect(screen.getByTestId('console-message-whatsapp')).toBeTruthy());
  await act(async () => fireEvent.press(screen.getByTestId('console-message-whatsapp')));
  expect(mockLog).toHaveBeenCalled();
  expect(opened).toHaveLength(0);
});
