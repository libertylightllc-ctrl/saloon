/**
 * Pet Grooming, the owner's A-to-Z test (25 Dec 2026): hours asked at setup and used everywhere; vaccinations that stop
 * Start as well as Check In; who groomed; one tap for a family's pets; one sale number; the phone box on the booking page.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, latestSale, sellService, userClient, type Mode, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { chooseType, field, id, idStarts, ownerOn, queueView, snap, tab, text } from './support/ui';

/** A picture once a sheet has finished opening. */
async function shot(page: Page, name: string, mode: Mode) {
  await page.waitForTimeout(700);
  await snap(page, name, mode);
}

async function family(owner: Owner, pets: string[]) {
  const { data: customer } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name: 'Nora Pets', phone: '+971501117001' })
    .select('id')
    .single();
  const ids: string[] = [];
  for (const name of pets) {
    const { data, error } = await owner.client.rpc('save_pet', { p: { customer_id: customer!.id, name, kind: 'dog', size: 'small', warnings: ['noDryer'] } });
    expect(error).toBeNull();
    ids.push(data as string);
  }
  return { customerId: customer!.id as string, pets: ids };
}
const bathOf = async (owner: Owner) =>
  (await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', 'Bath').single()).data!.id as string;

test('setup asks for the hours, and staff booking, the calendar and the booking page offer the same ones', async ({ page, mode }) => {
  const email = `pethours-${uid()}@e2e.test`;
  await chooseType(page, 'pets');
  await id(page, 'link-sign-up').click();
  await field(page, 'name').fill('Pet Owner');
  await field(page, 'email').fill(email);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  await id(page, 'setup-next').click();
  await field(page, 'businessName').fill('Bubble Paws');
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // country: UAE
  await field(page, 'branchName').fill('Marina');
  await id(page, 'setup-hours').scrollIntoViewIfNeeded();
  await expect(id(page, 'setup-hours')).toContainText('9:00');
  await shot(page, 'pet-setup-hours', mode);
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // create
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'home-hours-missing')).toHaveCount(0);

  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = users.users.find((u) => u.email === email)!;
  const { data: member } = await admin.from('members').select('business_id').eq('user_id', user.id).single();
  const { data: branch } = await admin.from('branches').select('id').eq('business_id', member!.business_id).single();
  const { data: week } = await admin.from('branch_week_hours').select('weekday, hours').eq('branch_id', branch!.id).order('weekday');
  expect(week).toEqual([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, hours: [[540, 1260]] })));

  // One source: the calendar and the free times both run from 9:00 to closing.
  const { error } = await admin.from('employees').insert({ business_id: member!.business_id, branch_id: branch!.id, full_name: 'Sami', role_title: 'bather' });
  expect(error).toBeNull();
  const signedIn = await userClient(email, 'Owner1234!');
  const { data: times } = await signedIn.rpc('group_free_times', { p_branch: branch!.id, p_date: dubaiDate(1), p_how: 'after', p_lengths: [60], p_staff: [null] });
  const slots = (times as { slot: string }[]).map((x) => x.slot).sort();
  expect([slots[0], slots.at(-1)]).toEqual(['09:00', '20:00']);
  await page.reload();
  await tab(page, 'queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  const at = (time: string) => page.locator(`[data-testid^="cal-slot-"][data-testid$="-${time}"]`);
  await expect(at('09:00').first()).toBeAttached();
  await expect(at('20:30').first()).toBeAttached();
  await expect(at('08:30')).toHaveCount(0);
  await expect(at('21:00')).toHaveCount(0);
});

test('a salon without usual hours is asked for them on Home and can fill the usual week', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'home-hours-missing')).toBeVisible({ timeout: 30_000 });
  await id(page, 'home-hours-missing').scrollIntoViewIfNeeded();
  await shot(page, 'pet-home-hours-missing', mode);
  await id(page, 'home-hours-missing-not-now').click();
  await expect(id(page, 'home-hours-missing')).toHaveCount(0);
  await page.goto('/settings/hours');
  await id(page, 'usual-fill').click();
  await id(page, 'usual-save').click();
  await expect.poll(async () => (await admin.from('branch_week_hours').select('hours').eq('branch_id', owner.branchId)).data?.map((r) => JSON.stringify(r.hours))).toEqual(
    Array(7).fill('[[540,1260]]'),
  );
});

