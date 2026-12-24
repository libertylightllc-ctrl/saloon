/**
 * Keeps an open page on the newest version (owner, 25 Dec 2026). It asks for the website's version when the app opens,
 * when someone comes back to the tab or goes back to a kept page, and every five minutes. A new one reloads the page by
 * itself only when nothing is going on (calm.ts); otherwise a bar at the top says so, and a tap asks once more before
 * anything open is lost.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useNavigationContainerRef, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { allCalm, decide, isCustomerPage } from './calm';
import { anythingHeld } from './hold';
import { UpdateBar } from './UpdateBar';
import { alreadyReloadedFor, newerVersion, reloadFor } from './version';

const CHECK_MS = 5 * 60_000;
const LOOK_MS = 2_000;
const TOUCHES = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;

type Field = HTMLInputElement;
const editable = (el: Element | null): boolean =>
  Boolean(el && (el.matches('input, textarea, select') || (el as HTMLElement).isContentEditable));

export function UpdateWatcher({ children }: { children: ReactNode }) {
  const path = usePathname();
  const navigation = useNavigationContainerRef();
  const client = useQueryClient();
  const [version, setVersion] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const touchedAt = useRef(Number.POSITIVE_INFINITY);
  const typedIn = useRef(new Set<Field>());
  const customer = isCustomerPage(path);

  const check = useCallback(() => {
    if (document.visibilityState === 'visible') void newerVersion().then((v) => v && setVersion(v));
  }, []);

  useEffect(() => {
    // Opening counts as a touch: the app is still finding its first screen.
    touchedAt.current = Date.now();
    check();
    const timer = setInterval(check, CHECK_MS);
    const touched = () => {
      touchedAt.current = Date.now();
    };
    const typed = (e: Event) => typedIn.current.add(e.target as Field);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    document.addEventListener('input', typed, true);
    for (const t of TOUCHES) document.addEventListener(t, touched, { capture: true, passive: true });
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('input', typed, true);
      for (const t of TOUCHES) document.removeEventListener(t, touched, { capture: true });
    };
  }, [check]);

  const now = useCallback(() => {
    for (const el of typedIn.current) if (!el.isConnected) typedIn.current.delete(el);
    return decide({
      calmScreens: navigation.isReady() && allCalm(navigation.getRootState(), path),
      held: anythingHeld(),
      typing: editable(document.activeElement) || [...typedIn.current].some((el) => el.value !== ''),
      dialog: document.querySelector('[role="dialog"], [aria-modal="true"]') !== null,
      saving: client.isMutating() > 0,
      idleMs: Date.now() - touchedAt.current,
    });
  }, [navigation, client, path]);

  useEffect(() => {
    if (!version || customer) return;
    let going = false;
    const look = async () => {
      const next = alreadyReloadedFor(version) ? 'ask' : now();
      setAsking(next === 'ask');
      if (next !== 'reload' || going || document.visibilityState !== 'visible') return;
      going = true;
      // Asked again first: without a connection a reload would leave an empty page. And looked at again after the answer.
      const latest = await newerVersion();
      going = false;
      if (latest && now() === 'reload') reloadFor(latest);
    };
    void look();
    const timer = setInterval(() => void look(), LOOK_MS);
    return () => clearInterval(timer);
  }, [version, customer, now]);

  return (
    <View style={styles.fill}>
      {version && asking && !customer ? <UpdateBar onUpdate={() => reloadFor(version)} /> : null}
      <View style={styles.fill}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
