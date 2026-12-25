/**
 * Pet Grooming (Release 6): a new owner picks the fifth salon type and gets its own words and starter services; a Pet
 * Parent's pets with their warnings and vaccinations on the customer's page; other salons never see pets.
 */
import { admin, createOwner, dubaiDate, journalTotals, latestSale } from './support/api';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { chooseType, expectMoney, field, id, idStarts, ownerOn, tab, text } from './support/ui';

test('a pet grooming salon: picked on the home page, set up with its own services and words', async ({ page }) => {
  const email = `pets-${uid()}@e2e.test`;
  await chooseType(page, 'pets');
  await id(page, 'link-sign-up').click();
  await field(page, 'name').fill('Pet Owner');
  await field(page, 'email').fill(email);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'setup-mode-pets')).toBeVisible();
  await id(page, 'setup-next').click();
  await field(page, 'businessName').fill('Happy Paws');
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // country: UAE
  await field(page, 'branchName').fill('Marina');
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // create
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });

  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = users.users.find((u) => u.email === email)!;
  const { data: member } = await admin.from('members').select('business_id').eq('user_id', user.id).single();
  const { data: services } = await admin.from('services').select('name, for_pets').eq('business_id', member!.business_id).order('name');
  expect(services!.map((s) => s.name)).toEqual(['Bath', 'De-shedding', 'Ear Cleaning', 'Full Groom', 'Nail Trim']);
  expect(services!.every((s) => s.for_pets)).toBe(true);

  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await expect(text(page, 'Any Groomer')).toBeVisible();
});

test('a pet with its warnings and a vaccination on the customer\'s page', async ({ page }) => {
  const owner = await createOwner('pets');
  const { data: customer } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name: 'Sara Pets', phone: '+971501112233' })
    .select('id')
    .single();
  const { error } = await owner.client.rpc('save_pet_settings', { p: { business_id: owner.businessId, required_dog: ['Rabies'] } });
  expect(error).toBeNull();
  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto(`/customers/${customer!.id}`);
  await expect(text(page, 'No pets yet. Add the first one.')).toBeVisible({ timeout: 30_000 });
  await text(page, 'Add Pet').click();
  await id(page, 'pet-name').fill('Rex');
  await id(page, 'pet-weight').fill('30');
  await id(page, 'pet-coat-long').click();
  await id(page, 'pet-warning-bites').click();
  await id(page, 'pet-save').click();
  await expect(text(page, 'Dog · Large · 30 kg · Long coat')).toBeVisible();
  await expect(text(page, 'Vaccination Missing: Rabies')).toBeVisible();

  await id(page, 'pet-vaccinations-Rex').click();
  await id(page, 'vaccination-Rabies').click();
  await id(page, 'vaccination-until').click();
  const next = new Date().getFullYear() + 1;
  await id(page, `vaccination-until-year-${next}`).click();
  await id(page, 'vaccination-until-calendar').getByText('15', { exact: true }).click();
  await id(page, 'vaccination-save').click();
  await expect(text(page, 'Vaccination saved')).toBeVisible();
  const { data: saved } = await admin.from('pet_vaccinations').select('name, expires_on').eq('business_id', owner.businessId);
  expect(saved).toHaveLength(1);
  expect(saved![0]!.expires_on.startsWith(`${next}-`)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(text(page, 'Vaccinations Up To Date')).toBeVisible();
});

test('a barbershop\'s customer page has no pets', async ({ page }) => {
  const owner = await createOwner('gents');
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Omar' }).select('id').single();
  await ownerOn(page, 'gents', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto(`/customers/${customer!.id}`);
  await expect(id(page, 'customer-visits')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'customer-pets')).toHaveCount(0);
});

