/**
 * Website notifications on this device (the owner's Web Push brief, 16 Dec 2026), with the browser's own free push
 * service. The browser is asked only when the person taps Turn On, never on page load. The service worker
 * (public/sw.js) only shows notifications and opens the right screen; it keeps no pages and no offline copy.
 * Phones running the store app use their own pushes (../notifications/usePush.ts); there everything here is "unsupported".
 */
import { Platform } from 'react-native';

import { vapidPublicKey } from '@/config/push';
import { supabase, supabaseUrl } from '@/lib/supabase';

import { deviceLabel, isIos } from './device';
import { choice, choose, people } from './people';

/**
 * - on / off / blocked: as the Notifications screen shows them;
 * - iosInstall: iPhone Safari outside the Home Screen (Apple allows notifications only from the Home Screen);
 * - iosOld: from the Home Screen, but older than iOS 16.4;
 * - unsupported: a browser without notifications, or the phone app.
 */
export type PushState = 'on' | 'off' | 'blocked' | 'iosInstall' | 'iosOld' | 'unsupported';

export interface PushPlace {
  businessId: string;
  branchId: string;
  language: string;
}

const ENDPOINT_KEY = 'sq_web_push_endpoint';
/**
 * From signing out until Turn On: no refresh signs this browser up again. At sign-out the app's language switches back,
 * which runs a refresh while the person is still signed in; a refresh started on opening can also still be waiting on
 * the browser. Either could reach the server just after "forget this browser" and sign it up again (small fixes, 17 Dec
 * 2026: a browser test caught it once).
 */
let leaving = false;
/** Signing out is not over before this: the browser drops the old sign-up, and only then a new one can be made. */
let left: Promise<void> = Promise.resolve();
/** Counts sign-outs: what was started before one is not finished after it. */
let round = 0;
/** The address of a sign-up the server has not answered yet: signing out takes that one back too. */
let sending: string | null = null;
/** Who is signed in now (their login's id). */
let me: string | null = null;
/** Told to the page when this browser was signed up again without a tap. */
export const PUSH_CHANGED = 'sq-web-push';
/** Settled once the app's first look at the sign-up is over: until then nobody is told that alerts stopped. */
let lookedAt: () => void = () => undefined;
let looked = new Promise<void>((resolve) => (lookedAt = resolve));
/** This browser has the team's alerts on, or the person who is signed in had them on here and never turned them off. */
export const wasOn = (): boolean => web() && (remembered() !== null || choice(me) === true);
/** They stopped by themselves (the browser dropped the sign-up, or was set to block) and could not be started again. */
export async function alertsStopped(): Promise<boolean> {
  if (!wasOn()) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([looked, new Promise((resolve) => (timer = setTimeout(resolve, 6000)))]);
  clearTimeout(timer);
  const state = await currentState();
  return (state === 'off' || state === 'blocked') && wasOn();
}
/** Somebody signed in here, or the page opened with them signed in. */
export function arrived(userId: string): void {
  if (!web() || (me === userId && !leaving)) return;
  me = userId;
  leaving = false;
  // Until the first look is over, nobody is told that their alerts stopped.
  looked = new Promise<void>((resolve) => (lookedAt = resolve));
}

/** Bookings this browser reminds a customer of (Remind Me, Release 7 B-1): the private link's token and the address used. */
const BOOKINGS_KEY = 'sq_remind';
const web = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

function remember(endpoint: string | null) {
  try {
    if (endpoint) window.localStorage.setItem(ENDPOINT_KEY, endpoint);
    else window.localStorage.removeItem(ENDPOINT_KEY);
  } catch {
    // Private windows may refuse storage: signing out then removes the subscription through the browser alone.
  }
}

function remembered(): string | null {
  try {
    return window.localStorage.getItem(ENDPOINT_KEY);
  } catch {
    return null;
  }
}

