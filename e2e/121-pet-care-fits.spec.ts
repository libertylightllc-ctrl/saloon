/**
 * The new pet screens (Release 6B-1) at 375 px in English and Arabic: nothing is wider than the phone. With E2E_SHOTS=1
 * it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { DAY, MAP_BROWSER, stubMap } from './support/home';
import { expectFits, ok, pastVisit, petSalon, soon, visit, withVan, type PetSalon } from './support/petSalon';
import { extra, id, ownerOn, pickPerson, queueView, tab } from './support/ui';

test.use({ launchOptions: MAP_BROWSER, viewport: { width: 375, height: 812 } });

const LANGS = ['en', 'ar'] as const;
type Lang = (typeof LANGS)[number];

/** Checks the width, and with E2E_SHOTS=1 takes the picture with `focus` in sight. */
async function seen(page: Page, lang: Lang, name: string, focus?: string, block: 'center' | 'start' = 'center') {
  if (focus) await id(page, focus).first().evaluate((el, at) => el.scrollIntoView({ block: at }), block);
  await expectFits(page, `${name} (${lang})`);
  if (process.env.E2E_SHOTS !== '1') return;
  // A sheet has finished opening; after a saved card, its message is gone too.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(name.includes('report-card') ? 4_500 : 900);
  await page.screenshot({ path: `e2e-results/shots/6b-${name}-${lang}.png` });
}

async function open(page: Page, s: PetSalon, lang: Lang) {
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
}

