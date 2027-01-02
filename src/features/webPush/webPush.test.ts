/**
 * Website notifications on this device (Web Push brief, 16 Dec 2026), against a fake browser: the state each screen
 * shows, the browser asked only on Turn On, the device signed up with the right key and words, and sign-out telling
 * the server at once and dropping the subscription.
 */
import { Platform } from 'react-native';

import { LOCAL_VAPID_PUBLIC_KEY } from '@/config/push';

import {
  alertsStopped,
  arrived,
  bookingEndpoint,
  currentState,
  forgetBooking,
  keyBytes,
  leaveOnSignOut,
  markBooking,
  refresh,
  sendTest,
  subscribeForBooking,
  turnOff,
  turnOn,
  wasOn,
} from './webPush';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
  supabaseUrl: 'http://127.0.0.1:54321',
}));

const CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const place = { businessId: 'b-1', branchId: 'br-1', language: 'ar' };

interface FakeSub {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  toJSON: () => { endpoint: string; keys: { p256dh: string; auth: string } };
  unsubscribe: jest.Mock;
}

let permission: NotificationPermission;
let sub: FakeSub | null;
let standalone: boolean;
const asked = jest.fn();
const subscribe = jest.fn();
const told = jest.fn();
const store = new Map<string, string>();

function fakeSub(endpoint: string, key: Uint8Array): FakeSub {
  const s: FakeSub = {
    endpoint,
    options: { applicationServerKey: key.slice().buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'x'.repeat(22) } }),
    unsubscribe: jest.fn(async () => {
      sub = null;
      return true;
    }),
  };
  return s;
}

function browser(userAgent: string, { push = true } = {}) {
  const pushManager = {
    getSubscription: async () => sub,
    subscribe: async (options: { applicationServerKey: Uint8Array }) => {
      subscribe(options);
      sub = fakeSub('https://fcm.googleapis.com/fcm/send/new-device', options.applicationServerKey);
      return sub;
    },
  };
  const registration = { pushManager, update: jest.fn(async () => undefined) };
  const nav = {
    userAgent,
    maxTouchPoints: 5,
    standalone,
    ...(push
      ? {
          serviceWorker: {
            register: jest.fn(async () => registration),
            ready: Promise.resolve(registration),
            getRegistration: async () => registration,
          },
        }
      : {}),
  };
  const win = {
    dispatchEvent: (event: Event) => told(event.type),
    matchMedia: () => ({ matches: standalone }),
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    ...(push ? { PushManager: function PushManager() {}, Notification: {} } : {}),
  };
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
  Object.defineProperty(globalThis, 'Notification', {
    configurable: true,
    value: {
      get permission() {
        return permission;
      },
      requestPermission: async () => {
        asked();
        return permission === 'default' ? (permission = 'granted') : permission;
      },
    },
  });
  return { registration, nav };
}

const realOS = Platform.OS;
beforeAll(() => Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true }));
afterAll(() => Object.defineProperty(Platform, 'OS', { value: realOS, configurable: true }));

beforeEach(() => {
  permission = 'default';
  sub = null;
  standalone = false;
  store.clear();
  asked.mockClear();
  subscribe.mockClear();
  told.mockClear();
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: null, error: null });
});

