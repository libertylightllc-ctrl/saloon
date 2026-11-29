/**
 * New terms at sign-in (still-open brief of 29 Nov 2026, Part 3.4): an owner accepts before carrying on, the two ticks
 * as they last chose; staff logins never see it.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { Text } from '@/ui';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { MyConsents } from './consents';
import { TermsCheck } from './TermsCheck';

let mockEmail = 'layla@test.local';
const mockSignOut = jest.fn();
jest.mock('@/features/auth/session', () => ({ useSession: () => ({ session: { user: { email: mockEmail } }, signOut: mockSignOut }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
const base: MyConsents = {
  terms_version: '2026-12-01',
  accepted_version: '2026-11-29',
  accepted_at: '2026-11-29T08:00:00Z',
  needs_terms: true,
  whatsapp_phone: '+971501234567',
  whatsapp_ok: true,
  whatsapp_at: '2026-11-29T08:00:00Z',
  marketing_ok: false,
  marketing_at: null,
};
let mockMine: MyConsents | undefined = base;
const mockEnabled = jest.fn();
const mockAccept = jest.fn();
jest.mock('./consents', () => ({
  useMyConsents: (enabled: boolean) => {
    mockEnabled(enabled);
    return { data: enabled ? mockMine : undefined };
  },
  useAcceptTerms: () => ({ mutate: (v: unknown) => mockAccept(v), isPending: false, error: null }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const show = () => renderInApp(<TermsCheck><Text testID="app-home">Home</Text></TermsCheck>);

beforeEach(() => {
  mockEmail = 'layla@test.local';
  mockMine = base;
  mockAccept.mockReset();
  mockEnabled.mockReset();
});

it('new terms: shown over the app, the ticks as she chose, accepted with the date shown', async () => {
  await show();
  expect(screen.getByTestId('app-home')).toBeTruthy();
  expect(screen.getByTestId('terms-check')).toHaveTextContent(/We have updated our terms/);
  expect(screen.getByTestId('terms-check')).toHaveTextContent(/changed on 1 December 2026/);
  expect(screen.getByTestId('terms-check-whatsapp')).toBeChecked();
  expect(screen.getByTestId('terms-check-marketing')).not.toBeChecked();
  await act(async () => fireEvent.press(screen.getByTestId('terms-check-marketing')));
  await act(async () => fireEvent.press(screen.getByTestId('terms-check-accept')));
  expect(mockAccept).toHaveBeenCalledWith({ version: '2026-12-01', whatsapp: null, marketing: true });
});

it('never accepted (before the records began): asked once, no WhatsApp tick without a number', async () => {
  mockMine = { ...base, accepted_version: null, accepted_at: null, whatsapp_phone: null, whatsapp_ok: false };
  await show();
  expect(screen.getByTestId('terms-check')).toHaveTextContent(/Please accept our terms/);
  expect(screen.queryByTestId('terms-check-whatsapp')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('terms-check-accept')));
  expect(mockAccept).toHaveBeenCalledWith({ version: '2026-12-01', whatsapp: null, marketing: null });
});

it('nothing to accept, or a staff login: just the app', async () => {
  mockMine = { ...base, needs_terms: false };
  await show();
  expect(screen.queryByTestId('terms-check')).toBeNull();
  mockEmail = 'noor@palm22.staff.internal';
  mockMine = base;
  await show();
  expect(screen.queryByTestId('terms-check')).toBeNull();
  expect(mockEnabled).toHaveBeenLastCalledWith(false);
});
