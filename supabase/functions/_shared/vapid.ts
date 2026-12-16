/**
 * The salon app's public VAPID keys (website notifications, 16 Dec 2026): browsers accept pushes only when they are
 * signed by the private half of the key they subscribed with. The live private key is only a Supabase secret
 * (VAPID_PRIVATE_KEY, for send-push); the local stack's stand-in pair is in supabase/config.toml ("local-…", which a
 * live project ignores). The app has the same two public keys (src/config/push.ts; a test keeps them equal).
 */
export const VAPID_PUBLIC_KEY = 'BMhaFzP5TR8JCuaOY9tCCJQzoKb6yLgxF9n1V1rtYRMBHvvYs53g80MxN02kOz6NeFzWrKsw0ZeqKPf8W8ifzcQ';
export const LOCAL_VAPID_PUBLIC_KEY = 'BHk6VU5ItZSRgwEtWYjiGH-fudLxtVoqIq9bvsTTMu2ZnwlXfhUQe2GHmeFWwBa5CeO7mzEbhj7vnacPFZxJTk0';
/** Who to contact about these pushes, as push services ask (Apple needs an https: or mailto: address). */
export const VAPID_SUBJECT = 'https://www.saloqo.com';
