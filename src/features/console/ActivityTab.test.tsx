/**
 * Console → Activity (still-open brief of 29 Nov 2026, Part 3.1): platform events only, each with its kind; the
 * filter asks the server for one kind at a time. Every time is Dubai's, also for a salon elsewhere. Made-up salons.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { ActivityTab } from './HistoryTabs';

const mockUseActivity = jest.fn();
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  useActivity: (business: string | null, kind: string | null) => mockUseActivity(business, kind),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

const at = '2026-11-30T06:30:00Z';
const rows = [
  { id: 'a:1', kind: 'sign_in', business_id: 'p', salon: 'Palm Salon', actor: 'Rania', summary: 'Signed in (web)', created_at: at, timezone: 'Asia/Dubai' },
  { id: 'p:2', kind: 'payment', business_id: 'p', salon: 'Palm Salon', actor: 'Deleted user', summary: 'Payment: 3 month(s), AED 297.00', created_at: at, timezone: 'America/New_York' },
  { id: 'u:3', kind: 'signup', business_id: null, salon: null, actor: 'Omar', summary: 'New account', created_at: at, timezone: null },
];

warmUpRendering();

beforeEach(() => {
  mockUseActivity.mockReset();
  mockUseActivity.mockReturnValue({ data: rows, isPending: false, isError: false, error: null, refetch: jest.fn() });
});

it('shows each platform event with its kind, salon, who and when', async () => {
  await renderInApp(<ActivityTab salon={null} onClear={jest.fn()} />);
  expect(mockUseActivity).toHaveBeenLastCalledWith(null, null);
  expect(screen.getByTestId('console-activity-sign_in')).toHaveTextContent(/^Signed in \(web\)Sign-ins · Palm Salon · Rania · 30 Nov 2026 · 10:30$/);
  expect(screen.getByTestId('console-activity-payment')).toHaveTextContent(/Payments · Palm Salon · Deleted user · 30 Nov 2026 · 10:30$/);
  expect(screen.getByTestId('console-activity-signup')).toHaveTextContent(/^New accountSign-ups · Omar · 30 Nov 2026 · 10:30$/);
});

it('asks the server for one kind at a time, and for all again', async () => {
  await renderInApp(<ActivityTab salon={{ id: 'p', name: 'Palm Salon' }} onClear={jest.fn()} />);
  expect(mockUseActivity).toHaveBeenLastCalledWith('p', null);
  await act(async () => fireEvent.press(screen.getByTestId('console-activity-kind-payment')));
  expect(mockUseActivity).toHaveBeenLastCalledWith('p', 'payment');
  await act(async () => fireEvent.press(screen.getByTestId('console-activity-kind-all')));
  expect(mockUseActivity).toHaveBeenLastCalledWith('p', null);
  for (const kind of ['Sign-ups', 'Sign-ins', 'Salons', 'Plans', 'Payments', 'Support', 'Errors']) expect(screen.getByText(kind)).toBeTruthy();
});

it('an error is never cut off: who called is at its end (owner, 26 Dec 2026)', async () => {
  const summary = `Refused a card request without a signature, so not from Creem (safe) · ${'x'.repeat(120)} · says live`;
  mockUseActivity.mockReturnValue({
    data: [{ id: 'h:1', kind: 'error', business_id: null, salon: null, actor: null, summary, created_at: at, timezone: null }, rows[0]],
    isPending: false, isError: false, error: null, refetch: jest.fn(),
  });
  await renderInApp(<ActivityTab salon={null} onClear={jest.fn()} />);
  expect(screen.getByText(summary)).toHaveProp('numberOfLines', 12);
  expect(screen.getByText('Signed in (web)')).toHaveProp('numberOfLines', 2);
});
