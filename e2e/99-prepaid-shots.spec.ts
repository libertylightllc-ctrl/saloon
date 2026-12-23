/** Review pictures of prepaid clarity (only in the CI commit): two widths, five languages; receipts on three papers. */
import type { Page } from '@playwright/test';

import { admin } from './support/api';
import { expect, test } from './support/fixtures';
import { prepaidSalon, receiptPath, saleOf } from './support/prepaid';
import { id, idStarts, ownerOn } from './support/ui';

test.skip(process.env.E2E_SHOTS !== '1', 'review pictures only');
const LANGS = ['en', 'ar', 'ur', 'es', 'pt'];
type Shot = { name: string; path: string; wait: string; act?: (p: Page) => Promise<void> };

async function pictures(page: Page, mode: string, lang: string, shots: Shot[]) {
  const wrong: string[] = [];
  await page.goto('/');
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
    for (const s of shots) {
      try {
        await page.goto(s.path);
        await expect((s.wait.endsWith('*') ? idStarts(page, s.wait.slice(0, -1)) : id(page, s.wait)).first()).toBeVisible({ timeout: 30_000 });
        await s.act?.(page);
      } catch (e) {
        wrong.push(`${s.name} ${lang} ${width}: ${String(e).split('\n')[0]}`);
      }
      await page.waitForTimeout(700);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) wrong.push(`${s.name} ${lang} ${width}: ${over}px too wide`);
      await page.screenshot({ path: `e2e-results/prepaid/${mode}/${s.name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
    }
  }
  expect(wrong).toEqual([]);
}

for (const lang of LANGS) {
  test(`pictures ${lang}`, async ({ page, browser, mode }) => {
    test.setTimeout(600_000);
    const s = await prepaidSalon(mode, { businessName: mode === 'gents' ? 'Al Barsha Gents' : 'Jumeirah Ladies Salon & Spa' });
    const { owner, svc } = s;
    expect((await admin.from('branches').update({ receipt_language: lang }).eq('id', owner.branchId)).error).toBeNull();
    const ok = async (r: PromiseLike<{ error: unknown }>) => expect((await r).error).toBeNull();
    await ok(owner.client.rpc('set_gift_card_months', { p_business: owner.businessId, p_months: 12 }));
    const gift = await saleOf(owner, [{ kind: 'gift_card', unit_price_minor: 20_000, qty: 1, gift: { from: 'Rania', to: 'Huda', message: 'Happy Birthday!' } }], 20_000, { customer_id: s.customerId });
    const card = gift.gift_cards![0]!;
    const used = await saleOf(owner, [{ kind: 'service', service_id: s.serviceId, qty: 1 }], 0, { customer_id: s.customerId, gift_card: { code: card.code, amount_minor: svc.price } });
    const { data: mine } = await admin.from('customer_cards').select('token').eq('customer_id', s.customerId).is('replaced_at', null).single();

    const choose = async (p: Page) => {
      await id(p, 'sale-customer').click();
      await id(p, 'customer-search').fill('Rania');
      await id(p, 'customer-result-Rania Karim').click();
      await expect(id(p, `tile-prepaid-${svc.name}`)).toBeVisible();
    };
    const pay = async (p: Page) => {
      await choose(p);
      await id(p, `tile-${svc.name}-add`).click();
      await id(p, 'checkout').click();
      await id(p, 'checkout-benefits').scrollIntoViewIfNeeded();
    };
    await ownerOn(page, mode, owner.email, owner.password);
    await pictures(page, mode, lang, [
      { name: 'sale', path: '/sale', wait: 'sale-customer' },
      { name: 'sale-chosen', path: '/sale', wait: 'sale-customer', act: choose },
      { name: 'checkout', path: '/sale', wait: 'sale-customer', act: pay },
      { name: 'checkout-points', path: '/sale', wait: 'sale-customer', act: async (p) => { await pay(p); await id(p, 'points-max').click(); await id(p, 'points-use').scrollIntoViewIfNeeded().catch(() => {}); } },
      { name: 'gift-sell', path: '/sale?item=gift_card', wait: 'gift-from-name' },
      { name: 'gift-cards', path: '/gift-cards', wait: `gift-card-${card.code}` },
      { name: 'gift-new-code', path: '/gift-cards', wait: `gift-card-new-code-${card.code}`, act: (p) => id(p, `gift-card-new-code-${card.code}`).click() },
      { name: 'gift-lasts', path: '/gift-cards', wait: 'gift-card-lasts-edit', act: (p) => id(p, 'gift-card-lasts-edit').click() },
      { name: 'customer', path: `/customers/${s.customerId}`, wait: 'customer-prepaid', act: (p) => id(p, 'customer-prepaid').scrollIntoViewIfNeeded() },
      { name: 'customer-gifts', path: `/customers/${s.customerId}`, wait: 'gift-bought', act: (p) => id(p, 'gift-bought').scrollIntoViewIfNeeded() },
      { name: 'customer-card', path: `/customers/${s.customerId}`, wait: 'customer-card-panel', act: (p) => id(p, 'customer-card-panel').scrollIntoViewIfNeeded() },
      { name: 'packages', path: '/settings/packages', wait: `package-counts-${s.packageName}` },
      { name: 'holders', path: '/settings/packages', wait: `package-counts-${s.packageName}`, act: async (p) => { await id(p, `package-counts-${s.packageName}`).click(); await expect(id(p, 'package-holder-Rania Karim')).toBeVisible(); } },
      { name: 'report-packages', path: '/reports?type=prepaid', wait: 'prepaid-books' },
      { name: 'report-memberships', path: '/reports?type=prepaid&section=memberships', wait: 'prepaid-report' },
      { name: 'report-gift-cards', path: '/reports?type=prepaid&section=gift_cards', wait: 'prepaid-books' },
      { name: 'report-points', path: '/reports?type=prepaid&section=points', wait: 'prepaid-report' },
      { name: 'branch-switch', path: "/settings/branch", wait: 'branch-card-on-receipts', act: (p) => id(p, 'branch-card-on-receipts').scrollIntoViewIfNeeded() },
      { name: 'help-gift-page', path: '/help/gift-card-page', wait: 'help-short' },
      { name: 'help-report', path: '/help/prepaid-report', wait: 'help-short' },
    ]);
    const visitor = await (await browser.newContext()).newPage();
    await pictures(visitor, mode, lang, [
      { name: 'page-card', path: `/card/${mine!.token}`, wait: 'member-card' },
      { name: 'page-gift', path: `/gift/${card.token}`, wait: 'gift-card-page' },
      { name: 'page-receipt', path: await receiptPath(used.sale_id), wait: 'receipt-download' },
    ]);

    // Receipts as they print: the package and membership sold, and the gift card used, on each paper.
    await page.setViewportSize({ width: 390, height: 844 });
    const paper = await (await browser.newContext({ deviceScaleFactor: 2 })).newPage();
    for (const [size, width] of [['58mm', 219], ['80mm', 302], ['a4', 794]] as const) {
      await ok(owner.client.rpc('update_branch', { p_branch: owner.branchId, p: { settings: { receipt_paper: size } } }));
      for (const [name, sale] of [['sold', s.soldId], ['visit', s.visitId], ['gift-sold', gift.sale_id], ['gift-used', used.sale_id]] as const) {
        await page.goto(`/sales/${sale}`);
        await id(page, 'sale-print').click();
        await expect.poll(() => page.evaluate(() => document.querySelector('[data-printout]')?.shadowRoot?.innerHTML.length ?? 0), { timeout: 20_000 }).toBeGreaterThan(500);
        const html = await page.evaluate(() => document.querySelector('[data-printout]')!.shadowRoot!.innerHTML);
        await paper.setViewportSize({ width, height: 600 });
        await paper.setContent(`<body style="margin:0;background:#fff">${html}</body>`);
        await paper.waitForTimeout(200);
        const over = await paper.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect.soft(over, `${name} ${size} ${lang}`).toBeLessThanOrEqual(0);
        await paper.screenshot({ path: `e2e-results/prepaid/paper/${mode}-${name}-${size}-${lang}.png`, fullPage: true });
      }
    }
  });
}
