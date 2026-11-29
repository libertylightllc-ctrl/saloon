/**
 * Turning billing on (still-open brief of 29 Nov 2026, Part 2.5): first who would lose access today, by name; 14 days'
 * notice is the default; "Switch on now" waits for BILLING typed. Made-up salons.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { BillingPreview } from './billingOnApi';
import { BillingSwitchOn } from './BillingSwitchOn';

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
const mockTurnOn = jest.fn();
let mockPreview: BillingPreview;
jest.mock('./billingOnApi', () => ({
  ...jest.requireActual('./billingOnApi'),
  useBillingPreview: () => ({ data: mockPreview, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useTurnBillingOn: () => ({ mutate: mockTurnOn, reset: jest.fn(), isPending: false, error: null }),
}));

const names = ['Blue Comb', 'Cedar Cuts', 'Oak Fade', 'Palm Salon', 'Pearl Cuts', 'Reef Barbers', 'Sand Studio'];
const preview = (count: number): BillingPreview => ({
  billing_enabled: false,
  notice_days: 14,
  notice_until: '2026-12-13',
  count,
  test_count: 2,
  salons: names.slice(0, count).map((name, i) => ({ name, code: `s${i}` })),
});

warmUpRendering();

it('names who would lose access, gives 14 days’ notice by default, and asks for BILLING to switch on now', async () => {
  mockPreview = preview(7);
  await renderInApp(<BillingSwitchOn onDone={jest.fn()} onCancel={jest.fn()} />);
  expect(screen.getByTestId('console-billing-lose')).toHaveTextContent(
    '7 salons will lose access today: Blue Comb, Cedar Cuts, Oak Fade, Palm Salon, Pearl Cuts and 2 more',
  );
  expect(screen.getByText('Test salons too: 2.')).toBeTruthy();
  expect(screen.getByText(/free time until 13 Dec 2026/)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('console-billing-yes')));
  expect(mockTurnOn).toHaveBeenLastCalledWith({ way: 'notice', confirm: '' }, expect.anything());

  await act(async () => fireEvent.press(screen.getByLabelText('Switch on now')));
  expect(screen.getByTestId('console-billing-yes')).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-billing-type'), 'billing'));
  expect(screen.getByTestId('console-billing-yes')).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-billing-type'), 'BILLING'));
  await act(async () => fireEvent.press(screen.getByTestId('console-billing-yes')));
  expect(mockTurnOn).toHaveBeenLastCalledWith({ way: 'now', confirm: 'BILLING' }, expect.anything());
});

it('nobody would lose access: it says so', async () => {
  mockPreview = { ...preview(0), test_count: 0 };
  await renderInApp(<BillingSwitchOn onDone={jest.fn()} onCancel={jest.fn()} />);
  expect(screen.getByTestId('console-billing-lose')).toHaveTextContent(/^No salon loses access today/);
  expect(screen.queryByText(/Test salons too/)).toBeNull();
});