for (const lang of LANGS) {
  test(`service, new booking, queue and checkout fit a phone: ${lang}`, async ({ page }) => {
    const s = await petSalon({ openingCash: 50_000 });
    await withVan(s);
    const [max] = (await visit(s)) as [string];
    await stubMap(page);
    await open(page, s, lang);

    await page.goto(`/services/form?id=${s.groomId}`);
    await expect(id(page, 'bath-example')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'service-bath-part', 'bath-example');
    await seen(page, lang, 'service-sizes-home', 'size-home-price-large');

    await page.goto('/appointment/new?kind=booking');
    await id(page, 'customer-search').fill('Rania');
    await id(page, 'customer-result-Rania Haddad').click();
    await id(page, 'visit-pick-Max').click();
    await id(page, 'visit-service-Max-Full Groom').click();
    await id(page, `date-${dubaiDate(1)}`).click();
    await id(page, 'slot-12:00').click();
    await expect(id(page, 'visit-who-Max')).toBeVisible();
    await seen(page, lang, 'new-booking-who', 'visit-who-Max');
    await seen(page, lang, 'new-booking-people', 'staff-mode-pair', 'start');

    // Two parts under way, and a next booking that will have to wait.
    ok(await s.owner.client.rpc('start_pet_bath', { p: { id: max } }));
    ok(
      await admin
        .from('appointments')
        .insert({
          business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Omar Naser', employee_id: s.groomerId,
          status: 'booked', source: 'phone', scheduled_at: soon(), duration_min: 30, business_date: dubaiDate(0),
        })
        .select('id')
        .single(),
    );
    await page.goto('/');
    await tab(page, 'queue');
    await expect(id(page, 'late-bath-Max')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'queue-late-bath');
    ok(await s.owner.client.rpc('end_pet_bath', { p_id: max }));
    ok(await s.owner.client.rpc('start_pet_groom', { p: { id: max } }));
    await expect(id(page, `queue-ready-${max}`)).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'queue-parts', `queue-row-${max}`);
    await queueView(page, 'calendar');
    const [booked] = (await visit(s, { pets: [{ pet_id: s.bella, employee_id: s.groomerId, bather_id: s.batherId }], kind: 'booking', at: `${dubaiDate(1)}T10:00:00+04:00` })) as [string];
    await id(page, 'calendar-next-day').click();
    await expect(id(page, `cal-block-${booked}-bath`)).toContainText(lang === 'ar' ? 'الاستحمام' : 'Bath');
    await seen(page, lang, 'calendar-bath', `cal-block-${booked}-bath`);
    await pickPerson(page, 'Sami');
    await seen(page, lang, 'calendar-groom', `cal-block-${booked}`);
    await id(page, 'calendar-today').click();
    await queueView(page, 'list');
    await id(page, `queue-more-${max}`).click();
    await expect(id(page, 'pet-report-card')).toBeVisible();
    await seen(page, lang, 'pet-menu');

    await page.goto(`/sale?appointment=${max}`);
    await expect(id(page, 'checkout')).toBeEnabled({ timeout: 30_000 });
    await id(page, 'checkout').click();
    await id(page, 'pair-change').click();
    await seen(page, lang, 'checkout-share', 'pair-share');
    await id(page, 'pair-change').click();
    await (await extra(page, 'tip')).fill('30');
    await id(page, 'tip-split').click();
    await seen(page, lang, 'checkout-tip', 'tip-rest');
    await id(page, 'save-sale').click();
    await expect(id(page, 'sale-done')).toBeVisible();
    const { data: sale } = await admin.from('sales').select('id').eq('branch_id', s.owner.branchId).single();
    await page.goto(`/sales/${sale!.id}`);
    await expect(id(page, 'sale-tip-people')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'sale-people', 'sale-tip-people');
    await id(page, 'sale-change-tip').click();
    await expect(id(page, 'change-tip')).toBeVisible();
    await seen(page, lang, 'change-tip');
    await page.goto('/cash-closing');
    await expect(id(page, 'tips-Bina')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'pay-out-tips', 'tips-Bina');
  });

  test(`who groomed, change people and the van fit a phone: ${lang}`, async ({ page }) => {
    const s = await petSalon();
    const { addressId, slug } = await withVan(s);
    const [walkIn] = (await visit(s, { pets: [{ pet_id: s.max, bather_id: s.batherId }] })) as [string];
    ok(
      await s.owner.client.rpc('save_group_booking', {
        p: {
          branch_id: s.owner.branchId, kind: 'booking', customer_id: s.customerId, how: 'after', scheduled_at: `${DAY}T12:00:00+04:00`,
          home: { address_id: addressId },
          pets: [s.max, s.bella].map((pet_id) => ({ pet_id, service_ids: [s.groomId], employee_id: s.groomerId })),
        },
      }),
    );
    await stubMap(page);
    await open(page, s, lang);
    await page.goto(`/sale?appointment=${walkIn}`);
    await expect(id(page, 'checkout')).toBeEnabled({ timeout: 30_000 });
    await id(page, 'checkout').click();
    await seen(page, lang, 'checkout-who-groomed');
    await page.goto('/');
    await tab(page, 'queue');
    await id(page, `queue-more-${walkIn}`).click();
    await id(page, 'pet-people').click();
    await expect(id(page, 'people-sheet')).toBeVisible();
    await seen(page, lang, 'change-people');

    await page.goto('/home-visits');
    await id(page, `date-${DAY}`).click();
    await expect(id(page, 'home-visit-driver')).toBeVisible();
    await seen(page, lang, 'home-visits');
    await id(page, 'home-visit-driver').click();
    await expect(id(page, 'driver-sheet')).toBeVisible();
    await seen(page, lang, 'change-driver');

    await page.goto('/appointment/new?kind=booking');
    await id(page, 'appt-place-home').click();
    await id(page, 'customer-search').fill('Rania');
    await id(page, 'customer-result-Rania Haddad').click();
    await id(page, 'visit-pick-Max').click();
    await id(page, 'visit-pick-Bella').click();
    await expect(id(page, 'home-quote')).toBeVisible();
    await seen(page, lang, 'new-home-visit', 'home-quote');

    await page.goto(`/b/${slug}?lang=${lang}`);
    await id(page, 'booking-place-home').click();
    await id(page, 'online-name-1').fill('Milo');
    await id(page, 'online-size-1-large').click();
    await id(page, 'online-services-1').getByTestId('booking-service-Full Groom').click();
    await seen(page, lang, 'online-at-home', 'booking-place-home');
  });

  test(`Pets Due, the report card and the Pet Report fit a phone: ${lang}`, async ({ page }) => {
    const s = await petSalon();
    ok(await s.owner.client.rpc('set_online_booking', { p_branch: s.owner.branchId, p_on: true }));
    await pastVisit(s, s.max, 45);
    await pastVisit(s, s.bella, 50);
    await open(page, s, lang);
    await expect(id(page, 'home-pets-due')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'home-pets-due', 'home-pets-due');
    await page.goto('/pets-due');
    await expect(id(page, 'pets-due-Rania Haddad')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'pets-due');
    await id(page, 'pets-due-mark-Rania Haddad').click();
    await expect(id(page, 'pets-reminded-Rania Haddad')).toBeVisible();
    await seen(page, lang, 'pets-due-reminded');
    await page.goto(`/customers/${s.customerId}`);
    await expect(id(page, 'no-reminders')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'no-reminders', 'no-reminders');
    await page.goto('/settings/pets');
    await expect(id(page, 'pet-rebook-usual')).toHaveValue('42', { timeout: 30_000 });
    await seen(page, lang, 'usual-rebook-time', 'pet-rebook-usual');

    const [max] = (await visit(s, { pets: [{ pet_id: s.max, employee_id: s.groomerId, one_person: true }] })) as [string];
    ok(await s.owner.client.rpc('start_pet_visit', { p: { id: max } }));
    await page.goto('/');
    await tab(page, 'queue');
    await id(page, `queue-ready-${max}`).click();
    await id(page, 'report-card-note').fill(lang === 'ar' ? 'كان ماكس هادئًا جدًا اليوم. نظفنا أذنيه وقصصنا أظافره.' : 'Max was very calm today. We cleaned his ears and trimmed his nails.');
    await seen(page, lang, 'ready-report-card', 'report-card-Max');
    await id(page, 'report-card-save').click();
    await expect(id(page, 'report-card-until')).toBeVisible();
    await seen(page, lang, 'report-card-saved', 'report-card-until');
    const { data: card } = await admin.from('report_cards').select('token').eq('appointment_id', max).single();
    await page.goto(`/report-card/${card!.token}`);
    await expect(id(page, 'public-report-card')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'public-report-card');

    ok(await s.owner.client.rpc('pet_picked_up', { p_id: max, p_undo: false }));
    await pastVisit(s, s.max, 0);
    await pastVisit(s, s.bella, 0);
    await page.goto('/reports?type=pets');
    await expect(id(page, 'report-kpi-visits')).toBeVisible({ timeout: 30_000 });
    await seen(page, lang, 'pet-report', 'report-kpi-visits', 'start');
    await page.goto('/help/bather-groomer');
    await seen(page, lang, 'help-bather-groomer');
  });
}
