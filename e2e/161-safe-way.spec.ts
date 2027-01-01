/**
 * The Safe Way (migrations 252 and 253): products to avoid in place of allergies, the old note, the day of a yes to offers, papers
 * with dates only, the owner's old copies, and who Saloqo is on Contact. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate } from './support/api';
import { inDatabase, oldAllergy } from './support/database';
import { expect, test } from './support/fixtures';
import { customerRules, field, id, ownerOn, staffOn, text } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = ['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const;
test.use({ viewport: { width: 390, height: 844 } });

const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
async function seen(page: Page, name: string, focus?: string) {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    if (focus) await id(page, focus).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
    if (shots && width === 390) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `e2e-results/shots/sw-${name}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
}
async function people(business: string) {
  const { data } = await admin
    .from('customers')
    .insert([
      { business_id: business, name: 'Rania Demo', phone: '+971 50 111 2233', notes: 'Likes the window seat' },
      { business_id: business, name: 'Huda Demo', phone: '+971 50 111 2244' },
    ])
    .select('id, name')
    .throwOnError();
  const who = (name: string) => data!.find((c) => c.name === name)!.id as string;
  oldAllergy(who('Rania Demo'), 'Nuts');
  oldAllergy(who('Huda Demo'), null);
  return { rania: who('Rania Demo'), huda: who('Huda Demo') };
}
const row = async (customer: string) =>
  (await admin.from('customers').select('avoid_products, allergies, risk_flags, birthday').eq('id', customer).single().throwOnError()).data;

test('an old allergy note warns until the salon writes the product and removes it', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { rania, huda } = await people(owner.businessId);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/customers');
  await expect(id(page, 'old-allergies')).toContainText('1');
  await seen(page, `list-${mode}`);
  await page.goto(`/customers/${rania}`);
  await expect(id(page, 'customer-allergies')).toContainText('Nuts');
  await expect(id(page, 'old-allergy-remove')).toHaveCount(0);
  await seen(page, `old-note-${mode}`, 'old-allergy');
  await id(page, 'old-allergy-write').click();
  await expect(field(page, 'avoid')).toBeVisible();
  // Saving something else keeps the old warning.
  await field(page, 'notes').fill('Likes tea');
  await id(page, 'customer-save').click();
  await expect(id(page, 'customer-allergies')).toContainText('Nuts');
  expect(await row(rania)).toMatchObject({ allergies: 'Nuts', risk_flags: ['allergy'] });
  await id(page, 'old-allergy-write').click();
  await field(page, 'avoid').fill('No ammonia colour');
  await seen(page, `form-${mode}`, 'field-avoid');
  await id(page, 'customer-save').click();
  await expect(id(page, 'customer-avoid')).toContainText('No ammonia colour');
  await expect(id(page, 'customer-allergies')).toContainText('Nuts');
  await id(page, 'old-allergy-remove').click();
  await expect(id(page, 'old-allergy-old')).toContainText('Nuts');
  await expect(id(page, 'old-allergy-new')).toContainText('No ammonia colour');
  await expect(text(page, 'Does this cover the old note?')).toBeVisible();
  await expect(id(page, 'old-allergy-sure')).toContainText('Yes, Remove Old Note');
  await seen(page, `old-note-sure-${mode}`, 'old-allergy');
  await id(page, 'old-allergy-sure').click();
  await expect(id(page, 'old-allergy')).toHaveCount(0);
  await seen(page, `avoid-${mode}`, 'customer-avoid');
  expect(await row(rania)).toMatchObject({ allergies: null, avoid_products: 'No ammonia colour', risk_flags: [] });

  // The alert alone: it asks for the product, and is gone once the product is there.
  await page.goto(`/customers/${huda}`);
  await expect(text(page, 'Ask Which Products To Avoid')).toBeVisible();
  await seen(page, `alert-${mode}`);
  await id(page, 'customer-edit').click();
  await expect(id(page, 'risk-ask_products')).toBeVisible();
  await seen(page, `alert-form-${mode}`, 'risk-ask_products');
  await field(page, 'avoid').fill('No bleach');
  await id(page, 'field-birthday-day').fill('29');
  await id(page, 'field-birthday-month').fill('2');
  await id(page, 'customer-save').click();
  await expect(id(page, 'customer-avoid')).toContainText('No bleach');
  await expect(text(page, 'Ask Which Products To Avoid')).toHaveCount(0);
  expect(await row(huda)).toMatchObject({ avoid_products: 'No bleach', risk_flags: [], birthday: '1904-02-29' });
});

test('the alert is switched on by hand for somebody new, and taken off again', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/customers/form');
  await field(page, 'name').fill('Mira Demo');
  await id(page, 'risk-ask_products').click();
  await id(page, 'customer-save').click();
  // The form has the same words: it must be closed first.
  await expect(id(page, 'customer-save')).toHaveCount(0);
  await expect(text(page, 'Ask Which Products To Avoid')).toBeVisible();
  const { data } = await admin.from('customers').select('id, risk_flags').eq('business_id', owner.businessId).single().throwOnError();
  expect(data!.risk_flags).toEqual(['ask_products']);
  await id(page, 'customer-edit').click();
  await expect(field(page, 'name')).toHaveValue('Mira Demo');
  await id(page, 'risk-ask_products').click();
  await id(page, 'customer-save').click();
  await expect(id(page, 'customer-save')).toHaveCount(0);
  expect((await row(data!.id as string))!.risk_flags).toEqual([]);
});

test('offers: the day of the yes, a stop, and a yes without its day', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { rania, huda } = await people(owner.businessId);
  // The switch for the whole app stays off; only this page is told that it is on.
  await page.route('**/rest/v1/platform_settings?select=offers_day_on*', (r) => r.fulfill({ json: { offers_day_on: true } }));
  inDatabase(`update public.customers set marketing_opt_in = true, offers_yes_on = '2027-01-02', offers_yes_by = (select id from public.members where business_id = '${owner.businessId}' and role = 'owner') where id = '${rania}'`);
  inDatabase(`update public.customers set marketing_opt_in = true where id = '${huda}'`);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(`/customers/${rania}`);
  await expect(id(page, 'customer-offers-line')).toContainText('Said yes on 2 January 2027 · saved by');
  await expect(id(page, 'offers-stop')).toBeVisible();
  await seen(page, `offers-${mode}`, 'customer-offers');
  await page.goto(`/customers/${huda}`);
  await expect(id(page, 'customer-offers-line')).toHaveText('Not asked yet');
  await expect(id(page, 'offers-yes')).toBeVisible();
  await seen(page, `offers-not-asked-${mode}`, 'customer-offers');
});

