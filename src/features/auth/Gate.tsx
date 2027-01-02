/**
 * Route guards. Each area of the app renders only in the session state it belongs to and
 * otherwise sends the user where they should be.
 */
import { Redirect, usePathname, useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { TermsCheck } from '@/features/legal/TermsCheck';
import { isStandalone } from '@/features/webPush/webPush';
import { onConsoleAddress } from '@/lib/consoleHost';
import { can } from '@/lib/permissions';
import { useTheme } from '@/theme';
import { StarSparkle } from '@/ui';

import { planOpened, planWaits } from './openPlan';
import { useSalonType } from './salonType';
import { useSession, type SessionStatus } from './session';
import { signedInHome } from './signedInHome';

export function Splash() {
  const theme = useTheme();
  return (
    <View style={[styles.splash, { backgroundColor: theme.colors.background }]}>
      <StarSparkle />
      <ActivityIndicator color={theme.colors.primary500} />
    </View>
  );
}

type Area = 'auth' | 'setup' | 'app';

/**
 * Someone signed out lands on the sign-in when this device has picked a salon type, else on the home page. Except the
 * website's bare address (saloqo.com): it always opens on the home page (owner, 2026-10-17: "https://www.saloqo.com/ it
 * not live"), whose "Sign in" still goes straight on. Whoever is told why they are signed out gets the sign-in, which
 * says it. In a browser, signing out goes to the home page, which there is the website (owner, 27 Dec 2026;
 * welcome.web.tsx); from the Home Screen and in the phone apps it goes to the sign-in (a shared till).
 */
// Read once, when the page opens: the router moves on from "/" before the session is known. The same for /contact: while
// the sign-in is checked the router reads "/" and the address bar can briefly show /contact on any page.
const opened = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : null;
const page = { openedAtSiteAddress: opened === '/', openedAtContact: opened === '/contact', wasSignedIn: false };

function signedOutHome(salonType: unknown, notice: unknown): '/sign-in' | '/welcome' {
  // From an email's link to the plan page: the sign-in, not the website.
  if (notice || isStandalone() || planWaits()) return '/sign-in';
  if (page.wasSignedIn && Platform.OS === 'web') return '/welcome';
  return salonType && !page.openedAtSiteAddress ? '/sign-in' : '/welcome';
}

const HOME: Record<Exclude<SessionStatus, 'loading'>, Area> = {
  signedOut: 'auth',
  error: 'auth',
  needsSetup: 'setup',
  ready: 'app',
};

export function Gate({ area, children }: { area: Area; children: ReactNode }) {
  const { status, platformOnly, notice } = useSession();
  const { salonType, loaded } = useSalonType();
  const pathname = usePathname();
  // Once signed in, a later sign-out (or a login switched off) is not the site opening: back to the sign-in.
  useEffect(() => {
    if (status === 'ready' || status === 'needsSetup') {
      page.openedAtSiteAddress = false;
      page.wasSignedIn = true;
    }
    // The page opened at /contact counts for the first sign-in check only (A-to-Z answers, 14 Dec 2026).
    if (status !== 'loading') page.openedAtContact = false;
  }, [status]);
  // The Console's own address shows no salon page; ConsoleDoor lets nobody this far without the code.
  if (onConsoleAddress) return <Redirect href="/console" />;
  if (status === 'loading' || !loaded) return <Splash />;
  const target = HOME[status];
  // Signed in: new terms are accepted before carrying on (still-open brief, Part 3.4).
  if (target === area) {
    if (area === 'auth') return <>{children}</>;
    return (
      <TermsCheck>
        {children}
        {area === 'app' ? <OpenPlan /> : null}
      </TermsCheck>
    );
  }
  if (target === 'auth') return <Redirect href={signedOutHome(salonType, notice)} />;
  // A platform owner whose salon was closed has no salon to set up again: the console is their place.
  if (target === 'setup') return <Redirect href={platformOnly ? '/console' : '/setup'} />;
  return <Redirect href={area === 'auth' ? signedInHome(pathname, page.openedAtContact, platformOnly) : '/'} />;
}

/** After signing in from an email's link: on to Plan & Billing, once. Staff, who have no such page, stay on Home. */
function OpenPlan() {
  const { role } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!role || !planWaits()) return;
    planOpened();
    if (pathname !== '/plan' && can(role, 'viewPlan')) router.push('/plan');
  }, [role, pathname, router]);
  return null;
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
});
