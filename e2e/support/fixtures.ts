import { test as base, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

import { gents } from '../../src/theme/gents';
import { ladies } from '../../src/theme/ladies';

import type { Mode } from './api';

export interface Options {
  mode: Mode;
  /** The Home of a new salon (design step 2). Off, so a test's fresh salon opens on the usual Home it is about. */
  newHome: boolean;
}

/** As if "Go To The Usual Home" was tapped on this device. */
export const usualHome = (context: BrowserContext) => context.addInitScript(() => localStorage.setItem('sq_new_home_off', '1'));

/** '#0B6B5E' → 'rgb(11, 107, 94)', the way getComputedStyle reports it. */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

/** Colours only the chosen theme uses — read from the theme files, so the tests follow any change. */
export const THEME = {
  gents: { primaryText: rgb(gents.colors.primaryText), primaryAction: rgb(gents.colors.primaryAction), staff: 'Barber', anyStaff: 'Any Barber' },
  ladies: { primaryText: rgb(ladies.colors.primaryText), primaryAction: rgb(ladies.colors.primaryAction), staff: 'Stylist', anyStaff: 'Any Stylist' },
} as const;

/** Saloqo's own look (Midnight & Mint), which the welcome, sign-in and sign-up keep whatever the salon type
 *  (BrandLook; owner's brief of 13 Dec 2026): their instant first screen is drawn in it. */
export const BRAND = { primaryAction: rgb(gents.colors.primaryAction) } as const;

/** Records API errors, failed requests and console errors of a page, with timestamps. */
function recordNetwork(page: Page, label: string, lines: string[]) {
  const t0 = Date.now();
  const at = () => `${label} +${((Date.now() - t0) / 1000).toFixed(1)}s`;
  page.on('response', (r) => {
    if (r.url().includes(':54321') && r.status() >= 400) lines.push(`${at()} ${r.status()} ${r.request().method()} ${r.url().split('?')[0]}`);
  });
  page.on('requestfailed', (r) => {
    if (r.url().includes(':54321')) lines.push(`${at()} FAILED ${r.method()} ${r.url().split('?')[0]} ${r.failure()?.errorText}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') lines.push(`${at()} console.error ${m.text().slice(0, 200)}`);
  });
}

export const test = base.extend<Options & { device: (name?: string) => Promise<Page>; network: string[] }>({
  mode: ['gents', { option: true }],
  newHome: [false, { option: true }],
  context: async ({ context, newHome }, use) => {
    if (!newHome) await usualHome(context);
    await use(context);
  },
  /** Attached to failed tests so a failure shows what the server said, not just what the screen did. */
  network: [
    async ({ page }, use, testInfo) => {
      const lines: string[] = [];
      recordNetwork(page, 'phone A', lines);
      await use(lines);
      if (testInfo.status !== testInfo.expectedStatus && lines.length) {
        await testInfo.attach('network-and-console', { body: lines.join('\n'), contentType: 'text/plain' });
        console.log(`--- network/console for "${testInfo.title}" [${testInfo.project.name}]\n${lines.join('\n')}`);
      }
    },
    { auto: true },
  ],
  /** A second (third…) phone: a fresh browser context with its own storage. */
  device: async ({ browser, network, newHome }, use) => {
    const contexts: Awaited<ReturnType<Browser['newContext']>>[] = [];
    await use(async () => {
      const context = await browser.newContext();
      contexts.push(context);
      if (!newHome) await usualHome(context);
      const page = await context.newPage();
      recordNetwork(page, `phone ${String.fromCharCode(65 + contexts.length)}`, network);
      return page;
    });
    for (const c of contexts) await c.close();
  },
});

export { expect };
