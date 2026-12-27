/**
 * Where a signed-out person goes (owner, 27 Dec 2026: "after signing out, the app shows its own old welcome page").
 * - In a browser: the real website (scripts/site, served at "/" and "/ar" …) with a full page load, in the language on
 *   screen. The app no longer has a home page of its own on the web.
 * - In Saloqo opened from the Home Screen: the sign-in. Phone apps: as before (Gate.tsx).
 * Someone who was signed out without asking (session ended, login disabled, account closed) goes to the sign-in, where
 * the reason shows.
 */
import { Platform } from 'react-native';

import { isStandalone } from '@/features/webPush/webPush';

import { siteCookieFor } from './siteCookie';

const LEFT_KEY = 'sq.leftForSite';
/** Longer than any page takes to come back; short enough that a later visit is a visit of its own. */
const LOOP_MS = 10_000;
/** Signing out also tells the server to stop this device's alerts: a full page load would cut that off. */
const WAIT_MS = 4_000;

// Read once, when the page opens: the router moves on from the address before the session is known.
const opened = Platform.OS === 'web' && typeof window !== 'undefined' ? (window.location?.pathname ?? null) : null;

let work: Promise<unknown> = Promise.resolve();

/** What signing out still has to tell the server; the page is not left before it is done (or WAIT_MS has passed). */
export function finishBeforeLeaving(promise: Promise<unknown>): void {
  work = promise.catch(() => undefined);
}

/** The website's home page in a language: "/" is English, the others have their own address. */
export function siteHome(language: string): string {
  return language === 'en' ? '/' : `/${language}`;
}

/** Whether the website is where a signed-out person belongs here: a browser, not the Home Screen and not a phone app. */
export function hasWebsite(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && !isStandalone();
}

/**
 * The app itself answered at the website's address moments after we went there: no website is served here (a
 * development server) or the "signed in here" cookie cannot be cleared. Going again would loop.
 */
function cameStraightBack(home: string): boolean {
  if (opened !== home) return false;
  try {
    return Date.now() - Number(window.sessionStorage.getItem(LEFT_KEY) ?? 0) < LOOP_MS;
  } catch {
    return true; // no storage to notice a loop with
  }
}

/** Opens the website in place of this page. False: stay, and show the sign-in instead. */
export async function leaveForWebsite(language: string): Promise<boolean> {
  const home = siteHome(language);
  if (!hasWebsite() || window.navigator.onLine === false || cameStraightBack(home)) return false;
  await Promise.race([work, new Promise((done) => setTimeout(done, WAIT_MS))]);
  // Vercel serves the app at "/" while this is set (vercel.json).
  document.cookie = siteCookieFor('signedOut')!;
  try {
    window.sessionStorage.setItem(LEFT_KEY, String(Date.now()));
  } catch {
    // cameStraightBack then stays on the sign-in rather than risk a loop
  }
  // replace: the Back button does not come back to a page of the app that only sends people on.
  window.location.replace(home);
  return true;
}
