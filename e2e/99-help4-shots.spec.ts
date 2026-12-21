/**
 * Review screenshots for Help A to Z part 4 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). A made-up salon on a test database, at 390 px and 320 px, both looks, in English, Arabic, Urdu
 * and Spanish: the "not yet" card in help search, Did this help? under an article, and the chat's three kinds of
 * answer (an article without AI, a "not yet", a General Tip from the backup AI). Pictures go to
 * e2e-results/help4/<look>/<lang>/<picture>-<size>.jpg.
 */
import type { Locator, Page } from '@playwright/test';

import { createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 1_200_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
/** Per language: a question an article answers alone, and a "not yet" one. */
const ASK = {
  en: ['How do I add a staff member?', 'Can Saloqo send SMS reminders?'],
  ar: ['زبون دخل بدون موعد وين اسجله', 'تذكير sms'],
  ur: ['نیا باربر کیسے ڈالوں', 'sms'],
  es: ['como agrego un barbero nuevo', 'sms'],
} as const;

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(700);
}

async function shot(page: Page, target: Locator, file: string) {
  await expect(target).toBeVisible({ timeout: 30_000 });
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await page.screenshot({ path: `${file}.jpg`, type: 'jpeg', quality: 76 });
}

for (const [lang, [article, notYet]] of Object.entries(ASK)) {
  test(`Help part 4, ${lang}`, async ({ browser, mode }) => {
    const dir = `e2e-results/help4/${mode}/${lang}`;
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

    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/help');
      await id(page, 'help-search').fill(notYet);
      await shot(page, id(page, 'help-not-yet'), `${dir}/search-not-yet-${size.name}`);
      await page.goto('/help/add-staff');
      await shot(page, id(page, 'help-rate'), `${dir}/article-rate-${size.name}`);
    }
    await id(page, 'help-rate-no').click();
    await shot(page, id(page, 'help-rate-thanks'), `${dir}/article-rated-no-390`);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/support');
    const answers = id(page, 'support-message-assistant');
    for (const [i, q] of [article, notYet, 'groq down: ideas to bring customers back'].entries()) {
      await id(page, 'support-input').fill(q);
      await id(page, 'support-send').click();
      await expect(answers.nth(i)).toBeVisible({ timeout: 30_000 });
      await shot(page, answers.nth(i), `${dir}/chat-${i + 1}-390`);
    }
  });
}
