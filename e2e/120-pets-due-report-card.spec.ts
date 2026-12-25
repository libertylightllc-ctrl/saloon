/**
 * Pets Due, the report card and the Pet Report (Release 6B-1): reminders the salon sends itself, taken back and refused;
 * a note and the next date for the Pet Parent behind a private link; and a month of the pet salon.
 */
import { admin, createOwner, createStaff, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { catchWhatsApp, expectFits, ok, pastVisit, petSalon, row, visit } from './support/petSalon';
import { id, ownerOn, staffOn, tab, text } from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });

test('Pets Due: one message for all pets, Reminded with undo, No Reminders, and the usual time', async ({ page, device }) => {
  const s = await petSalon();
  await pastVisit(s, s.max, 45);
  await pastVisit(s, s.bella, 50);
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await expect(id(page, 'home-pets-due')).toContainText('2', { timeout: 30_000 });
  await id(page, 'home-pets-due').click();
  const card = id(page, 'pets-due-Rania Haddad');
  await expect(card).toContainText('Max');
  await expect(card).toContainText('Bella');
  await expectFits(page, 'pets due');
  const opened = await catchWhatsApp(page);
  await id(page, 'pets-due-send-Rania Haddad').click();
  const [message] = await opened();
  expect(message).toContain('wa.me/971501118001');
  expect(message).toContain('Hello Rania Haddad');
  expect(message).toMatch(/: (Bella, Max|Max, Bella)\./);
  expect(message).toContain("Tell us if you'd rather not get reminders.");
  await expect(card).toHaveCount(0);
  await expect(id(page, 'pets-reminded-Rania Haddad')).toBeVisible();
  const reminders = async () => (await admin.from('pet_reminders').select('id', { count: 'exact', head: true }).eq('business_id', s.owner.businessId)).count;
  await expect.poll(reminders).toBe(2);
  await id(page, 'pets-due-undo').click();
  await expect(card).toBeVisible();
  // By phone instead: marked, no message.
  await id(page, 'pets-due-mark-Rania Haddad').click();
  await expect(card).toHaveCount(0);
  expect(await opened()).toHaveLength(1);
  await page.reload();
  await expect(text(page, /No pets are due/).first()).toBeVisible({ timeout: 30_000 });

  // The front desk sees the same list; a groomer doesn't.
  const cashier = await createStaff(s.owner, 'cashier');
  const desk = await device();
  await staffOn(desk, 'pets', s.owner.code, cashier.username, cashier.password);
  await expect(id(desk, 'home-pets-due')).toHaveCount(0);
  await tab(desk, 'more');
  await expect(id(desk, 'more-petsDue')).toBeVisible();
  const groomer = await device();
  await staffOn(groomer, 'pets', s.owner.code, s.groomer.username, s.groomer.password);
  await tab(groomer, 'more');
  await expect(id(groomer, 'more-petsDue')).toHaveCount(0);

  // No Reminders on the customer's page: never on the list again, even with a shorter usual time.
  await page.goto(`/customers/${s.customerId}`);
  await id(page, 'no-reminders').click();
  await expect.poll(async () => (await admin.from('customers').select('no_reminders').eq('id', s.customerId).single()).data).toEqual({ no_reminders: true });
  ok(await admin.from('pet_reminders').delete().eq('business_id', s.owner.businessId).select('id'));
  await page.goto('/settings/pets');
  await expect(id(page, 'pet-rebook-usual')).toHaveValue('42', { timeout: 30_000 });
  await id(page, 'pet-rebook-usual').fill('30');
  await id(page, 'pet-settings-save').click();
  await expect(text(page, 'Pet settings saved')).toBeVisible();
  expect((await admin.from('pet_settings').select('rebook_days').eq('business_id', s.owner.businessId).single()).data).toEqual({ rebook_days: 30 });
  await page.goto('/pets-due');
  await expect(text(page, /No pets are due/).first()).toBeVisible({ timeout: 30_000 });
});

test('a pet\'s own time, and the owner\'s branch filter', async ({ page }) => {
  const s = await petSalon();
  await pastVisit(s, s.max, 45);
  const second = ok(await s.owner.client.rpc('create_branch', { p: { business_id: s.owner.businessId, name: 'Second Paws', mode: 'pets' } }));
  expect(second).toBeTruthy();
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/pets-due');
  await expect(id(page, 'pets-due-Rania Haddad')).toBeVisible({ timeout: 30_000 });
  await id(page, 'due-branch-Second Paws').click();
  await expect(id(page, 'pets-due-Rania Haddad')).toHaveCount(0);
  await id(page, 'due-branch-all').click();
  await expect(id(page, 'pets-due-Rania Haddad')).toBeVisible();
  // 60 days for Max: not due yet.
  await id(page, 'pets-due-open').click();
  await id(page, 'pet-edit-Max').click();
  await id(page, 'pet-rebook').fill('60');
  await id(page, 'pet-save').click();
  await expect.poll(async () => (await admin.from('pets').select('rebook_days').eq('id', s.max).single()).data).toEqual({ rebook_days: 60 });
  await page.goto('/pets-due');
  await expect(text(page, /No pets are due/).first()).toBeVisible({ timeout: 30_000 });
});

