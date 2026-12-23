/**
 * Pet Grooming (Release 6): a new owner picks the fifth salon type and gets its own words and starter services; a Pet
 * Parent's pets with their warnings and vaccinations on the customer's page; other salons never see pets.
 */
import { admin, createOwner } from './support/api';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { chooseType, field, id, ownerOn, tab, text } from './support/ui';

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
  await id(page, 'pet-warning-Bites').click();
  await id(page, 'pet-save').click();
  await expect(text(page, 'Dog · Large · 30 kg · Long coat')).toBeVisible();
  await expect(text(page, 'Rabies Missing')).toBeVisible();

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
