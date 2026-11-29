/**
 * Console → Settings → Data (still-open brief of 29 Nov 2026, Part 3.3): where the data is, how long a closed salon's
 * data is kept, what waits; changed with a reason.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { DataCard } from './DataCard';
import { retentionMonths, type DataSettings } from './privacyApi';

const mockSet = jest.fn();
let mockData: DataSettings = { retention_months: 12, region: 'Seoul, South Korea (ap-northeast-2)', closed: 4, waiting: 2, next_delete_on: '2026-12-30' };
jest.mock('./privacyApi', () => ({
  ...jest.requireActual('./privacyApi'),
  useDataSettings: () => ({ data: mockData, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useSetRetention: () => ({ mutate: (v: unknown) => mockSet(v), isPending: false, error: null }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('says where the data is, how long it is kept and what waits; a change needs a reason', async () => {
  await renderInApp(<DataCard />);
  expect(screen.getByTestId('console-data-region')).toHaveTextContent('Where it is stored: Seoul, South Korea (ap-northeast-2)');
  expect(screen.getByTestId('console-data-settings')).toHaveTextContent(/kept for 12 months after it closes/);
  expect(screen.getByTestId('console-data-waiting')).toHaveTextContent('2 salons waiting to be deleted, the first on 30 Dec 2026.');
  expect(screen.getByTestId('console-retention-save')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-retention-months'), '2');
  expect(screen.getByTestId('console-data-settings')).toHaveTextContent(/A whole number from 3 to 120/);
  await fireEvent.changeText(screen.getByTestId('console-retention-months'), '24');
  expect(screen.getByTestId('console-retention-save')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-retention-reason'), 'Our lawyer said two years');
  await act(async () => fireEvent.press(screen.getByTestId('console-retention-save')));
  expect(mockSet).toHaveBeenCalledWith({ months: 24, reason: 'Our lawyer said two years' });
});

it('nothing waiting', async () => {
  mockData = { ...mockData, waiting: 0, next_delete_on: null };
  await renderInApp(<DataCard />);
  expect(screen.getByTestId('console-data-waiting')).toHaveTextContent('No salon is waiting to be deleted.');
});

it('months from 3 to 120, whole', () => {
  expect([retentionMonths('12'), retentionMonths(' 3 '), retentionMonths('120')]).toEqual([12, 3, 120]);
  expect([retentionMonths('2'), retentionMonths('121'), retentionMonths('1.5'), retentionMonths('')]).toEqual([null, null, null, null]);
});
