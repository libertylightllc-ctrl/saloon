/**
 * Review pictures for Arafath's answers to the A-to-Z report (test-run branch only, never on main): Home with the
 * Expected Cash line and an old day never closed, /contact when signed in, and a language page when signed in; in
 * English, Arabic and Urdu. Pictures go to e2e-results/shots/a2z-*.png.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate, sellCustom, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { useSite } from './support/site';
import { id, ownerOn } from './support/ui';

const site = useSite(8600);
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `e2e-results/shots/a2z-${name}.png`, fullPage });

async function cashOn(owner: Owner, daysAgo: number, cash: number): Promise<string> {
  const day = dubaiDate(-daysAgo);
  const sold = await sellCustom(owner.client, owner, { cash });
  for (const q of [
    admin.from('sales').update({ business_date: day }).eq('id', sold.sale_id),
    admin.from('journal_entries').update({ business_date: day }).eq('source_id', sold.sale_id),
  ]) {
    const { error } = await q;
    if (error) throw error;
  }
  return day;
}

for (const lang of ['en', 'ar', 'ur'] as const) {
  test(`a2z ${lang}: Home with earlier days; Contact when signed in`, async ({ page, mode }) => {
    test.setTimeout(120_000);
    const owner = await createOwner(mode);
    const counted = await cashOn(owner, 31, 9_483);
    const count = await owner.client.rpc('submit_cash_count', {
      p: { branch_id: owner.branchId, business_date: counted, counted_cash_minor: 9_483, submit: true, drawer_closed_confirmed: true },
    });
    if (count.error) throw count.error;
    const close = await owner.client.rpc('approve_cash_closing', { p_id: (count.data as { id: string }).id });
    if (close.error) throw close.error;
    await cashOn(owner, 30, 4_500);
    await cashOn(owner, 20, 2_000);
    await cashOn(owner, 2, 1_500);

    await page.addInitScript((code) => localStorage.setItem('settings.language', code), lang);
    await ownerOn(page, mode, owner.email, owner.password);
    await expect(id(page, 'kpi-expected-cash-sub')).toBeVisible();
    await expect(id(page, 'attention-unclosed-older')).toBeVisible();
    await page.waitForTimeout(2_000);
    await shot(page, `${mode}-${lang}-home`);
    // Home scrolls inside the app: a second picture at "Needs attention".
    await id(page, 'attention-unclosed-older').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1_000);
    await shot(page, `${mode}-${lang}-attention`, false);
    await page.goto('/contact');
    await expect(page).toHaveURL(/\/support$/);
    await expect(id(page, 'support-input')).toBeVisible();
    await page.waitForTimeout(1_500);
    await shot(page, `${mode}-${lang}-contact`, false);
  });
}

for (const lang of ['ar', 'ur'] as const) {
  test(`a2z ${lang}: the language page when signed in on the device`, async ({ page, mode }) => {
    await page.goto(`${site()}/${lang}`);
    await page.evaluate(() => localStorage.setItem('sb-local-auth-token', '{}'));
    const tab = await page.context().newPage();
    await tab.goto(`${site()}/${lang}`);
    await tab.waitForLoadState('networkidle');
    expect(new URL(tab.url()).pathname).toBe(`/${lang}`);
    await tab.waitForTimeout(1_000);
    await shot(tab, `${mode}-${lang}-site-signed-in`, false);
  });
}
