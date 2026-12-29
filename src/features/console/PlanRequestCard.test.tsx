/**
 * A waiting plan request on a salon's card (owner's brief C4): how long it has waited, and its three answers —
 * switch on the plan, offer a pilot or free time, or decline with a message to the owner.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { PlanRequestCard } from './PlanRequestCard';
import { testSalon } from './testSalon';

const mockAnswer = jest.fn();
jest.mock('./salonApi', () => ({
  useAnswerRequest: () => ({
    mutate: (v: unknown, o?: { onSuccess?: () => void }) => {
      mockAnswer(v);
      o?.onSuccess?.();
    },
    isPending: false,
    error: null,
  }),
}));
jest.mock('@/features/plan/api', () => ({ useAdminPlanAction: () => ({ mutate: jest.fn(), isPending: false, error: null }) }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
// The salon's prices (Part 2.1): AED 50 / 270 / 500 now; the waiting request was for 6 months at AED 250.
jest.mock('./pricesApi', () => ({
  ...jest.requireActual('./pricesApi'),
  useSalonPrices: () => ({
    isPending: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
    data: {
      currency: 'AED',
      lengths: [
        { months: 1, total_minor: 5000 },
        { months: 6, total_minor: 27000 },
        { months: 12, total_minor: 50000 },
      ],
      request: { months: 6, amount_minor: 25000, currency: 'AED' },
    },
  }),
}));

warmUpRendering();

const asked = {
  ...testSalon,
  requested_at: '2026-11-20T08:00:00Z',
  requested_months: 6,
  request_note: 'Card please',
  request_first_at: '2026-11-10T08:00:00Z',
  request_times: 2,
};
const now = Date.parse('2026-11-28T09:00:00Z');
const onDone = jest.fn();
const show = () => renderInApp(<PlanRequestCard salon={asked} onDone={onDone} now={now} />);

beforeEach(() => {
  mockAnswer.mockReset();
  onDone.mockReset();
});

it('says what was asked, how long it has waited since first sent, and opens on the payment form', async () => {
  await show();
  expect(screen.getByTestId('console-request-asked')).toHaveTextContent('Asked for 6 months. Card please');
  expect(screen.getByTestId('console-request-waiting')).toHaveTextContent('waiting 18 days · asked 2 times');
  expect(screen.getByTestId('admin-activate')).toBeTruthy();
});

it('shows the price the owner was given when asking (new prices apply to new periods only); the amount is typed', async () => {
  await show();
  expect(screen.getByTestId('admin-list-price')).toHaveTextContent(/AED.250\.00/);
  expect(screen.getByTestId('admin-activate')).toBeDisabled();
  await act(async () => fireEvent.press(screen.getByText('12 Months')));
  expect(screen.getByTestId('admin-list-price')).toHaveTextContent(/AED.500\.00/);
  await act(async () => fireEvent.press(screen.getByTestId('admin-use-price')));
  expect(screen.getByTestId('admin-activate')).toHaveTextContent(/AED.500\.00/);
});

it('offers a pilot of the days typed, with the message, and the owner is told', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-offer')));
  expect(screen.queryByTestId('admin-activate')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('console-offer-days'), '45');
  await fireEvent.changeText(screen.getByTestId('console-answer-message'), 'Try it with us');
  expect(screen.getByText(/rest of the email is in English/)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-send')));
  expect(mockAnswer).toHaveBeenCalledWith({ business: 'b-1', answer: 'offer', message: 'Try it with us', access: { action: 'pilot', days: 45 } });
  expect(onDone).toHaveBeenCalled();
});

it('30 more free days instead of a pilot', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-offer')));
  await act(async () => fireEvent.press(screen.getByTestId('console-offer-free')));
  expect(screen.queryByTestId('console-offer-days')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-send')));
  expect(mockAnswer).toHaveBeenCalledWith({ business: 'b-1', answer: 'offer', message: '', access: { action: 'extend' } });
});

it('declining needs a message for the owner', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-decline')));
  const send = screen.getByTestId('console-answer-send');
  expect(send).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-answer-message'), 'Card payments are not ready yet.');
  expect(screen.getByTestId('console-answer-send')).toBeEnabled();
  await act(async () => fireEvent.press(screen.getByTestId('console-answer-send')));
  expect(mockAnswer).toHaveBeenCalledWith({ business: 'b-1', answer: 'decline', message: 'Card payments are not ready yet.' });
  expect(onDone).toHaveBeenCalled();
});