test('the report card: written at Ready, its link in the message, the public page, and changed later', async ({ page, device }) => {
  const s = await petSalon();
  ok(await s.owner.client.rpc('set_online_booking', { p_branch: s.owner.branchId, p_on: true }));
  ok(await s.owner.client.rpc('save_pet', { p: { id: s.max, name: 'Max', kind: 'dog', size: 'large', coat: 'short', warnings: ['bites'], notes: 'Hates the dryer' } }));
  const [max] = (await visit(s, { pets: [{ pet_id: s.max, employee_id: s.groomerId, one_person: true }] })) as [string];
  ok(await s.owner.client.rpc('start_pet_visit', { p: { id: max } }));
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, `queue-ready-${max}`).click();
  await expect(id(page, 'report-card-Max')).toBeVisible();
  // Filled in from the salon's usual 42 days.
  await expect(id(page, 'report-card-next')).not.toHaveText(/^$/);
  await id(page, 'report-card-note').fill('Max was a star today.');
  await id(page, 'report-card-save').click();
  await expect(id(page, 'report-card-until')).toBeVisible();
  await expectFits(page, 'ready with report card');
  const saved = async () => (await admin.from('report_cards').select('token, note, next_on').eq('appointment_id', max).single()).data!;
  const { token, note, next_on } = await saved();
  expect([note, next_on]).toEqual(['Max was a star today.', dubaiDate(42)]);
  const opened = await catchWhatsApp(page);
  await id(page, 'booking-send-whatsapp').click();
  await expect.poll(async () => (await opened()).length).toBe(1);
  expect((await opened())[0]).toContain(`/report-card/${token}`);

  // The Pet Parent, signed in to nothing.
  const visitor = await device();
  await visitor.goto(`/report-card/${token}`);
  const card = id(visitor, 'public-report-card');
  await expect(card).toContainText('Max was a star today.', { timeout: 30_000 });
  await expect(id(visitor, 'report-card-next')).toBeVisible();
  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  const words = await visitor.evaluate(() => document.body.innerText);
  for (const hidden of ['Haddad', '111 8001', '1118001', '200.00', 'dryer', 'Bites', 'bites']) expect(words).not.toContain(hidden);
  await expectFits(visitor, 'public report card');
  await id(visitor, 'report-card-again').click();
  await expect(id(visitor, 'online-pet-1')).toBeVisible({ timeout: 30_000 });
  // The link never opens with a made-up address.
  await visitor.goto('/report-card/00000000-0000-4000-8000-000000000000');
  await expect(id(visitor, 'report-card-gone')).toBeVisible({ timeout: 30_000 });

  // Changed later from "…".
  await id(page, 'pet-ready-done').click();
  await expect(row(page, max)).toContainText('Ready For Pick-up');
  await id(page, `queue-more-${max}`).click();
  await id(page, 'pet-report-card').click();
  await expect(id(page, 'report-card-note')).toHaveValue('Max was a star today.');
  await id(page, 'report-card-note').fill('Max loved his bath.');
  await id(page, 'report-card-save').click();
  await expect.poll(async () => (await saved()).note).toBe('Max loved his bath.');
  expect((await saved()).token).toBe(token);
});

test('the Pet Report: a month of visits; locked on Starter; not there for a barbershop', async ({ page, mode }) => {
  const s = await petSalon();
  await pastVisit(s, s.bella, 60);
  await pastVisit(s, s.max, 0);
  await pastVisit(s, s.bella, 0);
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/reports?type=pets');
  await expect(id(page, 'report-kpi-visits')).toContainText('2', { timeout: 30_000 });
  await expect(id(page, 'report-kpi-pets')).toContainText('2');
  await expect(id(page, 'report-kpi-cameBack')).toContainText('1');
  await expectFits(page, 'pet report');

  // On Starter the report is locked (the database refuses it too: 148_pets_due_and_report_card.test.sql).
  await page.route('**/rest/v1/rpc/plan_status', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), locked: ['pet_report'] } });
  });
  await page.goto('/reports?type=pets');
  await expect(id(page, 'locked-pet_report')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'report-kpi-visits')).toHaveCount(0);
  // The next salon gets its own plan; an answer still on its way when the page changes does not count.
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  const other = await createOwner(mode);
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await ownerOn(page, mode, other.email, other.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/reports');
  await expect(id(page, 'report-type-staff')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'report-type-pets')).toHaveCount(0);
});
