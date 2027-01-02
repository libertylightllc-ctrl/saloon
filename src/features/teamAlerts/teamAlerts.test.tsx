/** Alerts about the team (2 Jan 2027): the words, the switches, the card on Home and the number of this browser. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';

import { notificationText } from '@/features/notifications/text';
import type { useWebPush } from '@/features/webPush/useWebPush';
import { i18n } from '@/lib/i18n';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { TeamAlerts } from './api';
import { TeamAlertsCard } from './TeamAlertsCard';
import { TeamAlertsTip } from './TeamAlertsTip';
import { tellDevice, thisDevice } from './thisDevice';

let mockRole = 'owner';
const mockRpc = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), usePathname: () => '/' }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1' }, branch: { id: 'br-1' }, member: { id: 'm-1' }, role: mockRole }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

const START: TeamAlerts = {
  not_in: true, clocked_in: false, clocked_out: false, new_device: true, after_min: 15, late_min: 10, attendance: true, clock_in_used: true, tell: true,
};
let saved = START;
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const push = (state: string, busy = false) => ({ state, busy }) as unknown as ReturnType<typeof useWebPush>;
const onTurnOn = jest.fn();
let client: QueryClient;
const show = (ui: ReactElement) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderInApp(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};
const open = async (state = 'on') => {
  await show(<TeamAlertsCard push={push(state)} onTurnOn={onTurnOn} />);
  await wait();
};

warmUpRendering();
const web = Platform.OS;
beforeEach(() => {
  Platform.OS = 'web';
  mockRole = 'owner';
  saved = START;
  onTurnOn.mockReset();
  mockPush.mockReset();
  mockRpc.mockReset().mockImplementation(async (name: string, args: { p?: Partial<TeamAlerts> & { told?: boolean } }) => {
    if (name === 'save_team_alerts') saved = { ...saved, ...args.p, ...(args.p?.told ? { tell: false } : {}) };
    return { data: saved, error: null };
  });
});
afterAll(() => {
  Platform.OS = web;
});

describe('the words', () => {
  const f = { at: String, day: String, time: (iso: string) => iso.slice(11, 16) };
  const words = (type: string, data: Record<string, unknown>) => notificationText({ type, title: 'stored', body: 'stored', data: { tz: 'Asia/Dubai', branch: 'Marina', ...data } }, i18n.t, f);
  const at = (h: string) => `2027-01-05T${h}:00Z`;

  it('not in yet: one person, and the time they came after all', () => {
    expect(words('staff_not_in', { people: [{ name: 'Omar', at: at('09:00') }] })).toEqual({ title: 'Omar is not in yet', body: 'The shift began at 09:00 · Marina' });
    expect(words('staff_not_in', { people: [{ name: 'Omar', at: at('09:00'), came: at('09:25') }] }).body).toBe('The shift began at 09:00 · Marina · Came at 09:25');
  });
  it('a big salon: three names, then how many more', () => {
    const people = ['Ali', 'Ben', 'Cem', 'Dia', 'Eva'].map((name) => ({ name, at: at('09:00') }));
    expect(words('staff_not_in', { people })).toEqual({ title: '5 people are not in yet', body: 'Ali, Ben, Cem and 2 more · Marina' });
  });
  it('clocked in late, and clocked out with the hours', () => {
    expect(words('staff_clocked_in', { people: [{ name: 'Omar', at: at('09:12'), late: 12 }] })).toEqual({ title: 'Omar clocked in', body: '09:12 · 12 min late · Marina' });
    expect(words('staff_clocked_out', { people: [{ name: 'Omar', at: at('18:05'), worked: 515 }] }).body).toBe('18:05 · worked 8 h 35 min · Marina');
    expect(words('staff_clocked_in', { people: [{ name: 'Ali', at: at('09:00') }, { name: 'Ben', at: at('09:02') }] })).toEqual({
      title: '2 people clocked in',
      body: 'Ali 09:00, Ben 09:02 · Marina',
    });
  });
  it('a new device', () => {
    expect(words('staff_new_device', { name: 'Omar', device: 'Chrome · Android', at: at('09:00') })).toEqual({
      title: 'Omar signed in on a new device',
      body: 'Chrome · Android · 09:00',
    });
    expect(words('staff_new_device', { name: 'Omar', at: at('09:00') }).body).toBe('Another device · 09:00');
  });
});

describe('the switches', () => {
  it('not in yet and new device are on, clock-ins and clock-outs off; a tap saves one switch', async () => {
    await open();
    const value = (id: string) => screen.getByTestId(`team-alerts-${id}`).props.value;
    expect([value('not-in'), value('clocked-in'), value('clocked-out'), value('new-device')]).toEqual([true, false, false, true]);
    await act(async () => void fireEvent(screen.getByTestId('team-alerts-clocked-in'), 'valueChange', true));
    await wait();
    expect(mockRpc).toHaveBeenLastCalledWith('save_team_alerts', { p_branch: 'br-1', p: { clocked_in: true } });
    expect(value('clocked-in')).toBe(true);
  });
  it('a switch that cannot be saved goes back', async () => {
    await open();
    mockRpc.mockResolvedValueOnce({ data: null, error: new Error('network') });
    await act(async () => void fireEvent(screen.getByTestId('team-alerts-not-in'), 'valueChange', false));
    await wait();
    expect(screen.getByTestId('team-alerts-not-in').props.value).toBe(true);
  });
  it('the owner chooses the minutes; a branch that counts late later says so', async () => {
    saved = { ...START, late_min: 20 };
    await open();
    expect(screen.getByTestId('team-alerts-late')).toHaveTextContent('This branch counts late after 20 minutes, so the alert waits 20 minutes.');
    await act(async () => void fireEvent.press(screen.getByTestId('team-alerts-after-30')));
    await wait();
    expect(mockRpc).toHaveBeenLastCalledWith('save_team_alerts', { p_branch: 'br-1', p: { after_min: 30 } });
    expect(screen.queryByTestId('team-alerts-late')).toBeNull();
  });
  it('a manager reads the minutes; the front desk sees no card and asks nothing', async () => {
    mockRole = 'manager';
    await open();
    expect(screen.getByTestId('team-alerts-after')).toHaveTextContent('The owner chooses the minutes: 15.');
    expect(screen.queryByTestId('team-alerts-after-30')).toBeNull();
    mockRole = 'cashier';
    mockRpc.mockClear();
    await open();
    expect(screen.queryByTestId('team-alerts')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });
  it('a plan without Attendance: only New Device', async () => {
    saved = { ...START, attendance: false };
    await open();
    expect(screen.queryByTestId('team-alerts-not-in')).toBeNull();
    expect(screen.getByTestId('team-alerts-new-device')).toBeTruthy();
    expect(screen.getByTestId('team-alerts-plan')).toBeTruthy();
  });
  it('alerts off on this device: said clearly, with the button; nothing when they are on', async () => {
    await open('off');
    expect(screen.getByTestId('team-alerts-device')).toHaveTextContent(/Alerts are off on this device\. You see them only in the bell\./);
    fireEvent.press(screen.getByTestId('team-alerts-turn-on'));
    expect(onTurnOn).toHaveBeenCalledTimes(1);
    await open('on');
    expect(screen.queryByTestId('team-alerts-device')).toBeNull();
  });
  it('an iPhone outside the Home Screen is shown how; a blocked one has its steps on the page', async () => {
    await open('iosInstall');
    fireEvent.press(screen.getByTestId('team-alerts-show-how'));
    expect(mockPush).toHaveBeenCalledWith('/add-to-phone');
    await open('blocked');
    expect(screen.getByTestId('team-alerts-device')).toHaveTextContent(/Alerts are blocked on this device/);
  });
});

describe('the card on Home', () => {
  const home = async () => {
    await show(<TeamAlertsTip />);
    await wait();
  };
  it('tells the owner once, and is gone after Got It', async () => {
    await home();
    expect(screen.getByText('New: Alerts About Your Team')).toBeTruthy();
    await act(async () => void fireEvent.press(screen.getByTestId('home-team-alerts-got-it')));
    await wait();
    expect(mockRpc).toHaveBeenLastCalledWith('save_team_alerts', { p_branch: 'br-1', p: { told: true } });
    expect(screen.queryByTestId('home-team-alerts')).toBeNull();
  });
  it('opens the switches', async () => {
    await home();
    await act(async () => void fireEvent.press(screen.getByTestId('home-team-alerts-see')));
    expect(mockPush).toHaveBeenCalledWith('/notification-settings');
  });
  it('not for a manager', async () => {
    mockRole = 'manager';
    await home();
    expect(screen.queryByTestId('home-team-alerts')).toBeNull();
  });
});

describe('this browser', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/131.0.0.0 Mobile', maxTouchPoints: 5 }, configurable: true });
    Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues: (a: Uint8Array) => a.map(() => Math.floor(Math.random() * 256)) }, configurable: true });
  });
  it('keeps one random number, and tells it once a day for each person', async () => {
    const id = thisDevice();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(thisDevice()).toBe(id);
    const day = new Date('2027-01-05T08:00:00Z');
    await tellDevice('m-1', 'br-1', day);
    await tellDevice('m-1', 'br-1', day);
    expect(mockRpc.mock.calls).toEqual([['device_used', { p_branch: 'br-1', p_device: id, p_label: 'Chrome · Android' }]]);
    await tellDevice('m-2', 'br-1', day);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
  it('tries again when the server did not answer, and says nothing where nothing can be kept', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: new Error('x') });
    await tellDevice('m-1', 'br-1');
    await tellDevice('m-1', 'br-1');
    expect(mockRpc).toHaveBeenCalledTimes(2);
    mockRpc.mockClear();
    store.clear();
    (globalThis as unknown as { localStorage: { setItem: () => void } }).localStorage.setItem = () => {
      throw new Error('blocked');
    };
    await tellDevice('m-1', 'br-1');
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
