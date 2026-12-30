/**
 * What a receipt says about the seller (owner, 2026-10-19): the registered company name and the licence / CR number
 * set in Branch settings print under the tax number, and a Saudi tax invoice carries ZATCA's QR code (seller, VAT
 * number, time, total, VAT).
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, latestSale, SAUDI, type Mode } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { field, id, openMore, ownerOn, printedText, tab, text } from './support/ui';

async function sellAndPrint(page: Page, mode: Mode, branchId: string) {
  await tab(page, 'sale');
  await id(page, `tile-${SERVICE[mode].name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = await latestSale(branchId);
  await page.goto('/sales');
  await id(page, `sale-row-${sale.number}`).click();
  await page.getByRole('button', { name: 'Print Receipt' }).click();
  return sale;
}

const receiptText = (page: Page) =>
  printedText(page);

test('the company name and trade licence number print on the tax invoice', async ({ page, mode }) => {
  const owner = await createOwner(mode, { vat: true });
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'branch');
  await expect(id(page, 'seller-fields')).toBeVisible();
  // The UAE calls it a trade licence; the owner can rename it.
  await expect(field(page, 'licence_label')).toHaveValue('Trade licence no.');
  await field(page, 'legal_name').fill('Al Barsha Gents Salon LLC');
  await field(page, 'licence_number').fill('CR#1');
  await id(page, 'branch-save').click();
  await expect(id(page, 'branch-save')).toBeVisible();
  await expect(page.getByText('Letters, numbers and . / - only')).toBeVisible();
  await field(page, 'licence_number').fill('1234567');
  await id(page, 'branch-save').click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  const { data: branch } = await admin.from('branches').select('legal_name, licence_label, licence_number').eq('id', owner.branchId).single();
  expect(branch).toEqual({ legal_name: 'Al Barsha Gents Salon LLC', licence_label: 'Trade licence no.', licence_number: '1234567' });

  await page.goto('/');
  await sellAndPrint(page, mode, owner.branchId);
  await expect.poll(() => receiptText(page)).toContain('Al Barsha Gents Salon LLC');
  await expect.poll(() => receiptText(page)).toContain('Trade licence no. 1234567');
  await expect.poll(() => receiptText(page)).toContain('100234567800003');
  // On paper only the receipt shows (2026-10-19: iPhones printed the app page around a hidden frame instead).
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-printout] .printout')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print Receipt' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(page.getByRole('button', { name: 'Print Receipt' })).toBeVisible();
});

test('a Saudi salon registered for VAT: payment records, no VAT and no ZATCA code, until ZATCA e-invoicing comes', async ({ page, mode }) => {
  // Global tax brief, Saudi Arabia: registered salons need ZATCA e-invoicing (phase 2), which Saloqo doesn't do yet, so
  // they are treated as not supported; the old phase-1 QR code is no longer printed on new receipts.
  const owner = await createOwner(mode, { vat: true, country: SAUDI });
  await ownerOn(page, mode, owner.email, owner.password);
  const sale = await sellAndPrint(page, mode, owner.branchId);
  expect(sale.vat_minor).toBe(0);
  await expect.poll(() => receiptText(page)).toContain('Payment Record, Not A Tax Receipt');
  const qr = await page.evaluate(() => Boolean(document.querySelector('[data-printout]')?.shadowRoot?.querySelector('.qr[data-zatca]')));
  expect(qr).toBe(false);
  // Settings say why, in the brief's words.
  await page.goto('/settings/tax');
  await expect(text(page, 'ZATCA e-invoicing is coming to Saloqo. Until then, issue VAT invoices from a ZATCA-compliant system.')).toBeVisible();
});
