/**
 * Asking for a Google review on receipts (Release 2 Part B, the owner, 16 Dec 2026). The owner adds the branch's Google
 * review link in Settings → Branch (only Google's links; Open Link tests it; the first link saved turns the line on).
 * Receipts then end with one neutral line and a QR code to it, printed, on WhatsApp and on the receipt link page; a
 * customer sees it at most once every 90 days, a sale with no customer always. Home's Finish Setting Up comes back
 * for a salon that had finished, with Not Now.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, latestSale, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, ownerOn, printedText, text } from './support/ui';

const LINK = 'https://g.page/r/CabcDEF123/review';
const LINE = 'Tell others about your visit on Google';

/** The printout's review block: its link and whether it holds a QR code. */
const printedReview = (page: Page) =>
  page.evaluate(() => {
    const block = document.querySelector('[data-printout]')?.shadowRoot?.querySelector('[data-review]');
    return block ? { link: block.getAttribute('data-review'), qr: Boolean(block.querySelector('svg')) } : null;
  });

async function printSale(page: Page, number: number) {
  await page.goto('/sales');
  await id(page, `sale-row-${number}`).click();
  await page.getByRole('button', { name: 'Print Receipt' }).click();
  await expect.poll(() => printedText(page)).toContain('Thank you for visiting.');
}

/** A paid sale of the look's first service, for a customer or none, through create_sale. */
async function sellTo(owner: Owner, serviceName: string, customerId: string | null) {
  const { data: svc } = await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', serviceName).single();
  const { data, error } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      customer_id: customerId,
      lines: [{ kind: 'service', service_id: svc!.id, qty: 1 }],
      payments: [{ method: 'cash', amount_minor: svc!.price_minor }],
    },
  });
  if (error) throw error;
  return data as { sale_id: string; number: number };
}

test('the owner adds the Google review link: only Google links, Open Link to test it, then the line is on', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/settings/branch');
  const card = id(page, 'google-review');
  await expect(card).toContainText('Google Review Link');
  await expect(card).toContainText('Add your Google review link below to turn this on.');
  await expect(card).toContainText('Read reviews → Get more reviews');
  await expect(card).toContainText("Google's rules: no gifts or discounts for reviews");
  await expect(id(page, 'google-review-open')).toHaveCount(0);

  await id(page, 'google-review-link').fill('https://example.com/our-reviews');
  await id(page, 'google-review-save').click();
  await expect(card).toContainText('Paste a Google review link: g.page, maps.app.goo.gl');
  await expect(id(page, 'google-review-open')).toHaveCount(0);

  // Open Link opens the typed link in a new tab (the test answers for Google).
  await id(page, 'google-review-link').fill('g.page/r/CabcDEF123/review');
  await page.context().route(/^https:\/\/g\.page\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'Google' }));
  const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'google-review-open').click()]);
  await popup.waitForLoadState();
  expect(popup.url()).toBe(LINK);
  await popup.close();

  await id(page, 'google-review-save').click();
  await expect(text(page, 'Google review link saved')).toBeVisible();
  await expect(id(page, 'google-review-link')).toHaveValue(LINK);
  await expect(card).toContainText('Each customer sees it at most once every 90 days');
  await expect
    .poll(async () => (await admin.from('branches').select('google_review_url, google_review_on').eq('id', owner.branchId).single()).data)
    .toEqual({ google_review_url: LINK, google_review_on: true });

  // The switch turns the line off and on; the link stays.
  await id(page, 'google-review-switch').click();
  await expect(text(page, 'Google review line turned off')).toBeVisible();
  await expect
    .poll(async () => (await admin.from('branches').select('google_review_on').eq('id', owner.branchId).single()).data?.google_review_on)
    .toBe(false);
});

