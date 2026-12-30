/**
 * The browser tab title and the page description per page (website brief 1.2). The site is one HTML page, so each
 * page sets them while it is open and puts the default back when it closes. Web only.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';

const DEFAULT_TITLE = 'Saloqo';

function setDescription(content: string | null) {
  let tag = document.querySelector('meta[name="description"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', 'description');
    document.head.appendChild(tag);
  }
  const original = tag.getAttribute('data-default') ?? tag.getAttribute('content') ?? '';
  if (!tag.hasAttribute('data-default')) tag.setAttribute('data-default', original);
  tag.setAttribute('content', content ?? original);
}

/**
 * The sign-in page arrives from the server with its own tab name. Someone already signed in is taken to Home before that page is
 * drawn, so nothing puts the name back and the tab went on saying "Sign in" (30 Dec 2026). Once the address changes, a name
 * that is still the arrived one goes back to the app's own; a page with a name of its own has set it by then.
 */
const arrived = Platform.OS === 'web' && typeof document !== 'undefined' ? { title: document.title, path: window.location?.pathname } : null;
export function useArrivedTitle(pathname: string): void {
  useEffect(() => {
    if (arrived && pathname !== arrived.path && document.title === arrived.title) document.title = DEFAULT_TITLE;
  }, [pathname]);
}

/** `noindex`: search engines are asked not to list the page while it is open (the "page not found" screen). */
export function usePageMeta(title: string | null, description?: string | null, { noindex = false } = {}) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !title) return;
    document.title = title;
    setDescription(description ?? null);
    let robots: HTMLMetaElement | null = null;
    if (noindex) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      robots.content = 'noindex';
      document.head.appendChild(robots);
    }
    return () => {
      document.title = DEFAULT_TITLE;
      setDescription(null);
      robots?.remove();
    };
  }, [title, description, noindex]);
}
