/**
 * Console → Settings → Prices (still-open brief of 29 Nov 2026, Part 2.1): the list per currency, a currency not on it,
 * editing one currency (6 and 12 months filled from the monthly price), a reason before saving, and AED and USD that
 * cannot be taken off. The server checks and logs each change (supabase/tests/105_price_list.test.sql).
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { PricesCard } from './PricesCard';

const mockSave = jest.fn();
const lengths = (b: number, l: number) => [
  { months: 1, branch_minor: b, login_minor: l },
  { months: 6, branch_minor: Math.round(b * 5.4), login_minor: Math.round(l * 5.4) },
  { months: 12, branch_minor: b * 10, login_minor: l * 10 },
];
jest.mock('./pricesApi', () => ({
  ...jest.requireActual('./pricesApi'),
  useAdminPriceList: () => ({
    isPending: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
    data: [
      { currency: 'AED', lengths: lengths(5000, 1000), changed_at: null, salons: 12 },
      { currency: 'USD', lengths: lengths(1399, 299), changed_at: null, salons: 3 },
      { currency: 'QAR', lengths: null, changed_at: null, salons: 2 },
      { currency: 'SAR', lengths: lengths(5000, 1000), changed_at: null, salons: 1 },
    ],
  }),
  useSetPrice: () => ({
    mutate: (v: unknown, o?: { onSuccess?: () => void }) => {
      mockSave(v);
      o?.onSuccess?.();
    },
    isPending: false,
    error: null,
  }),
}));
jest.mock('@/features/plan/api', () => ({
  usePublicPrices: () => ({ data: { included_people: 4 } }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

beforeEach(() => mockSave.mockReset());

it('lists each currency: its three lengths, or that it is not on the list, and the salons using it', async () => {
  await renderInApp(<PricesCard />);
  expect(screen.getByTestId('console-price-AED-6')).toHaveTextContent(
    /^6 months: AED.270\.00 a branch · AED.54\.00 each extra login$/,
  );
  expect(screen.getByTestId('console-price-QAR')).toHaveTextContent(
    /Not on the list: salons using it are billed in USD/,
  );
  expect(screen.getByTestId('console-price-QAR')).toHaveTextContent(/Open salons using QAR: 2/);
  expect(screen.getByText(/after the 4 a branch includes/)).toBeTruthy();
});

it('prices a currency: 6 and 12 months from the monthly price, saved with a reason', async () => {
  await renderInApp(<PricesCard />);
  await act(async () => fireEvent.press(screen.getByTestId('console-price-edit-QAR')));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-price-1-branch'), '50'));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-price-1-login'), '10'));
  await act(async () => fireEvent.press(screen.getByTestId('console-price-fill')));
  expect(screen.getByTestId('console-price-save')).toBeDisabled();
  await act(async () =>
    fireEvent.changeText(screen.getByTestId('console-price-reason'), 'Qatar launch'),
  );
  await act(async () => fireEvent.press(screen.getByTestId('console-price-save')));
  expect(mockSave).toHaveBeenCalledWith({
    currency: 'QAR',
    reason: 'Qatar launch',
    lengths: [
      { months: 1, branch_minor: 5000, login_minor: 1000 },
      { months: 6, branch_minor: 27000, login_minor: 5400 },
      { months: 12, branch_minor: 50000, login_minor: 10000 },
    ],
  });
  expect(screen.queryByTestId('console-price-form-QAR')).toBeNull();
});

it('AED always has prices: no "take off the list"', async () => {
  await renderInApp(<PricesCard />);
  await act(async () => fireEvent.press(screen.getByTestId('console-price-edit-AED')));
  expect(screen.queryByTestId('console-price-remove')).toBeNull();
  expect(screen.getByText(/AED and USD always have prices/)).toBeTruthy();
});

it('another currency can be taken off the list, with a reason', async () => {
  await renderInApp(<PricesCard />);
  await act(async () => fireEvent.press(screen.getByTestId('console-price-edit-SAR')));
  expect(screen.getByTestId('console-price-remove')).toBeDisabled();
  await act(async () =>
    fireEvent.changeText(screen.getByTestId('console-price-reason'), 'Not selling there yet'),
  );
  await act(async () => fireEvent.press(screen.getByTestId('console-price-remove')));
  expect(mockSave).toHaveBeenCalledWith({
    currency: 'SAR',
    lengths: null,
    reason: 'Not selling there yet',
  });
});
