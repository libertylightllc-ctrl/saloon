/**
 * Platform console, Part C (owner's brief, 28 Nov 2026): Salons. C1 sort and Export CSV; C2 the list price and its
 * basis; C4 a plan request answered from the salon's card (declined with a message, then a pilot offered), the owner
 * told in the app and by email; C5 a closed salon reopened with a reason; C7 people who signed up but have no salon:
 * a setup reminder in their language, "Delete Account" with a warning email first, and an account whose warning is 30
 * days old deleted by plan-alert. Each step is in Changes. Locally plan-alert sends to the mail-sink stand-in.
 */
import { readFile } from 'node:fs/promises';

import { admin, createOwner, makePlatformAdmin } from './support/api';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { consoleTab, id, ownerOn, snap, text } from './support/ui';

const DAY = 86_400_000;

/** plan-alert took the owner's email (it is sent, or it would have been given back). */
async function emailed(userId: string, kind: string) {
  await expect
    .poll(
      async () => {
        const { data } = await admin
          .from('owner_emails')
          .select('claimed_at')
          .eq('user_id', userId)
          .eq('kind', kind);
        return (data ?? []).filter((e) => e.claimed_at).length;
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0);
}

test('console Part C: sort, CSV, price, a plan request declined then answered with a pilot, a salon reopened', async ({
  page,
  mode,
  device,
}) => {
  const n = uid().slice(-6);
  const dev = await createOwner(mode);
  await makePlatformAdmin(dev.email);
  const owner = await createOwner(mode, { businessName: `Asking ${mode} ${n}`, plan: false });
  const ownerUser = (await owner.client.auth.getUser()).data.user!.id;
  const ask = async (months: number) => {
    const { error } = await owner.client.rpc('request_plan', {
      p_business: owner.businessId,
      p_months: months,
      p_note: 'Card please',
    });
    if (error) throw error;
  };
  await ask(6);

  // C1, C2: sorted with plan requests first; the price and what it is for.
  await ownerOn(page, mode, dev.email, dev.password);
  await page.goto('/console?tab=salons');
  await expect(id(page, 'console-salon-sort-requests')).toBeVisible();
  await id(page, 'console-salon-sort-name').click();
  await id(page, 'console-salon-sort-newest').click();
  await id(page, 'console-salon-search').fill(owner.code);
  const row = id(page, `admin-salon-${owner.code}`);
  await expect(row).toContainText(/List price: AED\s50\.00 \/ month \(1 branch, 1 login\)/);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    id(page, 'console-salon-export').click(),
  ]);
  const csv = await readFile((await file.path())!, 'utf8');
  expect(csv.split('\n')[0]).toContain('Salon,Code,Status,Test,Owner,Owner email,Phone,WhatsApp (agreed),Country,Type,');
  expect(csv.split('\n')[0]).toContain('Last active,Owner last signed in,Ends on');
  expect(csv).toContain(owner.code);

  // C4: the request on the card; declined with a message.
  await row.click();
  await expect(id(page, 'console-request-asked')).toHaveText('Asked for 6 months. Card please');
  await expect(id(page, 'console-request-waiting')).toHaveText('waiting 0 days');
  await id(page, 'console-answer-decline').click();
  await id(page, 'console-answer-message').fill('Card payments are not ready yet.');
  await id(page, 'console-answer-send').click();
  await expect(text(page, 'Request declined. The owner is told.')).toBeVisible();
  await emailed(ownerUser, 'plan_declined');

  // The owner is told in the app, with the team's words and where to ask again.
  const shop = await device();
  await ownerOn(shop, mode, owner.email, owner.password);
  await shop.goto('/notifications');
  await expect(id(shop, 'notification-plan_declined').first()).toContainText(
    'Card payments are not ready yet.',
  );
  await expect(id(shop, 'notification-plan_declined').first()).toContainText(
    'You can ask again any time in More → Plan & Billing.',
  );

  // Asked again: a new request, answered with a 45-day pilot.
  await ask(1);
  await page.reload();
  await id(page, 'console-salon-search').fill(owner.code);
  await row.click();
  await expect(id(page, 'console-request-asked')).toHaveText('Asked for 1 month. Card please');
  await id(page, 'console-answer-offer').click();
  await id(page, 'console-offer-days').fill('45');
  await id(page, 'console-answer-message').fill('Try it with us first.');
  await id(page, 'console-answer-send').click();
  await expect(text(page, 'Done. The owner is told.')).toBeVisible();
  await expect(row).toContainText('Pilot');
  await snap(page, 'console-c-salons', mode);
  await emailed(ownerUser, 'plan_offer');
  await shop.goto('/notifications');
  await expect(id(shop, 'notification-plan_offer').first()).toContainText('You have a pilot');
  await expect(id(shop, 'notification-plan_offer').first()).toContainText('Try it with us first.');

  // C5: closed, then reopened with a reason; the owner is let in again.
  await row.click();
  await id(page, 'console-close-reason').fill('Asked to stop');
  await id(page, 'console-close-salon').click();
  await expect(row).toContainText('Closed On');
  await row.click();
  await expect(id(page, 'console-close-salon')).toHaveCount(0);
  await id(page, 'console-reopen-reason').fill('The owner asked to come back');
  await id(page, 'console-reopen-salon').click();
  await expect(text(page, `Asking ${mode} ${n} reopened`)).toBeVisible();
  await expect(row).not.toContainText('Closed On');
  const again = await device();
  await ownerOn(again, mode, owner.email, owner.password);
  await expect(again).not.toHaveURL(/sign-in/);

  // Changes: each step in words.
  await consoleTab(page, 'audit');
  await expect(
    page
      .locator('[data-testid="audit-plan_request:decline"]')
      .filter({ hasText: `Asking ${mode} ${n}` }),
  ).toContainText(
    'plan request (6 Months) declined · message to the owner: Card payments are not ready yet.',
  );
  await expect(
    page
      .locator('[data-testid="audit-plan_request:offer"]')
      .filter({ hasText: `Asking ${mode} ${n}` }),
  ).toContainText('plan request (1 Month) answered with a pilot until');
  await expect(
    page.locator('[data-testid="audit-salon:reopen"]').filter({ hasText: `Asking ${mode} ${n}` }),
  ).toContainText('reopened · The owner asked to come back');
});