function bookings(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(BOOKINGS_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
export const bookingEndpoint = (token: string): string | null => (web() ? (bookings()[token] ?? null) : null);
export function markBooking(token: string, endpoint: string | null) {
  const { [token]: _old, ...others } = bookings();
  const kept = endpoint ? { ...others, [token]: endpoint } : others;
  try {
    if (Object.keys(kept).length) window.localStorage.setItem(BOOKINGS_KEY, JSON.stringify(kept));
    else window.localStorage.removeItem(BOOKINGS_KEY);
  } catch {
    // Without storage the page only forgets that it is on; the reminders still come.
  }
}
/** The browser is signed up only for a customer's own bookings: that never turns the team's alerts on. */
const onlyForBookings = () => remembered() === null && Object.keys(bookings()).length > 0;

/**
 * Turn Off Reminders. The browser stays signed up only while someone still uses it: the team's alerts, or another booking.
 * Without this, opening the app signed in on the same browser turned the team's alerts on (live check, 28 Dec 2026).
 */
export async function forgetBooking(token: string): Promise<void> {
  const { [token]: _gone, ...others } = bookings();
  // The booking is forgotten last, so an app opened meanwhile still sees that the browser is only for bookings.
  if (remembered() === null && Object.keys(others).length === 0) await (await subscription())?.unsubscribe().catch(() => false);
  markBooking(token, null);
}

/** Opened from the Home Screen or as an installed app. */
export function isStandalone(): boolean {
  if (!web()) return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function hasPush(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function subscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function currentState(): Promise<PushState> {
  const state = await currentBrowser();
  return state === 'on' && onlyForBookings() ? 'off' : state;
}

/** What this browser allows, whoever it is signed up for. */
export async function currentBrowser(): Promise<PushState> {
  if (!web()) return 'unsupported';
  const ios = isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  if (ios && !isStandalone()) return 'iosInstall';
  if (!hasPush()) return ios ? 'iosOld' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  return (await subscription()) ? 'on' : 'off';
}

/** The app's public key as bytes (browsers take it as the subscription's applicationServerKey). */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const plain = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(plain + '='.repeat((4 - (plain.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** Subscribed with the app's current key (a new key needs a new subscription; the browser asks nothing again). */
function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const current = sub.options?.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

/** This browser's address for one registration of the service worker, made with the app's current key. */
export async function subscribed(registration: ServiceWorkerRegistration): Promise<PushSubscription> {
  const key = keyBytes(vapidPublicKey(supabaseUrl));
  const existing = await registration.pushManager.getSubscription();
  if (existing && sameKey(existing, key)) return existing;
  await existing?.unsubscribe();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** For Remind Me: this browser's address. `ask`: from a tap, so the browser may ask; null when it is not allowed. */
export async function subscribeForBooking(ask: boolean): Promise<PushSubscription | null> {
  if (!web() || !hasPush()) return null;
  if (Notification.permission !== 'granted' && (!ask || (await Notification.requestPermission()) !== 'granted')) return null;
  if (!ask && !(await subscription())) return null;
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return subscribed(await navigator.serviceWorker.ready);
}

/** False when the person signed out before the server answered: nothing of it is kept for whoever comes next. */
async function register(sub: PushSubscription, place: PushPlace, mine: number): Promise<boolean> {
  const keys = sub.toJSON().keys ?? {};
  sending = sub.endpoint;
  const { error } = await supabase.rpc('register_web_push', {
    p_business: place.businessId,
    p_branch: place.branchId,
    p_endpoint: sub.endpoint,
    p_p256dh: keys.p256dh ?? '',
    p_auth: keys.auth ?? '',
    p_language: place.language,
    p_label: deviceLabel(navigator.userAgent, navigator.maxTouchPoints ?? 0),
  });
  if (mine !== round) return false;
  sending = null;
  if (error) throw error;
  remember(sub.endpoint);
  return true;
}

/** Signed out while the browser was making its sign-up: it is dropped, unless somebody has turned alerts on since. */
async function dropLate(sub: PushSubscription): Promise<void> {
  if (remembered() === null) await sub.unsubscribe().catch(() => false);
}

/**
 * Turn On: asks the browser (only from the person's tap: browsers show the question only then), then signs this
 * device up for the person's alerts at this salon.
 */
export async function turnOn(place: PushPlace): Promise<PushState> {
  leaving = false;
  const mine = round;
  const who = me;
  await left;
  if (Notification.permission !== 'granted') {
    const answer = await Notification.requestPermission();
    if (answer === 'denied') return 'blocked';
    if (answer !== 'granted') return 'off';
  }
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const registration = await navigator.serviceWorker.ready;
  const sub = await subscribed(registration);
  // They tapped Turn On, also when they signed out before it was ready: theirs come back with them.
  if (mine !== round) {
    await dropLate(sub);
    choose(who, true);
    return 'off';
  }
  const on = await register(sub, place, mine);
  choose(who, true);
  return on ? 'on' : 'off';
}

export async function turnOff(): Promise<PushState> {
  const who = me;
  const sub = await subscription();
  const endpoint = sub?.endpoint ?? remembered();
  if (endpoint) {
    const { error } = await supabase.rpc('unregister_web_push', { p_endpoint: endpoint });
    if (error) throw error;
  }
  await sub?.unsubscribe();
  remember(null);
  choose(who, false);
  return 'off';
}

/** Send Me A Test: one notification to this device only, in the person's language. */
export async function sendTest(): Promise<void> {
  const sub = await subscription();
  if (!sub) throw new Error('not_on');
  const { error } = await supabase.rpc('send_test_push', { p_endpoint: sub.endpoint });
  if (error) throw error;
}

/**
 * Each time the app opens with notifications on: the newest service worker, the app's current key, and this device
 * signed up for whoever is signed in now, in their language and branch. A browser that dropped the sign-up by itself, and
 * still allows notifications, is signed up again (Alerts, 29 Dec 2026); so is someone who had alerts on here, signed out
 * and came back (owner, 2 Jan 2027). Never asks the browser anything.
 */
export async function refresh(place: PushPlace): Promise<void> {
  try {
    await signUpAgain(place);
  } finally {
    lookedAt();
  }
}

async function signUpAgain(place: PushPlace): Promise<void> {
  const mine = round;
  const over = () => leaving || mine !== round;
  await left;
  if (over() || !web() || !hasPush() || Notification.permission !== 'granted') return;
  const wants = choice(me);
  // They turned their alerts off here. Another person's, still on after a PIN switch, don't come to their screen either.
  if (wants === false) {
    if (remembered() === null) return;
    remember(null);
    await (await subscription())?.unsubscribe().catch(() => false);
    window.dispatchEvent(new Event(PUSH_CHANGED));
    return;
  }
  if (onlyForBookings() && wants !== true) return;
  let registration = await navigator.serviceWorker.getRegistration('/');
  const wasHere = remembered() !== null;
  const dropped = !(await registration?.pushManager.getSubscription());
  if (dropped) {
    if (!wasOn()) return;
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    registration = await navigator.serviceWorker.ready;
  }
  if (!registration) return;
  await registration.update().catch(() => undefined);
  if (over()) return;
  const sub = await subscribed(registration);
  // Checked again just before sending: signing out may have started while the browser answered.
  if (over()) {
    if (mine !== round) await dropLate(sub);
    return;
  }
  if (!(await register(sub, place, mine))) return;
  // Alerts from before people's choices were kept: whoever has them on now chose them.
  if (wasHere && Object.keys(people()).length === 0) choose(me, true);
  if (dropped || !wasHere) window.dispatchEvent(new Event(PUSH_CHANGED));
}

/**
 * Signing out: this device stops getting the person's alerts. The server is told at once (while still signed in),
 * then the browser drops the subscription. Only this device; what they chose here is kept for when they come back,
 * unless the account is deleted (`forGood`).
 */
export function leaveOnSignOut(forGood = false): Promise<void> {
  if (!web()) return Promise.resolve();
  leaving = true;
  round += 1;
  if (remembered() !== null && Object.keys(people()).length === 0) choose(me, true);
  if (forGood) choose(me, null);
  me = null;
  const endpoint = remembered() ?? sending;
  sending = null;
  remember(null);
  const unregistered = endpoint
    ? supabase.rpc('unregister_web_push', { p_endpoint: endpoint }).then(
        () => undefined,
        () => undefined,
      )
    : Promise.resolve();
  const unsubscribed = hasPush()
    ? subscription()
        .then((sub) => sub?.unsubscribe())
        .then(
          () => undefined,
          () => undefined,
        )
    : Promise.resolve();
  left = Promise.all([unregistered, unsubscribed]).then(() => undefined);
  return left;
}
