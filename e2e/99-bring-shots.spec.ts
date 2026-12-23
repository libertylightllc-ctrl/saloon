/** Review pictures of Pet Grooming (only in the CI commit): two widths, seven languages. Every person and pet is invented. */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits } from './support/imports';
import { id, idStarts, ownerOn, queueView } from './support/ui';

test.skip(process.env.E2E_SHOTS !== '1', 'review pictures only');

// The two machines share the languages.
const LANGS = { ladies: ['en', 'ar', 'ur', 'hi'], gents: ['es', 'fr', 'pt'] } as Record<string, string[]>;

// A time zone where it is the working day now, so the pictures show daytime hours.
const hourIn = (z: string) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: z }).format(new Date()));
const zone = ['Asia/Dubai', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Pacific/Auckland', 'Asia/Tokyo'].find((z) => hourIn(z) >= 9 && hourIn(z) <= 16) ?? 'Asia/Dubai';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());

test('pet pictures', async ({ browser, mode }) => {
  test.setTimeout(3_000_000);
  const wrong: string[] = [];
  for (const lang of LANGS[mode]!) {
    const owner = await createOwner('pets', { businessName: 'Happy Paws' });
    const rpc = async (name: string, args: object) => {
      const { data, error } = await owner.client.rpc(name as never, args as never);
      if (error) throw new Error(`${name}: ${error.message}`);
      return data as unknown;
    };
    await admin.from('branches').update({ name: 'Marina' }).eq('id', owner.branchId);
    const { error: zoneError } = await admin.from('businesses').update({ timezone: zone }).eq('id', owner.businessId);
    if (zoneError) throw new Error(zoneError.message);
    const people = [];
    for (const name of ['Maya', 'Karim']) people.push(await createStaff(owner, 'staff', { name }));
    await rpc('save_pet_settings', { p: { business_id: owner.businessId, required_dog: ['Rabies', 'DHPP'], required_cat: ['Rabies'], vaccination_block: true } });
    const customer = async (name: string, phone: string) =>
      (await admin.from('customers').insert({ business_id: owner.businessId, name, phone }).select('id').single()).data!.id as string;
    const pet = async (customer_id: string, p: object) => (await rpc('save_pet', { p: { customer_id, ...p } })) as string;
    const vaccine = (pet_id: string, name: string, expires_on: string) => rpc('save_vaccination', { p: { pet_id, name, expires_on } });
    const sara = await customer('Sara Karim', '+971501112233');
    const omar = await customer('Omar Sample', '+971501112244');
    const rex = await pet(sara, { name: 'Rex', kind: 'dog', breed: 'Golden Retriever', weight_g: 30_000, size: 'large', coat: 'double', warnings: ['Bites'], allergies: 'Oatmeal' });
    const luna = await pet(sara, { name: 'Luna', kind: 'dog', breed: 'Poodle', weight_g: 6_000, size: 'small', coat: 'curly', warnings: [] });
    const simba = await pet(omar, { name: 'Simba', kind: 'cat', breed: 'Persian', size: 'medium', coat: 'long', warnings: ['Nervous'] });
    const last = new Date(Date.UTC(Number(today().slice(0, 4)), Number(today().slice(5, 7)), 0)).toISOString().slice(0, 10);
    for (const p of [rex, luna]) for (const n of ['Rabies', 'DHPP']) await vaccine(p, n, `${Number(today().slice(0, 4)) + 1}-05-15`);
    await vaccine(simba, 'Rabies', last);
    const { data: services } = await admin.from('services').select('id, name').eq('business_id', owner.businessId);
    const service = (n: string) => services!.find((s) => s.name === n)!.id;
    const book = async (customer_id: string, day: string, pets: object[], how = 'after') => {
      const times = (await rpc('group_free_times', { p_branch: owner.branchId, p_date: day, p_how: how, p_lengths: pets.map(() => 90), p_staff: pets.map(() => null) })) as { starts_at: string }[];
      return ((await rpc('save_group_booking', { p: { branch_id: owner.branchId, kind: 'booking', customer_id, how, scheduled_at: times[0]!.starts_at, pets } })) as { ids: string[] }).ids;
    };
    const ids = await book(sara, today(), [{ pet_id: rex, service_ids: [service('Full Groom')] }, { pet_id: luna, service_ids: [service('Bath')] }]);
    const cat = await book(omar, today(), [{ pet_id: simba, service_ids: [service('Nail Trim')] }]);
    const slug = (await rpc('set_online_booking', { p_branch: owner.branchId, p_on: true })) as string;
    await rpc('save_package', { p: { business_id: owner.businessId, name: '5 Baths', price_minor: 30_000, valid_months: 6, shareable: false, all_branches: true, items: [{ service_id: service('Bath'), sessions: 5, sizes: ['small', 'medium'] }] } }).catch((e) => wrong.push(String(e)));

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'Asia/Dubai' });
    const page = await context.newPage();
    let width = 390;
    const snap = async (p: Page, name: string, at?: string) => {
      if (at) await id(p, at).first().evaluate((el) => el.scrollIntoView({ block: 'start' })).catch(() => wrong.push(`${name} ${lang} ${width}: no ${at}`));
      await p.waitForTimeout(700);
      await expectFits(p, `${name} ${lang} ${width}`).catch((e) => wrong.push(String(e).slice(0, 400)));
      await p.screenshot({ path: `shots-out/${name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
    };
    const step = (name: string, run: () => Promise<unknown>) => run().catch((e) => wrong.push(`${name} ${lang} ${width}: ${String(e).slice(0, 300)}`));
    const look = (name: string, path: string, wait: string, at?: string) =>
      step(name, async () => {
        await page.goto(path);
        await expect(id(page, wait).first()).toBeVisible({ timeout: 30_000 });
        await snap(page, name, at);
      });
    await ownerOn(page, 'pets', owner.email, owner.password);
    await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    for (width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
      await look('01-pets', `/customers/${sara}`, 'customer-pets', 'customer-pets');
      await look('02-prices', `/services/form?id=${service('Bath')}`, 'size-price-large', 'size-price-small');
      await look('03-settings', '/settings/pets', 'pet-settings-save');
      await look('04-due', '/vaccinations', 'due-send-Simba');
      await look('05-packages', '/settings/packages', 'package-new');
      await look('06-more', '/more', 'tab-more');
      await step('07-new-booking', async () => {
        await page.goto('/appointment/new');
        await id(page, 'appt-kind-booking').click();
        await id(page, 'customer-search').fill('Sara');
        await id(page, 'customer-result-Sara Karim').click();
        await id(page, 'visit-pick-Rex').click();
        await id(page, 'visit-pick-Luna').click();
        await idStarts(page, 'visit-service-Rex-').first().click();
        await idStarts(page, 'visit-service-Luna-').first().click();
        await snap(page, '07-new-booking', 'visit-pet-Rex');
        await snap(page, '08-new-booking-2', 'visit-pet-Luna');
      });
      await step('09-check-in', async () => {
        await page.goto('/queue');
        await queueView(page, 'list');
        await id(page, 'queue-day-today').click();
        await id(page, `queue-checkIn-${ids[0]}`).click();
        await expect(id(page, 'arrive-Luna')).toBeVisible();
        await snap(page, '09-check-in');
      });
      // As the Pet Parent sees it.
      await step('10-online', async () => {
        await page.goto(`/b/${slug}?app=1`);
        await expect(id(page, 'online-pet-1')).toBeVisible({ timeout: 30_000 });
        await id(page, 'online-name-1').fill('Bella');
        await id(page, 'online-size-1-large').click();
        await idStarts(page, 'booking-service-').first().click();
        await snap(page, '10-online');
        await snap(page, '11-online-pet', 'online-pet-1');
        await id(page, 'online-add-pet').click();
        await snap(page, '12-online-second', 'online-pet-2');
      });
    }
    // One day of work: Rex ready, Luna in the bath, Simba waiting; then the bill and the receipt.
    const token = ((await admin.from('booking_groups').select('*').eq('business_id', owner.businessId).limit(1).single()).data ?? {}) as Record<string, string>;
    await rpc('check_in_pets', { p: { items: ids.map((visit) => ({ id: visit })) } }).catch((e) => wrong.push(String(e)));
    await rpc('check_in_pets', { p: { items: cat.map((visit) => ({ id: visit })), let_in_reason: null } }).catch((e) => wrong.push(String(e)));
    for (const visit of ids) await rpc('start_service', { p_id: visit }).catch((e) => wrong.push(String(e)));
    await rpc('pet_ready', { p_id: ids[0] });
    const link = Object.entries(token).find(([k, v]) => /token/.test(k) && typeof v === 'string')?.[1];
    for (width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
      await step('13-queue', async () => {
        await page.goto('/queue');
        await queueView(page, 'list');
        await expect(id(page, `queue-row-${ids[0]}`)).toBeVisible({ timeout: 30_000 });
        await snap(page, '13-queue');
        await snap(page, '19-queue-ready', 'queue-row-' + ids[0]);
      });
      await look('14-sale', `/sale?appointment=${ids[0]}`, 'sale-together');
      await step('15-checkout', async () => {
        await id(page, 'checkout').click();
        await expect(id(page, 'save-sale')).toBeVisible();
        await snap(page, '15-checkout');
      });
      if (link) await look('16-family-link', `/booking/${link}`, 'my-pet-Rex');
      else wrong.push(`no family link: ${Object.keys(token).join(',')}`);
    }
    if (lang === 'en') {
      // The website's picture: first names.
      await admin.from('customers').update({ name: 'Sara' }).eq('id', sara);
      await admin.from('customers').update({ name: 'Omar' }).eq('id', omar);
      const big = await browser.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, locale: 'en-US', timezoneId: 'Asia/Dubai', storageState: await context.storageState() });
      const p = await big.newPage();
      await p.goto('/queue');
      await queueView(p, 'list');
      await expect(id(p, `queue-row-${ids[0]}`)).toBeVisible({ timeout: 30_000 });
      await p.waitForTimeout(1500);
      await p.screenshot({ path: 'shots-out/landing-pets-queue.png' });
      await big.close();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    width = 390;
    await step('17-paid', async () => {
      await page.goto(`/sale?appointment=${ids[0]}`);
      await expect(id(page, 'sale-together')).toBeVisible({ timeout: 30_000 });
      await id(page, 'checkout').click();
      await id(page, 'save-sale').click();
      await expect(id(page, 'sale-done')).toBeVisible();
      await snap(page, '17-paid');
      const { data: sale } = await admin.from('sales').select('id').eq('business_id', owner.businessId).single();
      await page.goto(`/sales/${sale!.id}`);
      await page.waitForTimeout(3000);
      await snap(page, '18-receipt');
    });
    await context.close();
  }
  expect(wrong).toEqual([]);
});
