/**
 * Canada (owner, 2026-10-19: "gst and hst will be together or both are different" → "go for both"): the province
 * brings its tax (HST alone, or GST with a provincial tax beside it), from the country's tax table since the global
 * tax brief; a second tax is charged with the first and shown on its own line at checkout, on the sale and on the
 * receipt, and kept apart in the books.
 */
import { admin, createOwner, latestSale, type Country, type Mode } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { chooseType, field, id, openMore, ownerOn, printedText, snap, tab, text } from './support/ui';

/** A Canadian salon set up before provinces were asked: the country's GST/HST 5%, added at the till. */
const CANADA: Country = {
  country_code: 'CA',
  currency: 'CAD',
  timezone: 'America/Vancouver',
  tax_name: 'GST/HST',
  tax_rate_bps: 500,
  tax_inclusive: false,
  tax_id_label: 'GST/HST number',
};

/** The mode's starter service, priced from AED at setup: CAD 9.40 / 30.00. */
const PRICE = { gents: 940, ladies: 3000 } as const satisfies Record<Mode, number>;
const cad = (minor: number) => `CAD ${(minor / 100).toFixed(2)}`;
const plain = (s: string) => s.replace(/ /g, ' ');

test('a British Columbia salon picks its province: GST 5% on all, PST 7% on products, each on its own line', async ({ page, mode }) => {
  const owner = await createOwner(mode, { vat: true, country: CANADA });
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'branch');
  await id(page, 'branch-tax').click();

  // Tax by country (global tax brief B7): its tax depends on the province, so saving asks for one.
  await id(page, 'tax-save').click();
  await expect(text(page, 'Choose the province or state first.')).toBeVisible();
  await id(page, 'tax-region-BC').click();
  // Only Quebec has a second tax number (its QST number).
  await expect(id(page, 'tax-id-2')).toHaveCount(0);
  // A 100 service and a 20 product: GST on both, PST on the product only.
  const sample = id(page, 'tax-sample');
  await expect.poll(async () => plain(await sample.innerText())).toContain('GST 5%');
  for (const part of ['CAD 6.00', 'PST 7%', 'CAD 1.40', 'CAD 127.40']) expect(plain(await sample.innerText())).toContain(part);
  await snap(page, 'tax-province-bc', mode);
  await id(page, 'tax-save').click();
  await expect(text(page, 'Tax settings saved')).toBeVisible();
  const { data: branch } = await admin.from('branches').select('tax_region, vat_mode, tax_inclusive').eq('id', owner.branchId).single();
  expect(branch).toMatchObject({ tax_region: 'BC', vat_mode: 'on', tax_inclusive: false });

  // Checkout: the starter service and a 20.00 product typed at the till, paid by card.
  const gst = Math.round((PRICE[mode] + 2000) * 0.05);
  const pst = 140;
  await page.goto('/');
  await tab(page, 'sale');
  await id(page, `tile-${SERVICE[mode].name}-add`).click();
  await id(page, 'custom-item').click();
  await id(page, 'custom-kind-product').click();
  await id(page, 'custom-name').fill('Hair oil');
  await id(page, 'custom-price').pressSequentially('20.00');
  await id(page, 'custom-add').click();
  await id(page, 'checkout').click();
  // Each row: the tax and its rate, then its amount.
  await expect(text(page, 'GST 5%')).toBeVisible();
  await expect(text(page, 'PST 7%')).toBeVisible();
  await expect.poll(async () => plain(await id(page, 'checkout-vat').innerText())).toBe(cad(gst));
  expect(plain(await id(page, 'checkout-tax2').innerText())).toBe(cad(pst));
  await snap(page, 'checkout-two-taxes', mode);
  await id(page, 'pay-card').click();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = await latestSale(owner.branchId);
  expect(sale).toMatchObject({ vat_minor: gst + pst, tax2_minor: pst, tax2_name: 'PST', total_minor: PRICE[mode] + 2000 + gst + pst });

  // The sale and its receipt, from the copy frozen when it was issued.
  await page.goto('/sales');
  await id(page, `sale-row-${sale.number}`).click();
  await expect.poll(async () => plain(await id(page, 'sale-tax-GST').innerText())).toBe(cad(gst));
  expect(plain(await id(page, 'sale-tax-PST').innerText())).toBe(cad(pst));
  await page.getByRole('button', { name: 'Print Receipt' }).click();
  await expect.poll(async () => plain(await printedText(page))).toContain('GST');
  const paper = plain(await printedText(page));
  for (const part of [cad(gst), 'PST', '7%', cad(pst), cad(PRICE[mode] + 2000 + gst + pst)]) expect(paper).toContain(part);

  // The books: GST and PST owed apart.
  const { data: lines } = await admin
    .from('journal_lines')
    .select('debit_minor, credit_minor, accounts!inner(system_key), journal_entries!inner(source_type, business_id)')
    .eq('journal_entries.business_id', owner.businessId)
    .eq('journal_entries.source_type', 'sale');
  const owed = (key: string) =>
    (lines ?? [])
      .filter((l) => (l.accounts as unknown as { system_key: string }).system_key === key)
      .reduce((s, l) => s + l.credit_minor - l.debit_minor, 0);
  expect(owed('vat_payable')).toBe(gst);
  expect(owed('tax2_payable')).toBe(pst);
});

test('a new Quebec salon picks its province at setup and gives its two tax numbers', async ({ page, mode }) => {
  const email = `qc-${uid()}@e2e.test`;
  const name = `Montréal ${mode} ${uid().slice(-6)}`;
  await chooseType(page, mode);
  await id(page, 'link-sign-up').click();
  await field(page, 'name').fill('Élodie Owner');
  await field(page, 'email').fill(email);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();

  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  await id(page, 'setup-next').click(); // salon type
  await field(page, 'businessName').fill(name);
  await id(page, 'setup-next').click();
  await id(page, 'setup-country-search').fill('canada');
  await id(page, 'setup-country-CA').click();
  await expect(id(page, 'setup-country-picked')).toContainText('CAD');
  await id(page, 'setup-next').click();
  await field(page, 'branchName').fill('Plateau');
  await id(page, 'setup-next').click();
  await id(page, 'setup-vat').click();
  await id(page, 'setup-next').click();
  await expect(id(page, 'tax-province-error')).toHaveText('Pick your province');
  await id(page, 'tax-province-QC').click();
  await expect(id(page, 'tax-province-error')).toHaveCount(0);
  // The rates come from the country's table; Quebec asks for its QST number too (both optional at setup).
  await id(page, 'setup-trn').fill('123456789RT0001');
  await id(page, 'setup-tax-id-2').fill('1234567890TQ0001');
  await snap(page, 'setup-province-qc', mode);
  await id(page, 'setup-next').click();

  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  const { data: biz } = await admin
    .from('businesses')
    .select('branches(tax_region, tax_inclusive, trn, tax_id_2, receipt_language, receipt_language_2, vat_mode)')
    .eq('name', name)
    .single();
  expect(biz!.branches[0]).toMatchObject({
    tax_region: 'QC',
    tax_inclusive: false,
    trn: '123456789RT0001',
    tax_id_2: '1234567890TQ0001',
    // Quebec's receipts are in French first, English second.
    receipt_language: 'fr',
    receipt_language_2: 'en',
    vat_mode: 'on',
  });
});
