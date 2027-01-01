/** Home: "Our Privacy page has changed" (owner, 2 Jan 2027): owners from before the change, once; nobody else. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { PrivacyNotice } from './PrivacyNotice';

let mockRole = 'owner';
let mockDates: { terms: string; privacy: string } | undefined;
let mockMine: { accepted_at: string | null; needs_terms: boolean } | undefined;
const mockPush = jest.fn();
jest.mock('@/features/auth/session', () => ({ useSession: () => ({ session: { user: { id: 'u1' } } }), useWorkspace: () => ({ role: mockRole }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('./consents', () => ({ useMyConsents: (on: boolean) => ({ data: on ? mockMine : undefined }), useLegalDates: () => ({ data: mockDates }) }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();
beforeEach(async () => {
  await AsyncStorage.clear();
  mockRole = 'owner';
  mockDates = { terms: '2026-12-30', privacy: '2027-01-06' };
  mockMine = { accepted_at: '2026-12-29T08:00:00Z', needs_terms: false };
  mockPush.mockClear();
});
const show = async () => {
  const view = await renderInApp(<PrivacyNotice />);
  await act(async () => {});
  return view;
};

it('an owner from before sees it, reads the page, and it does not come back', async () => {
  const view = await show();
  expect(screen.getByText('Our Privacy Page Has Changed')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('privacy-notice-read')));
  expect(mockPush).toHaveBeenCalledWith('/privacy');
  expect(screen.queryByTestId('privacy-notice')).toBeNull();
  await view.unmount();
  await show();
  expect(screen.queryByTestId('privacy-notice')).toBeNull();
});

it('OK is enough: nothing to accept', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByTestId('privacy-notice-ok')));
  expect(screen.queryByTestId('privacy-notice')).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
});

it.each([
  ['a manager', () => (mockRole = 'manager')],
  ['an owner who joined after the change', () => (mockMine = { accepted_at: '2027-01-06T08:00:00Z', needs_terms: false })],
  ['before the page has changed', () => (mockDates = { terms: '2026-12-29', privacy: '2026-12-30' })],
  ['while the date is not known', () => (mockDates = undefined)],
])('not for %s', async (_who, change) => {
  change();
  await show();
  expect(screen.queryByTestId('privacy-notice')).toBeNull();
});
