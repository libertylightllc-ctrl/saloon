import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { gents } from './gents';
import { ladies } from './ladies';
import { isMode, type Mode, type Theme } from './tokens';
import { unisex } from './unisex';
import { pets } from './pets';
import { wellness } from './wellness';

export const themes: Record<Mode, Theme> = { gents, ladies, unisex, wellness, pets };

/** Used before a salon type is chosen (the welcome screen). */
export const DEFAULT_MODE: Mode = 'gents';

interface ThemeContextValue {
  theme: Theme;
  mode: Mode;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * The look follows the signed-in branch's mode; before sign-in it follows the salon type chosen
 * on this device. The caller decides which — this just applies it.
 */
export function ThemeProvider({ mode, children }: { mode: Mode; children: ReactNode }) {
  // A type this build does not know yet (a newer salon type from the server) shows the default look, not a crash.
  const known = isMode(mode) ? mode : DEFAULT_MODE;
  const value = useMemo(() => ({ theme: themes[known], mode: known }), [known]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Saloqo's own look (the men's salon look, Midnight & Mint) for the screens that belong to Saloqo rather than to a salon:
 * the welcome and sign-in pages, a booking link (its first screen and preview picture are drawn in it before the app
 * loads) and the console. The words still follow the salon type.
 */
export function BrandLook({ children }: { children: ReactNode }) {
  const outer = useContext(ThemeContext);
  const mode = outer?.mode ?? DEFAULT_MODE;
  const value = useMemo(() => ({ theme: { ...themes.gents, mode }, mode }), [mode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function useThemeContext(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>');
  return value;
}

export function useTheme(): Theme {
  return useThemeContext().theme;
}

export function useThemeMode(): { mode: Mode } {
  return { mode: useThemeContext().mode };
}
