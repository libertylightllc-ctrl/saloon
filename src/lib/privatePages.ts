/**
 * A customer's private pages (their booking, card, receipt, gift card, report card): no sign-in, the link is the key.
 * Each has its own icon name and manifest, so "Add to Home Screen" makes an icon that opens that very page. The server
 * already sends them (scripts/site/pages.mjs, privatePage); this keeps them right when the app itself moves between
 * pages, and opens a private page as a new page load, because an iPhone keeps what the page had when it arrived.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { onConsoleAddress } from '@/lib/consoleHost';
import pages from '@/config/privatePages.json';

const APP = onConsoleAddress
  ? { name: 'Saloqo Console', manifest: '/console.webmanifest' }
  : { name: 'Saloqo', manifest: '/manifest.webmanifest' };

/** The private page at this address, or null for the app's own pages. */
export function privatePageAt(pathname: string) {
  const [, first, link] = pathname.split('/');
  return link ? (pages.find((p) => p.path === first) ?? null) : null;
}

/** An address that may be kept or sent on: without the private link in it. */
export function withoutLink(pathname: string): string {
  const page = privatePageAt(pathname);
  return page ? `/${page.path}/private-link` : pathname;
}

/** The icon's name and manifest follow the page that is open. */
export function usePageIcon(pathname: string): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const own = privatePageAt(pathname);
    const { name, manifest } = own ?? APP;
    // Only a real change: a phone reads the manifest again each time it is set.
    const set = (selector: string, attribute: string, value: string) => {
      const tag = document.querySelector(selector);
      if (tag && tag.getAttribute(attribute) !== value) tag.setAttribute(attribute, value);
    };
    set('link[rel="manifest"]', 'href', manifest);
    set('meta[name="apple-mobile-web-app-title"]', 'content', name);
    // Only over a name of ours: the page itself may have set its title already, in the visitor's language.
    if ([APP, ...pages].some((p) => p.name === document.title)) document.title = name;
  }, [pathname]);
}

/** After booking: the private page as a full new page, so that nothing of the booking page is kept. */
export function openMyBooking(token: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.replace(`/booking/${encodeURIComponent(token)}`);
  else router.replace({ pathname: '/booking/[token]', params: { token } });
}