describe('what the Notifications screen shows', () => {
  it('Off until turned on, On once subscribed, Blocked when the browser said no', async () => {
    browser(CHROME);
    expect(await currentState()).toBe('off');
    permission = 'granted';
    expect(await currentState()).toBe('off');
    sub = fakeSub('https://fcm.googleapis.com/fcm/send/abc', keyBytes(LOCAL_VAPID_PUBLIC_KEY));
    expect(await currentState()).toBe('on');
    permission = 'denied';
    expect(await currentState()).toBe('blocked');
  });

  it('iPhone Safari outside the Home Screen gets the guide; from the Home Screen it works', async () => {
    browser(IPHONE, { push: false });
    expect(await currentState()).toBe('iosInstall');
    standalone = true;
    browser(IPHONE, { push: false });
    expect(await currentState()).toBe('iosOld'); // older than iOS 16.4: no push from the Home Screen
    browser(IPHONE);
    expect(await currentState()).toBe('off');
  });

  it('a browser without notifications: not available', async () => {
    browser(CHROME, { push: false });
    expect(await currentState()).toBe('unsupported');
  });

  it('never asks the browser just to show the state', async () => {
    browser(CHROME);
    await currentState();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('Turn On', () => {
  it('asks the browser, subscribes with the app key and signs this device up in the person’s language', async () => {
    const { nav } = browser(CHROME);
    expect(await turnOn(place)).toBe('on');
    expect(asked).toHaveBeenCalledTimes(1);
    expect(nav.serviceWorker?.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(LOCAL_VAPID_PUBLIC_KEY),
    });
    expect(mockRpc).toHaveBeenCalledWith('register_web_push', {
      p_business: 'b-1',
      p_branch: 'br-1',
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/new-device',
      p_p256dh: 'B' + 'A'.repeat(86),
      p_auth: 'x'.repeat(22),
      p_language: 'ar',
      p_label: 'Chrome · Android',
    });
    expect(store.get('sq_web_push_endpoint')).toBe(
      'https://fcm.googleapis.com/fcm/send/new-device',
    );
  });

  it('when the person says no: blocked, nothing subscribed or sent', async () => {
    browser(CHROME);
    permission = 'denied';
    expect(await turnOn(place)).toBe('blocked');
    expect(subscribe).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('fails loudly when the server refuses (the screen says so)', async () => {
    browser(CHROME);
    mockRpc.mockResolvedValue({ data: null, error: { message: 'not_allowed' } });
    await expect(turnOn(place)).rejects.toEqual({ message: 'not_allowed' });
  });

  it('a subscription made with another key is replaced, without asking again', async () => {
    browser(CHROME);
    permission = 'granted';
    const old = fakeSub('https://fcm.googleapis.com/fcm/send/old', new Uint8Array(65).fill(4));
    sub = old;
    expect(await turnOn(place)).toBe('on');
    expect(asked).not.toHaveBeenCalled();
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);
  });
});

const signedUp = () => mockRpc.mock.calls.filter(([name]) => name === 'register_web_push');

describe('On', () => {
  it('Send Me A Test goes to this device', async () => {
    browser(CHROME);
    permission = 'granted';
    sub = fakeSub('https://fcm.googleapis.com/fcm/send/abc', keyBytes(LOCAL_VAPID_PUBLIC_KEY));
    await sendTest();
    expect(mockRpc).toHaveBeenCalledWith('send_test_push', {
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    });
  });

  it('opening the app signs the device up again for whoever is signed in, never asking', async () => {
    browser(CHROME);
    permission = 'granted';
    sub = fakeSub('https://fcm.googleapis.com/fcm/send/abc', keyBytes(LOCAL_VAPID_PUBLIC_KEY));
    await refresh({ ...place, language: 'ur' });
    expect(asked).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith(
      'register_web_push',
      expect.objectContaining({
        p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        p_language: 'ur',
      }),
    );
  });

  it('a browser that dropped the sign-up by itself is signed up again, never asking', async () => {
    browser(CHROME);
    permission = 'granted';
    await turnOn(place);
    sub = null;
    mockRpc.mockClear();
    asked.mockClear();
    await refresh(place);
    expect(asked).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith('register_web_push', expect.objectContaining({ p_endpoint: 'https://fcm.googleapis.com/fcm/send/new-device' }));
    expect(told).toHaveBeenCalledWith('sq-web-push');
    expect(await alertsStopped()).toBe(false);
  });

  it('says that alerts stopped only when they were on and cannot start again', async () => {
    browser(CHROME);
    permission = 'granted';
    await refresh(place);
    expect(await alertsStopped()).toBe(false);
    await turnOn(place);
    sub = null;
    permission = 'denied';
    await refresh(place);
    expect(await alertsStopped()).toBe(true);
  });

  it('after Turn Off nobody is signed up again and nothing says they stopped, also after signing out and in', async () => {
    browser(CHROME);
    permission = 'granted';
    arrived('layla');
    await turnOn(place);
    await turnOff();
    mockRpc.mockClear();
    subscribe.mockClear();
    await refresh(place);
    await leaveOnSignOut();
    arrived('layla');
    await refresh(place);
    expect(subscribe).not.toHaveBeenCalled();
    expect(signedUp()).toHaveLength(0);
    expect(wasOn()).toBe(false);
    expect(await alertsStopped()).toBe(false);
  });

  it('while signing out nobody is signed up again', async () => {
    browser(CHROME);
    permission = 'granted';
    arrived('layla');
    await turnOn(place);
    mockRpc.mockClear();
    const going = leaveOnSignOut();
    await Promise.all([going, refresh(place)]);
    expect(signedUp()).toHaveLength(0);
    expect(mockRpc).toHaveBeenCalledWith('unregister_web_push', { p_endpoint: 'https://fcm.googleapis.com/fcm/send/new-device' });
    expect(sub).toBeNull();
  });

  it('opening the app with notifications off does nothing', async () => {
    browser(CHROME);
    await refresh(place);
    permission = 'granted';
    await refresh(place);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('Turn Off removes it from the server and the browser', async () => {
    browser(CHROME);
    permission = 'granted';
    const current = fakeSub(
      'https://fcm.googleapis.com/fcm/send/abc',
      keyBytes(LOCAL_VAPID_PUBLIC_KEY),
    );
    sub = current;
    expect(await turnOff()).toBe('off');
    expect(mockRpc).toHaveBeenCalledWith('unregister_web_push', {
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    });
    expect(current.unsubscribe).toHaveBeenCalled();
  });
});

describe("a customer's reminders on a browser that also opens the app (live check, 28 Dec 2026)", () => {
  const remind = async (token: string) => markBooking(token, (await subscribeForBooking(true))!.endpoint);
  it("turned off again: the browser is signed up for nothing, and opening the app does not turn the team's alerts on", async () => {
    browser(CHROME);
    permission = 'granted';
    await remind('one');
    const current = sub!;
    await refresh(place);
    await forgetBooking('one');
    expect(current.unsubscribe).toHaveBeenCalled();
    expect(bookingEndpoint('one')).toBeNull();
    await refresh(place);
    expect(signedUp()).toHaveLength(0);
    expect(await currentState()).toBe('off');
  });

  it("another booking, or the team's alerts, keep the browser signed up", async () => {
    browser(CHROME);
    permission = 'granted';
    await remind('one');
    await remind('two');
    const current = sub!;
    await forgetBooking('one');
    expect(current.unsubscribe).not.toHaveBeenCalled();
    await turnOn(place);
    await forgetBooking('two');
    expect(sub).not.toBeNull();
    expect(await currentState()).toBe('on');
  });
});

describe('signing out', () => {
  it('tells the server at once (still signed in), then drops the subscription', async () => {
    browser(CHROME);
    permission = 'granted';
    await turnOn(place);
    mockRpc.mockClear();
    const current = sub!;
    const done = leaveOnSignOut();
    // Sent before anything else is awaited, so it still carries the person's sign-in.
    expect(mockRpc).toHaveBeenCalledWith('unregister_web_push', {
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/new-device',
    });
    await done;
    expect(current.unsubscribe).toHaveBeenCalled();
    expect(store.has('sq_web_push_endpoint')).toBe(false);
    expect(await currentState()).toBe('off');
  });

  it('a refresh still on its way does not sign the browser up again after "forget" (small fixes, 17 Dec 2026)', async () => {
    const { registration } = browser(CHROME);
    permission = 'granted';
    await turnOn(place);
    mockRpc.mockClear();
    // Opening the app: the refresh waits on the browser while the person taps Sign Out.
    let answer: (value: undefined) => void = () => undefined;
    const gate = new Promise<undefined>((r) => (answer = r));
    registration.update.mockImplementationOnce(() => gate);
    const opening = refresh(place);
    await new Promise((r) => setTimeout(r, 0));
    expect(registration.update).toHaveBeenCalled();
    const done = leaveOnSignOut();
    // Signing out switches the language back, which runs another refresh.
    const languageChange = refresh({ ...place, language: 'en' });
    answer(undefined);
    await Promise.all([opening, languageChange, done]);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('unregister_web_push', {
      p_endpoint: 'https://fcm.googleapis.com/fcm/send/new-device',
    });
  });

  it('turning it on again after signing out works as before', async () => {
    browser(CHROME);
    permission = 'granted';
    await turnOn(place);
    await leaveOnSignOut();
    mockRpc.mockClear();
    expect(await turnOn(place)).toBe('on');
    await refresh(place);
    expect(mockRpc.mock.calls.filter(([name]) => name === 'register_web_push')).toHaveLength(2);
  });

  it('never stops sign-out when something fails', async () => {
    browser(CHROME);
    store.set('sq_web_push_endpoint', 'https://fcm.googleapis.com/fcm/send/abc');
    mockRpc.mockRejectedValue(new Error('offline'));
    await expect(leaveOnSignOut()).resolves.toBeUndefined();
  });
});

describe('alerts stay on for the same person (owner, 2 Jan 2027)', () => {
  const inAs = async (who: string) => {
    arrived(who);
    await refresh(place);
  };
  beforeEach(async () => {
    browser(CHROME);
    permission = 'granted';
    arrived('layla');
    await turnOn(place);
    await leaveOnSignOut();
    mockRpc.mockClear();
    asked.mockClear();
  });

  it('signed out: nothing is signed up, and the browser dropped it', async () => {
    expect(sub).toBeNull();
    expect(store.get('sq_web_push_endpoint')).toBeUndefined();
  });

  it('the same person comes back: on again by itself, without a question', async () => {
    await inAs('layla');
    expect(signedUp()).toHaveLength(1);
    expect(asked).not.toHaveBeenCalled();
    expect(told).toHaveBeenCalledWith('sq-web-push');
    expect(await currentState()).toBe('on');
    // And once more.
    await leaveOnSignOut();
    await inAs('layla');
    expect(signedUp()).toHaveLength(2);
  });

  it('another person signs in: nothing is turned on; the first one still finds theirs afterwards', async () => {
    await inAs('omar');
    expect(signedUp()).toHaveLength(0);
    expect(await currentState()).toBe('off');
    expect(await alertsStopped()).toBe(false);
    await leaveOnSignOut();
    await inAs('layla');
    expect(signedUp()).toHaveLength(1);
  });

  /** The server answers the next sign-up only when `answer` is called; everything else at once. */
  const slowSignUp = () => {
    let answer: () => void = () => undefined;
    const gate = new Promise<void>((r) => (answer = r));
    const sent = new Promise<void>((seen) => {
      mockRpc.mockImplementation(async (name: string) => {
        if (name === 'register_web_push') {
          seen();
          await gate;
        }
        return { data: null, error: null };
      });
    });
    return { answer, sent };
  };

  it('signing out while the sign-up is still being answered: the next person is not turned on (complete run, 2 Jan 2027)', async () => {
    await inAs('layla');
    const { answer, sent } = slowSignUp();
    const opening = refresh(place);
    await sent;
    const leaving = leaveOnSignOut();
    answer();
    await Promise.all([opening, leaving]);
    expect(store.has('sq_web_push_endpoint')).toBe(false);
    mockRpc.mockClear();
    await inAs('omar');
    expect(signedUp()).toHaveLength(0);
    expect(await currentState()).toBe('off');
    await leaveOnSignOut();
    await inAs('layla');
    expect(await currentState()).toBe('on');
  });

  it('signing out right after Turn On: it is kept for that person only', async () => {
    await inAs('omar');
    const { answer, sent } = slowSignUp();
    const turning = turnOn(place);
    await sent;
    const leaving = leaveOnSignOut();
    arrived('sara');
    answer();
    await Promise.all([turning, leaving]);
    mockRpc.mockClear();
    await refresh(place);
    expect(signedUp()).toHaveLength(0);
    expect(await currentState()).toBe('off');
    await leaveOnSignOut();
    await inAs('omar');
    expect(await currentState()).toBe('on');
  });

  it('signing out while the browser is still making the sign-up: nothing of it stays behind', async () => {
    const { registration } = browser(CHROME);
    let answer: () => void = () => undefined;
    const gate = new Promise<void>((r) => (answer = r));
    const make = registration.pushManager.subscribe;
    let asking: () => void = () => undefined;
    const asked = new Promise<void>((r) => (asking = r));
    registration.pushManager.subscribe = async (options) => {
      asking();
      await gate;
      return make(options);
    };
    arrived('layla');
    const opening = refresh(place);
    await asked;
    const leaving = leaveOnSignOut();
    await leaving;
    answer();
    await opening;
    expect(sub).toBeNull();
    await inAs('omar');
    expect(signedUp()).toHaveLength(0);
    expect(await currentState()).toBe('off');
  });

  it('the phone does not allow it any more: no question, and Home says they are off', async () => {
    permission = 'denied';
    await inAs('layla');
    expect(signedUp()).toHaveLength(0);
    expect(asked).not.toHaveBeenCalled();
    expect(await alertsStopped()).toBe(true);
  });

  it('a PIN switch to someone who turned theirs off: the first person’s alerts do not come to their screen', async () => {
    arrived('omar');
    await turnOn(place);
    await turnOff();
    arrived('layla');
    await refresh(place);
    mockRpc.mockClear();
    await inAs('omar');
    expect(signedUp()).toHaveLength(0);
    expect(sub).toBeNull();
    await inAs('layla');
    expect(signedUp()).toHaveLength(1);
  });

  it('an account that is deleted leaves no choice behind', async () => {
    await inAs('layla');
    await leaveOnSignOut(true);
    expect(store.get('sq_web_push_people')).toBe('{}');
  });

  it('alerts from before this update are remembered too', async () => {
    store.clear();
    store.set('sq_web_push_endpoint', 'https://fcm.googleapis.com/fcm/send/abc');
    sub = fakeSub('https://fcm.googleapis.com/fcm/send/abc', keyBytes(LOCAL_VAPID_PUBLIC_KEY));
    await inAs('layla');
    await leaveOnSignOut();
    mockRpc.mockClear();
    await inAs('layla');
    expect(signedUp()).toHaveLength(1);
  });
});
