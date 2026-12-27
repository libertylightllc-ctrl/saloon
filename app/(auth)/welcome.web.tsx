import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { leaveForWebsite } from '@/features/auth/afterSignOut';
import { Splash } from '@/features/auth/Gate';
import { useSession } from '@/features/auth/session';

/**
 * /welcome on the web is the website, not a page of the app (owner, 27 Dec 2026): a full page load of it in the
 * language on screen, or the sign-in when Saloqo was opened from the Home Screen, when there is a reason to show, or
 * when the website cannot be reached. The phone apps keep their own first page (welcome.tsx).
 */
export default function WelcomeWeb() {
  const { i18n } = useTranslation();
  const { notice } = useSession();
  const [stay, setStay] = useState(notice !== null);
  const language = i18n.language;

  useEffect(() => {
    if (stay) return;
    let live = true;
    leaveForWebsite(language).then((left) => {
      if (live && !left) setStay(true);
    });
    return () => {
      live = false;
    };
  }, [stay, language]);

  // Back from the website can bring this page back as it was, waiting for a page load that is long over: start again.
  useEffect(() => {
    const again = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);

  return stay ? <Redirect href="/sign-in" /> : <Splash />;
}
