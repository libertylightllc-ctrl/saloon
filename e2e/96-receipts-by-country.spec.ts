/**
 * Tax by country (global tax brief, Part B report): a real receipt from each of nine countries, as the customer sees it
 * behind the WhatsApp receipt link — a 100 haircut and a 20 product, made by the database (create_sale and its frozen
 * copy), drawn by the app. Each is checked for its taxes and saved as a picture in e2e-results/receipts/.
 */
import { admin, createOwner, type Country } from './support/api';
import { expect, test } from './support/fixtures';

interface Case {
  name: string;
  country: Country & { tax_region?: string; tax_id_2?: string; us_combined_rate?: number };
  cash: boolean;
  /** Text the receipt must show (its taxes and title). */
  shows: string[];
}

const CASES: Case[] = [
  { name: 'uae', country: { country_code: 'AE', currency: 'AED', timezone: 'Asia/Dubai', trn: '100234567800003' }, cash: false, shows: ['Tax Invoice', 'VAT', '5%'] },
  { name: 'ontario', country: { country_code: 'CA', currency: 'CAD', timezone: 'America/Toronto', tax_region: 'ON', trn: '123456789RT0001' }, cash: true, shows: ['HST', '13%'] },
  { name: 'quebec', country: { country_code: 'CA', currency: 'CAD', timezone: 'America/Toronto', tax_region: 'QC', trn: '123456789RT0001', tax_id_2: '1234567890TQ0001' }, cash: true, shows: ['Reçu', 'TPS', 'TVQ', '9.975%'] },
  { name: 'british-columbia', country: { country_code: 'CA', currency: 'CAD', timezone: 'America/Vancouver', tax_region: 'BC', trn: '123456789RT0001' }, cash: false, shows: ['GST', 'PST', '7%'] },
  { name: 'india', country: { country_code: 'IN', currency: 'INR', timezone: 'Asia/Kolkata', tax_region: 'KA', trn: '29ABCDE1234F1Z5' }, cash: false, shows: ['Tax Invoice', 'CGST', 'SGST'] },
  { name: 'new-york', country: { country_code: 'US', currency: 'USD', timezone: 'America/New_York', tax_region: 'NY', us_combined_rate: 8.875 }, cash: false, shows: ['Sales Tax', '8.875%'] },
  { name: 'australia', country: { country_code: 'AU', currency: 'AUD', timezone: 'Australia/Sydney', trn: '51 824 753 556' }, cash: true, shows: ['Tax Invoice', 'GST', '10%'] },
  { name: 'united-kingdom', country: { country_code: 'GB', currency: 'GBP', timezone: 'Europe/London', trn: 'GB123456789' }, cash: false, shows: ['VAT receipt', '20%'] },
  { name: 'netherlands', country: { country_code: 'NL', currency: 'EUR', timezone: 'Europe/Amsterdam', trn: 'NL123456789B01' }, cash: false, shows: ['BTW', '9%', '21%'] },
];

test.describe.configure({ mode: 'serial' });

for (const c of CASES) {
  test(`a receipt from ${c.name}`, async ({ page, mode }) => {
    test.skip(mode === 'ladies', 'one picture per country');
    const owner = await createOwner(mode, { vat: true, country: c.country, businessName: `Receipts ${c.name}` });
    const sale = (amount: number) =>
      owner.client.rpc('create_sale', {
        p: {
          branch_id: owner.branchId,
          client_ref: crypto.randomUUID(),
          lines: [
            { kind: 'custom', name: 'Haircut', unit_price_minor: 10000 },
            { kind: 'custom', name: 'Hair oil', unit_price_minor: 2000, tax_category: 'product' },
          ],
          payments: [{ method: c.cash ? 'cash' : 'card', amount_minor: amount }],
        },
      });
    // What is due depends on the country's taxes (and cash rounding): the server says it when the payment is off.
    const probe = await sale(1);
    const due = Number(/due (\d+)/.exec(probe.error?.message ?? '')?.[1]);
    expect(due).toBeGreaterThan(0);
    const { data, error } = await sale(due);
    expect(error).toBeNull();
    const { data: row } = await admin.from('sales').select('receipt_token, receipt_no').eq('id', (data as { sale_id: string }).sale_id).single();
    expect(row!.receipt_no).toBeTruthy();

    await page.goto(`/r/${row!.receipt_token}`);
    const receipt = page.locator('[data-receipt-view]');
    await expect(receipt).toBeVisible({ timeout: 30_000 });
    const body = page.frameLocator('[data-receipt-view]').locator('body');
    for (const s of [row!.receipt_no!, ...c.shows]) await expect(body).toContainText(s);
    await receipt.screenshot({ path: `e2e-results/receipts/${c.name}.png` });
  });
}
