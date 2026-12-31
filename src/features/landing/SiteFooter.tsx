/**
 * The website's footer under the public pages the app draws: Privacy, Terms and Contact (owner, 31 Dec 2026). It is the
 * website's own (scripts/site/page.mjs renderFooter, built to /site/footer-<lang>.html), put in a shadow root so neither
 * page's styles touch the other; the WhatsApp number, the company line and the support email are today's from the
 * Console, as on the website (scripts/site/client.js). Nothing in the phone apps, nor where the website was not built
 * (local development).
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { useSiteCompany } from '@/features/company/api';
import { footerLine } from '@/features/company/text';

import { useContact } from './contact';

const dubaiYear = () => Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Dubai', year: 'numeric' }).format(new Date()));

async function footerHtml(language: string): Promise<string | null> {
  const response = await fetch(`/site/footer-${language}.html`);
  const html = response.ok ? await response.text() : '';
  // A server without this file may answer with the app's page instead.
  return html.includes('data-site-footer') ? html : null;
}

export function SiteFooter() {
  return Platform.OS === 'web' ? <WebFooter /> : null;
}

function WebFooter() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const box = useRef<View>(null);
  const html = useQuery({ queryKey: ['site-footer', language], queryFn: () => footerHtml(language), staleTime: Infinity, retry: 1 }).data;
  const company = useSiteCompany().data;
  const { hasWhatsApp, whatsappUrl } = useContact();
  const whatsapp = hasWhatsApp ? whatsappUrl() : null;
  const line = company ? footerLine(company, t, language, dubaiYear()) : null;
  const email = company?.support_email?.trim() ?? '';

  useEffect(() => {
    const host = box.current as unknown as HTMLElement | null;
    if (!host) return;
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    root.innerHTML = html ?? '';
    // Fonts only load from the page itself, not from inside a shadow root.
    const fonts = root.querySelector('style[data-fonts]');
    if (fonts) {
      document.getElementById('site-footer-fonts')?.remove();
      fonts.id = 'site-footer-fonts';
      document.head.appendChild(fonts);
    }
  }, [html]);

  useEffect(() => {
    const root = (box.current as unknown as HTMLElement | null)?.shadowRoot;
    if (!root || !html) return;
    const talk = root.querySelector<HTMLAnchorElement>('a[data-wa-link]');
    if (talk) {
      talk.style.display = whatsapp ? '' : 'none';
      if (whatsapp) talk.href = whatsapp;
    }
    const last = root.querySelector('[data-company-line]');
    if (last && line) last.textContent = line;
    if (email) {
      root.querySelector('[data-support-email]')?.setAttribute('href', `mailto:${email}`);
      const text = root.querySelector('[data-support-email-text]');
      if (text) text.textContent = email;
    }
    // A language picked here is remembered, as on the website.
    const pick = (e: Event) => {
      const code = (e.target as Element | null)?.closest('a[data-lang]')?.getAttribute('data-lang');
      try {
        if (code) window.localStorage.setItem('settings.language', code);
      } catch {
        // The device keeps nothing: the link still opens that language.
      }
    };
    root.addEventListener('click', pick);
    return () => root.removeEventListener('click', pick);
  }, [html, whatsapp, line, email]);

  return <View ref={box} testID="site-footer" />;
}