test('console Part C7: no salon yet — a reminder in their language, and an old unused account deleted after its warning', async ({
  page,
  mode,
}) => {
  const n = uid().slice(-6);
  const dev = await createOwner(mode);
  await makePlatformAdmin(dev.email);
  const make = async (who: string, language: string) => {
    const email = `nosalon-${who}-${mode}-${n}@e2e.test`.toLowerCase();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: 'Owner1234!',
      email_confirm: true,
      user_metadata: { display_name: `${who} ${mode} ${n}`, language },
    });
    if (error) throw error;
    return { email, id: data.user.id, name: `${who} ${mode} ${n}` };
  };
  const layla = await make('Layla', 'ar');
  const old = await make('Old', 'en');

  // Listed with their language; a reminder goes, and is counted. "Delete Account" is offered (the wait is after the warning).
  await ownerOn(page, mode, dev.email, dev.password);
  await page.goto('/console?tab=accounts');
  await id(page, 'console-accounts-filter-noSalon').click();
  await id(page, 'console-nosalon-search').fill(`${mode} ${n}`);
  const card = id(page, `console-nosalon-${layla.email}`);
  await expect(card).toContainText(layla.name);
  await expect(card).toContainText('العربية');
  await expect(id(page, `console-nosalon-delete-${layla.email}`)).toBeVisible();
  await id(page, `console-nosalon-remind-${layla.email}`).click();
  await expect(text(page, 'Reminder on its way')).toBeVisible();
  await expect(id(page, `console-nosalon-reminded-${layla.email}`)).toContainText(
    'Setup reminders sent: 1',
  );
  await emailed(layla.id, 'setup_reminder');
  await snap(page, 'console-c-no-salon', mode);

  // An account whose deletion was asked for, with its warning sent 31 days ago: plan-alert deletes it.
  const sentAt = new Date(Date.now() - 31 * DAY).toISOString();
  const { data: warning, error: warningError } = await admin
    .from('owner_emails')
    .insert({
      user_id: old.id,
      kind: 'account_delete_warning',
      language: 'en',
      created_at: sentAt,
      claimed_at: sentAt,
      sent_at: sentAt,
    })
    .select('id')
    .single();
  if (warningError) throw warningError;
  const { error: askError } = await admin.from('account_deletions').insert({
    user_id: old.id,
    who: old.name,
    reason: 'Never set up a salon',
    warning_email: warning.id,
    delete_after: new Date(Date.now() - DAY).toISOString(),
  });
  if (askError) throw askError;
  const { error: runError } = await admin.functions.invoke('plan-alert', { body: {} });
  if (runError) throw runError;
  await expect
    .poll(
      async () =>
        (await admin.from('account_deletions').select('outcome').eq('user_id', old.id).single())
          .data?.outcome,
      { timeout: 30_000 },
    )
    .toBe('deleted');

  // Gone from the list; Changes says who and why.
  await page.reload();
  await id(page, 'console-accounts-filter-noSalon').click();
  await id(page, 'console-nosalon-search').fill(`${mode} ${n}`);
  await expect(card).toBeVisible();
  await expect(id(page, `console-nosalon-${old.email}`)).toHaveCount(0);
  await consoleTab(page, 'audit');
  await expect(
    page.locator('[data-testid="audit-account:setup_reminder"]').filter({ hasText: layla.name }),
  ).toContainText('setup reminder sent (العربية)');
  await expect(
    page.locator('[data-testid="audit-account:deleted"]').filter({ hasText: old.name }),
  ).toContainText('account deleted · Never set up a salon');
});
