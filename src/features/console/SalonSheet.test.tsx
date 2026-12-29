/**
 * A salon's sheet in Console → Salons (owner's brief, Part C). C3: WhatsApp (only with the owner's OK) and email,
 * the note in the owner's language with the salon's name, logged before it opens.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SalonSheet } from './SalonSheet';
import { testSalon } from './testSalon';

const base = testSalon;

const mockLog = jest.fn();
jest.mock('./overviewApi', () => ({
  useLogContact: () => ({ mutateAsync: async (v: unknown) => mockLog(v), isPending: false, error: null }),
}));
let mockMails: Record<string, unknown> = {};
jest.mock('./ownerMessagesApi', () => ({
  useOwnerMails: () => ({ data: mockMails, error: null }),
  useSendOwnerMail: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
}));
const mockCopy = jest.fn();
jest.mock('@/lib/copyText', () => ({ copyText: async (v: string) => mockCopy(v) }));
const mockPlan = jest.fn();
jest.mock('@/features/plan/api', () => ({ useAdminPlanAction: () => ({ mutate: (v: unknown) => mockPlan(v), isPending: false, error: null }) }));
jest.mock('./api', () => ({
  useCloseSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useSetTestSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useTestSalons: () => ({ data: new Set() }),
}));
jest.mock('./AccessForm', () => ({ AccessForm: () => null }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('./pricesApi', () => ({
  ...jest.requireActual('./pricesApi'),
  useSalonPrices: () => ({
    isPending: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
    data: { currency: 'AED', lengths: [{ months: 1, total_minor: 5000 }], request: null },
  }),
}));
const mockReopen = jest.fn();
jest.mock('./salonApi', () => ({
  useAnswerRequest: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useReopenSalon: () => ({ mutate: (v: unknown) => mockReopen(v), isPending: false, error: null }),
}));

warmUpRendering();

const show = (salon: AdminSalon) =>
  renderInApp(
    <QueryClientProvider client={new QueryClient()}>
      <SalonSheet salon={salon} closed={false} onDone={jest.fn()} onHistory={jest.fn()} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockMails = { to: 'layla@palm.test', marketing_ok: false, left: 20, messages: [] };
});

it('WhatsApp, as the owner agreed: logged, then WhatsApp opens with the note naming the salon (C3)', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await show(base);
  expect(screen.getByTestId('console-contact-owner')).toHaveTextContent(/OK to WhatsApp \+971501234567 since 20 Oct 2026/);
  await waitFor(() => expect(screen.getByTestId('console-message-text').props.value).toMatch(/Hello Layla,.*This is Team Saloqo, writing about Palm Salon\./s));
  await act(async () => fireEvent.press(screen.getByTestId('console-message-whatsapp')));
  expect(mockLog).toHaveBeenCalledWith({ business: 'b-1', channel: 'whatsapp', about: 'general' });
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/971501234567\?text=Hello%20Layla%2C/));
});

it('no WhatsApp OK: email only; copying is the spare, and is logged (C3)', async () => {
  await show({ ...base, whatsapp: null, whatsapp_ok_at: null, contacted_at: '2026-11-25T08:00:00Z' });
  expect(screen.getByTestId('console-contact-last')).toHaveTextContent('Last message opened 25 Nov 2026');
  await waitFor(() => expect(screen.getByTestId('console-mail-subject').props.value).toBe('Palm Salon on Saloqo'));
  expect(screen.queryByTestId('console-message-whatsapp')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('console-message-copy')));
  expect(mockLog).toHaveBeenCalledWith({ business: 'b-1', channel: 'email', about: 'general' });
  expect(mockCopy).toHaveBeenCalledWith(expect.stringMatching(/Team Saloqo$/));
});

it('the size of the salon at the top, and what became of each email', async () => {
  const mail = { to: 'layla@palm.test', subject: 'About your salon', body: 'Hello Layla', language: 'en', reason: null, state_at: '2026-12-29T10:00:00Z', created_at: '2026-12-29T09:59:00Z' };
  mockMails = { to: 'layla@palm.test', marketing_ok: true, left: 18, messages: [{ ...mail, id: 'm-2', state: 'handed' }, { ...mail, id: 'm-1', state: 'bounced', reason: 'The mailbox does not exist' }] };
  await show({ ...base, branches: 2, staff: 3 });
  expect(screen.getByTestId('console-salon-counts')).toHaveTextContent('Branches: 2 · Logins: 4 (the owner and staff: 3)');
  expect(screen.getByTestId('console-mail-handed')).toHaveTextContent(/Handed over\. Not known yet if it arrived\./);
  expect(screen.getByTestId('console-mail-bounced')).toHaveTextContent(/Came back.*The mailbox does not exist/s);
});

it('the amount that arrived is typed; the list price only stands beside it', async () => {
  await show(base);
  expect(screen.getByTestId('admin-amount').props.value).toBe('');
  expect(screen.getByTestId('admin-list-price')).toHaveTextContent('List price: AED 50.00');
  expect(screen.getByTestId('admin-activate')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('admin-use-price'));
  expect(screen.getByTestId('admin-activate')).toBeEnabled();
  await act(async () => fireEvent.press(screen.getByTestId('admin-activate')));
  expect(mockPlan).toHaveBeenCalledWith(expect.objectContaining({ amount_minor: 5000 }));
});

it('a waiting plan request is answered on its own card; without one, the payment form as before (C4)', async () => {
  await show(base);
  expect(screen.queryByTestId('console-request')).toBeNull();
  expect(screen.getByTestId('admin-activate')).toBeTruthy();
  await show({ ...base, requested_at: '2026-11-20T08:00:00Z', requested_months: 1, request_first_at: '2026-11-20T08:00:00Z', request_times: 1 });
  expect(screen.getByTestId('console-request')).toBeTruthy();
  expect(screen.getByTestId('console-answer-decline')).toBeTruthy();
});

it('a closed salon is reopened with a reason, not closed again; a deleted owner’s salon cannot be (C5)', async () => {
  const closed: AdminSalon = { ...base, status: 'closed', closed_at: '2026-11-20T08:00:00Z', close_note: 'Asked to stop' };
  await show(closed);
  expect(screen.queryByTestId('console-close-salon')).toBeNull();
  expect(screen.getByTestId('console-reopen-salon')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-reopen-reason'), 'The owner paid again');
  await act(async () => fireEvent.press(screen.getByTestId('console-reopen-salon')));
  expect(mockReopen).toHaveBeenCalledWith({ business: 'b-1', reason: 'The owner paid again' });
  await show({ ...closed, owner_deleted_at: '2026-11-20T08:00:00Z' });
  expect(screen.queryByTestId('console-reopen-salon')).toBeNull();
  expect(screen.getByTestId('console-reopen-none')).toHaveTextContent('The owner deleted their account, so this salon cannot be reopened.');
});

it('an owner that cannot be reached says so; a deleted owner has no contact section (C3)', async () => {
  await show({ ...base, whatsapp: null, email: null });
  expect(screen.getByTestId('console-message-none')).toHaveTextContent('No email or WhatsApp to reach the owner');
  await show({ ...base, owner_deleted_at: '2026-11-03T10:00:00Z', whatsapp: null, email: null });
  expect(screen.queryByTestId('console-contact-owner')).toBeNull();
});
