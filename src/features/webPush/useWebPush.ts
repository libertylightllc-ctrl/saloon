/**
 * This device's website notifications for the Notifications screen and the Home card: the state (checked again
 * whenever the page comes back into view, e.g. after allowing notifications in the browser's settings) and the
 * Turn On / Turn Off / Send Me A Test actions.
 */
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { supabase } from '@/lib/supabase';

import { alertsStopped, currentState, PUSH_CHANGED, sendTest, turnOff, turnOn, wasOn, type PushState } from './webPush';

export function useWebPush() {
  const { business, branch } = useWorkspace();
  const { i18n } = useTranslation();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(() => {
    void currentState().then(setState, () => setState('unsupported'));
  }, []);

  useEffect(() => {
    check();
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onShow = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener(PUSH_CHANGED, check);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener(PUSH_CHANGED, check);
    };
  }, [check]);

  /** Runs one action: what it gave, or 'error'. Afterwards the state is what the browser says. */
  const run = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T | 'error'> => {
      setBusy(true);
      try {
        return await action();
      } catch {
        return 'error';
      } finally {
        setBusy(false);
        check();
      }
    },
    [check],
  );

  return {
    state,
    busy,
    check,
    /** 'on', or 'blocked' / 'off' when the person said no or closed the question, or 'error'. */
    turnOn: () => run(() => turnOn({ businessId: business.id, branchId: branch.id, language: i18n.language })),
    turnOff: () => run(turnOff),
    sendTest: () => run(sendTest),
  };
}

/** 'stopped': alerts were on here and ended by themselves; 'checking' until that is known; else 'no'. */
export function useAlertsStopped(state: PushState | null): 'stopped' | 'checking' | 'no' {
  const [stopped, setStopped] = useState<boolean | null>(null);
  useEffect(() => {
    let here = true;
    void alertsStopped().then(
      (now) => here && setStopped(now),
      () => here && setStopped(false),
    );
    return () => {
      here = false;
    };
  }, [state]);
  if (stopped === null) return wasOn() ? 'checking' : 'no';
  return stopped && (state === 'off' || state === 'blocked') ? 'stopped' : 'no';
}

/**
 * Whether this person gets "New online booking" alerts at this branch: the owner, its managers and front desk, and a
 * stylist (their own bookings).
 */
export function useGetsOnlineBookingAlerts(branchId: string, memberId: string) {
  return useQuery({
    queryKey: ['gets-online-booking-alerts', branchId, memberId],
    enabled: Platform.OS === 'web',
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('gets_online_booking_alerts', { p_branch: branchId });
      if (error) throw error;
      return data === true;
    },
  });
}
