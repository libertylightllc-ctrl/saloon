/**
 * Found by hand in a salon (owner, 2 Jan 2027): alerts come back for the same person after signing out; what went wrong
 * shows over the fixed button; a stylist has no advance payment; a saved booking leaves its page also when it was opened by
 * its address; and a cancelled booking says so at once. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import en from '../src/locales/en.json';
import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { homeCard, id, ownerOn, queueView, staffOn } from './support/ui';
import { fakeBrowserPush, pushDevice } from './support/webPush';
import { website } from './support/website';

const shots = process.env.E2E_SHOTS === '1';
test.setTimeout(300_000);
const phone = { width: 390, height: 844 };
const computer = { width: 1280, height: 860 };
async function shot(page: Page, name: string, size = phone) {
  if (!shots) return;
  await page.setViewportSize(size);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `e2e-results/shots/fh-${name}.png` });
  await page.setViewportSize(phone);
}
/** A usual advance payment of 20.00 stands in the branch's settings. */
async function usualDeposit(s: Salon7) {
  const now = ok(await admin.from('branches').select('settings').eq('id', s.owner.branchId).single());
  ok(await admin.from('branches').update({ settings: { ...(now!.settings as object), default_deposit_minor: 2000 } }).eq('id', s.owner.branchId).select('id').single());
}
/** The end of the form, where the advance payment stands (or not). */
const toEnd = (page: Page) => page.getByRole('textbox').filter({ visible: true }).last().evaluate((el) => el.scrollIntoView({ block: 'end' }));
const visits = async (s: Salon7) => ok(await admin.from('appointments').select('id, status, deposit_minor').eq('branch_id', s.owner.branchId))!;

