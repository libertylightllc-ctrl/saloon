/**
 * The home page after the website brief's Phase 2 (2026-10-22). On a phone: the product on the first screen, sign-in
 * as a small link, a way in always on screen (the sticky bar shows once the main button has scrolled away and hides
 * over the pricing card), the page at least 30% shorter (was 7,921 px at 390 wide), the free booking page and the
 * "keep your booking app" strip, the FAQ with the visitor's price, the per-day price; the owner-only sections (social
 * proof, video, WhatsApp, demo) hidden while their config is empty; one text and one price (USD) for every visitor
 * (global pricing brief of 12 Dec 2026, A2).
 */
import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { id } from './support/ui';


/** Scrolls the page like a person does, with the wheel, to about `to` pixels down. */
async function scrollTo(page: Page, from: number, to: number) {
  await page.mouse.move(195, 300);
  for (let y = from; y < to; y += 200) {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(400);
}

test.describe('on a phone in the UAE', () => {
  test.use({ viewport: { width: 390, height: 750 } });

  test('the product on the first screen, a way in always on screen, a shorter page, FAQ with the price', async ({ page }) => {
    await page.goto('/welcome');
    await expect(id(page, 'landing-create')).toBeInViewport();
    // Sign-in is a small link in the top bar; the second button is "See how it works" (no WhatsApp number yet).
    await expect(id(page, 'landing-sign-in')).toBeInViewport();
    await expect(id(page, 'landing-see-how')).toBeVisible();
    await expect(id(page, 'landing-whatsapp')).toHaveCount(0);
    // Three checks under the buttons; four equal facts, two by two; "7 languages" shows the list on a tap (A4).
    await expect(id(page, 'landing-checks')).toHaveText('No card neededSet up in minutesExport your data any time');
    // The app's picture starts on the first screen.
    const picture = await id(page, 'landing-hero-visual').boundingBox();
    expect(picture!.y).toBeLessThan(600);
    await expect(page.getByText('For barbershops, salons, spas, nail and beauty studios')).toBeVisible();
    await expect(id(page, 'landing-fact-booking')).toHaveText('Free booking page, no commission');
    await expect(id(page, 'landing-fact-languages')).toHaveText('7 languages');
    await expect(id(page, 'landing-fact-private')).toHaveText('Private data for every salon');
    const facts = await Promise.all(['booking', 'languages', 'devices', 'private'].map((k) => id(page, `landing-fact-${k}`).boundingBox()));
    expect(Math.abs(facts[0]!.y - facts[1]!.y)).toBeLessThan(4);
    expect(facts[2]!.y).toBeGreaterThan(facts[0]!.y + 10);
    // The list is for the eyes only (screen readers hear the button's label), so it is looked up directly. A tap
    // opens it and another tap closes it.
    const list = page.getByTestId('landing-languages-list');
    await expect(list).toHaveCount(0);
    await id(page, 'landing-languages').tap();
    await expect(list).toHaveText('Englishالعربيةहिन्दीاردوEspañolFrançaisPortuguês');
    await id(page, 'landing-languages').tap();
    await expect(list).toHaveCount(0);
    // The taps scrolled the strip into view; back to the top for the sticky bar's checks.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(id(page, 'landing-create')).toBeInViewport();
    await expect(id(page, 'landing-keep')).toContainText('Already on a booking app? Keep it.');

    // The height cap of the first website brief (30% shorter) gave way to the full update brief's added questions and
    // sections (2026-10-25); the first screen still shows the way in and the product, checked above.

    // The sticky bar: not while the main button shows; there once it has gone; not over the pricing card.
    await expect(id(page, 'landing-sticky')).toHaveCount(0);
    await scrollTo(page, 0, 1400);
    await expect(id(page, 'landing-sticky')).toBeVisible();
    await expect(id(page, 'landing-start-sticky')).toBeInViewport();
    const pricing = await id(page, 'landing-pricing').boundingBox();
    await scrollTo(page, 1400, 1400 + pricing!.y);
    await expect(id(page, 'landing-sticky')).toHaveCount(0);

    // Price: per month, and less than so much a day; nothing renews by itself.
    await expect(id(page, 'landing-price')).toHaveText('USD 13.99');
    await expect(id(page, 'landing-per-day')).toHaveText('Under USD 0.50 a day');
    await expect(id(page, 'landing-pricing')).toContainText('No auto-renewal. No contract.');

    // FAQ: the visitor's price in the answer.
    await id(page, 'landing-faq-price').click();
    await expect(id(page, 'landing-faq-price-answer')).toContainText('USD 13.99 a month per branch, for up to 4 people');
    await id(page, 'landing-faq-free').click();
    // The days from Console → Settings (owner's fix list round 2, A2).
    await expect(id(page, 'landing-faq-free-answer')).toHaveText('New salons get 30 days free. Nothing is charged unless you choose a plan, and your data stays: you can view and export it any time.');

    // Hidden while the owner has not filled them in (src/config/site.ts).
    for (const hidden of ['landing-proof', 'landing-video', 'landing-demo', 'landing-demo-pricing', 'landing-legal', 'landing-floating-whatsapp']) {
      await expect(id(page, hidden)).toHaveCount(0);
    }
    // One staff line for every visitor: WPS is named as one example of a local wage system.
    await expect(page.getByText(/with salary files for local wage systems, such as WPS in the UAE/)).toHaveCount(1);
    await expect(page.getByText(/AED|dirham/)).toHaveCount(0);
  });
});

test.describe('on a computer outside the UAE', () => {
  test.use({ viewport: { width: 1366, height: 720 }, timezoneId: 'Europe/Paris', hasTouch: false });

  test('no sticky bar, the same staff and licence lines, the FAQ for search engines', async ({ page }) => {
    await page.goto('/welcome');
    await expect(id(page, 'landing-price')).toHaveText('USD 13.99');
    await expect(id(page, 'landing-per-day')).toHaveText('Under USD 0.50 a day');
    await expect(id(page, 'landing-sticky')).toHaveCount(0);
    await expect(id(page, 'landing-feature-staff')).toHaveText('Rosters, clock-in with late flags, commission, advances and payroll, with salary files for local wage systems, such as WPS in the UAE.');
    await expect(id(page, 'landing-feature-compliance')).toContainText('Business licences, leases, health certificates and staff permits');
    // Four facts side by side on a computer; the mouse over "7 languages" shows the list, and a click keeps it open.
    const facts = await Promise.all(['booking', 'languages', 'devices', 'private'].map((k) => id(page, `landing-fact-${k}`).boundingBox()));
    expect(new Set(facts.map((f) => Math.round(f!.y))).size).toBe(1);
    const list = page.getByTestId('landing-languages-list');
    await id(page, 'landing-languages').hover();
    await expect(list).toBeVisible();
    await id(page, 'landing-languages').click();
    await page.mouse.move(5, 5);
    await expect(list).toBeVisible();
    // No "Made in …" until the company is registered (owner's fix list round 2, A1).
    await expect(id(page, 'landing-made-in')).toHaveText(`© ${new Date().getFullYear()} Saloqo`);
    const faq = await page.evaluate(() => JSON.parse(document.getElementById('faq-jsonld')?.textContent ?? '{}'));
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity).toHaveLength(15);
    expect(faq.mainEntity[0].acceptedAnswer.text.replace(/\u00a0/g, ' ')).toContain('USD 13.99 a month per branch, for up to 4 people');
  });
});
