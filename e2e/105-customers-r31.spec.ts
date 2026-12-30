/**
 * Release 3.1 customers (brief parts E and H 27–32, 20 Dec 2026), on the screens: every customer has a number (C-0042)
 * shown with the phone on the list, the customer page and the checkout's search, and found however it is typed; a
 * phone another customer has stops the save with Open Profile or Save Anyway; Sell Package / Sell Membership on the
 * customer page need a phone first; a membership shows the Member badge, its card with the months paid, Pause (the
 * next payment moves; the badge turns grey "Paused Until") and, on Cancel, the months left of the minimum.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { customerRules, id, idStarts, ownerOn, staffOn, tab } from './support/ui';

const no = (n: number) => `C-${String(n).padStart(4, '0')}`;

async function newCustomer(owner: Owner, name: string, phone: string | null) {
  const { data, error } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name, phone })
    .select('id, number')
    .single();
  if (error) throw error;
  return data as { id: string; number: number };
}

/** A 10% off membership on every service, with a 3-month minimum and up to 30 pause days a year. */
async function newMembership(owner: Owner, name: string) {
  const { error } = await admin.from('memberships').insert({
    business_id: owner.businessId,
    name,
    monthly_price_minor: 15_000,
    benefit: 'percent_off',
    percent_bps: 1000,
    all_services: true,
    min_months: 3,
    max_pause_days: 30,
    terms: 'Pay by the 1st of each month.',
  });
  if (error) throw error;
}

async function search(page: Page, typed: string) {
  await id(page, 'customers-search').fill(typed);
}