test.describe('on a phone', () => {
  test.use({ viewport: phone });

  test('a stylist books: no advance payment, the message over the button, and then the booking list', async ({ page, mode }) => {
    const s = await salon7(mode);
    await usualDeposit(s);
    await staffOn(page, mode, s.owner.code, s.sara.username, s.sara.password);
    // Opened by its address: there is no page to go back to.
    await page.goto('/appointment/new?kind=booking');
    await id(page, `pick-service-${s.service}`).click();
    await id(page, `date-${dubaiDate(1)}`).click();
    await id(page, 'slot-12:00').click();
    await expect(id(page, 'deposit')).toHaveCount(0);
    await toEnd(page);
    await shot(page, `stylist-${mode}`);

    await page.route('**/rest/v1/rpc/create_appointment*', (r) =>
      r.fulfill({ status: 400, json: { code: 'P0001', message: 'slot_taken', details: null, hint: null } }));
    await id(page, 'appointment-submit').click();
    // In view without scrolling, right over the button.
    const error = id(page, 'form-error');
    await expect(error).toBeInViewport({ ratio: 1 });
    const [box, button] = await Promise.all([error.boundingBox(), id(page, 'appointment-submit').boundingBox()]);
    expect(box!.y + box!.height).toBeLessThanOrEqual(button!.y);
    await shot(page, `error-${mode}`);
    await shot(page, `error-wide-${mode}`, computer);
    expect(await visits(s)).toEqual([]);

    await page.unroute('**/rest/v1/rpc/create_appointment*');
    await id(page, 'appointment-submit').click();
    await expect(page).toHaveURL(/\/queue$/);
    await expect(id(page, 'appointment-submit')).toHaveCount(0);
    expect(await visits(s)).toMatchObject([{ status: 'booked', deposit_minor: 0 }]);
  });

  test('the front desk keeps the advance payment; after Done the booking list; cancelled shows at once', async ({ page, mode }) => {
    const s = await salon7(mode);
    await usualDeposit(s);
    await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
    await page.goto('/appointment/new?kind=booking');
    await id(page, `pick-service-${s.service}`).click();
    await id(page, `date-${dubaiDate(1)}`).click();
    await id(page, 'slot-12:00').click();
    await expect(id(page, 'deposit')).toHaveValue('20.00');
    await toEnd(page);
    await shot(page, `desk-${mode}`);
    await id(page, 'appointment-submit').click();
    await id(page, 'booking-saved-done').click();
    await expect(page).toHaveURL(/\/queue$/);
    const [visit] = await visits(s);
    expect(visit).toMatchObject({ status: 'booked', deposit_minor: 2000 });

    await queueView(page, 'list');
    await id(page, 'queue-day-tomorrow').click();
    await id(page, `queue-more-${visit!.id}`).click();
    await id(page, 'action-cancel').click();
    await id(page, 'who-cancels-salon').click();
    await id(page, 'cancel-reason').fill('Chair is broken');
    // Both the saving and the list that is read again are slow here, as on a weak connection.
    let saved = false;
    let listRead = false;
    await page.route('**/rest/v1/rpc/cancel_appointment*', async (r) => {
      await new Promise((done) => setTimeout(done, 2_500));
      await r.continue();
      saved = true;
    });
    await page.route('**/rest/v1/appointments*', async (r) => {
      await new Promise((done) => setTimeout(done, 15_000));
      if (saved) listRead = true;
      await r.continue().catch(() => undefined);
    });
    await id(page, 'confirm-cancel').click();
    // At once: it is working, and cannot be tapped twice.
    await expect(id(page, 'confirm-cancel')).toBeDisabled({ timeout: 1_000 });
    await shot(page, `cancelling-${mode}`);
    const row = id(page, `queue-row-${visit!.id}`);
    await expect(row).toContainText(en.status.cancelled, { timeout: 8_000 });
    expect(listRead).toBe(false);
    await shot(page, `cancelled-${mode}`);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.reload();
    await queueView(page, 'list');
    await id(page, 'queue-day-tomorrow').click();
    await expect(row).toContainText(en.status.cancelled);
  });

  test('alerts: the same person finds them on again, another person does not, and off stays off', async ({ page, mode }) => {
    const s = await salon7(mode);
    const device = pushDevice();
    await fakeBrowserPush(page.context(), device);
    const asked = () => page.evaluate(() => Number(localStorage.getItem('e2e_asked') ?? 0));
    const signedUp = async () => ok(await admin.from('web_push_subscriptions').select('member_id').eq('endpoint', device.endpoint))!.map((r) => r.member_id as string);
    const ownerId = ok(await admin.from('members').select('id').eq('business_id', s.owner.businessId).eq('role', 'owner').single())!.id as string;
    const signOut = async () => {
      await website(page);
      // Opening the page signs this device up again. Its answer comes only when the person is already signing out: it must
      // not stay behind for whoever comes next (complete run, 2 Jan 2027).
      let goes: () => void = () => undefined;
      const going = new Promise<void>((r) => (goes = r));
      await page.route('**/rest/v1/rpc/unregister_web_push*', async (r) => {
        goes();
        await r.continue();
      });
      await page.route('**/rest/v1/rpc/register_web_push*', async (r) => {
        const response = await r.fetch();
        await going;
        await r.fulfill({ response }).catch(() => undefined);
      });
      await page.goto('/more');
      await id(page, 'sign-out').click();
      await expect(page.locator('#hero-title')).toBeVisible();
      await expect.poll(signedUp, { timeout: 15_000 }).toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    };
    // The owner's computer has alerts of its own.
    const computerDevice = pushDevice();
    ok(await s.owner.client.rpc('register_web_push', { p_business: s.owner.businessId, p_branch: s.owner.branchId, p_endpoint: computerDevice.endpoint, p_p256dh: computerDevice.p256dh, p_auth: computerDevice.auth }));

    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await homeCard(page, 'home-alerts-card');
    await id(page, 'home-alerts-turn-on').click();
    await expect.poll(signedUp).toEqual([ownerId]);
    await signOut();

    // Somebody else on the same device: nothing of the owner's, and nothing of their own without a tap.
    await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
    await page.goto('/notification-settings');
    await expect(id(page, 'push-state-off')).toBeVisible();
    await shot(page, `alerts-other-${mode}`);
    expect(await signedUp()).toEqual([]);
    await signOut();

    // The owner again: on by itself.
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await expect.poll(signedUp, { timeout: 20_000 }).toEqual([ownerId]);
    await page.goto('/notification-settings');
    await expect(id(page, 'push-state-on')).toBeVisible();
    await shot(page, `alerts-back-${mode}`);
    expect(await asked()).toBe(1);
    // The other device never stopped.
    expect(ok(await admin.from('web_push_subscriptions').select('member_id').eq('endpoint', computerDevice.endpoint))).toEqual([{ member_id: ownerId }]);

    // Turned off by the owner: off it stays.
    await id(page, 'push-turn-off').click();
    await expect.poll(signedUp).toEqual([]);
    await signOut();
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.goto('/notification-settings');
    await expect(id(page, 'push-state-off')).toBeVisible();
    await page.waitForTimeout(3_000);
    expect(await signedUp()).toEqual([]);
  });
});
