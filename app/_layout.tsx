import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { startTransition, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SalonTypeProvider, useSalonType } from '@/features/auth/salonType';
import { SessionProvider, useSession } from '@/features/auth/session';
import { SeenTracker } from '@/features/auth/useLastSeen';
import { ConsoleDoor } from '@/features/consoleLogin/ConsoleDoor';
import { AppErrorBoundary } from '@/features/errors/AppErrorBoundary';
import { SettingUpScreen } from '@/features/setup/SettingUpScreen';
import { useTrackChatBranch, useTrackLastScreen } from '@/features/support/lastScreen';
import { UpdateWatcher } from '@/features/update/UpdateWatcher';
import { useBootShellSafety } from '@/lib/bootShell';
import { loadFonts } from '@/lib/fonts';
import { DEFAULT_LANGUAGE, i18n, initI18n } from '@/lib/i18n';
import { bootstrapLanguage } from '@/lib/language';
import { useArrivedTitle } from '@/lib/pageMeta';
import { usePageIcon } from '@/lib/privatePages';
import { queryClient } from '@/lib/queryClient';
import { backendReady } from '@/lib/supabase';
import { DEFAULT_MODE, DirectionProvider, ThemeProvider } from '@/theme';
import { ToastProvider } from '@/ui';
import { GestureRoot, SheetProvider } from '@/ui/SheetHost';

SplashScreen.preventAutoHideAsync().catch(() => {});

async function startLanguage() {
  try {
    await bootstrapLanguage();
  } catch (error) {
    console.warn('Language setup failed; using English.', error);
    await Promise.all([initI18n(DEFAULT_LANGUAGE), loadFonts(DEFAULT_LANGUAGE)]);
  }
}

/** Signed in: the branch's mode. Before that: the salon type chosen on this device. */
function AppTheme({ children }: { children: ReactNode }) {
  const { branch } = useSession();
  useTrackChatBranch(branch?.id);
  const { salonType } = useSalonType();
  return <ThemeProvider mode={branch?.mode ?? salonType ?? DEFAULT_MODE}>{children}</ThemeProvider>;
}

export default function RootLayout() {
  useTrackLastScreen();
  const pathname = usePathname();
  useBootShellSafety(pathname);
  usePageIcon(pathname);
  useArrivedTitle(pathname);
  const [languageReady, setLanguageReady] = useState(false);

  useEffect(() => {
    // Website: the app's first full draw is not urgent (the instant first screen is showing, or nothing yet), so React
    // draws it in small slices and the page stays responsive meanwhile (speed project, 13 Dec 2026).
    const show = () => setLanguageReady(true);
    startLanguage().finally(() => (Platform.OS === 'web' ? startTransition(show) : show()));
  }, []);

  // The language's fonts load with it (src/lib/fonts.ts); one that fails falls back to the system font.
  const ready = languageReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  if (!backendReady) {
    return (
      <I18nextProvider i18n={i18n}>
        <SafeAreaProvider>
          <ThemeProvider mode={DEFAULT_MODE}>
            <DirectionProvider>
              <SettingUpScreen />
            </DirectionProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </I18nextProvider>
    );
  }

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <GestureRoot>
            <SalonTypeProvider>
              <SessionProvider>
                <SeenTracker />
                <AppTheme>
                  <DirectionProvider>
                    {/* Toasts wrap the sheet host so forms inside sheets can raise them, and draw above sheets. */}
                    <ToastProvider>
                      <SheetProvider>
                        <UpdateWatcher>
                          <AppErrorBoundary>
                            <ConsoleDoor>
                              <Stack screenOptions={{ headerShown: false }} />
                            </ConsoleDoor>
                          </AppErrorBoundary>
                        </UpdateWatcher>
                      </SheetProvider>
                    </ToastProvider>
                  </DirectionProvider>
                </AppTheme>
              </SessionProvider>
            </SalonTypeProvider>
          </GestureRoot>
        </SafeAreaProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
