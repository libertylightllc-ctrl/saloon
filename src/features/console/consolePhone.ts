/**
 * "Console Alerts On This Phone" (new salon alert, 29 Dec 2026). The Console has a sign-up of its own in the browser: the same
 * service worker (public/sw.js), registered a second time under an address no page uses. So signing out of a salon, or signing
 * in to another one, never touches it, and it never turns a salon's alerts on.
 */
import { supabase } from '@/lib/supabase';
import { deviceLabel } from '@/features/webPush/device';
import { currentBrowser, hasPush, subscribed, type PushState } from '@/features/webPush/webPush';

export const CONSOLE_SCOPE = '/console-alerts/';
const KEY = 'sq_console_phone';

function remembered(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function remember(endpoint: string | null) {
  try {
    if (endpoint) window.localStorage.setItem(KEY, endpoint);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Without storage it still works; only a sign-up the browser drops by itself is not made again.
  }
}

/** Only our own registration: getRegistration() would also answer with the salon's. */
async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  const all = await navigator.serviceWorker.getRegistrations();
  return all.find((r) => new URL(r.scope).pathname === CONSOLE_SCOPE);
}

/** Registered and running: a browser gives an address only then. */
async function register(): Promise<ServiceWorkerRegistration> {
  const own = await navigator.serviceWorker.register('/sw.js', { scope: CONSOLE_SCOPE });
  const worker = own.installing ?? own.waiting;
  if (!own.active && worker) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('worker_not_ready')), 10_000);
      worker.addEventListener('statechange', () => {
        if (worker.state !== 'activated') return;
        clearTimeout(timer);
        resolve();
      });
    });
  }
  return own;
}

/** What this browser allows, and the address it is signed up with (null: not signed up). */
export async function consolePhone(): Promise<{ state: PushState; endpoint: string | null }> {
  const state = await currentBrowser();
  if (state !== 'on' && state !== 'off') return { state, endpoint: null };
  const endpoint = (await (await registration())?.pushManager.getSubscription())?.endpoint ?? null;
  return { state: endpoint ? 'on' : 'off', endpoint };
}

async function tell(sub: PushSubscription, language: string) {
  const keys = sub.toJSON().keys ?? {};
  const { error } = await supabase.rpc('admin_console_phone_on', {
    p_endpoint: sub.endpoint,
    p_p256dh: keys.p256dh ?? '',
    p_auth: keys.auth ?? '',
    p_language: language,
    p_label: deviceLabel(navigator.userAgent, navigator.maxTouchPoints ?? 0),
  });
  if (error) throw error;
  remember(sub.endpoint);
}

/** From a tap: the browser asks only then. False when it was not allowed. */
export async function turnOnConsolePhone(language: string): Promise<boolean> {
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return false;
  await tell(await subscribed(await register()), language);
  return true;
}

/** This phone, or another one of this login (a lost phone). */
export async function turnOffConsolePhone(endpoint: string): Promise<void> {
  const { error } = await supabase.rpc('admin_console_phone_off', { p_endpoint: endpoint });
  if (error) throw error;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub?.endpoint !== endpoint) return;
  await sub.unsubscribe();
  remember(null);
}

/** Send Me A Test: one alert to this phone. */
export async function testConsolePhone(endpoint: string): Promise<void> {
  const { error } = await supabase.rpc('admin_console_phone_test', { p_endpoint: endpoint });
  if (error) throw error;
}

/**
 * When the Console opens: the newest service worker, and signed up again if the browser dropped or changed the address by
 * itself. A phone that was turned off from another one stays off. True when it was signed up again.
 */
export async function keepConsolePhone(language: string): Promise<boolean> {
  const before = remembered();
  if (!before || !hasPush() || Notification.permission !== 'granted') return false;
  const own = await register();
  await own.update().catch(() => undefined);
  const sub = await subscribed(own);
  if (sub.endpoint === before) return false;
  await tell(sub, language);
  return true;
}
