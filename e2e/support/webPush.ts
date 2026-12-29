/**
 * Website notifications in the browser tests: a browser's push subscription and permission under the test's control
 * (the real services need Google's, Mozilla's or Apple's servers), and the user agents of the devices the guides know.
 * The push-sink stands in for the push service: it checks the VAPID signature and reads each message with the test
 * browser's own keys, carried in the subscription's address.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';

import type { BrowserContext } from '@playwright/test';

import { uid } from './env';

export const AGENTS = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  computerChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  computerEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
} as const;

/** Phones have a touch screen; a Mac or PC has none (a Mac with touch is how an iPad presents itself). */
export const TOUCH: Record<keyof typeof AGENTS, boolean> = {
  iphoneSafari: true,
  iphoneChrome: true,
  androidChrome: true,
  macSafari: false,
  computerChrome: false,
  computerEdge: false,
};

export interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** A browser's subscription: its own keys, and an address at the push-sink that carries them so it can read the message. */
export function pushDevice(): PushDevice {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = privateKey.export({ format: 'jwk' });
  const p256dh = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
  const auth = randomBytes(16).toString('base64url');
  return { endpoint: `http://kong:8000/functions/v1/push-sink/web/${uid()}?p=${p256dh}&d=${jwk.d}&a=${auth}`, p256dh, auth };
}

/**
 * The browser's permission and push subscription, under the test's control: the permission starts as `permission`,
 * `requestPermission` counts the times the person is asked, and subscribing hands out `device` (kept across reloads).
 * The service worker itself is the real /sw.js. As in a real browser, each registration of it (the app's, and the Console's
 * own under /console-alerts/) has a sign-up of its own: `consoleDevice` is the one the Console gets.
 */
export async function fakeBrowserPush(context: BrowserContext, device: PushDevice, permission: NotificationPermission = 'default', consoleDevice: PushDevice = device) {
  await context.addInitScript(
    ({ device: ofApp, permission, consoleDevice }) => {
      const store = window.localStorage;
      const current = () => (store.getItem('e2e_permission') ?? permission) as NotificationPermission;
      Object.defineProperty(Notification, 'permission', { configurable: true, get: current });
      Notification.requestPermission = async () => {
        store.setItem('e2e_asked', String(Number(store.getItem('e2e_asked') ?? 0) + 1));
        if (current() === 'default') store.setItem('e2e_permission', 'granted');
        return current();
      };
      const managers = Object.getOwnPropertyDescriptor(ServiceWorkerRegistration.prototype, 'pushManager')!;
      const scopes = new WeakMap<PushManager, string>();
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
        configurable: true,
        get(this: ServiceWorkerRegistration) {
          const manager = managers.get!.call(this) as PushManager;
          scopes.set(manager, new URL(this.scope).pathname);
          return manager;
        },
      });
      const place = (manager: PushManager) =>
        scopes.get(manager) === '/console-alerts/' ? { device: consoleDevice, slot: 'e2e_console_subscription' } : { device: ofApp, slot: 'e2e_subscription' };
      const make = (key: number[], { device, slot }: ReturnType<typeof place>) => ({
        endpoint: device.endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: new Uint8Array(key).buffer },
        getKey: () => null,
        toJSON: () => ({ endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.p256dh, auth: device.auth } }),
        unsubscribe: async () => {
          store.removeItem(slot);
          return true;
        },
      });
      PushManager.prototype.subscribe = async function (options?: PushSubscriptionOptionsInit) {
        const key = Array.from(new Uint8Array(options?.applicationServerKey as ArrayBuffer));
        store.setItem(place(this).slot, JSON.stringify(key));
        return make(key, place(this)) as unknown as PushSubscription;
      };
      PushManager.prototype.getSubscription = async function () {
        const saved = store.getItem(place(this).slot);
        return saved ? (make(JSON.parse(saved) as number[], place(this)) as unknown as PushSubscription) : null;
      };
    },
    { device, permission, consoleDevice },
  );
}