test('a pet service has a price and time for each size, and an extra for a long coat', async ({ page }) => {
  const owner = await createOwner('pets');
  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  const { data: bath } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', 'Bath').single();
  const prices = () => admin.from('service_size_prices').select('size, price_minor, duration_min').eq('service_id', bath!.id).order('price_minor');
  const before = (await prices()).data!;
  expect(before).toHaveLength(4); // the starter services come with all four sizes
  await page.goto(`/services/form?id=${bath!.id}`);
  await expect(id(page, 'size-price-large')).not.toHaveValue('', { timeout: 30_000 });
  await id(page, 'size-price-large').fill('130');
  await id(page, 'size-minutes-large').fill('');
  await id(page, 'service-save').click();
  await expect(text(page, 'Enter both the price and the minutes.')).toBeVisible();
  expect((await prices()).data).toEqual(before); // nothing saved while a size is half filled
  await id(page, 'size-minutes-large').fill('70');
  await id(page, 'coat-extra-long').fill('20');
  await id(page, 'coat-minutes-long').fill('15');
  await id(page, 'service-save').click();
  await expect(text(page, 'Service saved')).toBeVisible();
  const after = (await prices()).data!;
  expect(after.find((r) => r.size === 'large')).toEqual({ size: 'large', price_minor: 13_000, duration_min: 70 });
  expect(after.filter((r) => r.size !== 'large')).toEqual(before.filter((r) => r.size !== 'large'));
  const { data: coats } = await admin.from('service_coat_extras').select('coat, extra_minor, extra_min').eq('service_id', bath!.id);
  expect(coats).toEqual([{ coat: 'long', extra_minor: 2_000, extra_min: 15 }]);
});

test('two pets booked one after the other, checked in together at their real size, then ready and picked up', async ({ page }) => {
  const owner = await createOwner('pets');
  const { data: customer } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name: 'Sara Pets', phone: '+971501112233' })
    .select('id')
    .single();
  for (const [name, size] of [['Rex', 'medium'], ['Luna', 'small']])
    expect((await owner.client.rpc('save_pet', { p: { customer_id: customer!.id, name, kind: 'dog', size, coat: 'short', warnings: name === 'Rex' ? ['Bites'] : [] } })).error).toBeNull();
  const { data: bath } = await admin.from('services').select('id, buffer_min').eq('business_id', owner.businessId).eq('name', 'Bath').single();
  const { data: sizes } = await admin.from('service_size_prices').select('size, price_minor, duration_min').eq('service_id', bath!.id);
  const of = (size: string) => sizes!.find((r) => r.size === size)!;

  await ownerOn(page, 'pets', owner.email, owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, 'customer-search').fill('Sara');
  await id(page, 'customer-result-Sara Pets').click();
  await id(page, 'visit-pick-Rex').click();
  await id(page, 'visit-pick-Luna').click();
  await expect(id(page, 'visit-pet-Rex')).toContainText('Bites');
  await id(page, 'visit-service-Rex-Bath').click();
  await id(page, 'visit-service-Luna-Bath').click();
  await id(page, `date-${dubaiDate(1)}`).click();
  await idStarts(page, 'slot-').and(page.locator(':enabled')).first().click();
  await id(page, 'appointment-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();

  const visits = async () =>
    (
      await admin
        .from('appointments')
        .select('id, group_id, status, scheduled_at, duration_min, pet_size, ready_at, picked_up_at, pets(name), appointment_services(price_minor)')
        .eq('branch_id', owner.branchId)
        .order('scheduled_at')
    ).data as unknown as { id: string; group_id: string; status: string; scheduled_at: string; duration_min: number; pet_size: string; ready_at: string | null; picked_up_at: string | null; pets: { name: string }; appointment_services: { price_minor: number }[] }[];
  const [rex, luna] = await visits();
  expect([rex!.pets.name, luna!.pets.name]).toEqual(['Rex', 'Luna']);
  expect(rex!.group_id).toBe(luna!.group_id);
  expect(rex!.appointment_services[0]!.price_minor).toBe(of('medium').price_minor);
  expect(luna!.appointment_services[0]!.price_minor).toBe(of('small').price_minor);
  // Luna starts when Rex is done.
  expect(Date.parse(luna!.scheduled_at) - Date.parse(rex!.scheduled_at)).toBe(rex!.duration_min * 60_000);

  // Both arrive on one screen; Rex turns out large, and the price follows.
  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await expect(id(page, `queue-row-${rex!.id}`)).toContainText('Rex · Sara Pets');
  await expect(id(page, `queue-row-${rex!.id}`)).toContainText('Bites');
  await id(page, `queue-checkIn-${rex!.id}`).click();
  await expect(id(page, 'arrive-Luna')).toBeVisible();
  await id(page, 'arrive-weight-Rex').fill('30');
  await expect(id(page, `arrive-change-${rex!.id}`)).toBeVisible();
  await id(page, 'pet-check-in-save').click();
  await expect(id(page, `queue-start-${rex!.id}`)).toBeVisible();
  const [rexIn, lunaIn] = await visits();
  expect([rexIn!.status, lunaIn!.status]).toEqual(['waiting', 'waiting']);
  expect(rexIn).toMatchObject({ pet_size: 'large', duration_min: of('large').duration_min + bath!.buffer_min });
  expect(rexIn!.appointment_services[0]!.price_minor).toBe(of('large').price_minor);
  expect(lunaIn!.appointment_services[0]!.price_minor).toBe(of('small').price_minor);

  // Nothing is stopped, but the missing vaccinations are said before the work starts.
  await id(page, `queue-start-${rex!.id}`).click();
  await expect(id(page, 'pet-start')).toContainText('Vaccination Missing: Bordetella, DHPP, Rabies');
  await id(page, 'pet-start-save').click();
  await id(page, `queue-ready-${rex!.id}`).click();
  await expect(id(page, 'pet-ready')).toBeVisible();
  await expect(id(page, 'booking-send-whatsapp')).toBeEnabled();
  await id(page, 'pet-ready-done').click();
  await expect(id(page, `queue-row-${rex!.id}`)).toContainText('Ready For Pick-up');
  await id(page, `queue-more-${rex!.id}`).click();
  await id(page, 'pet-pickedUp').click();
  await expect(id(page, `queue-row-${rex!.id}`)).toContainText('Picked Up');
  const [rexOut, lunaStill] = await visits();
  expect(rexOut!.ready_at && rexOut!.picked_up_at).toBeTruthy();
  expect(lunaStill!.ready_at).toBeNull();
});

