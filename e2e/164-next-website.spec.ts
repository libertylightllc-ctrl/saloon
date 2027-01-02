/**
 * The next website update (owner, 2 Jan 2027), in every language: the notice that the Privacy page has changed (owners, once),
 * the page's words about safety copies, and the message when a cancelled visit finds too little cash in the drawer. With
 * E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { salon7 } from './support/salon7';
import { id, ownerOn, queueView } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = ['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const;
const CASH: Record<(typeof LANGS)[number], string> = {
  en: 'then cancel again',
  ar: 'ثم ألغِ مرة أخرى',
  hi: 'फिर दोबारा रद्द करें',
  ur: 'پھر دوبارہ منسوخ کریں',
  fr: 'puis annulez à nouveau',
  es: 'vuelve a cancelar',
  pt: 'cancele de novo',
};
const CANCEL: Record<(typeof LANGS)[number], string> = {
  en: 'Cancel Booking',
  ar: 'إلغاء الحجز',
  hi: 'बुकिंग रद्द करें',
  ur: 'بکنگ منسوخ کریں',
  fr: 'Annuler la réservation',
  es: 'Cancelar reserva',
  pt: 'Cancelar reserva',
};
const height = 844;
test.use({ viewport: { width: 390, height } });
test.setTimeout(240_000);

const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
async function seen(page: Page, name: string) {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    await expectFits(page, `${name} at ${width}`);
  }
  if (!shots) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `e2e-results/shots/nw-${name}.png` });
}
/** The page changed after this owner joined. */
async function changed(page: Page) {
  await page.route('**/rest/v1/rpc/legal_dates*', (r) => r.fulfill({ json: { terms: '2026-12-30', privacy: '2027-01-06' } }));
  await page.route('**/rest/v1/rpc/my_consents*', async (r) => {
    const answer = await r.fetch();
    await r.fulfill({ response: answer, json: { ...(await answer.json()), accepted_at: '2026-12-29T08:00:00Z', needs_terms: false } });
  });
}

test('the notice on Home in every language, once; then the page itself', async ({ page, mode }) => {
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await expect(id(page, 'privacy-notice')).toHaveCount(0);
  await changed(page);
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/');
    await expect(id(page, 'privacy-notice')).toBeVisible();
    await id(page, 'privacy-notice').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await seen(page, `notice-${mode}-${lang}`);
  }
  await speak(page, 'en');
  await page.goto('/');
  await id(page, 'privacy-notice-read').click();
  await expect(id(page, 'legal-privacy')).toBeVisible();
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/privacy');
    const lines = id(page, 'legal-privacy').getByText(/GitHub/);
    await expect(lines).toHaveCount(2);
    await lines.nth(1).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await seen(page, `copies-${mode}-${lang}`);
    await lines.nth(0).evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await seen(page, `companies-${mode}-${lang}`);
  }
  await speak(page, 'en');
  await page.goto('/');
  await page.waitForTimeout(3000);
  await expect(id(page, 'privacy-notice')).toHaveCount(0);
});

test('too little cash in the drawer for a cancelled visit: add cash, then cancel again', async ({ page, mode }) => {
  const s = await salon7(mode);
  const who = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Lina Demo' }).select('id').single())!;
  const visit = ok(
    await s.owner.client.rpc('create_appointment', {
      p: {
        branch_id: s.owner.branchId, kind: 'booking', customer_id: who.id, service_ids: [s.serviceId], employee_id: s.adamId,
        scheduled_at: `${dubaiDate(1)}T12:00:00+04:00`, deposit_minor: 2000, deposit_method: 'cash',
      },
    }),
  ) as string;
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  // The database's own answer when the drawer holds AED 5.00.
  await page.route('**/rest/v1/rpc/cancel_appointment*', (r) =>
    r.fulfill({ status: 400, json: { code: 'P0001', message: 'not_enough_cash: 500', details: null, hint: null } }),
  );
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/queue');
    await queueView(page, 'list');
    await id(page, 'queue-day-tomorrow').click();
    await id(page, `queue-more-${visit}`).click();
    // The menu's last button says what it starts (owner, 2 Jan 2027).
    await expect(id(page, 'action-cancel')).toHaveText(CANCEL[lang]);
    await seen(page, `menu-${mode}-${lang}`);
    await id(page, 'action-cancel').click();
    await id(page, 'who-cancels-salon').click();
    await id(page, 'cancel-reason').fill('Chair is broken');
    await id(page, 'confirm-cancel').click();
    await expect(id(page, 'form-error')).toContainText(CASH[lang]);
    await seen(page, `cash-${mode}-${lang}`);
  }
});

/** What the database answers for the Console's list: one of each, with made-up salons. */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const EMAILS = [
  { salon: 'Cedar Barbers', code: 'CB-1042', kind: 'plan_ending', days: 3, status: 'not_sent', reason: 'unclear', tries: 1, why: 'The mail service did not answer in time', created_at: ago(20), sent_at: null },
  { salon: 'Studio Nine', code: 'SN-1107', kind: 'plan_ending', days: 14, status: 'trying', reason: null, tries: 2, why: 'The mail service answered 500', created_at: ago(2), sent_at: null },
  { salon: 'Willow Hair', code: 'WH-1090', kind: 'free_ending', days: 2, status: 'sent', reason: null, tries: 3, why: null, created_at: ago(26), sent_at: ago(3) },
  { salon: 'Maple Pet Grooming', code: 'MP-1121', kind: 'plan_activated', days: null, status: 'sent', reason: null, tries: 1, why: null, created_at: ago(30), sent_at: ago(30) },
  { salon: 'Juniper Studio', code: 'JS-1133', kind: 'plan_ending', days: 3, status: 'not_needed', reason: 'changed', tries: 0, why: null, created_at: ago(40), sent_at: null },
  { salon: 'Harbor Lane', code: 'HL-1140', kind: 'free_ending', days: 14, status: 'waiting', reason: null, tries: 0, why: null, created_at: ago(0.2), sent_at: null },
].map((r, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, ...r }));

test('the Console shows the emails to owners and what became of them', async ({ page, mode }) => {
  const s = await salon7(mode);
  await makePlatformAdmin(s.owner.email);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  // The real answer first: the list opens for the Console's own people.
  const real = page.waitForResponse('**/rest/v1/rpc/admin_owner_emails*');
  await page.goto('/console');
  expect((await real).status()).toBe(200);
  await page.route('**/rest/v1/rpc/admin_owner_emails*', (r) => r.fulfill({ json: EMAILS }));
  for (const lang of LANGS) {
    await speak(page, lang);
    for (const [size, width, tall] of [['phone', 390, 844], ['computer', 1280, 900]] as const) {
      if (size === 'computer' && lang !== 'en' && lang !== 'ar') continue;
      await page.setViewportSize({ width, height: tall });
      await page.goto('/console');
      const card = id(page, 'console-owner-emails');
      await expect(card.getByText('Cedar Barbers')).toBeVisible({ timeout: 30_000 });
      await id(page, 'console-owner-emails-all').click();
      await expect(card.getByText('Harbor Lane')).toBeVisible();
      await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await expectFits(page, `Emails To Owners ${lang} ${size}`);
      if (shots) {
        await page.waitForTimeout(500);
        await card.screenshot({ path: `e2e-results/shots/nw-emails-${mode}-${lang}-${size}.png` });
      }
    }
  }
});
