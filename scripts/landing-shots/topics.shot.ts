/**
 * The app pictures of the website's pages about one kind of salon (scripts/site/topicTexts.mjs), in English, from demo
 * salons made here: a pet grooming salon, a barbershop with a month of commission, a wellness studio with packages and a
 * salon in Dubai (dirhams, VAT, licences, its booking page in Arabic). All of it is made up. Run as site.shot.ts, with
 * "topics" in place of "site"; the same site-webp.py makes the web files.
 */
import type { Browser, Locator, Page } from '@playwright/test';

import { admin, sellCustom } from '../../e2e/support/api';
import { expect, test } from '../../e2e/support/fixtures';
import { id, queueView, signInOwner } from '../../e2e/support/ui';
import { afternoonZone, dateIn, SETS, type CurrencySet, type Lang, type Salon } from './demo';
import { localize, makeDay, makeSalon, type Made } from './setup';

const OUT = 'e2e-results/site-shots/usd/en';
const PHONE = { width: 390, height: 797 };
const zone = afternoonZone();
const usd = SETS.usd;

async function ok<T>(q: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
  return data as NonNullable<T>;
}

async function phone(browser: Browser, lang: Lang = 'en'): Promise<Page> {
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, locale: 'en-US', timezoneId: zone });
  const page = await ctx.newPage();
  await page.addInitScript((l) => localStorage.setItem('settings.language', l), lang);
  return page;
}

async function signedIn(browser: Browser, made: Made): Promise<Page> {
  const page = await phone(browser);
  await page.addInitScript((mode) => localStorage.setItem('device.salonType', mode), made.salon.mode);
  await page.goto('/sign-in');
  await signInOwner(page, made.owner.email, made.owner.password);
  return page;
}

