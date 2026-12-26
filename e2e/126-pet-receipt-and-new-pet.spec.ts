/**
 * The owner's phone test of Release 6B-1 (26 Dec 2026): a pet just added is chosen by itself; every receipt of a shared
 * pet service names the groomer and the bather and says Pet Parent: the web page behind the link, print (and so the PDF)
 * and WhatsApp, in English and Arabic at 375 px. Other salons still say Customer.
 */
import { admin, createOwner, sellCustom } from './support/api';
import { LANGS, seen, speak } from './support/azCheck';
import { expect, test } from './support/fixtures';
import { catchWhatsApp, petSalon, visit } from './support/petSalon';
import { receiptPath } from './support/prepaid';
import { id, ownerOn, printedText } from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });

const WORDS = {
  en: { parent: 'Pet Parent', customer: 'Customer', served: 'Served By' },
  ar: { parent: 'صاحب الحيوان الأليف', customer: 'العميل', served: 'قدّم الخدمة' },
} as const;

for (const lang of LANGS) {
  test(`a new pet is chosen by itself, beside those already chosen: ${lang}`, async ({ page }) => {
    const s = await petSalon();
    await ownerOn(page, 'pets', s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/appointment/new?kind=booking');
    await id(page, 'customer-search').fill('Rania');
    await id(page, 'customer-result-Rania Haddad').click();
    await id(page, 'visit-pick-Max').click();
    await id(page, 'visit-service-Max-Full Groom').click();
    await id(page, 'visit-add-pet').click();
    await id(page, 'pet-name').fill('Rocky');
    await id(page, 'pet-weight').fill('6');
    await id(page, 'pet-save').click();
    const rocky = id(page, 'visit-pick-Rocky');
    await expect(rocky).toHaveAttribute('aria-pressed', 'true');
    await expect(id(page, 'visit-pick-Max')).toHaveAttribute('aria-pressed', 'true');
    await expect(id(page, 'visit-pick-Bella')).not.toHaveAttribute('aria-pressed', 'true');
    // Its size came with it: Full Groom at the small dog's price, next to Max's still chosen.
    const groom = id(page, 'visit-service-Rocky-Full Groom');
    await expect(groom).toContainText('100.00');
    await seen(page, `pets-new-pet-chosen-${lang}`, 'visit-pick-Rocky', 'start');
    await groom.click();
    await expect(id(page, 'visit-total')).toContainText('300.00');
    // One tap still takes it out again.
    await rocky.click();
    await expect(rocky).not.toHaveAttribute('aria-pressed', 'true');
  });

  test(`a shared pet service's receipts name both and say Pet Parent: ${lang}`, async ({ page, device }) => {
    const w = WORDS[lang];
    const s = await petSalon({ openingCash: 50_000 });
    const set = await admin.from('branches').update({ receipt_language: lang }).eq('id', s.owner.branchId).select('id').single();
    expect(set.error).toBeNull();
    const [max] = (await visit(s, { pets: [{ pet_id: s.max, employee_id: s.groomerId, bather_id: s.batherId }] })) as [string];
    const sold = await s.owner.client.rpc('create_sale', {
      p: {
        branch_id: s.owner.branchId, appointment_id: max, client_ref: crypto.randomUUID(),
        lines: [{ kind: 'service', service_id: s.groomId, pet_id: s.max, qty: 1, employee_id: s.groomerId, bather_id: s.batherId }],
        payments: [{ method: 'cash', amount_minor: 20_000 }],
      },
    });
    expect(sold.error).toBeNull();
    const saleId = (sold.data as { sale_id: string }).sale_id;
    const says = (receipt: string) => {
      expect(receipt).toContain(w.parent);
      expect(receipt).toContain('Rania Haddad');
      expect(receipt).toMatch(new RegExp(`${w.served}[\\s\\S]{0,20}Sami, Bina`));
      expect(receipt).not.toContain(w.customer);
    };

    // The page behind the link, signed in to nothing; its PDF is the same page, printed.
    const visitor = await device();
    await visitor.goto(await receiptPath(saleId));
    const paper = visitor.frameLocator('iframe').first().locator('body');
    await expect(paper).toContainText('Sami, Bina', { timeout: 30_000 });
    says(await paper.innerText());
    await seen(visitor, `pets-receipt-page-${lang}`);
    await id(visitor, 'receipt-download').click();
    await expect.poll(() => printedText(visitor)).toContain('Sami, Bina');
    says(await printedText(visitor));

    // Print, and the WhatsApp text, from the sale.
    await ownerOn(page, 'pets', s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto(`/sales/${saleId}`);
    await id(page, 'sale-print').click({ timeout: 30_000 });
    await expect.poll(() => printedText(page)).toContain('Sami, Bina');
    says(await printedText(page));
    const opened = await catchWhatsApp(page);
    await id(page, 'sale-whatsapp').click();
    await expect.poll(async () => (await opened()).length).toBe(1);
    says((await opened())[0]!);
  });
}

test('another kind of salon keeps the word Customer, on the page behind the link too', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { data, error } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Noor Test', phone: '+971501118002' }).select('id').single();
  expect(error).toBeNull();
  const sold = await sellCustom(owner.client, owner, { cash: 5_000 });
  expect((await admin.from('sales').update({ customer_id: data!.id, customer_name: 'Noor Test' }).eq('id', sold.sale_id)).error).toBeNull();
  await page.goto(await receiptPath(sold.sale_id));
  const paper = page.frameLocator('iframe').first().locator('body');
  await expect(paper).toContainText(/Customer\s?:\s?Noor Test/, { timeout: 30_000 });
  await expect(paper).not.toContainText('Pet Parent');
});
