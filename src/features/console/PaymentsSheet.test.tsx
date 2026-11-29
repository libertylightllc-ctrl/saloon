/**
 * A refund in the console's payments (still-open brief of 29 Nov 2026, Part 2.4): the amount starts at what is left of
 * the payment, a reason is needed, never more than is left; a payment with a refund says how much and what is left.
 * Made-up salon.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { PlanPayment } from './api';
import { PaymentsSheet } from './PaymentsSheet';

const mockRefund = jest.fn();
const mockPayment: PlanPayment = {
  id: 'e-1',
  business_id: 'b-1',
  salon: 'Palm Salon',
  code: 'palm22',
  closed: false,
  test_salon: false,
  months: 1,
  amount_minor: 5000,
  currency: 'AED',
  paid_until: '2026-12-28',
  note: 'Bank transfer ref 9001',
  by_name: 'Omar',
  created_at: new Date().toISOString(),
  mark: null,
  mark_reason: null,
  marked_at: null,
  marked_by_name: null,
  counted: true,
  refunded_minor: 2000,
  method: 'bank',
};
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: unknown }) => (open ? children : null) }));
jest.mock('./api', () => ({
  usePayments: () => ({ data: [mockPayment], isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useMarkPayment: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
  useRecordRefund: () => ({ mutate: mockRefund, reset: jest.fn(), isPending: false, error: null }),
}));

warmUpRendering();

it('a part-refunded payment: what was refunded, what is left, and only up to that with a reason', async () => {
  await renderInApp(<PaymentsSheet period="month" onPeriod={jest.fn()} onClose={jest.fn()} />);
  const row = screen.getByTestId('console-payment-palm22-5000');
  expect(screen.getByText('Part refunded')).toBeTruthy();
  expect(screen.getAllByText(/Refunded AED.20\.00 · AED.30\.00 left/).length).toBe(1);
  await act(async () => fireEvent.press(row));
  const amount = screen.getByTestId('console-payment-refund-amount');
  expect(amount.props.value).toBe('30.00');
  const button = () => screen.getByTestId('console-payment-refund');
  expect(button()).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-payment-reason'), 'Closed for a week'));
  await act(async () => fireEvent.changeText(amount, '30.01'));
  await act(async () => fireEvent(amount, 'blur'));
  expect(button()).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-payment-refund-amount'), '10.00'));
  await act(async () => fireEvent(screen.getByTestId('console-payment-refund-amount'), 'blur'));
  await act(async () => fireEvent.press(button()));
  expect(mockRefund).toHaveBeenCalledWith({ id: 'e-1', amount: 1000, reason: 'Closed for a week' }, expect.anything());
});
