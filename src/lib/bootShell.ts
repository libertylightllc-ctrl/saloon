/**
 * The instant first screen (scripts/site/bootShell.mjs): on a phone the web page draws the top of the sign-in page or
 * a booking link before the app's code has loaded, and covers the page while the app starts underneath. The app takes
 * it away once its own screen has drawn (two frames later, so there is never a blank moment), when the app goes to
 * another address than the one it was drawn for, or after 20 seconds whatever happens. Nothing to do on a phone app.
 */
import { useEffect } from 'react';

function shell(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('boot');
}

export function hideBootShell(): void {
  shell()?.remove();
}

/** The address the instant screen was drawn for, while it is on the page. */
export function bootShellPath(): string | null {
  return shell()?.dataset.path ?? null;
}

/** Takes the instant screen away once `drawn` is true and the screen has had two frames to paint. */
export function useHideBootShell(drawn = true): void {
  useEffect(() => {
    if (!drawn || !shell()) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(hideBootShell);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [drawn]);
}

/** The root's safety net: another address than the drawn one, or 20 seconds, and the instant screen goes. */
export function useBootShellSafety(pathname: string): void {
  useEffect(() => {
    const path = bootShellPath();
    if (path !== null && path !== pathname) hideBootShell();
  }, [pathname]);
  useEffect(() => {
    if (!shell()) return;
    const timer = setTimeout(hideBootShell, 20_000);
    return () => clearTimeout(timer);
  }, []);
}