async function take(page: Page, path: string, name: string, ready: (p: Page) => Locator) {
  await page.goto(path);
  await expect(ready(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500); // fonts, pictures and the chart settle
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

/** The free booking page as a customer sees it, with the first service picked. */
async function bookingPage(browser: Browser, made: Made, name: string, lang: Lang, service: string) {
  const slug = await ok(made.owner.client.rpc('set_online_booking', { p_branch: made.owner.branchId, p_on: true, p_slug: `demo-${made.owner.code}` }));
  const page = await phone(browser, lang);
  await page.goto(`/b/${slug}?app=1`);
  await expect(id(page, 'booking-salon')).toBeVisible({ timeout: 30_000 });
  const pick = id(page, `booking-service-${service}`);
  if (await pick.count()) await pick.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.context().close();
}

const queueRow = (p: Page) => p.locator('[data-testid^="queue-row-"]').first();
const employees = (made: Made) => ok(admin.from('employees').select('id, full_name').eq('business_id', made.owner.businessId).order('created_at'));
const serviceId = async (made: Made, name: string) =>
  (await ok(admin.from('services').select('id').eq('business_id', made.owner.businessId).eq('name', name).single())).id as string;

test('pet grooming', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const salon: Salon = {
    mode: 'pets', business: 'Maple Pet Grooming', branch: 'Maple Street', address: '31 Maple Street', phone: '+1 212 555 0128', owner: 'Emma',
    staff: ['Leo', 'Maya'], visits: [],
  };
  const made = await makeSalon(usd, salon, zone);
  const { owner } = made;
  const [leo, maya] = await employees(made);
  const groom = await serviceId(made, 'Full Groom');
  const nails = await serviceId(made, 'Nail Trim');
  const sizes = [['small', 5_500, 60], ['medium', 7_000, 75], ['large', 9_000, 90], ['giant', 12_000, 120]] as const;
  await ok(admin.from('services').update({ price_minor: 7_000, duration_min: 75 }).eq('id', groom).select('id'));
  const { error } = await owner.client.rpc('save_size_prices', { p: { service_id: groom, sizes: sizes.map(([size, price_minor, duration_min]) => ({ size, price_minor, duration_min })) } });
  expect(error).toBeNull();
  const parent = async (name: string, phoneNumber: string) =>
    (await ok(admin.from('customers').insert({ business_id: owner.businessId, name, phone: phoneNumber }).select('id').single())).id as string;
  const pet = async (customer: string, name: string, breed: string, size: string, weight: number, coat: string, more: object = {}) => {
    const petId = (await ok(owner.client.rpc('save_pet', { p: { customer_id: customer, name, kind: 'dog', breed, size, weight_g: weight, coat, ...more } }))) as string;
    for (const vaccine of ['Rabies', 'DHPP', 'Bordetella']) {
      const saved = await owner.client.rpc('save_vaccination', { p: { pet_id: petId, name: vaccine, expires_on: dateIn(zone, 200) } });
      expect(saved.error).toBeNull();
    }
    return petId;
  };
  const olivia = await parent('Olivia Bennett', '+12125550151');
  const james = await parent('James Carter', '+12125550152');
  const grace = await parent('Grace Miller', '+12125550153');
  const biscuit = await pet(olivia, 'Biscuit', 'Golden Retriever', 'large', 29_000, 'double', { allergies: 'Oatmeal shampoo' });
  const poppy = await pet(olivia, 'Poppy', 'Cockapoo', 'small', 8_000, 'curly');
  const rocky = await pet(james, 'Rocky', 'Schnauzer', 'medium', 14_000, 'short');
  const daisy = await pet(grace, 'Daisy', 'Shih Tzu', 'small', 6_000, 'long');
  const milo = await pet(grace, 'Milo', 'Beagle', 'medium', 12_000, 'short');
  // Earlier grooms: Grace's two dogs are due again.
  for (const [customer, name, petId, days] of [[grace, 'Grace Miller', daisy, 52], [grace, 'Grace Miller', milo, 52]] as const) {
    const day = dateIn(zone, -days);
    await ok(
      admin.from('appointments').insert({
        business_id: owner.businessId, branch_id: owner.branchId, customer_id: customer, customer_name: name, employee_id: maya!.id, pet_id: petId,
        status: 'completed', source: 'phone', scheduled_at: `${day}T10:00:00Z`, duration_min: 60, business_date: day,
      }).select('id').single(),
    );
  }
  const visit = async (customer: string, pets: object[], at?: number) =>
    ok(
      owner.client.rpc('save_group_booking', {
        p: {
          branch_id: owner.branchId, kind: at ? 'booking' : 'walk_in', customer_id: customer, how: 'after',
          ...(at ? { scheduled_at: new Date(Math.ceil((Date.now() + at * 60_000) / 900_000) * 900_000).toISOString() } : {}), pets,
        },
      }),
    );
  await visit(olivia, [{ pet_id: biscuit, service_ids: [groom], employee_id: maya!.id }, { pet_id: poppy, service_ids: [groom], employee_id: maya!.id }]);
  await visit(james, [{ pet_id: rocky, service_ids: [groom, nails], employee_id: leo!.id }], 40);

  const page = await signedIn(browser, made);
  // The Queue of a pet salon opens on the Calendar.
  await page.goto('/queue');
  await queueView(page, 'list');
  await expect(queueRow(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/pets-queue.png` });
  await take(page, `/customers/${olivia}`, 'pets-profile', (p) => id(p, 'pet-Biscuit'));
  await id(page, 'customer-pets').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/pets-profile.png` });
  await take(page, '/pets-due', 'pets-due', (p) => id(p, 'pets-due-Grace Miller'));
  await bookingPage(browser, made, 'pets-booking', 'en', 'Full Groom');
});

test('barbershop', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const made = await makeSalon(usd, { ...usd.salons.gents, visits: usd.salons.gents.visits }, zone);
  const { owner } = made;
  const barbers = await employees(made);
  // A few weeks of cuts for each barber, on the days of this month so far.
  const day = Number(dateIn(zone).slice(8, 10));
  const cut = await serviceId(made, 'Haircut');
  const beard = await serviceId(made, 'Beard Trim');
  for (const [i, barber] of barbers.entries()) {
    for (let n = 0; n < 9 - i * 2; n += 1) {
      const lines = [{ kind: 'service', service_id: cut, qty: 1 }, ...(n % 2 ? [{ kind: 'service', service_id: beard, qty: 1 }] : [])];
      const amount = 3_200 + (n % 2 ? 1_800 : 0);
      const sale = (await ok(
        owner.client.rpc('create_sale', {
          p: { branch_id: owner.branchId, client_ref: crypto.randomUUID(), employee_id: barber.id, lines, payments: [{ method: n % 3 ? 'card' : 'cash', amount_minor: amount }] },
        }),
      )) as { sale_id: string };
      const back = Math.min(n, day - 1);
      if (back) {
        await ok(admin.from('sales').update({ business_date: dateIn(zone, -back) }).eq('id', sale.sale_id).select('id'));
        await ok(admin.from('journal_entries').update({ business_date: dateIn(zone, -back) }).eq('source_id', sale.sale_id).select('id'));
      }
    }
  }
  const page = await signedIn(browser, made);
  await take(page, '/commission', 'gents-commission', (p) => id(p, 'commission-total'));
  // A shop this new still has its first steps on Home: the usual one, as after "Not Now".
  await page.goto('/');
  await expect(id(page, 'home-greeting').or(id(page, 'new-home')).first()).toBeVisible({ timeout: 30_000 });
  if (await id(page, 'new-home-usual').count()) await id(page, 'new-home-usual').click();
  await take(page, '/', 'gents-home', (p) => id(p, 'home-greeting'));
});

