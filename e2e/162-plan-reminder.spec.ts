/**
 * A paid plan does not renew by itself (migration 251): its owner sees on Home and under the bell when it ends; staff see nothing;
 * after the end the words are about the plan and never about free time. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';
import { fromZonedTime } from 'date-fns-tz';

import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = ['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const;
test.use({ viewport: { width: 390, height: 844 } });

const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
async function seen(page: Page, name: string) {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
  }
  if (!shots) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `e2e-results/shots/pr-${name}.png` });
}

test('a paid plan near its end: Home, the bell, the last day, after it, and the next period paid', async ({ page, mode, device }) => {
  test.setTimeout(240_000);
  const owner = await createOwner(mode);
  const cashier = await createStaff(owner, 'cashier');
  const { data: biz } = await admin.from('businesses').select('timezone').eq('id', owner.businessId).single();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: biz!.timezone }).format(new Date());
  const day = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const paidUntil = (n: number) =>
    admin.from('subscriptions').update({ paid_until: day(n), free_until: day(-60) }).eq('business_id', owner.businessId).throwOnError();
  const remind = async () =>
    expect((await admin.rpc('notify_trials_ending', { p_now: fromZonedTime(`${today}T10:00:00`, biz!.timezone).toISOString() })).error).toBeNull();

  await paidUntil(11);
  await remind();
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'plan-ending')).toContainText('It does not renew by itself.');
  const till = await device();
  await staffOn(till, mode, owner.code, cashier.username, cashier.password);
  await expect(id(till, 'tab-index')).toBeVisible();
  await expect(id(till, 'plan-ending')).toHaveCount(0);

  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/');
    await expect(id(page, 'plan-ending')).toBeVisible();
    await seen(page, `home-${lang}-${mode}`);
    await page.goto('/notifications');
    await expect(id(page, 'notification-plan_ending')).toBeVisible();
    await seen(page, `bell-${lang}-${mode}`);
  }

  await paidUntil(0);
  for (const lang of ['en', 'ar']) {
    await speak(page, lang);
    await page.goto('/');
    await expect(id(page, 'plan-ending')).toBeVisible();
    await seen(page, `today-${lang}-${mode}`);
  }
  await paidUntil(-1);
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/');
    await expect(id(page, 'plan-banner')).toBeVisible();
    await seen(page, `ended-${lang}-${mode}`);
  }
  await speak(page, 'en');
  await page.goto('/');
  await expect(id(page, 'plan-banner')).toContainText('Your plan has ended');
  await expect(id(page, 'plan-banner')).toContainText('Your data is safe.');
  await page.goto('/plan');
  await expect(id(page, 'plan-status-line')).toContainText('Your plan ended on');
  await seen(page, `plan-ended-${mode}`);

  // The next period is paid: no line on Home, and the old alert is gone.
  await paidUntil(103);
  await remind();
  await page.goto('/');
  await expect(id(page, 'tab-index')).toBeVisible();
  await expect(id(page, 'plan-ending')).toHaveCount(0);
  await expect(id(page, 'plan-banner')).toHaveCount(0);
  await page.goto('/notifications');
  await expect(id(page, 'notifications-tab-bookings')).toHaveAttribute('aria-selected', 'true'); // nothing new under Other
  // Look only once the list is there: an empty page before that proves nothing.
  const [list] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/rpc/my_alerts') && (r.request().postData() ?? '').includes('"other"')),
    id(page, 'notifications-tab-other').click(),
  ]);
  expect(list.ok()).toBe(true);
  expect(((await list.json()) as { type: string }[]).filter((n) => n.type === 'plan_ending')).toEqual([]);
  await expect(id(page, 'notifications-tab-other')).toHaveAttribute('aria-selected', 'true');
  await expect(id(page, 'notification-plan_ending')).toHaveCount(0);
});