test('papers: only dates; the owner sees and downloads the old copies, nobody else does', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const manager = await createStaff(owner, 'cashier', { name: 'Mona' });
  expect((await owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' })).error).toBeNull();
  const copy = `${owner.businessId}/compliance/licence.jpg`;
  const up = await admin.storage.from('documents').upload(copy, Buffer.from('/9j/4AAQSkZJRg==', 'base64'), { contentType: 'image/jpeg' });
  expect(up.error).toBeNull();
  await admin
    .from('compliance_documents')
    .insert({ business_id: owner.businessId, branch_id: owner.branchId, doc_type: 'trade_licence', holder_type: 'company', number: 'CN-77', evidence_path: copy, issued_on: dubaiDate(-300), expires_on: dubaiDate(65) })
    .throwOnError();
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'old-papers')).toBeVisible();
  await seen(page, `home-${mode}`, 'old-papers');
  await page.goto('/compliance');
  await expect(id(page, 'old-papers')).toContainText('1');
  await expect(page.getByText('CN-77')).toHaveCount(0);
  await seen(page, `compliance-${mode}`);
  await id(page, 'old-papers-open').click();
  await expect(id(page, 'old-paper-paper')).toContainText('CN-77');
  await seen(page, `old-copies-${mode}`);
  const opened = page.waitForEvent('popup').catch(() => null);
  const asked = page.waitForResponse((r) => r.url().includes('/storage/v1/object/sign/documents/'));
  await id(page, 'old-paper-download').click();
  const answer = await asked;
  expect(answer.ok()).toBe(true);
  // The link really gives the saved file, as a download.
  const signed = ((await answer.json()) as { signedURL: string }).signedURL;
  const file = await page.request.get(new URL(`/storage/v1${signed}`, answer.url()).toString());
  expect([file.status(), (await file.body()).toString('base64')]).toEqual([200, '/9j/4AAQSkZJRg==']);
  await Promise.race([opened, page.waitForTimeout(2_000)]);
  await page.goto('/compliance');
  await page.locator('[data-testid^="doc-trade_licence-"]').filter({ visible: true }).first().click();
  await expect(id(page, 'doc-edit')).toBeVisible();
  await seen(page, `paper-${mode}`);
  await id(page, 'doc-edit').click();
  await expect(id(page, 'doc-only-dates')).toBeVisible();
  await seen(page, `paper-form-${mode}`, 'doc-only-dates');

  const other = await device();
  await staffOn(other, mode, owner.code, manager.username, manager.password);
  await other.goto('/compliance');
  await expect(other.locator('[data-testid^="doc-trade_licence-"]').filter({ visible: true }).first()).toBeVisible();
  await expect(id(other, 'old-papers')).toHaveCount(0);
});