test('unisex salon', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const set: CurrencySet = { ...usd, day: { ...usd.day, sales: [["Men's Haircut", 'cash'], ['Hair Color', 'card']] } };
  const made = await makeSalon(set, {
    ...usd.salons.unisex, branch: 'Harbor Lane', staff: ['Lucas', 'Nadia', 'Omar'],
    visits: [
      { name: 'Ben Carter', services: ["Men's Haircut", 'Beard Trim'], wait: 6 },
      { name: 'Ella Novak', services: ['Blow-dry'], wait: 2 },
      { name: 'Grace Lee', services: ['Hair Color'], staff: 'Nadia', started: 45 },
      { name: 'Marco Silva', services: ["Men's Haircut"], staff: 'Lucas', in: 30 },
      { name: 'Leo Park', services: ['Beard Trim'], staff: 'Omar', in: 45 },
      { name: 'Hana Ito', services: ["Women's Haircut"], staff: 'Nadia', in: 70 },
    ],
  }, zone, set.day.opening);
  const { owner } = made;
  // The service is called Hair Color, so its category is spelled the same way.
  await ok(admin.from('service_categories').update({ name: 'Color' }).eq('business_id', owner.businessId).eq('name', 'Colour').select('id'));
  await makeDay(made, set, dateIn(zone, -1), dateIn(zone, -2));
  const page = await signedIn(browser, made);
  await page.goto('/queue');
  await queueView(page, 'list');
  await expect(queueRow(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/unisex-visits.png` });
  await queueView(page, 'calendar');
  // A phone shows one stylist's day at a time: the one with a color now and a haircut later.
  const nadia = (await employees(made)).find((e) => e.full_name === 'Nadia')!;
  await id(page, `calendar-who-${nadia.id}`).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/unisex-calendar.png` });
  await take(page, '/cash-closing', 'unisex-closing', (p) => p.getByText(/\d/).first());
  await bookingPage(browser, made, 'unisex-booking', 'en', "Women's Haircut");
  // More of today's work for each stylist, for the month's commission.
  const jobs = [["Men's Haircut", 3_500, 9], ['Hair Color', 9_500, 4], ["Women's Haircut", 6_500, 5]] as const;
  for (const [i, person] of (await employees(made)).slice(0, 3).entries()) {
    const [name, price, times] = jobs[i]!;
    const service = await serviceId(made, name);
    for (let n = 0; n < times; n += 1) {
      await ok(owner.client.rpc('create_sale', {
        p: { branch_id: owner.branchId, client_ref: crypto.randomUUID(), employee_id: person.id, lines: [{ kind: 'service', service_id: service, qty: 1 }], payments: [{ method: 'card', amount_minor: price }] },
      }));
    }
  }
  await take(page, '/commission', 'unisex-commission', (p) => id(p, 'commission-total'));
});

