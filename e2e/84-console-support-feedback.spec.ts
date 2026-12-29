/**
 * Support leftovers (pending work of 28 Nov 2026, Part 1). 1.1: Reply on WhatsApp opens with a greeting in their
 * language even before an answer is typed, and leaves a note. 1.2: the Support tab's red count, and the alert email's
 * link opens the conversation itself. 1.3: on Solved the owner is asked "Did this solve it?"; 👎 and writing again
 * makes it Waiting for you; the answer shows in the console. 1.4: Mark as test, with a reason, in Changes, and back;
 * a test salon's conversations are always tests. Locally the ai-sink stand-in plays the AI: a refund goes to a person.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, makePlatformAdmin, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, openMore, ownerOn, tab, text } from './support/ui';

/** The owner asks for a refund in Help & support; the AI hands it to a person (Waiting for you). */
async function asksForRefund(page: Page, owner: Owner) {
  await tab(page, 'more');
  await openMore(page, 'support');
  await id(page, 'support-input').fill('I paid and want a refund');
  await id(page, 'support-send').click();
  await expect(id(page, 'support-message-assistant').first()).toContainText('A person from the Saloqo team will follow up here.');
  const { data: biz } = await admin.from('businesses').select('name').eq('id', owner.businessId).single().throwOnError();
  const { data: th } = await admin.from('support_threads').select('id').eq('business_id', owner.businessId).single().throwOnError();
  return { salon: biz!.name as string, thread: th!.id as string };
}

async function answerAndSolve(office: Page, body: string) {
  await id(office, 'console-support-input').fill(body);
  await id(office, 'console-support-send').click();
  await expect(id(office, 'console-support-stage')).toContainText('Waiting For Salon');
  await id(office, 'console-support-to-solved').click();
  await expect(text(office, 'Moved to Solved')).toBeVisible();
}

test('the email’s link opens the conversation, and the owner is asked whether it was solved (1.2, 1.3)', async ({ page, mode, device }) => {
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  const { thread } = await asksForRefund(page, owner);

  // 1.2: the alert email's link opens this conversation; the tab shows a red count (other tests may add to it).
  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);
  await office.goto(`/console?tab=support&thread=${thread}`);
  await expect(id(office, 'console-tab-support-badge')).toHaveText(/^([1-9]|9\+)$/);
  await expect(id(office, 'console-support-stage')).toContainText('Waiting For You');
  await answerAndSolve(office, 'The refund is on its way');

  // 1.3: a notice asks the owner; 👎 asks what is still wrong.
  await page.goto('/notifications');
  await id(page, 'notification-support_solved').first().click();
  await expect(page).toHaveURL(/\/support/);
  await expect(id(page, 'support-rate')).toContainText('Did this solve it?');
  await id(page, 'support-rate-down').click();
  await expect(id(page, 'support-rated')).toContainText('Sorry it is not solved yet');
  await expect(id(page, 'support-rate')).toHaveCount(0);

  // Writing again makes it Waiting for you, with their 👎 shown.
  await id(page, 'support-input').fill('It has not arrived');
  await id(page, 'support-send').click();
  await office.goto(`/console?tab=support&thread=${thread}`);
  await expect(id(office, 'console-support-stage')).toContainText('Waiting For You');
  await expect(id(office, 'console-support-stage')).toContainText('Their Answer: 👎 Not Solved');

  // Solved again: asked again, and this time 👍.
  await answerAndSolve(office, 'It is there now');
  await page.reload();
  await id(page, 'support-rate-up').click();
  await expect(id(page, 'support-rated')).toContainText('Thanks for telling us.');
  await office.goto(`/console?tab=support&thread=${thread}`);
  await expect(id(office, 'console-support-stage')).toContainText('Their Answer: 👍 Solved');

  // Overview: the share of answered conversations whose last answer was 👍.
  await office.goto('/console?tab=overview');
  await expect(id(office, 'console-happy-value')).toHaveText(/^\d+%$/);
});

test('WhatsApp with only the greeting leaves a note; a conversation marked as a test and back (1.1, 1.4)', async ({ page, mode, device }) => {
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  const { salon, thread } = await asksForRefund(page, owner);
  const { data: me } = await owner.client.auth.getUser();
  await admin
    .from('owner_contacts')
    .upsert({ user_id: me.user!.id, phone: '+971501234567', whatsapp_ok: true, whatsapp_ok_at: new Date().toISOString() })
    .throwOnError();

  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);
  await office.goto(`/console?tab=support&thread=${thread}`);

  // 1.1: nothing typed, WhatsApp still opens, with a greeting naming them and the salon.
  await office.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
  const [popup] = await Promise.all([office.waitForEvent('popup'), id(office, 'console-support-whatsapp').click()]);
  await popup.waitForLoadState();
  const url = new URL(popup.url());
  expect(url.pathname).toBe('/971501234567');
  expect(url.searchParams.get('text')).toBe(`Hello ${owner.name},\n\nThis is Saloqo support, about ${salon}.`);
  await popup.close();
  await expect(id(office, 'console-support-notes')).toContainText('Replied on WhatsApp by');
  // No answer was kept, so the conversation still waits for a person.
  await expect(id(office, 'console-support-stage')).toContainText('Waiting For You');

  // 1.4: Mark as test needs a reason.
  await id(office, 'console-support-test').click();
  await expect(id(office, 'console-support-test-confirm')).toBeDisabled();
  await id(office, 'console-support-test-reason').fill('Our own test');
  await id(office, 'console-support-test-confirm').click();
  // The toast, not the label ("Marked as a test · Our own test") that may show at the same time.
  await expect(text(office, 'Marked as a test', true)).toBeVisible();
  await expect(id(office, 'console-support-stage')).toContainText('Test');
  await id(office, 'console-support-test').click();
  await id(office, 'console-support-test-reason').fill('A real question');
  await id(office, 'console-support-test-confirm').click();
  await expect(text(office, 'Counted again', true)).toBeVisible();

  // Changes, in sentences.
  await office.goto('/console?tab=audit');
  const who = `${owner.name}, ${salon}`;
  await expect(office.locator('[data-testid="audit-support:whatsapp"]').filter({ hasText: who }).first()).toContainText(
    `WhatsApp opened to ${who} (greeting only)`,
  );
  await expect(office.locator('[data-testid="audit-support:test"]').filter({ hasText: who }).filter({ hasText: 'Our own test' })).toContainText(
    `Support conversation with ${who} marked as a test · Our own test`,
  );
  await expect(office.locator('[data-testid="audit-support:test"]').filter({ hasText: who }).filter({ hasText: 'A real question' })).toContainText(
    `Support conversation with ${who} counted again (not a test) · A real question`,
  );
});

test('a test salon’s conversations are always tests (1.4)', async ({ page, mode, device }) => {
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const owner = await createOwner(mode);
  await admin.from('test_salons').upsert({ business_id: owner.businessId, test: true }).throwOnError();
  await ownerOn(page, mode, owner.email, owner.password);
  const { thread } = await asksForRefund(page, owner);

  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);
  await office.goto(`/console?tab=support&thread=${thread}`);
  await expect(id(office, 'console-support-stage')).toContainText('Test');
  await expect(id(office, 'console-support-test-salon')).toContainText('From a test salon');
  await expect(id(office, 'console-support-test')).toHaveCount(0);
});
