/** Console → "Emails To Owners" (owner, 2 Jan 2027): what became of each email, the problems first, never an address. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { OwnerEmails, type OwnerEmailRow } from './OwnerEmails';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) } }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null, SheetModal: () => null }));
jest.mock('./zone', () => ({ useConsoleTime: () => ({ at: (s: string) => `at ${s.slice(0, 10)}` }) }));

const row = (v: Partial<OwnerEmailRow>): OwnerEmailRow => ({
  id: String(Math.random()),
  kind: 'plan_ending',
  salon: 'Palm Salon',
  code: 'PALM1',
  days: 14,
  created_at: '2027-01-09T05:27:00Z',
  sent_at: null,
  tries: 0,
  why: null,
  status: 'waiting',
  reason: null,
  ...v,
});
const show = async (rows: OwnerEmailRow[]) => {
  mockRpc.mockResolvedValue({ data: rows, error: null });
  await renderInApp(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <OwnerEmails />
    </QueryClientProvider>,
  );
};

warmUpRendering();

it('says nothing was sent yet', async () => {
  await show([]);
  expect(await screen.findByText('No email to an owner yet.')).toBeTruthy();
});

it('shows sent, trying again and not sent, with the salon and why', async () => {
  await show([
    row({ status: 'not_sent', reason: 'unclear', tries: 2, why: 'the email service could not be reached', days: 3 }),
    row({ status: 'trying', tries: 1, why: 'the email service answered 503' }),
    row({ status: 'sent', sent_at: '2027-01-09T05:30:00Z', tries: 1 }),
    row({ status: 'not_needed', reason: 'changed', salon: null, code: null, kind: 'setup_reminder', days: null }),
  ]);
  for (const s of ['Not Sent', 'Trying Again', 'Sent', 'Not Needed']) expect(await screen.findByText(s)).toBeTruthy();
  expect(screen.getByText('It is not clear if it arrived, so it was not sent again.')).toBeTruthy();
  expect(screen.getByText('the email service answered 503')).toBeTruthy();
  expect(screen.getByText('Plan ends · 3 days before the end')).toBeTruthy();
  expect(screen.getByText('Sent at 2027-01-09')).toBeTruthy();
  expect(screen.getByText('at 2027-01-09 · Tries: 2')).toBeTruthy();
  expect(screen.getByText('No salon')).toBeTruthy();
});

it('shows five, then all', async () => {
  await show(Array.from({ length: 7 }, () => row({})));
  expect(await screen.findAllByText('Waiting')).toHaveLength(5);
  await fireEvent.press(screen.getByText('Show All (7)'));
  expect(screen.getAllByText('Waiting')).toHaveLength(7);
});