test('receipts carry the line and QR code: printed, on WhatsApp and on the link page; a customer once in 90 days', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const { error } = await owner.client.rpc('set_branch_google_review', { p_branch: owner.branchId, p_url: LINK, p_on: true });
  if (error) throw error;
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Review Customer' }).select('id').single();
  const first = await sellTo(owner, svc.name, customer!.id as string);
  const second = await sellTo(owner, svc.name, customer!.id as string);
  await ownerOn(page, mode, owner.email, owner.password);

  // The customer's first receipt asks; the next one does not, and a reprint stays the same.
  await printSale(page, first.number);
  expect(await printedText(page)).toContain(LINE);
  expect(await printedReview(page)).toEqual({ link: LINK, qr: true });
  await printSale(page, second.number);
  expect(await printedText(page)).not.toContain(LINE);
  expect(await printedReview(page)).toBeNull();
  await printSale(page, first.number);
  expect(await printedReview(page)).toEqual({ link: LINK, qr: true });

  // A sale with no customer, sent on WhatsApp: the message ends with the review sentence in place of the thanks.
  await page.goto('/settings/branch');
  await id(page, 'branch-receipt-whatsapp').click();
  await id(page, 'branch-save').click();
  await expect(text(page, 'Settings saved')).toBeVisible();
  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
  const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'share-receipt').click()]);
  await popup.waitForLoadState();
  const message = new URL(popup.url()).searchParams.get('text') ?? '';
  await popup.close();
  expect(message.split('\n').pop()).toBe(`Thank you for visiting! If you have a minute, tell others about your visit on Google: ${LINK}`);
  expect(message).not.toContain('Thank you for visiting.');
  const sale = await latestSale(owner.branchId);
  const { data: kept } = await admin.from('sales').select('review_link, review_checked_at').eq('id', sale.id).single();
  expect(kept!.review_link).toBe(LINK);
  expect(kept!.review_checked_at).toBeTruthy();

  // The customer's receipt link page shows the same line and QR code.
  const token = /\/r\/([A-Za-z0-9_-]{24})/.exec(message)?.[1];
  await page.goto(`/r/${token}`);
  const receipt = page.frameLocator('iframe[data-receipt-view]');
  await expect(receipt.locator('body')).toContainText(LINE);
  await expect(receipt.locator(`[data-review="${LINK}"] svg`)).toHaveCount(1);
});

test('Getting Started comes back with only the newer steps and Not Now', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  await createStaff(owner, 'staff');
  await admin.from('suppliers').insert({ business_id: owner.businessId, name: 'Review Supplier' });
  const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single();
  await admin
    .from('branches')
    .update({ settings: { ...(branch!.settings as object), tax_confirmed: true, opening_cash_set: true, opening_stock_set: true, online_booking: true } })
    .eq('id', owner.branchId);
  // Its services were checked (Release 3.1 F: a new salon's "Check Your Services" waits for that).
  await admin.from('businesses').update({ services_checked_at: new Date().toISOString() }).eq('id', owner.businessId);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/');
  const setup = id(page, 'home-setup');
  // Help A to Z, Part 5: the old steps and online booking are done; the review link, first sale and first closing are
  // left.
  await expect(setup).toContainText('8 of 11 steps done. Next: add your Google review link.');
  await id(page, 'home-setup-not-now').click();
  await expect(setup).toHaveCount(0);
  // Still put off after Home opens again (the rest of Home has loaded, so the card would be there by now).
  await page.reload();
  await expect(page.getByText("Today's Queue").first()).toBeVisible();
  await expect(id(page, 'home-setup')).toHaveCount(0);

  // Continue Setup goes to the step; with the link saved, the card moves on to the first sale.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sq_setup_card_')) localStorage.removeItem(k);
  });
  await page.reload();
  await setup.getByText('Continue Setup').click();
  await expect(id(page, 'google-review')).toBeVisible();
  const { error } = await owner.client.rpc('set_branch_google_review', { p_branch: owner.branchId, p_url: LINK, p_on: true });
  if (error) throw error;
  await page.goto('/');
  await expect(id(page, 'home-setup')).toContainText('9 of 11 steps done. Next: make your first sale.');
});
