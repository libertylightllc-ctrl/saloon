/**
 * "Delete salon data" on a salon's sheet (still-open brief of 29 Nov 2026, Part 3.2): only a closed salon, with a reason
 * and its code typed; while it waits, the day and "Keep data".
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import type { AdminSalon } from '@/features/plan/api';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { SalonDeletion as Waiting } from './dataApi';
import { SalonDeletion } from './SalonDeletion';
import { testSalon } from './testSalon';

let mockWaiting: Waiting | null = null;
const mockDelete = jest.fn();
const mockKeep = jest.fn();
jest.mock('./dataApi', () => ({
  useSalonDeletion: () => ({ data: mockWaiting, isLoading: false, error: null }),
  useDeleteSalonData: () => ({ mutate: (v: unknown) => mockDelete(v), reset: jest.fn(), isPending: false, error: null }),
  useKeepSalonData: () => ({ mutate: (v: unknown) => mockKeep(v), isPending: false, error: null }),
}));

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const closed: AdminSalon = { ...testSalon, status: 'closed', closed_at: '2026-11-20T08:00:00Z', close_note: 'Asked to stop' };

beforeEach(() => {
  mockWaiting = null;
  mockDelete.mockReset();
  mockKeep.mockReset();
});

it('an open salon has no delete', async () => {
  await renderInApp(<SalonDeletion salon={testSalon} reason="The owner asked" ready />);
  expect(screen.queryByTestId('console-salon-deletion')).toBeNull();
});

it('a closed salon: a reason first, then its code typed, deleted in 30 days', async () => {
  await renderInApp(<SalonDeletion salon={closed} reason="" ready={false} />);
  expect(screen.getByTestId('console-data-delete')).toBeDisabled();
  await renderInApp(<SalonDeletion salon={closed} reason="The owner asked by email" ready />);
  await act(async () => fireEvent.press(screen.getByTestId('console-data-delete')));
  expect(screen.getByTestId('console-data-delete-confirm')).toHaveTextContent(/Delete all of Palm Salon’s data in 30 days\?/);
  expect(screen.getByTestId('console-data-delete-yes')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-data-delete-type'), 'palm-x');
  expect(screen.getByTestId('console-data-delete-yes')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-data-delete-type'), closed.code.toUpperCase());
  await act(async () => fireEvent.press(screen.getByTestId('console-data-delete-yes')));
  expect(mockDelete).toHaveBeenCalledWith({ businessId: closed.business_id, reason: 'The owner asked by email', confirm: closed.code.toUpperCase() });
});

it('waiting: the day, why, the owner told, and Keep data', async () => {
  mockWaiting = { delete_on: '2026-12-30', source: 'request', reason: 'The owner asked by email', created_at: '2026-11-30T08:00:00Z', emailed: 1 };
  await renderInApp(<SalonDeletion salon={closed} reason="Changed their mind" ready />);
  expect(screen.queryByTestId('console-data-delete')).toBeNull();
  expect(screen.getByTestId('console-salon-deletion-date')).toHaveTextContent('Its data will be deleted on 30 Dec 2026.');
  expect(screen.getByTestId('console-salon-deletion')).toHaveTextContent(/Asked on 30 Nov 2026 · The owner asked by email/);
  expect(screen.getByTestId('console-salon-deletion')).toHaveTextContent(/The owner was emailed\./);
  await act(async () => fireEvent.press(screen.getByTestId('console-data-keep')));
  expect(mockKeep).toHaveBeenCalledWith({ businessId: closed.business_id, reason: 'Changed their mind' });
});
