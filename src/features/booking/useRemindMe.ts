/**
 * Remind Me (Release 7 B-1): a website notification before the visit, on the device that opened the private booking
 * link. No login: the link itself is the key. The browser is asked only on a tap. An iPhone allows notifications only
 * from the Home Screen, so there the page's own icon opens this booking (public/booking.webmanifest has no start
 * address, so the icon opens the page it was made from).
 */
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { bookingEndpoint, currentBrowser, forgetBooking, markBooking, subscribeForBooking, type PushState } from '@/features/webPush/webPush';
import { supabase } from '@/lib/supabase';

async function register(token: string, language: string, sub: PushSubscription) {
  const keys = sub.toJSON().keys ?? {};
  const { error } = await supabase.rpc('public_remind_me', {
    p_token: token, p_endpoint: sub.endpoint, p_p256dh: keys.p256dh ?? '', p_auth: keys.auth ?? '', p_language: language,
  });
  if (error) throw error;
  markBooking(token, sub.endpoint);
}

/** The page's icon and name on the Home Screen are the booking's while it is open. */
function useBookingIcon() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const link = document.querySelector('link[rel="manifest"]');
    const name = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    link?.setAttribute('href', '/booking.webmanifest');
    name?.setAttribute('content', 'My Booking');
    return () => {
      link?.setAttribute('href', '/manifest.webmanifest');
      name?.setAttribute('content', 'Saloqo');
    };
  }, []);
}

export function useRemindMe(token: string, language: string) {
  useBookingIcon();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const check = useCallback(async () => {
    const browser = await currentBrowser().catch(() => 'unsupported' as const);
    // 'on' is for this booking: the browser may be signed up for another one, or for the team's alerts.
    setState(browser === 'on' && !bookingEndpoint(token) ? 'off' : browser);
  }, [token]);

  useEffect(() => {
    void Promise.resolve().then(check);
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    // Opening the page again keeps the device's address current; it asks nothing.
    if (bookingEndpoint(token)) {
      void subscribeForBooking(false).then((sub) => (sub ? register(token, language, sub) : markBooking(token, null))).catch(() => undefined).then(check);
    }
    const onShow = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [check, token, language]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      await check();
    }
  };
  return {
    state,
    busy,
    error,
    turnOn: () =>
      run(async () => {
        const sub = await subscribeForBooking(true);
        if (sub) await register(token, language, sub);
      }),
    turnOff: () =>
      run(async () => {
        const endpoint = bookingEndpoint(token);
        if (endpoint) {
          const { error: failed } = await supabase.rpc('public_remind_off', { p_token: token, p_endpoint: endpoint });
          if (failed) throw failed;
        }
        await forgetBooking(token);
      }),
  };
}
