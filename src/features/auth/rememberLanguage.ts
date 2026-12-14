import type { Session } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { isLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

/**
 * The account's language (user_metadata.language): someone who signed up but has no salon yet is written to in it
 * (owner's brief C7: the setup reminder and the warning before an unused account is deleted), and so are the sign-in
 * emails, password reset included (Batch 2, item 6). Signing up with an email records it; the setup screen and, once
 * signed in, the whole app keep it up to date (SeenTracker), and record it for a Google sign-up. Only a hint: a
 * failure is ignored.
 */
export function useRememberLanguage(session: Session | null) {
  const { i18n } = useTranslation();
  const language = i18n.language;
  const user = session?.user.id;
  const saved: unknown = session?.user.user_metadata?.language;
  useEffect(() => {
    if (!user || !isLanguage(language) || saved === language) return;
    supabase.auth.updateUser({ data: { language } }).then(
      () => undefined,
      () => undefined,
    );
  }, [user, language, saved]);
}
