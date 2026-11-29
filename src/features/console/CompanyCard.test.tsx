/**
 * Console → Settings → Company (still-open brief of 29 Nov 2026, Part 1.1): starts from what is saved; a wrong email,
 * phone or TRN cannot be saved; every field goes to the database with the reason. A made-up company.
 */
import { fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { CompanyCard, emailOk, trnOk } from './CompanyCard';

const mockMutate = jest.fn();
const saved = {
  company_name: 'Cedar Labs FZ-LLC',
  company_name_ar: '',
  company_type: 'free zone company',
  company_authority: 'Example Free Zone',
  licence_number: 'CL-0001',
  licence_expires_on: '2027-06-30',
  company_address: 'Office 1, Building A',
  company_address_ar: '',
  company_trn: '',
  support_email: '',
  support_phone: '',
  support_hours: '',
};
jest.mock('@/features/company/api', () => ({
  COMPANY_FIELDS: jest.requireActual('@/features/company/api').COMPANY_FIELDS,
  useAdminCompany: () => ({ data: saved, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useSetCompany: () => ({ mutate: mockMutate, isPending: false, error: null }),
}));
// The bottom sheet's animation library does not load in tests; the date field's sheet is not opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('starts from what is saved and sends every field with the reason', async () => {
  await renderInApp(<CompanyCard />);
  expect(screen.getByTestId('console-company-company_name').props.value).toBe('Cedar Labs FZ-LLC');
  expect(screen.getByTestId('console-company-licence_number').props.value).toBe('CL-0001');

  await fireEvent.changeText(screen.getByTestId('console-company-support_email'), 'help@cedarlabs');
  expect(screen.getByText('That email address does not look right.')).toBeTruthy();
  expect(screen.getByTestId('console-company-save')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-company-support_email'), 'help@cedarlabs.example');

  await fireEvent.changeText(screen.getByTestId('console-company-company_trn'), '1234');
  expect(screen.getByText('A TRN has 15 digits.')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('console-company-company_trn'), '100-1234-5678-9012');
  expect(screen.queryByText('A TRN has 15 digits.')).toBeNull();

  await fireEvent.changeText(screen.getByTestId('console-company-support_phone'), '04 123 4567');
  expect(screen.getByText('Start with + and the country code, for example +971 4 123 4567.')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('console-company-support_phone'), '+971 4 123 4567');

  await fireEvent.changeText(screen.getByTestId('console-company-reason'), 'New licence');
  expect(screen.getByTestId('console-company-save')).not.toBeDisabled();
  await fireEvent.press(screen.getByTestId('console-company-save'));
  expect(mockMutate).toHaveBeenCalledWith(
    {
      details: { ...saved, support_email: 'help@cedarlabs.example', company_trn: '100-1234-5678-9012', support_phone: '+971 4 123 4567' },
      reason: 'New licence',
    },
    expect.anything(),
  );
});

it('takes an empty box, a TRN with spaces or dashes, and refuses the rest', () => {
  expect(emailOk('')).toBe(true);
  expect(emailOk(' help@cedarlabs.example ')).toBe(true);
  expect(emailOk('help@cedarlabs')).toBe(false);
  expect(trnOk('')).toBe(true);
  expect(trnOk('100 1234 5678 9012')).toBe(true);
  expect(trnOk('10012345678901')).toBe(false);
  expect(trnOk('1001234567890AB')).toBe(false);
});
