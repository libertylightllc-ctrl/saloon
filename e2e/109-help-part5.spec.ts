/**
 * Help A to Z, part 5: Home's Getting Started (11 steps from help_getting_started, owner only), "In Your Salon" on an
 * article page (help_setup_checks), and the Console's help cards (admin_help_stats).
 */
import { admin, createOwner, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { consoleTab, id, ownerOn } from './support/ui';

test('a new salon sees Getting Started with x of 11, and Continue Setup opens the next step', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/');
  const setup = id(page, 'home-setup');
  await expect(setup).toContainText('Getting Started');
  await expect(setup).toContainText(/\d+ of 11 steps done\. Next: /);
  // A new salon has not looked at its services yet (Release 3.1 F): that step is next. Not Now is beside it (owner, 30 Dec 2026).
  await expect(setup).toContainText('Next: check your services.');
  await expect(id(page, 'home-setup-not-now')).toBeVisible();
  await expect(id(page, 'home-setup-bring')).toBeVisible();
  await setup.getByText('Continue Setup').click();
  await expect(page).toHaveURL(/\/services/);
});

test('an article shows the failing check of its own and Go There; it goes once the setup is done', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  const { data: branch } = await admin
    .from('branches')
    .select('settings')
    .eq('id', owner.branchId)
    .single();
  const settings = { ...(branch!.settings as object), online_booking: false };
  await admin.from('branches').update({ settings }).eq('id', owner.branchId);
  await ownerOn(page, mode, owner.email, owner.password);

  await page.goto('/help/booking-page');
  await expect(id(page, 'help-check-booking_off')).toContainText(
    'The online booking page is off at this branch.',
  );
  await expect(id(page, 'help-in-your-salon')).toContainText('In Your Salon');
  // Only this article's checks: nothing about staff or loyalty here.
  await expect(id(page, 'help-check-staff_none')).toHaveCount(0);
  await id(page, 'help-check-fix').click();
  await expect(page).toHaveURL(/\/settings\/branch/);

  await admin
    .from('branches')
    .update({ settings: { ...settings, online_booking: true } })
    .eq('id', owner.branchId);
  await page.goto('/help/booking-page');
  await expect(id(page, 'help-booking-page')).toBeVisible();
  await expect(id(page, 'help-check-booking_off')).toHaveCount(0);
});

// Owner's live test, 22 Dec: the short question goes to the article (no AI), and the chat's line has Go There.
test('the chat answers "How do I sell a package?" from its article, and Go There opens Packages', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/support');
  await id(page, 'support-input').fill('How do I sell a package?');
  await id(page, 'support-send').click();
  const answer = id(page, 'support-message-assistant').first();
  await expect(answer).toContainText('Sell a package to a customer', { timeout: 30_000 });
  await expect(answer).toContainText('No package or membership is on sale at this branch.');
  await expect(answer).not.toContainText('(AI)');
  await page.getByTestId(/^chat-help-.*-fix$/).click();
  await expect(page).toHaveURL(/\/settings\/packages/);
});

test('the Console support tab shows AI Use Today and the help cards', async ({ page, mode }) => {
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console');
  await consoleTab(page, 'support');
  const ai = id(page, 'console-ai-today');
  await expect(ai).toContainText('AI Use Today');
  await expect(id(page, 'console-ai-groq-requests')).toContainText(/of 100 a day/);
  await expect(id(page, 'console-ai-groq-tokens')).toContainText(/of 200,000 a day/);
  await expect(id(page, 'console-ai-cloudflare-neurons')).toContainText(/of 10,000 a day/);
  await expect(id(page, 'console-ai-tips')).toContainText(/General Tips: \d+ of 10/);
  await expect(id(page, 'console-help-misses')).toContainText('Questions With No Article');
  await expect(id(page, 'console-help-not-helped')).toBeVisible();
  await expect(id(page, 'console-help-asks')).toBeVisible();
  await expect(id(page, 'console-support-assistant')).toBeVisible();
});
