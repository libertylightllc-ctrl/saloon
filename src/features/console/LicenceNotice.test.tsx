/**
 * The company licence on the Overview (still-open brief of 29 Nov 2026, Part 1.3): from 30 days before it expires,
 * then "expired" in red; nothing further away or with no date.
 */
import { addDays, format, parseISO } from 'date-fns';
import { screen } from '@testing-library/react-native';

import { businessDate } from '@/lib/dates';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { licenceDaysLeft, LicenceNotice } from './LicenceNotice';

let mockExpires: string | null = null;
jest.mock('@/features/company/api', () => ({
  useAdminCompany: () => ({ data: { licence_expires_on: mockExpires } }),
}));

// The bottom sheet's animation library does not load in tests; this card has none.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const inDays = (n: number) => format(addDays(parseISO(businessDate()), n), 'yyyy-MM-dd');
const shown = async (expires: string | null) => {
  mockExpires = expires;
  await renderInApp(<LicenceNotice />);
  return screen.queryByTestId('console-licence');
};

it('counts the days from Dubai’s date', () => {
  expect(licenceDaysLeft('2027-06-30', '2027-05-31')).toBe(30);
  expect(licenceDaysLeft('2027-06-30', '2027-07-02')).toBe(-2);
});

it.each([
  ['no date', null],
  ['more than 30 days away', 31],
])('shows nothing with %s', async (_, days) => {
  expect(await shown(days === null ? null : inDays(days))).toBeNull();
});

it.each([
  [30, /The company licence expires on .+ · in 30 days/],
  [1, /· in 1 day(?!s)/],
  [0, /The company licence expires today/],
])('%i days before: the date and the days left (one day as one)', async (days, text) => {
  expect(await shown(inDays(days))).toHaveTextContent(text);
});

it('once it has passed: expired', async () => {
  const card = await shown(inDays(-2));
  expect(card).toHaveTextContent(/Licence expired/);
  expect(card).toHaveTextContent(/The company licence expired on /);
});
