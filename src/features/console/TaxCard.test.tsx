/**
 * Console → Settings → Tax (still-open brief of 29 Nov 2026, Part 2.3): registering for VAT needs the company's TRN
 * first; a rate per country (two letters, each once, 0–30%); a reason before saving. The server checks and logs each
 * change (supabase/tests/106_tax_settings.test.sql).
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { TaxSettings } from './taxApi';
import { TaxCard } from './TaxCard';

const mockSave = jest.fn();
let mockTax: TaxSettings = { vat_registered: false, trn: null, rates: [] };
jest.mock('./taxApi', () => ({
  ...jest.requireActual('./taxApi'),
  useAdminTax: () => ({ isPending: false, isError: false, error: null, refetch: jest.fn(), data: mockTax }),
  useSetTax: () => ({
    mutate: (v: unknown, o?: { onSuccess?: () => void }) => {
      mockSave(v);
      o?.onSuccess?.();
    },
    isPending: false,
    error: null,
  }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

beforeEach(() => {
  mockSave.mockReset();
  mockTax = { vat_registered: false, trn: null, rates: [{ country_code: 'AE', rate_bps: 500 }] };
});

it('without the company’s TRN: registering is off, and says where to type it', async () => {
  await renderInApp(<TaxCard />);
  expect(screen.getByTestId('console-tax-registered').props.disabled).toBe(true);
  expect(screen.getByTestId('console-tax-trn')).toHaveTextContent('No TRN yet: type it in Company above before registering.');
  expect(screen.getByTestId('console-tax-percent-0').props.value).toBe('5');
  expect(screen.getByText('United Arab Emirates')).toBeTruthy();
});

it('with the TRN: registers, adds a UK rate, and saves with a reason', async () => {
  mockTax = { ...mockTax, trn: '100200300400500' };
  await renderInApp(<TaxCard />);
  expect(screen.getByTestId('console-tax-trn')).toHaveTextContent('TRN on the invoices: 100200300400500 (from Company)');
  await act(async () => fireEvent(screen.getByTestId('console-tax-registered'), 'valueChange', true));
  await act(async () => fireEvent.press(screen.getByTestId('console-tax-add')));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-country-1'), 'gb'));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-percent-1'), '20'));
  expect(screen.getByText('United Kingdom')).toBeTruthy();
  expect(screen.getByTestId('console-tax-save')).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-reason'), 'VAT registered'));
  await act(async () => fireEvent.press(screen.getByTestId('console-tax-save')));
  expect(mockSave).toHaveBeenCalledWith({
    registered: true,
    rates: [
      { country_code: 'AE', rate_bps: 500 },
      { country_code: 'GB', rate_bps: 2000 },
    ],
    reason: 'VAT registered',
  });
});

it('a country twice or a rate above 30% cannot be saved', async () => {
  await renderInApp(<TaxCard />);
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-reason'), 'Rates'));
  await act(async () => fireEvent.press(screen.getByTestId('console-tax-add')));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-country-1'), 'AE'));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-percent-1'), '0'));
  expect(screen.getByText('Two letters, each country once')).toBeTruthy();
  expect(screen.getByTestId('console-tax-save')).toBeDisabled();
  await act(async () => fireEvent.press(screen.getByTestId('console-tax-remove-1')));
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-percent-0'), '35'));
  expect(screen.getByText('Enter a tax rate from 0 to 30%.')).toBeTruthy();
  expect(screen.getByTestId('console-tax-save')).toBeDisabled();
  await act(async () => fireEvent.changeText(screen.getByTestId('console-tax-percent-0'), '5.5'));
  await act(async () => fireEvent.press(screen.getByTestId('console-tax-save')));
  expect(mockSave).toHaveBeenCalledWith({ registered: false, rates: [{ country_code: 'AE', rate_bps: 550 }], reason: 'Rates' });
});
