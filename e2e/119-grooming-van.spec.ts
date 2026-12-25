/**
 * A grooming van (Release 6B-1): Home Service at a pet salon; one visit for two pets with one travel fee, another driver,
 * one tap for both pets, one bill; and a customer who books it online.
 */
import { admin, dubaiDate, latestSale } from './support/api';
import { expect, test } from './support/fixtures';
import { DAY, MAP_BROWSER, mapReady, stubMap } from './support/home';
import { catchWhatsApp, expectFits, petSalon, withVan } from './support/petSalon';
import { expectMoney, id, ownerOn, staffOn, tab, text } from './support/ui';

test.use({ launchOptions: MAP_BROWSER, viewport: { width: 375, height: 812 } });

test('the owner sets the price and time at home for each size', async ({ page }) => {
  const s = await petSalon();
  await withVan(s);
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await page.goto(`/services/form?id=${s.groomId}`);
  await expect(id(page, 'size-home-price-large')).toHaveValue('250.00', { timeout: 30_000 });
  await expect(id(page, 'size-home-price-small')).toHaveValue('');
  await id(page, 'size-home-price-small').fill('140');
  await id(page, 'size-home-minutes-small').fill('70');
  await expectFits(page, 'sizes at home');
  await id(page, 'service-save').click();
  await expect(text(page, 'Service saved')).toBeVisible();
  const { data } = await admin.from('service_size_prices').select('size, price_minor, home_price_minor, home_duration_min').eq('service_id', s.groomId).order('price_minor');
  expect(data).toEqual([
    { size: 'small', price_minor: 10_000, home_price_minor: 14_000, home_duration_min: 70 },
    { size: 'large', price_minor: 20_000, home_price_minor: 25_000, home_duration_min: 100 },
  ]);
});

