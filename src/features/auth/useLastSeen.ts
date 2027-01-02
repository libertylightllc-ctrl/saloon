import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { tellDevice } from '@/features/teamAlerts/thisDevice';
import { supabase } from '@/lib/supabase';

import { useRememberLanguage } from './rememberLanguage';
import { useSession } from './session';

const HOUR = 60 * 60 * 1000;

/**
 * Tells the database this login opened the app and in which language (owner's brief, Part B: the console's "Active
 * salons", and writing to an owner in their language): when the app starts, when it comes back after an hour or
 * more, and when the language changes. Only a hint: a failure is ignored, and the database writes at most once an
 * hour anyway.
 */
export function useLastSeen(): void {
  const { member, branch } = useSession();
  const { i18n } = useTranslation();
  const last = useRef<{ key: string; at: number } | null>(null);
  const business = member?.active ? member.business_id : null;
  const language = i18n.language;
  const memberId = member?.active ? member.id : null;
  const branchId = branch?.id ?? null;

  // "New Device" for the owner and managers; beside the app, which never waits for it.
  useEffect(() => {
    if (memberId && branchId) void tellDevice(memberId, branchId);
  }, [memberId, branchId]);

  useEffect(() => {
    if (!business) return;
    const touch = () => {
      const key = `${business}:${language}`;
      const now = Date.now();
      if (last.current?.key === key && now - last.current.at < HOUR) return;
      last.current = { key, at: now };
      supabase.rpc('touch_seen', { p_business: business, p_language: language }).then(
        () => undefined,
        () => undefined,
      );
    };
    touch();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') touch();
    });
    return () => sub.remove();
  }, [business, language]);
}

/**
 * Renders nothing; keeps useLastSeen running inside the session, and keeps the account's language up to date wherever
 * the person changes it, so the sign-in emails (password reset, confirm your email) are in the language they use
 * (Batch 2, item 6, approved 14 Dec 2026).
 */
export function SeenTracker(): null {
  const { session } = useSession();
  useLastSeen();
  useRememberLanguage(session);
  return null;
}
