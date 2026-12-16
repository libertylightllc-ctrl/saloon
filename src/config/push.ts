/**
 * Website notifications (16 Dec 2026): the public key browsers subscribe with. Its private half is a Supabase secret
 * for send-push only, never in the app or the repo. The local stack has its own stand-in pair. Same values as
 * supabase/functions/_shared/vapid.ts (a test keeps them equal).
 */
export const VAPID_PUBLIC_KEY = 'BMhaFzP5TR8JCuaOY9tCCJQzoKb6yLgxF9n1V1rtYRMBHvvYs53g80MxN02kOz6NeFzWrKsw0ZeqKPf8W8ifzcQ';
export const LOCAL_VAPID_PUBLIC_KEY = 'BHk6VU5ItZSRgwEtWYjiGH-fudLxtVoqIq9bvsTTMu2ZnwlXfhUQe2GHmeFWwBa5CeO7mzEbhj7vnacPFZxJTk0';

/** The key for the backend this app talks to: a hosted project (https) or the local stack. */
export function vapidPublicKey(supabaseUrl: string): string {
  return supabaseUrl.startsWith('https://') ? VAPID_PUBLIC_KEY : LOCAL_VAPID_PUBLIC_KEY;
}
