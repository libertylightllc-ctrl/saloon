/** What the A–Z check's browser tests share (25 Dec 2026): days in the past, and pictures in English and Arabic. */
import type { Page } from '@playwright/test';

import { admin, dubaiDate, sellCustom, type Owner } from './api';
import { expect } from './fixtures';
import { id } from './ui';

export const LANGS = ['en', 'ar'] as const;
export type Lang = (typeof LANGS)[number];

/** A sale moved to `daysAgo` days before today (Dubai). Returns that day. */
export async function soldOn(owner: Owner, daysAgo: number, opts: { cash?: number; card?: number; tip?: number; employeeId?: string }) {
  const day = dubaiDate(-daysAgo);
  const sold = await sellCustom(owner.client, owner, opts);
  for (const q of [
    admin.from('sales').update({ business_date: day }).eq('id', sold.sale_id),
    admin.from('journal_entries').update({ business_date: day }).eq('source_id', sold.sale_id),
  ]) {
    const { error } = await q;
    if (error) throw error;
  }
  return day;
}

/** Counts the drawer of a day exactly as expected and approves it, as the owner does. */
export async function countDay(owner: Owner, day: string) {
  const preview = await owner.client.rpc('closing_preview', { p_branch: owner.branchId, p_date: day });
  expect(preview.error).toBeNull();
  const count = await owner.client.rpc('submit_cash_count', {
    p: {
      branch_id: owner.branchId, business_date: day, submit: true, drawer_closed_confirmed: true,
      counted_cash_minor: (preview.data as { expected_cash_minor: number }).expected_cash_minor,
    },
  });
  expect(count.error).toBeNull();
  const close = await owner.client.rpc('approve_cash_closing', { p_id: (count.data as { id: string }).id });
  expect(close.error).toBeNull();
}

/** More services in one more category, "Extras": more than fit a short list. */
export async function moreServices(owner: Owner, names: readonly string[], forPets = false) {
  const { data: category, error } = await admin.from('service_categories').insert({ business_id: owner.businessId, name: 'Extras' }).select('id').single();
  if (error) throw error;
  const { error: added } = await admin.from('services').insert(
    names.map((name, i) => ({ business_id: owner.businessId, category_id: category.id, name, price_minor: 1_000 + i * 500, duration_min: 15, for_pets: forPets })),
  );
  if (added) throw added;
}

/** "11 Dec", as the screens write a day in English. */
export const shortDay = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

/** The app in this language from the next page on. */
export async function speak(page: Page, lang: Lang) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
}

/** Nothing is wider than the phone; with E2E_SHOTS=1 a picture with `focus` in sight. */
export async function seen(page: Page, name: string, focus?: string, block: 'center' | 'start' = 'center') {
  if (focus) await id(page, focus).first().evaluate((el, at) => el.scrollIntoView({ block: at }), block);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide, `${name} is wider than the phone`).toBeLessThanOrEqual(0);
  if (process.env.E2E_SHOTS !== '1') return;
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(900);
  await page.screenshot({ path: `e2e-results/shots/az-${name}.png` });
}