test('with blocking on, a pet without its vaccination comes in only with a written reason', async ({ page }) => {
  const owner = await createOwner('pets');
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Omar Pets', phone: '+971501112244' }).select('id').single();
  expect((await owner.client.rpc('save_pet_settings', { p: { business_id: owner.businessId, required_dog: ['Rabies'], vaccination_block: true } })).error).toBeNull();
  expect((await owner.client.rpc('save_pet', { p: { customer_id: customer!.id, name: 'Max', kind: 'dog', size: 'small' } })).error).toBeNull();
  await ownerOn(page, 'pets', owner.email, owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'customer-search').fill('Omar');
  await id(page, 'customer-result-Omar Pets').click();
  await id(page, 'visit-pick-Max').click();
  await id(page, 'visit-service-Max-Bath').click();
  await expect(id(page, 'let-in-reason')).toBeVisible();
  await expect(id(page, 'appointment-submit')).toBeDisabled();
  await id(page, 'let-in-reason').fill('Vet called, papers tomorrow');
  await id(page, 'appointment-submit').click();
  await expect(text(page, 'Omar Pets added to the queue')).toBeVisible();
  const { data } = await admin.from('appointments').select('status, let_in_reason').eq('branch_id', owner.branchId).single();
  expect(data).toEqual({ status: 'waiting', let_in_reason: 'Vet called, papers tomorrow' });
});

