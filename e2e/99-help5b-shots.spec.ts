/**
 * Review screenshots for the two help fixes of 22 Dec (not a test: runs only with E2E_SHOTS=1, in the screenshots job of
 * a throwaway CI branch). A made-up salon with nothing on sale, both looks, 390 and 320 px: the chat's answers to the
 * short package and membership questions, and the package article.
 */
import type { Locator, Page } from '@playwright/test';

import { createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 600_000 });

const ASK = {
  en: ['How do I sell a package?', 'How do I sell a membership?'],
  ar: ['كيف أبيع باقة؟', 'كيف أبيع عضوية؟'],
  hi: ['पैकेज कैसे बेचें?', 'मेंबरशिप कैसे बेचें?'],
  ur: ['پیکج کیسے بیچیں؟', 'ممبرشپ کیسے بیچیں؟'],
  es: ['¿Cómo vendo un paquete?', '¿Cómo vendo una membresía?'],
  fr: ['Comment vendre un forfait ?', 'Comment vendre un abonnement ?'],
  pt: ['Como vendo um pacote?', 'Como vendo uma assinatura?'],
} as const;

async function shot(page: Page, target: Locator, file: string) {
  await expect(target).toBeVisible({ timeout: 30_000 });
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${file}.jpg`, type: 'jpeg', quality: 76 });
}

for (const [lang, questions] of Object.entries(ASK)) {
  test(`Help fixes, ${lang}`, async ({ browser, mode }) => {
    const dir = `e2e-results/help5/${mode}/${lang}`;
    const owner = await createOwner(mode);
    const page = await (
      await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: 'en-US',
        timezoneId: 'Asia/Dubai',
      })
    ).newPage();
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.reload();
    await page.goto('/support');
    const fixes = page.getByTestId(/^chat-help-.*-fix$/);
    for (const [i, q] of questions.entries()) {
      await id(page, 'support-input').fill(q);
      await id(page, 'support-send').click();
      await expect(fixes).toHaveCount(i + 1, { timeout: 40_000 });
      await shot(page, fixes.nth(i), `${dir}/chat-${i ? 'membership' : 'package'}-390`);
    }
    await page.setViewportSize({ width: 320, height: 700 });
    await shot(page, fixes.nth(0), `${dir}/chat-package-320`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/help/sell-package');
    await shot(page, id(page, 'help-in-your-salon'), `${dir}/article-package-390`);
  });
}
