/**
 * The salon app's public VAPID keys (website notifications, 16 Dec 2026): browsers accept pushes only when they are
 * signed by the private half of the key they subscribed with. The live private key is only a Supabase secret
 * (VAPID_PRIVATE_KEY, for send-push); the local stack's stand-in pair is in supabase/config.toml ("local-…", which a
 * live project ignores). The app has the same two public keys (src/config/push.ts; a test keeps them equal).
 */
export const VAPID_PUBLIC_KEY = 'BKvnEEg8I2BQejqduNcx2lWRw5yM9ow6wig8Kh9P6PcRkb1A-_6S6rp2sbf9nuo_6lVIL7_4Ve4nsL2WX1QvzY0';
export const LOCAL_VAPID_PUBLIC_KEY = 'BHk6VU5ItZSRgwEtWYjiGH-fudLxtVoqIq9bvsTTMu2ZnwlXfhUQe2GHmeFWwBa5CeO7mzEbhj7vnacPFZxJTk0';
/** Who to contact about these pushes, as push services ask (Apple needs an https: or mailto: address). */
export const VAPID_SUBJECT = 'https://www.saloqo.com';
