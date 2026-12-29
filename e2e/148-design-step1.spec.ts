/**
 * The new look, step 1 (owner, 29 Dec 2026): an empty page says what is missing, what it is good for and how to start; the switch in
 * the header; nothing is wider than the screen. With E2E_SHOTS=1 it keeps pictures of the pages for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7 } from './support/salon7';
import { id, ownerOn, queueView } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 860 };

const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d1-${name}.png` });
async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]').filter({ visible: true })).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
}
const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('an empty page: the month, a first category, last month, and how it works', async ({ page, mode }) => {
  test.setTimeout(180_000);
  const owner = await createOwner(mode, { openingCash: 50_000 });
  await ownerOn(page, mode, owner.email, owner.password);
  await page.setViewportSize(PHONE);
  await open(page, '/expenses');
  await expect(id(page, 'empty-state')).toContainText('No expenses in');
  await expect(id(page, 'expenses-before')).toHaveCount(0);
  await id(page, 'empty-help').click();
  // The page's only article opens by itself.
  await expect(page).toHaveURL(/\/help(\?from=%2F|\/)expenses/);
  await page.goto('/expenses');
  // Rent is chosen in the form already.
  await id(page, 'expense-start-rent').click();
  await expect(id(page, 'expense-category-rent')).toHaveAttribute('aria-pressed', 'true');
  // An expense of last month shows with its number and total, and opens that month.
  const [year, month] = dubaiDate(0).split('-').map(Number) as [number, number];
  const before = new Date(Date.UTC(year, month - 2, 15)).toISOString().slice(0, 10);
  const category = ok(await admin.from('expense_categories').select('id').eq('key', 'rent').eq('business_id', owner.businessId).single())!;
  const paid = await owner.client.rpc('record_expense', {
    p: { branch_id: owner.branchId, category_id: category.id, amount_minor: 12_000, method: 'bank', business_date: before },
  });
  expect(paid.error).toBeNull();
  await open(page, '/expenses');
  await expect(id(page, 'expenses-before')).toContainText('1 expense');
  await expect(id(page, 'expenses-before')).toContainText('120.00');
  await id(page, 'expenses-before').click();
  await expect(id(page, 'expense-rent')).toBeVisible();
});

const PAGES = [
  'expenses', 'purchases', 'gift-cards', 'waitlist', 'sales', 'customers', 'services', 'inventory', 'staff', 'commission', 'approvals', 'cash-closing',
  'expenses/new', 'customers/form', 'services/form', 'reports', 'more', 'sale', 'queue', 'hours', 'settings/branch', 'notifications', 'profile', 'leave', 'payroll', 'accounts',
] as const;

test('no page is wider than a small phone, in English and Arabic', async ({ page, mode }) => {
  test.setTimeout(600_000);
  const s = await salon7(mode);
  const day = dubaiDate(0);
  const rows = [['Maya Saleh', '10:00', 'waiting', s.saraId], ['Noura Ali', '14:00', 'booked', s.adamId], ['Salma Khan', '16:30', 'booked', s.saraId]] as const;
  const made = ok(
    await admin.from('appointments').insert(
      rows.map(([customer_name, time, status, employee_id]) => ({
        business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name, employee_id, status, source: 'phone', duration_min: 60, business_date: day, scheduled_at: `${day}T${time}:00+04:00`,
      })),
    ).select('id'),
  )!;
  ok(await admin.from('appointment_services').insert(made.map((a) => ({ appointment_id: a.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }))).select('id'));
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  const wide: string[] = [];
  for (const lang of ['en', 'ar']) {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const path of PAGES) {
      await open(page, `/${path}`, lang);
      const over = await tooWide(page);
      if (over > 0) wide.push(`${lang} ${path}: ${over}`);
      if (shots) {
        await page.setViewportSize(PHONE);
        await shoot(page, `${mode}-${path.replace('/', '-')}-${lang}`);
        if (lang === 'en') {
          await page.setViewportSize(COMPUTER);
          await shoot(page, `${mode}-${path.replace('/', '-')}-computer`);
        }
        await page.setViewportSize({ width: 320, height: 700 });
      }
    }
  }
  expect(wide).toEqual([]);
  await page.setViewportSize(PHONE);
  await open(page, '/queue');
  await queueView(page, 'calendar');
  await expect(id(page, 'queue-calendar')).toBeVisible();
  if (shots) await shoot(page, `${mode}-calendar-en`);
});
