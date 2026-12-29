/**
 * Release 7 B-1's screens on a phone of 390 and of 320 px, in English, Arabic, Urdu, Spanish and Portuguese: nothing is
 * wider than the phone. With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { openPage, salon7, visitorDetails } from './support/salon7';
import { customerRules, id, ownerOn } from './support/ui';
import { AGENTS, fakeBrowserPush, pushDevice } from './support/webPush';

const height = 844;
const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);

test.use({ viewport: { width: 390, height } });

for (const lang of ['en', 'ar', 'ur', 'es', 'pt'] as const) {
  test(`Remind Me and Send Booking Link fit a phone: ${lang}`, async ({ page, mode, device, browser }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode);
    const seen = async (on: Page, name: string, focus: string, block: 'center' | 'start' = 'center') => {
      for (const width of [390, 320]) {
        await on.setViewportSize({ width, height });
        await id(on, focus).first().evaluate((el, at) => el.scrollIntoView({ block: at }), block);
        await on.waitForTimeout(150);
        await expectFits(on, `${name} at ${width} (${lang})`);
        if (process.env.E2E_SHOTS !== '1') continue;
        await on.waitForTimeout(700);
        await on.screenshot({ path: `e2e-results/shots/7b1-${name}-${mode}-${lang}-${width}.png` });
      }
      await on.setViewportSize({ width: 390, height });
    };

    const visitor = await device();
    await fakeBrowserPush(visitor.context(), pushDevice());
    await openPage(visitor, s);
    await speak(visitor, lang);
    await openPage(visitor, s);
    await id(visitor, `booking-service-${s.service}`).click();
    await id(visitor, `booking-day-${dubaiDate(2)}`).click();
    await id(visitor, 'booking-time-12:00').click();
    await visitorDetails(visitor, 'Omar Visitor');
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'remind-me')).toBeVisible();
    await seen(visitor, 'remind-me', 'remind-me');
    await id(visitor, 'remind-me').click();
    await expect(id(visitor, 'remind-card-on')).toBeVisible();
    await seen(visitor, 'remind-on', 'remind-card-on');
    const token = ok(await admin.from('appointments').select('booking_token').eq('branch_id', s.owner.branchId).eq('customer_name', 'Omar Visitor').single())!.booking_token as string;

    await visitor.evaluate(() => {
      localStorage.setItem('e2e_permission', 'denied');
      localStorage.removeItem('sq_remind');
    });
    await visitor.goto(`/booking/${token}`);
    await expect(id(visitor, 'remind-card-blocked')).toBeVisible();
    await seen(visitor, 'remind-blocked', 'remind-card-blocked');

    const context = await browser.newContext({ userAgent: AGENTS.iphoneSafari, hasTouch: true, viewport: { width: 390, height } });
    await context.addInitScript((l) => {
      delete (window as { PushManager?: unknown }).PushManager;
      localStorage.setItem('settings.language', l);
    }, lang);
    const iphone = await context.newPage();
    await iphone.goto(`/booking/${token}`);
    await expect(id(iphone, 'remind-steps')).toBeVisible();
    await seen(iphone, 'remind-iphone', 'remind-card-iosInstall');
    await context.close();

    const customer = ok(
      await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Rana Booker', phone: '+971507654321' }).select('id').single(),
    )!.id as string;
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto(`/customers/${customer}`);
    await customerRules(page);
    await expect(id(page, 'customer-booking-link')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'link-button', 'customer-booking-link');
    await id(page, 'customer-booking-link').click();
    await id(page, 'booking-link').getByTestId(`booking-service-${s.service}`).click();
    await seen(page, 'link-sheet', 'booking-link', 'start');
    await seen(page, 'link-send', 'booking-link-send');
  });
}
