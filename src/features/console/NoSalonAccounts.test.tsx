/**
 * Console → Accounts → No salon (owner's brief C7): who signed up but never set up a salon, a setup reminder in their
 * language, and "Delete account" with a reason (deleted 30 days after the warning); a deletion asked for can be called
 * off. A platform owner's account is never offered for deleting.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { NoSalonAccount } from './accountsApi';
import { NoSalonAccounts } from './NoSalonAccounts';

const layla: NoSalonAccount = {
  user_id: 'u-1',
  email: 'layla@palm.test',
  name: 'Layla',
  created_at: '2026-10-01T08:00:00Z',
  last_sign_in_at: '2026-10-01T08:05:00Z',
  language: 'ar',
  reminded_at: '2026-11-20T08:00:00Z',
  reminders: 2,
  delete_on: null,
  delete_reason: null,
  platform_owner: false,
};
const omar: NoSalonAccount = { ...layla, user_id: 'u-2', email: 'omar@cedar.test', name: null, created_at: '2026-11-20T08:00:00Z', reminded_at: null, reminders: 0, language: 'en' };
const sara: NoSalonAccount = { ...layla, user_id: 'u-3', email: 'sara@blue.test', name: 'Sara', delete_on: '2026-12-05T08:00:00Z', delete_reason: 'Never set up' };

const mockAct = jest.fn();
let mockRows: NoSalonAccount[] = [];
jest.mock('./accountsApi', () => ({
  DELETE_WAIT_DAYS: 30,
  useNoSalonAccounts: () => ({ data: mockRows, isPending: false, isError: false, isSuccess: true, status: 'success', refetch: jest.fn() }),
  useNoSalonAction: () => ({
    mutate: (v: unknown, o?: { onSuccess?: () => void }) => {
      mockAct(v);
      o?.onSuccess?.();
    },
    isPending: false,
    error: null,
  }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const now = Date.parse('2026-11-28T09:00:00Z');
const show = (rows: NoSalonAccount[]) => {
  mockRows = rows;
  return renderInApp(<NoSalonAccounts now={now} />);
};

beforeEach(() => mockAct.mockReset());

it('says who, when they joined, their language and the reminders sent; a reminder goes with one tap', async () => {
  await show([layla, omar]);
  expect(screen.getByTestId('console-nosalon-layla@palm.test')).toHaveTextContent(/Layla · layla@palm\.test.*Joined.*العربية/s);
  expect(screen.getByTestId('console-nosalon-reminded-layla@palm.test')).toHaveTextContent(/Setup reminders sent: 2 · last/);
  await act(async () => fireEvent.press(screen.getByTestId('console-nosalon-remind-omar@cedar.test')));
  expect(mockAct).toHaveBeenCalledWith({ action: 'remind', user: 'u-2' });
});

it('"Delete account" only with a reason, deleted 30 days after the warning; never a platform owner', async () => {
  await show([layla, omar, { ...omar, user_id: 'u-4', email: 'dev@saloqo.test', platform_owner: true }]);
  expect(screen.getByTestId('console-nosalon-delete-omar@cedar.test')).toBeTruthy();
  expect(screen.queryByTestId('console-nosalon-delete-dev@saloqo.test')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('console-nosalon-delete-layla@palm.test')));
  expect(screen.getByText(/A warning email goes now, in العربية\. .* deleted 30 days after it was sent/)).toBeTruthy();
  expect(screen.getByTestId('console-nosalon-delete-send-layla@palm.test')).toBeDisabled();
  expect(screen.getByTestId('console-nosalon-delete-send-layla@palm.test')).toHaveTextContent('Send warning, delete in 30 days');
  await fireEvent.changeText(screen.getByTestId('console-nosalon-reason-layla@palm.test'), 'Never set up a salon');
  await act(async () => fireEvent.press(screen.getByTestId('console-nosalon-delete-send-layla@palm.test')));
  expect(mockAct).toHaveBeenCalledWith({ action: 'delete', user: 'u-1', reason: 'Never set up a salon' });
});

it('a deletion asked for shows its date and can be called off', async () => {
  await show([sara]);
  expect(screen.getByTestId('console-nosalon-deleting-sara@blue.test')).toHaveTextContent(/Deleted on .*unless they sign in or set up a salon first/s);
  expect(screen.queryByTestId('console-nosalon-delete-sara@blue.test')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('console-nosalon-keep-sara@blue.test')));
  expect(mockAct).toHaveBeenCalledWith({ action: 'keep', user: 'u-3' });
});

it('says so when everyone has a salon', async () => {
  await show([]);
  expect(screen.getByText('Everyone who signed up has a salon.')).toBeTruthy();
});
