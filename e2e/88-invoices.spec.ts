/**
 * Invoices for plan payments (still-open brief of 29 Nov 2026, Part 2.2): the platform owner records a bank transfer
 * in the console; the payment gets the next SLQ number; the salon sheet and Plans list it with a download; the owner
 * finds it in Plan & billing and downloads it as a PDF, in English and in Arabic (right to left).
 */
import { admin, createOwner, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, printedText } from './support/ui';

const plain = (s: string) => s.replace(/[⁦-⁩ ]/g, (c) => (c === ' ' ? ' ' : ''));

test('a recorded bank transfer gets a numbered invoice the owner downloads', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { plan: false });
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);

  // No payment yet: nothing to download.
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-invoices-empty')).toBeVisible();

  // The platform owner records a month paid by bank transfer.
  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);
  await office.goto('/console?tab=salons');
  await id(office, 'console-salon-search').fill(owner.code);
  await expect(id(office, `admin-salon-${owner.code}`)).toBeVisible({ timeout: 30_000 });
  await id(office, `admin-salon-${owner.code}`).click();
  await expect(id(office, 'console-salon-invoices')).toContainText('No invoices yet');
  await expect(id(office, 'admin-list-price')).toContainText('50.00');
  await id(office, 'admin-amount').fill('50');
  await id(office, 'admin-method-bank').click();
  await id(office, 'admin-note').fill('Bank transfer ref 5521');
  await id(office, 'admin-activate').click();
  // The console's salon list can take a few seconds to load again.
  await expect(id(office, `admin-salon-${owner.code}`)).toContainText('Paid Until', { timeout: 30_000 });

  const { data: rows, error } = await admin.from('plan_invoices').select('number, method').eq('business_id', owner.businessId);
  expect(error).toBeNull();
  expect(rows).toHaveLength(1);
  const { number, method } = rows![0]!;
  expect(number).toMatch(/^SLQ-\d{4}-\d{4,}$/);
  expect(method).toBe('bank');

  // The salon sheet lists it; Plans shows its number with a download.
  await id(office, `admin-salon-${owner.code}`).click();
  await expect(id(office, `invoice-${number}`)).toContainText(/AED.50\.00/);
  await id(office, `invoice-download-${number}`).click();
  await expect.poll(async () => plain(await printedText(office))).toContain(number);
  await office.goto('/console?tab=plans');
  await expect(office.locator(`[data-testid^="plan-event-activate-"]`).filter({ hasText: number })).toBeVisible();

  // The owner downloads it from Plan & billing.
  await page.reload();
  await expect(id(page, `invoice-${number}`)).toContainText('1 Month');
  await id(page, `invoice-download-${number}`).click();
  await expect.poll(async () => plain(await printedText(page))).toContain(number);
  const pdf = plain(await printedText(page));
  expect(pdf).toContain('Saloqo Plan · 1 Month');
  expect(pdf).toMatch(/Total Paid\s+AED 50\.00/);
  expect(pdf).toContain('Paid by bank transfer on');
  expect(pdf).toMatch(/bill to/i);

  // In Arabic: the same invoice, right to left.
  await page.goto('/more');
  await id(page, 'more-language').click();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/plan');
  await id(page, `invoice-download-${number}`).click();
  await expect.poll(async () => plain(await printedText(page))).toContain('فاتورة');
  expect(plain(await printedText(page))).toContain(number);
  const dir = await page.evaluate(
    () => (document.querySelector('[data-printout]')?.shadowRoot?.querySelector('.printout') as HTMLElement | null)?.dir,
  );
  expect(dir).toBe('rtl');
});
