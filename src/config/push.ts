/**
 * Website notifications (16 Dec 2026): the public key browsers subscribe with. Its private half is a Supabase secret
 * for send-push only, never in the app or the repo. The local stack has its own stand-in pair. Same values as
 * supabase/functions/_shared/vapid.ts (a test keeps them equal).
 */
export const VAPID_PUBLIC_KEY = 'BKvnEEg8I2BQejqduNcx2lWRw5yM9ow6wig8Kh9P6PcRkb1A-_6S6rp2sbf9nuo_6lVIL7_4Ve4nsL2WX1QvzY0';
export const LOCAL_VAPID_PUBLIC_KEY = 'BHk6VU5ItZSRgwEtWYjiGH-fudLxtVoqIq9bvsTTMu2ZnwlXfhUQe2GHmeFWwBa5CeO7mzEbhj7vnacPFZxJTk0';

/** The key for the backend this app talks to: a hosted project (https) or the local stack. */
export function vapidPublicKey(supabaseUrl: string): string {
  return supabaseUrl.startsWith('https://') ? VAPID_PUBLIC_KEY : LOCAL_VAPID_PUBLIC_KEY;
}
