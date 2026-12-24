/** The version this page runs (a meta tag the build writes, scripts/site/version.mjs) and the one the website has now. */
const RELOADED_FOR = 'saloqo.reloadedFor';

export function runningVersion(): string | null {
  return document.querySelector('meta[name="app-version"]')?.getAttribute('content') || null;
}

/** The website's version, or null when it is the one running, there is no connection, or the build has none. */
export async function newerVersion(): Promise<string | null> {
  const running = runningVersion();
  if (!running) return null;
  try {
    const answer = await fetch('/version.json', { cache: 'no-store' });
    if (!answer.ok) return null;
    const { version } = (await answer.json()) as { version?: unknown };
    return typeof version === 'string' && version && version !== running ? version : null;
  } catch {
    return null;
  }
}

/** One reload by itself per new version: if the old page still comes back, the bar shows and it never loops. */
export function alreadyReloadedFor(version: string): boolean {
  try {
    return sessionStorage.getItem(RELOADED_FOR) === version;
  } catch {
    return true;
  }
}

export function reloadFor(version: string): void {
  try {
    sessionStorage.setItem(RELOADED_FOR, version);
  } catch {
    // Without storage the page is only reloaded by a tap.
  }
  window.location.reload();
}