test('an ended vaccination shows on the queue card and stops Start; the owner lets the pet in with a reason and picks the groomer', async ({ page, mode }) => {
  const owner = await createOwner('pets');
  const groomer = await createStaff(owner, 'staff', { name: 'Sami' });
  const { customerId, pets } = await family(owner, ['Rocky']);
  for (const [name, days] of [['Rabies', -5], ['DHPP', 200], ['Bordetella', 200]] as const)
    expect((await owner.client.rpc('save_vaccination', { p: { pet_id: pets[0], name, expires_on: dubaiDate(days) } })).error).toBeNull();
  // Already in the queue when the owner switches blocking on, as it happened.
  const { data: added, error } = await owner.client.rpc('save_group_booking', {
    p: { branch_id: owner.branchId, kind: 'walk_in', customer_id: customerId, how: 'after', pets: [{ pet_id: pets[0], service_ids: [await bathOf(owner)] }] },
  });
  expect(error).toBeNull();
  const visit = (added as { ids: string[] }).ids[0]!;
  expect((await owner.client.rpc('save_pet_settings', { p: { business_id: owner.businessId, vaccination_block: true } })).error).toBeNull();

  await ownerOn(page, 'pets', owner.email, owner.password);
  await tab(page, 'queue');
  await expect(id(page, `queue-row-${visit}`)).toContainText('Rabies Expired');
  await shot(page, 'pet-queue-rabies-expired', mode);
  await id(page, `queue-start-${visit}`).click();
  await expect(id(page, 'pet-start')).toContainText('A required vaccination is missing or expired.');
  await expect(id(page, 'pet-start-save')).toBeDisabled();
  await id(page, 'start-reason').fill('Vet called, papers tomorrow');
  await id(page, 'start-groomer-Sami').click();
  await shot(page, 'pet-start-stopped', mode);
  await id(page, 'pet-start-save').click();
  await expect(id(page, `queue-ready-${visit}`)).toBeVisible();
  const { data: saved } = await admin.from('appointments').select('status, let_in_reason, employee_id').eq('id', visit).single();
  expect(saved).toEqual({ status: 'in_progress', let_in_reason: 'Vet called, papers tomorrow', employee_id: await employeeOf(groomer.memberId) });
});

test('checkout asks who groomed, and closes when its last line is removed', async ({ page, mode }) => {
  const owner = await createOwner('pets');
  await createStaff(owner, 'staff', { name: 'Sami' });
  await ownerOn(page, 'pets', owner.email, owner.password);
  await tab(page, 'sale');
  await id(page, 'tile-Nail Trim-add').click();
  await id(page, 'checkout').click();
  await expect(id(page, 'choose-groomer')).toBeVisible();
  await expect(id(page, 'save-sale')).toBeDisabled();
  await shot(page, 'pet-checkout-groomer', mode);
  await page.getByLabel('One less Nail Trim').filter({ visible: true }).last().click();
  await expect(id(page, 'save-sale')).toHaveCount(0);

  await id(page, 'tile-Nail Trim-add').click();
  await id(page, 'checkout').click();
  await id(page, 'checkout-staff-Sami').click();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = await latestSale(owner.branchId);
  const { data: lines } = await admin.from('sale_lines').select('commission_minor, employees(full_name)').eq('sale_id', sale.id);
  expect(lines!.map((l) => (l.employees as unknown as { full_name: string }).full_name)).toEqual(['Sami']);
  expect(lines![0]!.commission_minor).toBeGreaterThan(0);
});

test('a family\'s two pets are ready with one tap and one message, and picked up with one tap', async ({ page, mode }) => {
  const owner = await createOwner('pets');
  const { customerId, pets } = await family(owner, ['Rocky', 'Daisy']);
  const bath = await bathOf(owner);
  const { data } = await owner.client.rpc('save_group_booking', {
    p: { branch_id: owner.branchId, kind: 'walk_in', customer_id: customerId, how: 'after', pets: pets.map((pet_id) => ({ pet_id, service_ids: [bath] })) },
  });
  const [first, second] = (data as { ids: string[] }).ids as [string, string];
  for (const visit of [first, second]) expect((await owner.client.rpc('start_pet_visit', { p: { id: visit } })).error).toBeNull();
  await ownerOn(page, 'pets', owner.email, owner.password);
  await tab(page, 'queue');
  await id(page, `queue-ready-${first}`).click();
  await expect(id(page, 'pet-ready')).toContainText('Rocky');
  await expect(id(page, 'pet-ready')).toContainText('Daisy');
  await shot(page, 'pet-both-ready', mode);
  await id(page, 'pet-ready-done').click();
  await expect(id(page, `queue-row-${second}`)).toContainText('Ready For Pick-up');
  await id(page, `queue-more-${first}`).click();
  await expect(id(page, 'pet-pickedUp')).toContainText('Rocky');
  await shot(page, 'pet-menu-one-or-all', mode);
  await id(page, 'pet-all-pickedUp').click();
  await expect(id(page, `queue-row-${first}`)).toContainText('Picked Up');
  await expect(id(page, `queue-row-${second}`)).toContainText('Picked Up');
});

