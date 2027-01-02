/**
 * The link "Choose A Plan" in an email (owner, 2 Jan 2027) opens saloqo.com/plan. Someone who is not signed in there signs
 * in first and then sees Plan & Billing, also with Google, which comes back to the site's bare address. Only this one
 * page is remembered, for this tab and for 30 minutes; never another address.
 */
import { Platform } from 'react-native';

const KEY = 'sq.openPlan';
const KEEP_MS = 30 * 60_000;

/** Read once, when the page opens: the router moves on before the session is known. */
export function rememberPlanLink(path: string | null, now = Date.now()): void {
  if (path !== '/plan') return;
  try {
    window.sessionStorage.setItem(KEY, String(now));
  } catch {
    // Without storage they land on Home, as before.
  }
}
if (Platform.OS === 'web' && typeof window !== 'undefined') rememberPlanLink(window.location?.pathname ?? null);

export function planWaits(now = Date.now()): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    const at = Number(window.sessionStorage.getItem(KEY) ?? 0);
    return at > 0 && now - at < KEEP_MS;
  } catch {
    return false;
  }
}

export function planOpened(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