test('two pets paid on one bill: the deposit used once, a nail trim added for one of them, their names on the receipt', async ({ page }) => {
  const owner = await createOwner('pets');
  const rpc = async (name: string, args: object) => {
    const { data, error } = await owner.client.rpc(name, args);
    expect(error).toBeNull();
    return data;
  };
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Mia Pets', phone: '+971501112255' }).select('id').single();
  const pets: string[] = [];
  for (const [name, size] of [['Rex', 'large'], ['Luna', 'small']])
    pets.push((await rpc('save_pet', { p: { customer_id: customer!.id, name, kind: 'dog', size } })) as string);
  const { data: services } = await admin.from('services').select('id, name, price_minor, service_size_prices(size, price_minor)').eq('business_id', owner.businessId);
  const service = (name: string) => services!.find((x) => x.name === name)!;
  // A size without a price of its own costs the usual price.
  const price = (name: string, size: string) => service(name).service_size_prices.find((r) => r.size === size)?.price_minor ?? service(name).price_minor;
  const { data: times } = await owner.client.rpc('group_free_times', { p_branch: owner.branchId, p_date: dubaiDate(1), p_how: 'after', p_lengths: [90, 90], p_staff: [null, null] });
  const booked = (await rpc('save_group_booking', {
    p: {
      branch_id: owner.branchId, kind: 'booking', customer_id: customer!.id, how: 'after', scheduled_at: times![0].starts_at,
      deposit_minor: 5_000, deposit_method: 'cash', pets: pets.map((pet_id) => ({ pet_id, service_ids: [service('Bath').id] })),
    },
  })) as { ids: string[] };
  await rpc('check_in_pets', { p: { items: booked.ids.map((visit) => ({ id: visit })) } });

  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  const baths = price('Bath', 'large') + price('Bath', 'small');
  // Opened for Luna, who came second: both are on the bill, and Luna alone when asked.
  await page.goto(`/sale?appointment=${booked.ids[1]}`);
  await expect(id(page, 'sale-together')).toBeVisible({ timeout: 30_000 });
  await expectMoney(page, 'basket-total', baths);
  await id(page, 'sale-pet-Rex').click();
  await id(page, 'tile-Nail Trim-add').click();
  await id(page, 'checkout').click();
  await expect(text(page, 'Rex: Bath')).toBeVisible();
  await expect(text(page, 'Luna: Bath')).toBeVisible();
  await expect(text(page, 'Rex: Nail Trim')).toBeVisible();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  const total = baths + price('Nail Trim', 'large');
  const sale = await latestSale(owner.branchId);
  expect(sale.total_minor).toBe(total);
  expect(sale.sale_payments).toEqual([{ method: 'cash', amount_minor: total - 5_000 }]);
  const { data: lines } = await admin.from('sale_lines').select('name_snapshot, unit_price_minor, pets(name)').eq('sale_id', sale.id);
  expect(lines!.map((l) => `${(l.pets as unknown as { name: string }).name} ${l.name_snapshot} ${l.unit_price_minor}`).sort()).toEqual(
    [`Luna Bath ${price('Bath', 'small')}`, `Rex Bath ${price('Bath', 'large')}`, `Rex Nail Trim ${price('Nail Trim', 'large')}`].sort(),
  );
  const { data: visits } = await admin.from('appointments').select('status, sale_id, deposit_status').in('id', booked.ids);
  expect(visits!.every((v) => v.status === 'completed' && v.sale_id === sale.id)).toBe(true);
  expect(visits!.map((v) => v.deposit_status).sort()).toEqual(['applied', 'none']);
  const books = await journalTotals(owner.businessId);
  expect(books.debit).toBe(books.credit);
  await page.goto(`/sales/${sale.id}`);
  await expect(text(page, 'Rex: Nail Trim')).toBeVisible({ timeout: 30_000 });
});

test('pet settings, the vaccinations ending this month with a WhatsApp reminder, and a package for small pets only', async ({ page }) => {
  const owner = await createOwner('pets');
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Omar Pets', phone: '+971501112266' }).select('id').single();
  const { data: pet, error } = await owner.client.rpc('save_pet', { p: { customer_id: customer!.id, name: 'Simba', kind: 'cat', size: 'small' } });
  expect(error).toBeNull();
  const month = dubaiDate(0).slice(0, 7);
  const saved = await owner.client.rpc('save_vaccination', { p: { pet_id: pet, name: 'Rabies', expires_on: `${month}-28` } });
  expect(saved.error).toBeNull();
  await ownerOn(page, 'pets', owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });

  await page.goto('/settings/pets');
  await expect(id(page, 'pet-limit-small')).toHaveValue('10', { timeout: 30_000 });
  await id(page, 'pet-limit-small').fill('30');
  await expect(id(page, 'pet-limits-wrong')).toBeVisible();
  await expect(id(page, 'pet-settings-save')).toBeDisabled();
  await id(page, 'pet-limit-small').fill('8');
  // The usual vaccinations are asked for until the owner says otherwise.
  await id(page, 'required-dog-DHPP').click();
  await id(page, 'required-dog-Bordetella').click();
  await id(page, 'pet-block').click();
  await id(page, 'pet-settings-save').click();
  await expect(text(page, 'Pet settings saved')).toBeVisible();
  const { data: settings } = await admin.from('pet_settings').select('small_max_g, required_dog, vaccination_block').eq('business_id', owner.businessId).single();
  expect(settings).toEqual({ small_max_g: 8000, required_dog: ['Rabies'], vaccination_block: true });

  await page.goto('/vaccinations');
  await expect(id(page, 'due-Simba-Rabies')).toBeVisible({ timeout: 30_000 });
  await page.context().route(/wa\.me|whatsapp\.com/, (route) => route.abort());
  await page.evaluate(() => {
    const w = window as unknown as { opened: string[] };
    w.opened = [];
    window.open = (url) => {
      w.opened.push(String(url));
      return null;
    };
  });
  await id(page, 'due-send-Simba').click();
  await expect(id(page, 'due-reminded-Simba')).toBeVisible();
  const opened = await page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  expect(decodeURIComponent(opened[0]!)).toContain('wa.me/971501112266?text=Hello Omar Pets, the Rabies vaccination of Simba is valid until');

  await page.goto('/settings/packages');
  await id(page, 'package-new').click();
  await id(page, 'package-name').fill('5 Small Baths');
  await id(page, 'package-service-Bath').click();
  await id(page, 'package-size-Bath-small').click();
  await id(page, 'package-price').fill('300');
  await id(page, 'package-save').click();
  await expect(text(page, /Bath × 10 \(Small\)/)).toBeVisible();
  // Changing its price keeps the sizes.
  await id(page, 'package-edit-5 Small Baths').click();
  await id(page, 'package-price').fill('320');
  await id(page, 'package-save').click();
  await expect(text(page, 'AED 320.00')).toBeVisible();
  await expect(text(page, /Bath × 10 \(Small\)/)).toBeVisible();
  const { data: items } = await admin.from('package_items').select('sizes, packages!inner(business_id)').eq('packages.business_id', owner.businessId);
  expect(items!.map((i) => i.sizes)).toEqual([['small']]);
});