test('customer numbers: on the list with the phone, found by "C-0002", "c2" or "2", on the page and at checkout', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  const tag = uid().slice(-4);
  const first = await newCustomer(owner, `Fatima ${tag}`, '+971 50 111 2233');
  const second = await newCustomer(owner, `Fatima ${tag} Ali`, null);
  expect(second.number).toBe(first.number + 1);
  await ownerOn(page, mode, owner.email, owner.password);

  await page.goto('/customers');
  await expect(id(page, `customer-Fatima ${tag}`)).toContainText(
    `${no(first.number)} · +971 50 111 2233`,
  );
  await expect(id(page, `customer-Fatima ${tag} Ali`)).toContainText(
    `${no(second.number)} · No phone`,
  );
  for (const typed of [no(second.number), `c${second.number}`]) {
    await search(page, typed);
    await expect(id(page, `customer-Fatima ${tag} Ali`)).toBeVisible();
    await expect(id(page, `customer-Fatima ${tag}`)).toHaveCount(0);
  }
  // Bare digits are also a name or a phone: the customer with that number comes first.
  await search(page, String(second.number));
  await expect(idStarts(page, 'customer-Fatima').first()).toHaveAttribute(
    'data-testid',
    `customer-Fatima ${tag} Ali`,
  );

  await page.goto(`/customers/${first.id}`);
  await expect(id(page, 'customer-number')).toHaveText(no(first.number));

  // Quick Sale's customer search: the number on each result, and on the picked customer.
  await page.goto('/sale');
  await id(page, `tile-${SERVICE[mode].name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'customer-search').fill(no(first.number));
  await expect(id(page, `customer-result-Fatima ${tag}`)).toContainText(no(first.number));
  await id(page, `customer-result-Fatima ${tag}`).click();
  await expect(id(page, 'picked-customer')).toContainText(`Fatima ${tag} · ${no(first.number)}`);
});

test('the same phone: the save stops with the other customer named, then Open Profile or Save Anyway', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  const tag = uid().slice(-4);
  const mother = await newCustomer(owner, `Mariam ${tag}`, '+971 50 765 4321');
  await ownerOn(page, mode, owner.email, owner.password);

  // Typed the local way, it is the same phone: named with her number; Save alone does not save.
  await page.goto('/customers/form');
  await id(page, 'field-name').fill(`Huda ${tag}`);
  await id(page, 'field-phone').fill('050 765 4321');
  await expect(id(page, `phone-taken-${mother.number}`)).toHaveText(
    `This phone number belongs to Mariam ${tag} (${no(mother.number)}).`,
  );
  await id(page, 'customer-save').click();
  await expect(id(page, 'phone-taken-save-anyway')).toBeVisible();
  const huda = () =>
    admin
      .from('customers')
      .select('id')
      .eq('business_id', owner.businessId)
      .eq('name', `Huda ${tag}`);
  expect((await huda()).data).toHaveLength(0);

  // Open Profile goes to the customer who has the phone.
  await id(page, `phone-taken-open-${mother.number}`).click();
  await expect(page).toHaveURL(new RegExp(`/customers/${mother.id}$`));

  // A family phone: Save Anyway saves the daughter with it.
  await page.goto('/customers/form');
  await id(page, 'field-name').fill(`Huda ${tag}`);
  await id(page, 'field-phone').fill('050 765 4321');
  await id(page, 'phone-taken-save-anyway').click();
  await expect.poll(async () => (await huda()).data?.length).toBe(1);
  await expect(id(page, 'customer-number')).toHaveText(no(mother.number + 1));
});

test('Sell Membership needs a phone; a membership: Member badge, its card, Pause and the minimum months', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const tag = uid().slice(-4);
  const plan = 'Gold Care';
  await newMembership(owner, plan);
  const noPhone = await newCustomer(owner, `Sara ${tag}`, null);
  const customer = await newCustomer(owner, `Noor ${tag}`, '+971 50 222 3344');
  await ownerOn(page, mode, owner.email, owner.password);

  // Without a phone: the page says so, with Edit.
  await page.goto(`/customers/${noPhone.id}`);
  await customerRules(page);
  await id(page, 'customer-sell-membership').click();
  await expect(id(page, 'customer-phone-required')).toContainText(
    'Add a phone number first: membership and package reminders go by WhatsApp.',
  );
  await id(page, 'customer-phone-required-edit').click();
  await expect(page).toHaveURL(new RegExp(`/customers/form\\?id=${noPhone.id}`));

  // With one: Quick Sale opens on Packages & Memberships with her picked.
  await page.goto(`/customers/${customer.id}`);
  await customerRules(page);
  await id(page, 'customer-sell-membership').click();
  await expect(page).toHaveURL(/\/sale/);
  await id(page, `sell-membership-${plan}`).click();
  await id(page, 'checkout').click();
  await expect(id(page, 'picked-customer')).toContainText(`Noor ${tag}`);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  // The customer page: the green Member badge, the card with its terms and the month paid.
  await page.goto(`/customers/${customer.id}`);
  await expect(id(page, 'member-badge-active')).toHaveText('Member');
  await expect(id(page, `membership-badge-${plan}`)).toHaveText('Active');
  await expect(id(page, `membership-details-${plan}`)).toContainText(
    'Pay by the 1st of each month.',
  );
  await expect(id(page, `membership-details-${plan}`)).toContainText('AED 150.00');

  // Cancel before the minimum: the months left; the owner may still cancel.
  await id(page, 'membership-cancel').click();
  await expect(id(page, 'prepaid-min-months')).toHaveText(
    'Months left of the minimum (3): 2. Only the owner can cancel now, with a reason.',
  );
  await expect(id(page, 'prepaid-cancel-confirm')).toBeVisible();
  await page.keyboard.press('Escape');

  // Pause 10 days: the days left this year, the next payment moved, then grey "Paused Until".
  await page.goto(`/customers/${customer.id}`);
  await id(page, 'membership-pause').click();
  await expect(id(page, 'pause-left')).toHaveText('Up to 30 days a year; 30 left this year.');
  await id(page, 'pause-days').fill('10');
  await expect(id(page, 'pause-new-due')).toContainText('The next payment moves to');
  await id(page, 'prepaid-reason').fill('Travelling home');
  await id(page, 'pause-confirm').click();
  await expect(id(page, 'member-badge-held')).toContainText('Paused Until');
  await expect(id(page, `membership-badge-${plan}`)).toContainText('Paused Until');
  const { data: pauses } = await admin
    .from('membership_pauses')
    .select('days')
    .eq('business_id', owner.businessId);
  expect(pauses).toEqual([expect.objectContaining({ days: 10 })]);

  // The list shows the badge too.
  await page.goto('/customers');
  await expect(id(page, `customer-Noor ${tag}`).getByTestId('member-badge-held')).toBeVisible();
});

test('a stylist sees the customer number on their queue row and in My Clients, without "No phone"', async ({
  page,
  mode,
}) => {
  // Part H item 27 (migration 175): stylists can't read the customer book, so the numbers come from customer_numbers.
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff');
  const tag = Date.now().toString().slice(-5);
  await newCustomer(owner, `Filler ${tag}`, null);
  const huda = await newCustomer(owner, `Huda ${tag}`, '+971 50 333 4455');
  const { error } = await owner.client.rpc('create_appointment', {
    p: {
      branch_id: owner.branchId,
      kind: 'walk_in',
      customer_id: huda.id,
      employee_id: await employeeOf(stylist.memberId),
      service_ids: [],
    },
  });
  if (error) throw error;

  await staffOn(page, mode, owner.code, stylist.username, stylist.password);
  await tab(page, 'queue');
  await expect(idStarts(page, 'queue-row-')).toContainText(`Huda ${tag} · ${no(huda.number)}`);

  // My Clients: the number; the phone stays hidden (the owner hasn't allowed it), and the row doesn't say "No phone".
  await page.goto('/customers');
  const row = id(page, `customer-Huda ${tag}`);
  await expect(row).toContainText(no(huda.number));
  await expect(row).not.toContainText('No phone');
  await expect(row).not.toContainText('333 4455');
});

test('her own card: the private link shows her name and number, and the QR picture loads', async ({
  browser,
  mode,
}) => {
  const owner = await createOwner(mode);
  const tag = uid().slice(-4);
  const customer = await newCustomer(owner, `Mona ${tag}`, '+971 50 444 5566');
  const { data: token, error } = await owner.client.rpc('customer_card', {
    p_branch: owner.branchId,
    p_customer: customer.id,
  });
  if (error) throw error;

  // Opened by the customer: no sign-in.
  const visitor = await browser.newContext();
  const page = await visitor.newPage();
  await page.goto(`/card/${token as string}`);
  await expect(id(page, 'member-card-name')).toHaveText(`Mona ${tag}`);
  await expect(id(page, 'member-card-number')).toHaveText(no(customer.number));
  // A broken picture (as when its SVG link was encoded twice) fails to decode.
  const loads = await id(page, 'member-card-qr')
    .locator('img')
    .evaluate((img: HTMLImageElement) =>
      img.decode().then(
        () => img.complete,
        () => false,
      ),
    );
  expect(loads).toBe(true);
  await visitor.close();
});

test('Urdu at 320 px: the search box and a form field keep their text inside, and the header stays put', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => localStorage.setItem('settings.language', 'ur'));
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  // The text box sits inside its rounded box (the widest of the app's fonts used to push it out on the left).
  const inside = async (testID: string) => {
    const input = id(page, testID);
    const box = (await input.boundingBox())!;
    const bar = (await input.locator('xpath=..').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(bar.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5);
  };
  await page.goto('/customers');
  const title = page.getByRole('heading').first();
  const before = (await title.boundingBox())!.x;
  await id(page, 'customers-search').fill('C-0001');
  await inside('customers-search');
  expect((await title.boundingBox())!.x).toBe(before);

  await id(page, 'customers-new').click();
  await id(page, 'field-phone').fill('050 214 7788');
  await inside('field-phone');
});
