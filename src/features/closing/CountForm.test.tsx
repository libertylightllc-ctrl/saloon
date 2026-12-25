/** Counting the drawer: what is asked before an empty drawer or a big difference is sent (A–Z check, 25 Dec 2026, point 3). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { ClosingPreview } from './api';
import { CountForm } from './CountForm';

type Sent = Record<string, unknown>;
const mockSent: Sent[] = [];
let mockRole = 'manager';
/** What the database expects in the drawer; with the blind count the app does not know it. */
let mockExpected = 120_911;
// The same rules as submit_cash_count (migration 224).
const mockAnswer = (p: Sent) => {
  mockSent.push(p);
  const count = p.counted_cash_minor as number;
  const off = count - mockExpected;
  if (!p.submit) return null;
  if (count === 0 && mockExpected > 0 && !p.empty_confirmed) return 'empty_drawer_check';
  if (Math.abs(off) >= 10_000 && p.counted_again_minor !== count) return 'count_again';
  return null;
};
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? children : null) }));
jest.mock('@/lib/supabase', () => ({
  asJson: (x: unknown) => x,
  supabase: { rpc: async (_fn: string, { p }: { p: Sent }) => { const code = mockAnswer(p); return code ? { data: null, error: { message: code } } : { data: {}, error: null }; } },
}));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b' }, branch: { id: 'br' }, member: { id: 'm', display_name: 'Noor' }, role: mockRole, employeeId: null }),
}));
jest.mock('@/features/controls/api', () => ({ useControls: () => ({ data: { cash_reason_minor: 500, cash_big_minor: 10_000 } }) }));

warmUpRendering();
let client: QueryClient;
afterEach(() => client.clear());

const open = async (expected: number | null, role = 'manager') => {
  mockSent.length = 0;
  mockRole = role;
  client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  const preview = { business_date: '2026-12-21', is_today: true, blind: expected === null, expected_cash_minor: expected, closing: null } as unknown as ClosingPreview;
  await renderInApp(
    <QueryClientProvider client={client}>
      <CountForm preview={preview} />
    </QueryClientProvider>,
  );
};
const type = (id: string, text: string) => act(async () => void fireEvent.changeText(screen.getByTestId(id), text));
const press = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));
const last = () => mockSent[mockSent.length - 1];

it('an empty drawer with a lot expected: confirmed empty, counted again, the amount confirmed with a reason in words', async () => {
  await open(120_911);
  await type('closing-counted', '0');
  await type('closing-reason', '1209.11');
  await press('closing-confirm');
  // Numbers alone are no reason.
  expect(screen.getByText('Write it in words, not only numbers or signs.')).toBeTruthy();
  await press('closing-submit');
  expect(mockSent).toHaveLength(0);
  await type('closing-reason', 'Cash went to the bank');
  await press('closing-submit');
  expect(screen.getByTestId('closing-check-empty')).toHaveTextContent(/You counted .*0\.00, but .*1,209\.11 should be in the drawer/);
  await press('closing-check-empty-yes');
  await type('closing-second-count', '0');
  await press('closing-check-next');
  expect(screen.getByTestId('closing-check-amount')).toHaveTextContent(/1,209\.11 Is Missing$/);
  expect(screen.getByTestId('closing-check-note')).toHaveTextContent(/only the owner can approve/);
  expect(mockSent).toHaveLength(0);
  await press('closing-check-send');
  await waitFor(() => expect(mockSent).toHaveLength(1));
  expect(last()).toMatchObject({ counted_cash_minor: 0, empty_confirmed: true, counted_again_minor: 0, difference_minor: -120_911, first_count_minor: null, reason: 'Cash went to the bank', submit: true, approve: false });
  await waitFor(() => expect(screen.queryByTestId('closing-check-confirm')).toBeNull());
});

it('a second count that says something else is counted once more, and the first is sent along', async () => {
  await open(120_911, 'owner');
  await type('closing-counted', '900');
  await type('closing-reason', 'Change given twice');
  await press('closing-confirm');
  await press('closing-approve');
  await type('closing-second-count', '1000');
  await press('closing-check-next');
  expect(screen.getByTestId('closing-check-again-text')).toHaveTextContent(/first .*900\.00, now .*1,000\.00\. Count once more/);
  await type('closing-second-count', '1000');
  await press('closing-check-next');
  expect(screen.getByTestId('closing-check-note')).toHaveTextContent(/stay in this day’s record/);
  await press('closing-check-send');
  await waitFor(() => expect(mockSent).toHaveLength(1));
  expect(last()).toMatchObject({ counted_cash_minor: 100_000, counted_again_minor: 100_000, first_count_minor: 90_000, difference_minor: -20_911, approve: true });
});

it('a second count that fits is sent at once', async () => {
  await open(120_911);
  await type('closing-counted', '120');
  await type('closing-reason', 'Typed too fast');
  await press('closing-confirm');
  await press('closing-submit');
  await type('closing-second-count', '1209.11');
  await press('closing-check-next');
  await waitFor(() => expect(mockSent).toHaveLength(1));
  expect(last()).toMatchObject({ counted_cash_minor: 120_911, first_count_minor: 12_000, difference_minor: null });
});

it('a small difference asks nothing more, and a draft never does', async () => {
  await open(120_911);
  await type('closing-counted', '1200');
  await type('closing-reason', 'Coins short');
  await press('closing-confirm');
  await press('closing-submit');
  await waitFor(() => expect(mockSent).toHaveLength(1));
  expect(screen.queryByTestId('closing-check-again')).toBeNull();
  await type('closing-counted', '0');
  await press('closing-save-draft');
  await waitFor(() => expect(mockSent).toHaveLength(2));
  expect(last()).toMatchObject({ submit: false, counted_cash_minor: 0 });
  expect(screen.queryByTestId('closing-check-empty')).toBeNull();
});

it('blind count: the database asks, and the amount is never shown', async () => {
  await open(null, 'cashier');
  await type('closing-counted', '0');
  await type('closing-reason', 'Nothing in it');
  await press('closing-confirm');
  await press('closing-submit');
  await waitFor(() => expect(screen.getByTestId('closing-check-empty')).toHaveTextContent(/there should be cash in the drawer/));
  await press('closing-check-empty-yes');
  await waitFor(() => expect(screen.getByTestId('closing-check-again')).toBeTruthy());
  await type('closing-second-count', '0');
  await press('closing-check-next');
  await waitFor(() => expect(mockSent).toHaveLength(3));
  expect(last()).toMatchObject({ empty_confirmed: true, counted_again_minor: 0, difference_minor: null });
  expect(screen.queryByText(/1,209\.11/)).toBeNull();
});

it('closing the question leaves the error with what to do under the form', async () => {
  await open(null, 'cashier');
  await type('closing-counted', '0');
  await press('closing-confirm');
  await press('closing-submit');
  await waitFor(() => expect(screen.getByTestId('closing-check-empty')).toBeTruthy());
  await press('closing-check-recount');
  expect(screen.getByText(/The count is 0, but there should be cash in the drawer/)).toBeTruthy();
  // Another count starts afresh.
  await type('closing-counted', '1209.11');
  await press('closing-submit');
  await waitFor(() => expect(last()).toMatchObject({ counted_cash_minor: 120_911, empty_confirmed: false }));
});
