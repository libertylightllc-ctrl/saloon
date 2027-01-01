/**
 * Release 7 C-1's screens on a phone of 390 and of 320 px, in English, Arabic, Urdu, Spanish and Portuguese: nothing is
 * wider than the phone. With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { openPage, salon7, visitorDetails } from './support/salon7';
import { customerRules, id, ownerOn, queueView, staffOn, tab } from './support/ui';

const LANGS = ['en', 'ar', 'ur', 'es', 'pt'] as const;
const WIDTHS = [390, 320] as const;
const height = 844;
const WORDS = {
  en: 'Please cancel at least 24 hours before your visit. For a later cancellation we keep the deposit.',
  ar: 'يُرجى الإلغاء قبل الموعد بـ 24 ساعة على الأقل. عند الإلغاء بعد ذلك نحتفظ بالعربون.',
  ur: 'براہ کرم وزٹ سے کم از کم 24 گھنٹے پہلے منسوخ کریں۔ اس کے بعد منسوخی پر ڈپازٹ واپس نہیں ہوگا۔',
  es: 'Cancela al menos 24 horas antes de tu visita. Si cancelas más tarde, nos quedamos con el anticipo.',
  pt: 'Cancele pelo menos 24 horas antes da visita. Depois disso, ficamos com o sinal.',
};

test.use({ viewport: { width: 390, height } });

async function speak(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
}

for (const lang of LANGS) {
  test(`booking flags and the cancellation policy fit a phone: ${lang}`, async ({ page, mode, device }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode);
    ok(await admin.from('branches').update({ phone: '+97143216540' }).eq('id', s.owner.branchId).select('id'));
    const customer = ok(
      await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Rana Booker', phone: '+971507654321', no_show_count: 3 }).select('id').single(),
    )!.id as string;

    const seen = async (on: Page, name: string, focus?: string, block: 'center' | 'start' = 'center') => {
      for (const width of WIDTHS) {
        await on.setViewportSize({ width, height });
        if (focus) await id(on, focus).first().evaluate((el, at) => el.scrollIntoView({ block: at }), block);
        await on.waitForTimeout(150);
        await expectFits(on, `${name} at ${width} (${lang})`);
        if (process.env.E2E_SHOTS !== '1') continue;
        await on.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await on.waitForTimeout(700);
        await on.screenshot({ path: `e2e-results/shots/7c1-${name}-${mode}-${lang}-${width}.png` });
      }
      await on.setViewportSize({ width: 390, height });
    };

    // The owner: the policy in Booking Rules.
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/settings/booking-rules');
    await expect(id(page, 'rule-policy')).toBeVisible({ timeout: 30_000 });
    await id(page, 'rule-policy').click();
    for (const l of [...new Set(['en', lang])] as (typeof LANGS)[number][]) {
      await id(page, `policy-language-${l}`).click();
      await id(page, 'policy-words').fill(WORDS[l]);
    }
    await seen(page, 'rules-policy', 'rule-policy', 'start');
    await id(page, 'booking-rules-save').click();
    await expect.poll(async () => (await admin.from('booking_rules').select('policy_on').eq('branch_id', s.owner.branchId).maybeSingle()).data?.policy_on).toBe(true);

    // The customer: the words and the tick, then the booking's own page.
    const visitor = await device();
    await openPage(visitor, s);
    await speak(visitor, lang);
    await openPage(visitor, s);
    const book = async (time: string) => {
      await id(visitor, `booking-service-${s.service}`).click();
      await id(visitor, `booking-day-${dubaiDate(1)}`).click();
      await id(visitor, `booking-time-${time}`).click();
      await visitorDetails(visitor, 'Rana Booker');
    };
    await book('12:00');
    await expect(id(visitor, 'booking-policy')).toHaveText(WORDS[lang]);
    await seen(visitor, 'page-policy', 'booking-policy');
    await id(visitor, 'booking-policy-tick').click();
    await seen(visitor, 'page-policy-ticked', 'booking-policy');
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'my-booking-policy')).toBeVisible();
    await seen(visitor, 'link-policy', 'my-booking-policy');

    // The owner: the flags on the customer's page.
    await page.goto(`/customers/${customer}`);
    await customerRules(page);
    await expect(id(page, 'flag-suggest')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'flags-suggest', 'customer-flags');
    await id(page, 'flag-set-blocked').click();
    await id(page, 'flag-reason-missed_visits').click();
    await seen(page, 'flag-reason', 'flag-reason-other');
    await id(page, 'flag-save').click();
    await expect(id(page, 'flag-card-blocked')).toBeVisible();
    await id(page, 'flag-set-deposit').click();
    await id(page, 'flag-reason-late_cancellation').click();
    await id(page, 'flag-save').click();
    await expect(id(page, 'flag-card-deposit')).toBeVisible();
    await page.waitForTimeout(3_500); // the "saved" message leaves
    await seen(page, 'flags-owner', 'customer-flags', 'start');

    // Someone without a phone number: the block cannot work yet, in the window and on the card.
    const quiet = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Walk-In Guest' }).select('id').single())!.id as string;
    await page.goto(`/customers/${quiet}`);
    await customerRules(page);
    await id(page, 'flag-set-blocked').click();
    await expect(id(page, 'flag-no-number')).toBeVisible();
    await id(page, 'flag-reason-missed_visits').click();
    await seen(page, 'flag-no-number');
    await id(page, 'flag-save').click();
    await expect(id(page, 'flag-idle')).toBeVisible();
    await page.waitForTimeout(3_500);
    await seen(page, 'flag-idle', 'customer-flags');

    // The customer, blocked: please call.
    await openPage(visitor, s);
    await book('16:00');
    await id(visitor, 'booking-policy-tick').click();
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'booking-please-call')).toBeVisible();
    await seen(visitor, 'page-please-call', 'booking-please-call');

    // The front desk: the flags without the reasons, in the list, the queue and a new booking.
    const desk = await device();
    await staffOn(desk, mode, s.owner.code, s.front.username, s.front.password);
    await speak(desk, lang);
    await desk.goto(`/customers/${customer}`);
    await expect(id(desk, 'flag-card-blocked')).toBeVisible({ timeout: 30_000 });
    await seen(desk, 'flags-desk', 'customer-flags', 'start');
    await desk.goto('/customers');
    await expect(id(desk, 'flag-blocked').first()).toBeVisible({ timeout: 30_000 });
    await seen(desk, 'customers');
    await desk.goto(`/appointment/new?kind=booking&customer=${customer}&customerName=Rana%20Booker`);
    await expect(id(desk, 'deposit-note')).toBeVisible({ timeout: 30_000 });
    await seen(desk, 'new-booking');
    await desk.goto('/');
    await tab(desk, 'queue');
    await queueView(desk, 'list');
    await id(desk, 'queue-day-tomorrow').click();
    await expect(id(desk, 'flag-deposit').first()).toBeVisible({ timeout: 30_000 });
    await seen(desk, 'queue');
    const visit = ok(await admin.from('appointments').select('id').eq('branch_id', s.owner.branchId).single())!.id as string;
    await id(desk, `queue-more-${visit}`).click();
    await id(desk, 'visit-policy-read').click();
    await expect(id(desk, 'visit-policy-words')).toHaveText(WORDS[lang]);
    await seen(desk, 'visit-policy');
  });
}
