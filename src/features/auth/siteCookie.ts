/**
 * The website's "signed in here" marker (website brief 4.1): Vercel serves the home page at "/" to visitors and the
 * app to anyone with this cookie (vercel.json), so a signed-in owner still opens the app at saloqo.com. It holds no
 * account details and only says which page to send; the app sets it once signed in and clears it once signed out.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { SessionStatus } from './session';

export const SITE_COOKIE = 'sq_in';

export function siteCookieFor(status: SessionStatus): string | null {
  if (status === 'ready' || status === 'needsSetup') return `${SITE_COOKIE}=1; path=/; max-age=31536000; samesite=lax; secure`;
  if (status === 'signedOut') return `${SITE_COOKIE}=; path=/; max-age=0; samesite=lax; secure`;
  return null;
}

/** The marker is there while nobody is signed in: the last person on this browser never signed out themselves. */
export function signedInHereBefore(): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  return new RegExp(`(^|; )${SITE_COOKIE}=1`).test(document.cookie ?? '');
}

/**
 * Why this browser is signed out, kept until someone signs in or it was read and moved on from (owner, 29 Dec 2026): the page that
 * first notices also clears the marker above, so without this a reload or another tab showed a sign-in with no reason.
 * 'left': the person signed out themselves, which needs no explaining.
 */
const ENDED = 'sq_ended';
export type Ended = 'not_signed_in' | 'disabled' | 'left';
export function endedHere(): Ended | null {
  try {
    const why = Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem(ENDED) : null;
    return why === 'not_signed_in' || why === 'disabled' || why === 'left' ? why : null;
  } catch {
    return null;
  }
}
export function rememberEnded(why: Ended | null) {
  try {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
    if (why) localStorage.setItem(ENDED, why);
    else localStorage.removeItem(ENDED);
  } catch {
    // Storage switched off: the page that noticed still says it.
  }
}

export function useSiteCookie(status: SessionStatus) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const cookie = siteCookieFor(status);
    if (cookie) document.cookie = cookie;
  }, [status]);
}
