/**
 * A booking page's public data for the website's server functions (link previews, the card picture), read with the
 * public key as any visitor would. `moved`: the salon's current link when `slug` is one it used before (owner's fix list
 * D3). `failed`: the database could not be asked, so nobody knows whether the link is real (never read as "no such
 * salon": website fixes of 12 Dec 2026, A1).
 */
import type { PreviewPage } from './bookingPreview';

export const SLUG = /^[a-z0-9-]{3,40}$/;

/** The answer (null: the database answered "nothing"), or `failed` when it could not be asked. */
type Answer<T> = { value: T | null; failed: boolean };

export async function rpc<T>(name: string, body: Record<string, unknown>): Promise<Answer<T>> {
  const base = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!base.startsWith('https://') || !key) return { value: null, failed: true };
  try {
    const response = await fetch(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return { value: null, failed: true };
    return { value: (await response.json()) as T | null, failed: false };
  } catch {
    return { value: null, failed: true };
  }
}

export function storageUrl(): string {
  return (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
}

export interface BookingLookup {
  page: PreviewPage | null;
  moved: string | null;
  failed: boolean;
}

export async function bookingPage(slug: string): Promise<BookingLookup> {
  if (!SLUG.test(slug)) return { page: null, moved: null, failed: false };
  const page = await rpc<PreviewPage>('public_booking_page', { p_slug: slug });
  if (page.failed) return { page: null, moved: null, failed: true };
  if (page.value?.salon) return { page: page.value, moved: null, failed: false };
  const moved = await rpc<string>('public_booking_link', { p_slug: slug });
  const to = moved.value;
  return { page: null, moved: typeof to === 'string' && SLUG.test(to) && to !== slug ? to : null, failed: moved.failed };
}
