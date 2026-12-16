/**
 * The app subscribes browsers with the same public keys send-push signs for (website notifications, 16 Dec 2026):
 * a mismatch would make every push service refuse the messages.
 */
import { LOCAL_VAPID_PUBLIC_KEY as SENDER_LOCAL, VAPID_PUBLIC_KEY as SENDER_LIVE } from '../../supabase/functions/_shared/vapid';

import { LOCAL_VAPID_PUBLIC_KEY, VAPID_PUBLIC_KEY, vapidPublicKey } from './push';

it('has the same public keys as send-push', () => {
  expect(VAPID_PUBLIC_KEY).toBe(SENDER_LIVE);
  expect(LOCAL_VAPID_PUBLIC_KEY).toBe(SENDER_LOCAL);
  expect(VAPID_PUBLIC_KEY).not.toBe(LOCAL_VAPID_PUBLIC_KEY);
});

it('each is a P-256 public key as browsers take it (65 bytes, uncompressed)', () => {
  for (const key of [VAPID_PUBLIC_KEY, LOCAL_VAPID_PUBLIC_KEY]) {
    const bytes = Buffer.from(key, 'base64url');
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  }
});

it('uses the live key with a hosted project and the stand-in key with the local stack', () => {
  expect(vapidPublicKey('https://example-project.supabase.co')).toBe(VAPID_PUBLIC_KEY);
  expect(vapidPublicKey('http://127.0.0.1:54321')).toBe(LOCAL_VAPID_PUBLIC_KEY);
  expect(vapidPublicKey('http://192.168.1.20:54321')).toBe(LOCAL_VAPID_PUBLIC_KEY);
});