test('two pets booked online, one cancelled from the family’s link, and booked again without typing', async ({ page }) => {
  const owner = await createOwner('pets');
  const { data: slug, error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  expect(error).toBeNull();
  const day = dubaiDate(1);
  await page.goto(`/b/${slug}`);
  await expect(id(page, 'online-pet-1')).toBeVisible({ timeout: 30_000 });
  await expect(text(page, 'Small · up to 10 kg').first()).toBeVisible();
  await id(page, 'online-name-1').fill('Rex');
  await id(page, 'online-size-1-large').click();
  await id(page, 'online-services-1').getByTestId('booking-service-Bath').click();
  await id(page, 'online-add-pet').click();
  await id(page, 'online-name-2').fill('Luna');
  await id(page, 'online-kind-2-cat').click();
  await id(page, 'online-services-2').getByTestId('booking-service-Nail Trim').click();
  await expect(id(page, 'booking-summary')).toContainText('2 services');
  await id(page, `booking-day-${day}`).click();
  // The day's last time: a customer changes a booking only until 12 hours before, and this test also runs in the evening.
  await idStarts(page, 'booking-time-').last().click();
  await field(page, 'name').fill('Sara Online');
  await field(page, 'phone').fill('+971 50 111 2277');
  await id(page, 'booking-submit').click();

  // Their own link: both pets, each with its service.
  await expect(id(page, 'my-pet-Rex')).toContainText('Bath', { timeout: 30_000 });
  await expect(id(page, 'my-pet-Luna')).toContainText('Nail Trim');
  const { data: booked } = await admin.from('appointments').select('group_id, pet_size, source, pets(name)').eq('business_id', owner.businessId);
  expect(booked).toHaveLength(2);
  expect(booked!.every((b) => b.source === 'app' && b.group_id === booked![0]!.group_id && b.group_id !== null)).toBe(true);

  await id(page, 'booking-change-time').click();
  await id(page, `booking-day-${dubaiDate(2)}`).click();
  await idStarts(page, 'booking-time-').first().click();
  await id(page, 'change-confirm').click();
  await expect(id(page, 'booking-changed')).toBeVisible();

  await id(page, 'my-pet-cancel-Luna').click();
  await id(page, 'my-pet-cancel-Luna').click();
  await expect(id(page, 'my-pet-Luna')).toHaveCount(0);
  await expect(id(page, 'my-pet-Rex')).toBeVisible();

  // Booked again from the link: the salon knows the pets. Opened without it, the page shows nobody's.
  await id(page, 'booking-again').click();
  await id(page, 'online-known-Rex').click();
  await expect(id(page, 'online-pet-1')).toContainText('Rex');
  await expect(id(page, 'online-name-1')).toHaveCount(0);
  await page.goto(`/b/${slug}`);
  await expect(id(page, 'online-name-1')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'online-known-Rex')).toHaveCount(0);
});

test('a branch without sales is switched to Pet Grooming and gets its first services', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto('/settings/branch');
  await id(page, 'branch-mode-pets').click();
  await id(page, 'branch-mode-confirm').click();
  await expect(id(page, 'branch-pets')).toBeVisible({ timeout: 30_000 });
  // A pet salon can visit homes too, with a grooming van (Release 6B).
  await expect(id(page, 'branch-home-service')).toBeVisible();
  const { data: services } = await admin.from('services').select('name').eq('business_id', owner.businessId).eq('for_pets', true);
  expect(services!.map((s) => s.name).sort()).toEqual(['Bath', 'De-shedding', 'Ear Cleaning', 'Full Groom', 'Nail Trim']);
  await page.goto('/');
  await tab(page, 'customers');
  await expect(text(page, 'Pet Parents').first()).toBeVisible();
});