test('one visit for two pets: one fee, another driver, one tap for both and one bill', async ({ page, device }) => {
  const s = await petSalon({ openingCash: 10_000 });
  const { addressId } = await withVan(s);
  await stubMap(page);
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, 'appt-place-home').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Haddad').click();
  await id(page, 'visit-pick-Max').click();
  await id(page, 'visit-pick-Bella').click();
  await id(page, 'visit-service-Max-Full Groom').click();
  await id(page, 'visit-service-Bella-Full Groom').click();
  await expect(id(page, `home-saved-${addressId}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(id(page, 'home-quote')).toContainText('AED 30.00');
  // One person drives: no bather, no "together".
  await expect(id(page, 'visit-how')).toHaveCount(0);
  await expect(id(page, 'staff-mode')).toHaveCount(0);
  await id(page, 'staff-Sami').click();
  await id(page, `date-${DAY}`).click();
  await id(page, 'slot-12:00').click();
  await expect(id(page, 'visit-total')).toContainText('160 min · AED 380.00');
  await expectFits(page, 'new home visit');
  await id(page, 'appointment-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();
  const { data: visits } = await admin
    .from('appointments')
    .select('id, employee_id, bather_id, duration_min, home_visits(fee_minor)')
    .eq('branch_id', s.owner.branchId)
    .order('scheduled_at');
  const seen = visits as unknown as { employee_id: string; bather_id: string | null; duration_min: number; home_visits: { fee_minor: number } }[];
  expect(seen.map((v) => [v.employee_id === s.groomerId, v.bather_id, v.duration_min, v.home_visits.fee_minor])).toEqual([
    [true, null, 100, 3_000],
    [true, null, 60, 0],
  ]);

  // One card for the visit; Bina drives instead, for both pets.
  await page.goto('/home-visits');
  await id(page, `date-${DAY}`).click();
  const card = id(page, 'home-visit-Rania Haddad');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('2 pets');
  await expect(card).toContainText('Max: Full Groom');
  await expect(card).toContainText('Bella: Full Groom');
  await expectFits(page, 'home visits');
  await id(page, 'home-visit-driver').click();
  await id(page, 'driver-Bina').click();
  await id(page, 'driver-save').click();
  await expect(text(page, 'People changed')).toBeVisible();
  const { data: drivers } = await admin.from('appointments').select('employee_id').eq('branch_id', s.owner.branchId);
  expect(drivers!.map((d) => d.employee_id)).toEqual([s.batherId, s.batherId]);

  // Bina's phone: one step counts for both pets.
  const phone = await device();
  await staffOn(phone, 'pets', s.owner.code, s.bather.username, s.bather.password);
  await phone.goto('/home-visits');
  await id(phone, `date-${DAY}`).click();
  await catchWhatsApp(phone);
  await id(phone, 'home-visit-on_my_way').click();
  await id(phone, 'on-my-way-done').click();
  await id(phone, 'home-visit-arrived').click();
  await id(phone, 'home-visit-done').click();
  // Pay is there from the start of the visit; Done goes away once it is saved for every pet.
  await expect(id(phone, 'home-visit-done')).toHaveCount(0);
  await expect(id(phone, 'home-visit-pay')).toBeVisible();
  const { data: done } = await admin.from('home_visits').select('done_at').eq('branch_id', s.owner.branchId);
  expect(done!.every((d) => d.done_at !== null)).toBe(true);

  // One bill: both pets and one travel fee.
  await id(phone, 'home-visit-pay').click();
  await id(phone, 'checkout').click();
  await expectMoney(phone, 'checkout-due', 38_000);
  await expect(id(phone, 'travel-fee-line')).toHaveCount(1);
  await id(phone, 'save-sale').click();
  await expect(id(phone, 'sale-done')).toBeVisible();
  expect((await latestSale(s.owner.branchId)).total_minor).toBe(38_000);
});

test('a Pet Parent books the van online: one time and one price, the travel fee once', async ({ page }) => {
  const s = await petSalon();
  const { slug } = await withVan(s);
  await stubMap(page);
  await page.goto(`/b/${slug}`);
  await id(page, 'booking-place-home').click();
  for (const [n, name, size] of [[1, 'Milo', 'large'], [2, 'Coco', 'small']] as const) {
    if (n === 2) await id(page, 'online-add-pet').click();
    await id(page, `online-name-${n}`).fill(name);
    await id(page, `online-size-${n}-${size}`).click();
    // Only what is done at home is offered.
    await expect(id(page, `online-services-${n}`).getByTestId('booking-service-Nail Trim')).toHaveCount(0);
    await id(page, `online-services-${n}`).getByTestId('booking-service-Full Groom').click();
  }
  await expect(id(page, 'online-how')).toHaveCount(0);
  await expect(id(page, 'online-pet-1')).toContainText('250.00');
  await id(page, `booking-day-${DAY}`).click();
  await id(page, 'booking-address-building').fill('Villa 7');
  await id(page, 'booking-address-area').fill('Al Safa 2');
  await id(page, 'booking-address-city').fill('Dubai');
  await mapReady(page, 'booking-pin');
  const map = id(page, 'booking-pin');
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width / 2, y: box.height / 2 - 60 } });
  await expect(id(page, 'booking-travel-fee')).toContainText('30.00');
  await id(page, 'booking-time-12:00').click();
  // One price and one time: nothing about who baths and who grooms.
  await expect(id(page, 'booking-summary')).toContainText('160 min · AED 380.00');
  await expect(text(page, /Bather|Bath:|Groom:/)).toHaveCount(0);
  await expectFits(page, 'online van booking');
  await id(page, 'field-name').fill('Omar Visitor');
  await id(page, 'field-phone').fill('+971 50 765 9999');
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-pet-Milo')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'my-booking-home')).toContainText('Villa 7');
  const { data } = await admin.from('appointments').select('employee_id, bather_id, duration_min, home_visits(fee_minor)').eq('branch_id', s.owner.branchId).order('scheduled_at');
  const rows = data as unknown as { employee_id: string; bather_id: string | null; duration_min: number; home_visits: { fee_minor: number } }[];
  expect(rows.map((r) => [r.bather_id, r.duration_min, r.home_visits.fee_minor])).toEqual([[null, 100, 3_000], [null, 60, 0]]);
  expect(rows[0]!.employee_id).toBe(rows[1]!.employee_id);
});

test('online at the salon: a service for two people shows one time and one price, and gives both parts away', async ({ page }) => {
  const s = await petSalon();
  const { data: slug } = await s.owner.client.rpc('set_online_booking', { p_branch: s.owner.branchId, p_on: true });
  await page.goto(`/b/${slug}`);
  await expect(id(page, 'online-pet-1')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'booking-place')).toHaveCount(0);
  await id(page, 'online-name-1').fill('Milo');
  await id(page, 'online-size-1-large').click();
  await id(page, 'online-services-1').getByTestId('booking-service-Full Groom').click();
  await expect(id(page, 'booking-summary')).toContainText('200.00');
  await id(page, `booking-day-${dubaiDate(1)}`).click();
  await id(page, 'booking-time-12:00').click();
  await expect(text(page, /Bather|Bath:|Groom:/)).toHaveCount(0);
  await id(page, 'field-name').fill('Omar Visitor');
  await id(page, 'field-phone').fill('+971 50 765 9999');
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-pet-Milo')).toBeVisible({ timeout: 30_000 });
  const { data } = await admin.from('appointments').select('employee_id, bather_id, bath_min, duration_min').eq('branch_id', s.owner.branchId).single();
  expect(data).toEqual({ employee_id: s.groomerId, bather_id: s.batherId, bath_min: 35, duration_min: 90 });
});