test('wellness studio', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const made = await makeSalon(usd, usd.salons.wellness, zone);
  for (const [name, service, sessions, price] of [
    ['Five Swedish Massages', 'Swedish Massage', 5, 49_500],
    ['Six Classic Facials', 'Classic Facial', 6, 49_000],
    ['Ten Manicures', 'Manicure', 10, 29_900],
  ] as const) {
    await ok(
      made.owner.client.rpc('save_package', {
        p: {
          business_id: made.owner.businessId, name, price_minor: price, valid_months: 6, shareable: true, all_branches: true,
          items: [{ service_id: await serviceId(made, service), sessions }],
        },
      }),
    );
  }
  const page = await signedIn(browser, made);
  await take(page, '/settings/packages', 'wellness-packages', (p) => p.getByText('Five Swedish Massages').first());
  await bookingPage(browser, made, 'wellness-booking', 'en', 'Swedish Massage');
});

test('a salon in Dubai', async ({ browser }) => {
  test.setTimeout(10 * 60_000);
  const uae: CurrencySet = { ...usd, country: { country_code: 'AE', currency: 'AED', tax_name: 'VAT', tax_rate_bps: 500, tax_inclusive: true, tax_id_label: 'TRN' } };
  const made = await makeSalon(uae, {
    mode: 'ladies', business: 'Yasmin Ladies Salon', branch: 'Al Barsha', address: 'Al Barsha 1, Dubai', phone: '+971 4 555 0100', owner: 'Mariam',
    staff: ['Leila', 'Priya', 'Aisha'],
    prices: { 'Hair Styling': 18_000, 'Blow-dry': 12_000, 'Hair Color': 38_000, Manicure: 8_000, Pedicure: 10_000, Threading: 3_500, 'Moroccan Bath': 25_000 },
    visits: [],
  }, zone);
  const { owner } = made;
  const slots = (await ok(owner.client.rpc('compliance_status', { p_business: owner.businessId }))) as
    { doc_type: string; holder_type: string; branch_id: string | null; employee_id: string | null }[];
  const ends = [240, 18, 310, 150, 24, 95, 280, 60];
  await ok(
    admin.from('compliance_documents').insert(
      slots.map((x, i) => ({
        business_id: owner.businessId, branch_id: x.branch_id, employee_id: x.employee_id, holder_type: x.holder_type, doc_type: x.doc_type,
        issued_on: dateIn(zone, -90), expires_on: dateIn(zone, ends[i % ends.length]!), reminder_days: 30, active: true, version: 1,
      })),
    ).select('id'),
  );
  const pause = await owner.client.rpc('save_break', {
    p: { branch_ids: [owner.branchId], employee_id: null, key: 'friday_prayer', name: null, weekdays: [5], from_min: 12 * 60 + 15, to_min: 13 * 60 + 45 },
  });
  expect(pause.error).toBeNull();
  // Ramadan and Eid 2027, by the expected dates.
  for (const p of [
    { kind: 'open', name: 'Ramadan', holiday: 'ramadan', from: '2027-02-08', to: '2027-03-09', hours: [[720, 960], [1200, 1440]], estimated: true },
    { kind: 'closed', name: 'Eid Al Fitr', from: '2027-03-10', to: '2027-03-12', estimated: true },
  ]) {
    const saved = await owner.client.rpc('save_special_hours', { p: { branch_ids: [owner.branchId], ...p } });
    expect(saved.error).toBeNull();
  }
  await sellCustom(owner.client, owner, { cash: 12_000 });
  const page = await signedIn(browser, made);
  await take(page, '/compliance', 'uae-licences', (p) => p.locator('[data-testid^="doc-"]').first());
  await take(page, '/hours', 'uae-hours', (p) => p.locator('[data-testid^="hours-row-"]').first());
  const add = page.locator('[data-testid^="tile-"][data-testid$="-add"]');
  await page.goto('/sale');
  await expect(add.first()).toBeVisible({ timeout: 30_000 });
  await add.first().click();
  await add.first().click();
  await page.evaluate(() => document.querySelectorAll('*').forEach((el) => el.scrollTop > 0 && el.scrollTo({ top: 0 })));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/uae-sale.png` });
  await localize(made, 'ar');
  await ok(admin.from('businesses').update({ name: 'صالون ياسمين للسيدات' }).eq('id', owner.businessId).select('id'));
  await ok(admin.from('branches').update({ name: 'البرشاء', address: 'البرشاء 1، دبي' }).eq('id', owner.branchId).select('id'));
  await bookingPage(browser, made, 'uae-booking-ar', 'ar', 'سشوار');
});
