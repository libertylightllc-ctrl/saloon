/**
 * Home's "Get Alerts For New Online Bookings" card (Web Push brief, 16 Dec 2026): only for people who get those
 * alerts, only while this device is not on, and gone for 7 days after Not Now.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { WebAlertsCard } from './AlertsCard';
import type { PushState } from './webPush';

let mockState: PushState | null = 'off';
let mockWanted = true;
let mockStopped: 'stopped' | 'checking' | 'no' = 'no';
const mockTurnOn = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1' }, branch: { id: 'br-1' }, member: { id: 'm-1' } }),
}));
jest.mock('./useWebPush', () => ({
  useWebPush: () => ({ state: mockState, busy: false, turnOn: () => mockTurnOn() }),
  useAlertsStopped: () => mockStopped,
  useGetsOnlineBookingAlerts: () => ({ data: mockWanted }),
}));

const store = new Map<string, string>();
const DAY = 24 * 60 * 60 * 1000;

warmUpRendering();

/** Presses, then lets what the press started (the browser, the server, the state check) finish. */
const press = (testID: string) =>
  act(async () => {
    fireEvent.press(screen.getByTestId(testID));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  });
});
afterAll(() => Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true }));

beforeEach(() => {
  store.clear();
  mockState = 'off';
  mockWanted = true;
  mockStopped = 'no';
  mockTurnOn.mockReset();
  mockPush.mockReset();
});

it('shows to those who get online-booking alerts while this device is off', async () => {
  await renderInApp(<WebAlertsCard only="offer" />);
  expect(screen.getByTestId('home-alerts-card')).toBeTruthy();
  expect(screen.getByText('Get Alerts For New Online Bookings')).toBeTruthy();
  expect(screen.getByText('Turn on notifications and this device tells you the moment a customer books online.')).toBeTruthy();
});

it('not for those who do not get online-booking alerts', async () => {
  mockWanted = false;
  await renderInApp(<WebAlertsCard only="offer" />);
  expect(screen.queryByTestId('home-alerts-card')).toBeNull();
});

it.each(['on', 'unsupported', 'iosOld', null] as const)('not while this device is %s', async (state) => {
  mockState = state;
  await renderInApp(<WebAlertsCard only="offer" />);
  expect(screen.queryByTestId('home-alerts-card')).toBeNull();
});

it('Turn On turns them on right there', async () => {
  mockTurnOn.mockResolvedValue('on');
  await renderInApp(<WebAlertsCard only="offer" />);
  await press('home-alerts-turn-on');
  expect(screen.getByText('Notifications are on')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it.each(['iosInstall', 'blocked'] as const)('%s: Turn On opens the steps on the Notifications screen', async (state) => {
  mockState = state;
  await renderInApp(<WebAlertsCard only="offer" />);
  await press('home-alerts-turn-on');
  expect(mockPush).toHaveBeenCalledWith('/notification-settings');
  expect(mockTurnOn).not.toHaveBeenCalled();
});

it('links to Add Saloqo To Your Phone', async () => {
  await renderInApp(<WebAlertsCard only="offer" />);
  await press('home-alerts-add-to-phone');
  expect(mockPush).toHaveBeenCalledWith('/add-to-phone');
});

it('Not Now hides it, and remembers when', async () => {
  await renderInApp(<WebAlertsCard only="offer" />);
  await press('home-alerts-not-now');
  expect(screen.queryByTestId('home-alerts-card')).toBeNull();
  expect(Number(store.get('sq_alerts_card_m-1'))).toBeGreaterThan(Date.now() - 60_000);
});

it('stays hidden for 7 days after Not Now', async () => {
  store.set('sq_alerts_card_m-1', String(Date.now() - 6 * DAY));
  await renderInApp(<WebAlertsCard only="offer" />);
  expect(screen.queryByTestId('home-alerts-card')).toBeNull();
});

it('comes back after 7 days', async () => {
  store.set('sq_alerts_card_m-1', String(Date.now() - 7 * DAY - 1000));
  await renderInApp(<WebAlertsCard only="offer" />);
  expect(screen.getByTestId('home-alerts-card')).toBeTruthy();
});

it('alerts that stopped by themselves: everyone is told, also those without online-booking alerts, until Not Now', async () => {
  mockStopped = 'stopped';
  mockWanted = false;
  await renderInApp(<WebAlertsCard only="stopped" />);
  expect(screen.getByTestId('home-alerts-off')).toBeTruthy();
  expect(screen.getByText('Alerts Are Off On This Device')).toBeTruthy();
  await press('home-alerts-not-now');
  expect(screen.queryByTestId('home-alerts-off')).toBeNull();
  // Not Now on this card says nothing about the other one.
  expect([...store.keys()].some((k) => k.endsWith('m-1_off'))).toBe(true);
});

it('shows neither card until it is known whether they stopped', async () => {
  mockStopped = 'checking';
  await renderInApp(<WebAlertsCard only="stopped" />);
  expect(screen.queryByTestId('home-alerts-card')).toBeNull();
  expect(screen.queryByTestId('home-alerts-off')).toBeNull();
});