test('photos still go in, and an old paper can be neither replaced nor renamed', async ({ mode }) => {
  const owner = await createOwner(mode);
  const photo = Buffer.from('/9j/4AAQSkZJRg==', 'base64');
  const other = Buffer.from('/9j/4AAQSkZJRgABAQ==', 'base64');
  const jpeg = { contentType: 'image/jpeg' };
  for (const [bucket, path] of [
    ['receipts', 'expenses/receipt.jpg'],
    ['receipts', 'bills/bill.jpg'],
    ['receipts', 'deliveries/note.jpg'],
    ['logos', 'logo.jpg'],
    ['logos', 'cover-1.jpg'],
  ] as const) {
    expect((await owner.client.storage.from(bucket).upload(`${owner.businessId}/${path}`, photo, jpeg)).error, path).toBeNull();
  }
  const papers = owner.client.storage.from('documents');
  for (const kind of ['compliance', 'hygiene', 'wps']) {
    const old = `${owner.businessId}/${kind}/old.jpg`;
    expect((await admin.storage.from('documents').upload(old, photo, jpeg)).error).toBeNull();
    expect((await papers.upload(`${owner.businessId}/${kind}/new.jpg`, photo, jpeg)).error, `new ${kind}`).not.toBeNull();
    expect((await papers.upload(old, other, { ...jpeg, upsert: true })).error, `over ${kind}`).not.toBeNull();
    expect((await papers.update(old, other, jpeg)).error, `update ${kind}`).not.toBeNull();
    expect((await papers.move(old, `${owner.businessId}/${kind}/moved.jpg`)).error, `move ${kind}`).not.toBeNull();
    await papers.remove([old]);
    const still = await admin.storage.from('documents').download(old);
    expect(still.data?.size, `${kind} is the old file`).toBe(photo.length);
  }
});

test('a mark on a customer: three reasons, no free text', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { huda } = await people(owner.businessId);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(`/customers/${huda}`);
  await customerRules(page);
  await id(page, 'flag-set-deposit').click();
  for (const r of ['missed_visits', 'late_cancellation', 'other']) await expect(id(page, `flag-reason-${r}`)).toBeVisible();
  await id(page, 'flag-reason-missed_visits').click();
  await seen(page, `reasons-${mode}`, 'flag-reason-other');
});

test('every new line fits a phone in seven languages', async ({ page, mode }) => {
  test.setTimeout(300_000);
  const owner = await createOwner(mode);
  const { rania, huda } = await people(owner.businessId);
  await admin.from('compliance_documents').insert({ business_id: owner.businessId, branch_id: owner.branchId, doc_type: 'trade_licence', holder_type: 'company', number: 'CN-77', expires_on: dubaiDate(65) }).throwOnError();
  await ownerOn(page, mode, owner.email, owner.password);
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto(`/customers/${rania}`);
    await expect(id(page, 'old-allergy')).toBeVisible({ timeout: 30_000 });
    await seen(page, `7-note-${mode}-${lang}`, 'old-allergy');
    await admin.from('customers').update({ avoid_products: 'No ammonia colour' }).eq('id', rania).throwOnError();
    await page.goto(`/customers/${rania}`);
    await id(page, 'old-allergy-remove').click();
    await seen(page, `7-sure-${mode}-${lang}`, 'old-allergy');
    await admin.from('customers').update({ avoid_products: null }).eq('id', rania).throwOnError();
    await page.goto(`/customers/form?id=${huda}`);
    await expect(id(page, 'risk-ask_products')).toBeVisible({ timeout: 30_000 });
    await seen(page, `7-form-${mode}-${lang}`, 'field-avoid');
    await seen(page, `7-alert-${mode}-${lang}`, 'risk-ask_products');
    await page.goto('/compliance');
    await expect(id(page, 'old-papers')).toBeVisible({ timeout: 30_000 });
    await seen(page, `7-papers-${mode}-${lang}`);
  }
});