test('pet wording and setup: Pet Parents, a bather, round prices with "From", tubs in the hygiene list and the pet approval', async ({ page, mode }) => {
  const owner = await createOwner('pets');
  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/customers/form');
  await expect(text(page, 'New Pet Parent').first()).toBeVisible({ timeout: 30_000 });
  await expect(text(page, 'Needs Patch Test')).toHaveCount(0);
  await expect(text(page, /Bride/)).toHaveCount(0);
  await page.goto('/staff/form');
  await expect(id(page, 'staff-title-bather')).toBeVisible({ timeout: 30_000 });
  for (const job of ['therapist', 'nail_technician', 'makeup_artist']) await expect(id(page, `staff-title-${job}`)).toHaveCount(0);
  await shot(page, 'pet-staff-jobs', mode);
  await page.goto('/services');
  await expect(id(page, 'service-Bath')).toContainText(/From AED\s80/, { timeout: 30_000 });
  await expect(id(page, 'service-Full Groom')).toContainText(/From AED\s150/);
  await shot(page, 'pet-services-from', mode);
  const { data: medium } = await admin.from('service_size_prices').select('price_minor, services!inner(name, business_id)')
    .eq('services.business_id', owner.businessId).eq('services.name', 'Full Groom').eq('size', 'medium').single();
  expect(medium!.price_minor).toBe(19_000);
  await page.goto('/compliance');
  await expect(text(page, 'Pet Facility Approval').first()).toBeVisible({ timeout: 30_000 });
  await id(page, 'compliance-tab-hygiene').click();
  await expect(text(page, /tubs/i).first()).toBeVisible();
  await shot(page, 'pet-hygiene', mode);
});

test('a pet\'s last groom and visits on its card, and the sale by its receipt number in the list', async ({ page, mode }) => {
  const owner = await createOwner('pets');
  const { customerId, pets } = await family(owner, ['Rocky']);
  const { data, error } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId, client_ref: crypto.randomUUID(), customer_id: customerId,
      lines: [{ kind: 'service', service_id: await bathOf(owner), pet_id: pets[0] }], payments: [{ method: 'cash', amount_minor: 8_000 }],
    },
  });
  expect(error).toBeNull();
  const sale = data as { receipt_no: string; number: number };
  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto(`/customers/${customerId}`);
  await expect(id(page, 'pet-last-Rocky')).toContainText('Last Groom:', { timeout: 30_000 });
  await expect(text(page, 'Afraid of the dryer').first()).toBeVisible(); // saved as a key, said in the reader's language
  await id(page, 'pet-history-Rocky').click();
  await expect(id(page, 'pet-history')).toContainText('Bath');
  await shot(page, 'pet-card-history', mode);
  await page.goto('/sales');
  await expect(id(page, `sale-row-${sale.number}`)).toContainText(sale.receipt_no, { timeout: 30_000 });
  await expect(text(page, `Sale #${sale.number}`)).toHaveCount(0);
});

test('one sale number and the booking page\'s phone box, in every salon type', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const sale = await sellService(owner.client, owner, SERVICE[mode].name);
  const { data: slug } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  await page.goto(`/b/${slug}`);
  await id(page, `booking-service-${SERVICE[mode].name}`).click();
  await id(page, `booking-day-${dubaiDate(1)}`).click();
  await idStarts(page, 'booking-time-').first().click();
  await expect(field(page, 'phone')).toHaveValue('');
  await field(page, 'name').fill('Typed Phone');
  // Typed key by key, country code included, as on a phone.
  await field(page, 'phone').pressSequentially('+971501117002');
  await shot(page, 'pet-booking-phone', mode);
  await id(page, 'booking-submit').click();
  await expect.poll(async () => (await admin.from('customers').select('phone').eq('business_id', owner.businessId).eq('name', 'Typed Phone')).data?.[0]?.phone?.replace(/ /g, '')).toBe('+971501117002');
  // It is saved before the page moves on to My Booking: leave only after that.
  await page.waitForURL(/\/booking\//);

  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/sales');
  await expect(id(page, `sale-row-${sale.number}`)).toContainText(sale.receipt_no, { timeout: 30_000 });
});
