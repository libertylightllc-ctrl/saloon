/**
 * More → Notifications (Web Push brief, 16 Dec 2026): the buttons for each state of this device, the iPhone guide
 * instead of a button, and the steps to allow notifications again once blocked. The browser itself is faked
 * (./webPush.test.ts covers it).
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { NotificationSettingsScreen } from './NotificationSettingsScreen';
import type { PushState } from './webPush';

let mockState: PushState = 'off';
const mockTurnOn = jest.fn();
const mockTurnOff = jest.fn();
const mockSendTest = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
  usePathname: () => '/notification-settings',
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1' }, branch: { id: 'br-1' }, member: { id: 'm-1' } }),
}));
jest.mock('./webPush', () => ({
  currentState: async () => mockState,
  turnOn: (...a: unknown[]) => mockTurnOn(...a),
  turnOff: () => mockTurnOff(),
  sendTest: () => mockSendTest(),
}));

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const setAgent = (userAgent: string) =>
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent, maxTouchPoints: 5 }, configurable: true });

warmUpRendering();

/** Presses, then lets what the press started (the browser, the server, the state check) finish. */
/** Opens the screen once this device's state is known. */
const open = async () => {
  await renderInApp(<NotificationSettingsScreen />);
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
};

const press = (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeEach(() => {
  setAgent(ANDROID);
  mockTurnOn.mockReset();
  mockTurnOff.mockReset();
  mockSendTest.mockReset();
});

it('Off: one button, Turn On Notifications, and the browser is asked only on the tap', async () => {
  mockState = 'off';
  await open();
  expect(screen.getByTestId('push-state-off')).toBeTruthy();
  expect(screen.getByText("Alerts don't come to this device yet.")).toBeTruthy();
  expect(screen.queryByTestId('push-send-test')).toBeNull();
  expect(mockTurnOn).not.toHaveBeenCalled();
  mockTurnOn.mockImplementation(async () => {
    mockState = 'on';
    return 'on';
  });
  await press('push-turn-on');
  expect(screen.getByText('Notifications are on')).toBeTruthy();
  expect(mockTurnOn).toHaveBeenCalledWith({ businessId: 'b-1', branchId: 'br-1', language: 'en' });
  expect(screen.getByTestId('push-state-on')).toBeTruthy();
});

it('On: Send Me A Test and Turn Off', async () => {
  mockState = 'on';
  await open();
  expect(screen.getByTestId('push-state-on')).toBeTruthy();
  expect(screen.queryByTestId('push-turn-on')).toBeNull();
  expect(screen.getByText('While you are signed out, no alerts come to this device. When you sign in here again, they come back by themselves.')).toBeTruthy();
  await press('push-send-test');
  expect(screen.getByText('Test sent. It should arrive in a few seconds.')).toBeTruthy();
  expect(mockSendTest).toHaveBeenCalledTimes(1);
  mockTurnOff.mockImplementation(async () => {
    mockState = 'off';
    return 'off';
  });
  await press('push-turn-off');
  expect(screen.getByText('Notifications are off')).toBeTruthy();
  expect(screen.getByTestId('push-state-off')).toBeTruthy();
});

it('a refusal from the server says so and stays Off', async () => {
  mockState = 'off';
  mockTurnOn.mockRejectedValue(new Error('not_allowed'));
  await open();
  await press('push-turn-on');
  expect(screen.getByText("Couldn't turn on notifications. Please try again.")).toBeTruthy();
  expect(screen.getByTestId('push-state-off')).toBeTruthy();
});

it('Blocked on Chrome for Android: the steps to allow them, and Check Again', async () => {
  mockState = 'blocked';
  await open();
  expect(screen.getByTestId('push-state-blocked')).toBeTruthy();
  expect(screen.queryByTestId('push-turn-on')).toBeNull();
  expect(screen.getByTestId('push-blocked-guide')).toBeTruthy();
  expect(screen.getByText('Tap ⋮ at the top right, then Settings.')).toBeTruthy();
  expect(screen.getByText('Tap Site settings, then Notifications.')).toBeTruthy();
  expect(screen.getByText('Tap www.saloqo.com and choose Allow.')).toBeTruthy();
  mockState = 'on';
  await press('push-check-again');
  expect(screen.getByTestId('push-state-on')).toBeTruthy();
});

it('iPhone Safari outside the Home Screen: the guide, never a Turn On button', async () => {
  setAgent(IPHONE);
  mockState = 'iosInstall';
  await open();
  expect(screen.getByTestId('push-iphone-guide')).toBeTruthy();
  expect(screen.queryByTestId('push-turn-on')).toBeNull();
  expect(screen.getByText('Add Saloqo To Your Home Screen First')).toBeTruthy();
  for (const step of [
    'Tap ••• next to the address bar.',
    'Tap Share.',
    'Scroll down and tap Add to Home Screen.',
    'Make sure Open as Web App is on, then tap Add.',
    'Open Saloqo from your Home Screen and sign in.',
    'Go to More → Your Account → Notifications and tap Turn On Notifications.',
  ])
    expect(screen.getByText(step)).toBeTruthy();
  expect(screen.getByText('Needs iOS 16.4 or later.')).toBeTruthy();
});

it('links to Add Saloqo To Your Phone', async () => {
  mockState = 'off';
  await open();
  await press('push-add-to-phone');
  expect(mockPush).toHaveBeenCalledWith('/add-to-phone');
});
