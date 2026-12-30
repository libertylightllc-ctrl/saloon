/**
 * Bather And Groomer (Release 6B-1): turned on for a service with a live example; two people chosen or picked for a new
 * booking; each does their own part from their own phone; Who Groomed at checkout, the tip for one or both, and paid out.
 */
import { admin, createOwner, dubaiDate, journalTotals, latestSale } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, peopleOf, petSalon, row, soon, visit } from './support/petSalon';
import {
  expectMoney,
  extra,
  id,
  idStarts,
  ownerOn,
  pickPerson,
  queueView,
  shownPerson,
  staffOn,
  tab,
  text,
} from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });
const TOMORROW = dubaiDate(1);

test('the owner shares a service between a bather and a groomer, with an example, and turns it off again', async ({ page }) => {
  const s = await petSalon({ shared: false });
  const { owner } = s;
  const saved = async () => (await admin.from('services').select('bath_time_bps, bath_price_bps').eq('id', s.groomId).single()).data;
  await ownerOn(page, 'pets', owner.email, owner.password);
  await page.goto(`/services/form?id=${s.groomId}`);
  await expect(id(page, 'size-price-large')).toHaveValue('200.00', { timeout: 30_000 });
  await expect(id(page, 'bath-time-part')).toHaveCount(0);
  await id(page, 'service-bath-part').click();
  // Starts at 40% of both; the example uses the service's own 90 minutes and AED 200.
  const example = id(page, 'bath-example');
  await expect(example).toContainText('90 min · AED 200.00');
  await expect(example).toContainText('35 min · AED 80.00');
  await expect(example).toContainText('55 min · AED 120.00');
  await id(page, 'bath-price-part').fill('25');
  await expect(example).toContainText('AED 50.00');
  await id(page, 'bath-time-part').fill('');
  await id(page, 'service-save').click();
  await expect(text(page, 'Enter both parts, from 5% to 95%.')).toBeVisible();
  expect(await saved()).toEqual({ bath_time_bps: null, bath_price_bps: null });
  await id(page, 'bath-time-part').fill('40');
  await expectFits(page, 'service form');
  await id(page, 'service-save').click();
  await expect(text(page, 'Service saved')).toBeVisible();
  expect(await saved()).toEqual({ bath_time_bps: 4_000, bath_price_bps: 2_500 });
  await page.goto(`/services/form?id=${s.groomId}`);
  await expect(id(page, 'bath-price-part')).toHaveValue('25', { timeout: 30_000 });
  await id(page, 'service-bath-part').click();
  await id(page, 'service-save').click();
  await expect.poll(saved).toEqual({ bath_time_bps: null, bath_price_bps: null });
});

test('a barbershop\'s service has no bath part', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { data } = await admin.from('services').select('id').eq('business_id', owner.businessId).limit(1).single();
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(`/services/form?id=${data!.id}`);
  await expect(id(page, 'service-save')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'service-bath-part')).toHaveCount(0);
  await page.goto('/pets-due');
  await expect(id(page, 'due-branch-all')).toHaveCount(0);
});

test('a booking for two people shows who does what and when; one person instead; changed before it starts', async ({ page }) => {
  const s = await petSalon();
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Haddad').click();
  await id(page, 'visit-pick-Max').click();
  await id(page, 'visit-service-Max-Full Groom').click();
  await id(page, `date-${TOMORROW}`).click();
  await id(page, 'slot-12:00').click();
  // Nobody named: the bather for the bath, the groomer for the groom, each with their own time.
  const who = id(page, 'visit-who-Max');
  await expect(who).toContainText(/Bath: Bina · 12:00.* to 12:35/);
  await expect(who).toContainText(/Groom: Sami · 12:35.* to 1:30/);
  await expectFits(page, 'new booking');
  // One person for both, then two again.
  await id(page, 'staff-mode-one').click();
  await expect(id(page, 'bather-any')).toHaveCount(0);
  await expect(who).toHaveCount(0);
  await id(page, 'staff-mode-pair').click();
  await id(page, 'bather-Bina').click();
  await id(page, 'staff-Sami').click();
  await id(page, 'slot-12:00').click();
  await id(page, 'appointment-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();
  const { data: booked } = await admin.from('appointments').select('id').eq('branch_id', s.owner.branchId).single();
  const visitId = booked!.id as string;
  expect(await peopleOf(visitId)).toEqual({ employee_id: s.groomerId, bather_id: s.batherId, bath_min: 35, duration_min: 90, status: 'booked' });

  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await expect(row(page, visitId)).toContainText('Bath: Bina');
  await expect(row(page, visitId)).toContainText('Groom: Sami');
  // Change People: one person does it all, and back to two.
  await id(page, `queue-more-${visitId}`).click();
  await id(page, 'pet-people').click();
  await expect(id(page, 'people-sheet')).toContainText('Max');
  await expect(id(page, 'people-save')).toBeDisabled();
  await id(page, 'staff-mode-one').click();
  await id(page, 'people-save').click();
  await expect(text(page, 'People changed')).toBeVisible();
  expect(await peopleOf(visitId)).toMatchObject({ employee_id: s.groomerId, bather_id: null, bath_min: null, duration_min: 90 });

  // The calendar: two blocks for a shared visit.
  const { error } = await s.owner.client.rpc('set_booking_people', { p: { id: visitId, employee_id: s.groomerId, bather_id: s.batherId } });
  expect(error).toBeNull();
  await page.reload();
  await tab(page, 'queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  // A phone shows one person at a time: the bath with Bina, the groom with Sami.
  await expect(shownPerson(page)).toContainText('Bina');
  await expect(id(page, `cal-block-${visitId}-bath`)).toContainText('Bath');
  await expect(id(page, `cal-block-${visitId}`)).toHaveCount(0);
  await pickPerson(page, 'Sami');
  await expect(id(page, `cal-block-${visitId}`)).toContainText('Groom');
});

test('two pets of one family, one after the other; the whole visit is moved together', async ({ page }) => {
  const s = await petSalon();
  const ids = await visit(s, {
    kind: 'booking',
    at: `${TOMORROW}T10:00:00+04:00`,
    pets: [
      { pet_id: s.max, employee_id: s.groomerId, bather_id: s.batherId },
      { pet_id: s.bella, employee_id: s.groomerId, bather_id: s.batherId },
    ],
  });
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await id(page, `queue-more-${ids[0]}`).click();
  await id(page, 'action-move-all').click();
  await expect(id(page, 'group-move')).toBeVisible();
  await id(page, `date-${dubaiDate(2)}`).click();
  await idStarts(page, 'slot-').and(page.locator(':enabled')).first().click();
  await id(page, 'group-move-yes').click();
  await expect(id(page, 'group-moved')).toBeVisible();
  const { data } = await admin.from('appointments').select('scheduled_at, bather_id, employee_id, duration_min, bath_min').in('id', ids).order('scheduled_at');
  expect(data!.every((a) => a.bather_id === s.batherId && a.employee_id === s.groomerId)).toBe(true);
  expect(data!.map((a) => a.bath_min)).toEqual([35, 25]);
  expect(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(data![0]!.scheduled_at))).toBe(dubaiDate(2));
  expect(Date.parse(data![1]!.scheduled_at) - Date.parse(data![0]!.scheduled_at)).toBe(90 * 60_000);
});

test('each part from its own phone: Start Bath, Bath Finished, Start Groom; a late bath is only said', async ({ page, device }) => {
  const s = await petSalon();
  const [max] = (await visit(s)) as [string];
  // Sami has another booking half an hour from now.
  const { data: next, error } = await admin
    .from('appointments')
    .insert({
      business_id: s.owner.businessId,
      branch_id: s.owner.branchId,
      customer_name: 'Omar Naser',
      employee_id: s.groomerId,
      status: 'booked',
      source: 'phone',
      scheduled_at: soon(),
      duration_min: 30,
      business_date: dubaiDate(0),
    })
    .select('id, scheduled_at')
    .single();
  expect(error).toBeNull();

  // The bather's own list has the pet, with their button only.
  await staffOn(page, 'pets', s.owner.code, s.bather.username, s.bather.password);
  await tab(page, 'queue');
  await expect(row(page, max)).toContainText('Max');
  await expect(id(page, `queue-startGroom-${max}`)).toHaveCount(0);

  const groomer = await device();
  await staffOn(groomer, 'pets', s.owner.code, s.groomer.username, s.groomer.password);
  await tab(groomer, 'queue');
  await expect(row(groomer, max)).toContainText('Bath: Bina');
  await expect(id(groomer, `queue-startBath-${max}`)).toHaveCount(0);

  await id(page, `queue-startBath-${max}`).click();
  await expect(row(page, max)).toContainText('since');
  // The page shows it at once; the database a moment later.
  await expect.poll(() => peopleOf(max)).toMatchObject({ status: 'in_progress', bather_id: s.batherId });

  // The front desk sees that Sami will be late for the next booking; nothing is moved.
  const desk = await device();
  await ownerOn(desk, 'pets', s.owner.email, s.owner.password);
  await expect(id(desk, 'late-bath-Max')).toContainText('Omar Naser', { timeout: 30_000 });
  await tab(desk, 'queue');
  await expect(id(desk, 'late-bath-Max')).toContainText('Nothing is moved by itself.');
  await expectFits(desk, 'late bath');
  const still = await admin.from('appointments').select('scheduled_at').eq('id', next!.id).single();
  expect(still.data!.scheduled_at).toBe(next!.scheduled_at);
  // The calendar says it too, above its grid, and only for today.
  await queueView(desk, 'calendar');
  await expect(id(desk, 'queue-calendar').getByTestId('late-bath-Max')).toContainText('Omar Naser');
  await expect(id(desk, 'calendar-scroll')).toBeInViewport();
  await expectFits(desk, 'late bath in the calendar');
  await desk.screenshot({ path: 'e2e-results/shots/pets-6b-calendar-late-bath.png' });
  await id(desk, 'calendar-next-day').click();
  await expect(id(desk, 'queue-calendar').getByTestId('late-bath-Max')).toHaveCount(0);
  await id(desk, 'calendar-today').click();
  await id(desk, 'queue-calendar').getByTestId('late-bath-move').click();
  await expect(text(desk, 'Omar Naser').first()).toBeVisible();

  await id(page, `queue-bathFinished-${max}`).click();
  await expect(row(page, max)).toContainText(/Bath: Bina · .* to /);
  await id(groomer, `queue-startGroom-${max}`).click();
  await expect(row(groomer, max)).toContainText('Groom: Sami · since');
  await expect(id(groomer, `queue-ready-${max}`)).toBeVisible();
  const { data: times } = await admin.from('appointments').select('bath_started_at, bath_ended_at, groom_started_at').eq('id', max).single();
  expect(times!.bath_started_at && times!.bath_ended_at && times!.groom_started_at).toBeTruthy();
  const { data: log } = await admin.from('audit_log').select('actor_member_id').eq('entity_id', max).in('actor_member_id', [s.bather.memberId, s.groomer.memberId]).order('created_at');
  expect(log!.map((l) => l.actor_member_id)).toEqual([s.bather.memberId, s.bather.memberId, s.groomer.memberId]);
});

test('once the bath has started, the owner still gives the groom to someone else; not after it started', async ({ page }) => {
  const s = await petSalon();
  const [max] = (await visit(s)) as [string];
  const { error } = await s.owner.client.rpc('start_pet_bath', { p: { id: max } });
  expect(error).toBeNull();
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  const change = async (name: string) => {
    await id(page, `queue-more-${max}`).click();
    await id(page, 'pet-people').click();
    await expect(id(page, 'people-sheet')).toContainText('The bath stays with Bina.');
    await expect(id(page, 'people-save')).toBeDisabled();
    await id(page, `staff-${name}`).click();
    await expectFits(page, 'change the groomer');
    if (name === 'Sami') await page.screenshot({ path: 'e2e-results/shots/pets-6b-change-groomer.png' });
    await id(page, 'people-save').click();
    await expect(id(page, 'people-sheet')).toHaveCount(0);
  };
  await change('Bina');
  expect(await peopleOf(max)).toMatchObject({ status: 'in_progress', employee_id: s.batherId, bather_id: null });
  await change('Sami');
  expect(await peopleOf(max)).toMatchObject({ status: 'in_progress', employee_id: s.groomerId, bather_id: s.batherId, bath_min: 35 });
  const { data: log } = await admin.from('audit_log').select('summary').eq('entity_id', max).like('summary', 'Changed who does%');
  expect(log!.map((l) => l.summary).sort()).toEqual(['Changed who does Max: Bina + Sami → Bina', 'Changed who does Max: Bina → Bina + Sami']);
  const groom = await s.owner.client.rpc('start_pet_groom', { p: { id: max } });
  expect(groom.error).toBeNull();
  await page.reload();
  await id(page, `queue-more-${max}`).click();
  await expect(id(page, 'pet-report-card')).toBeVisible();
  await expect(id(page, 'pet-people')).toHaveCount(0);
});

test('checkout asks who groomed, shares the price, splits the tip; changed later and paid out', async ({ page }) => {
  const s = await petSalon({ openingCash: 50_000 });
  // A walk-in with only the bather named.
  const [max] = (await visit(s, { pets: [{ pet_id: s.max, bather_id: s.batherId }] })) as [string];
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.goto(`/sale?appointment=${max}`);
  await expectMoney(page, 'basket-total', 20_000, 30_000);
  await id(page, 'checkout').click();
  const card = id(page, 'pair-Max');
  await expect(id(page, 'checkout-staff-label')).toHaveText('Who Groomed?');
  await expect(card).toContainText('Bath: Bina · Groom: …');
  await expect(id(page, 'save-sale')).toBeDisabled();
  await id(page, 'checkout-staff-Sami').click();
  await expect(id(page, 'checkout-staff-label')).toHaveText('Groomer');
  await expect(id(page, 'pair-people')).toContainText('Bath: Bina · Groom: Sami');
  await expect(card).toContainText('40%');
  // The owner changes the share for this sale only: a quarter is the bath's.
  await id(page, 'pair-change').click();
  await id(page, 'pair-share').fill('25');
  await id(page, 'pair-change').click();
  await expect(card).toContainText('25%');
  await (await extra(page, 'tip')).fill('30');
  await expect(id(page, 'tip-for')).toBeVisible();
  await expect(page.getByText('The whole tip goes to the people you choose below.')).toBeVisible();
  await id(page, 'tip-split').click();
  await id(page, 'tip-bather-part').fill('10');
  await expect(id(page, 'tip-rest')).toContainText('Sami gets AED 20.00');
  await expectFits(page, 'checkout');
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  const sale = await latestSale(s.owner.branchId);
  expect(sale).toMatchObject({ total_minor: 23_000, tip_minor: 3_000 });
  const parts = async () =>
    Object.fromEntries(
      ((await admin.from('sale_line_people').select('employee_id, net_minor, commission_minor').eq('sale_id', sale.id)).data ?? []).map((p) => [
        p.employee_id === s.batherId ? 'Bina' : 'Sami',
        [Number(p.net_minor), Number(p.commission_minor)],
      ]),
    );
  // AED 50 at 10% and AED 150 at 20%, to the fils.
  expect(await parts()).toEqual({ Bina: [5_000, 500], Sami: [15_000, 3_000] });

  await page.goto(`/sales/${sale.id}`);
  await expect(id(page, 'sale-tip-people')).toContainText('Bina AED 10.00', { timeout: 30_000 });
  await expect(id(page, 'sale-tip-people')).toContainText('Sami AED 20.00');
  await expect(text(page, /Bina/).first()).toBeVisible();
  await id(page, 'sale-change-tip').click();
  await id(page, 'change-tip').getByTestId('tip-for-Bina').click();
  await id(page, 'change-tip-save').click();
  await expect(id(page, 'sale-tip-people')).toHaveText(/Bina AED\s30\.00$/);

  // Pay Out Tips: the whole tip is Bina's now; paid out, it can't be changed any more.
  await page.goto('/cash-closing');
  await expect(id(page, 'tips-Bina')).toContainText('30.00', { timeout: 30_000 });
  await expect(id(page, 'tips-Sami')).toHaveCount(0);
  await id(page, 'tips-pay-Bina').click();
  await id(page, 'tips-amount').fill('30');
  await id(page, 'tips-confirm').click();
  await expect(id(page, 'tips-Bina')).toHaveCount(0);
  await page.goto(`/sales/${sale.id}`);
  await expect(id(page, 'sale-tip-people')).toBeVisible({ timeout: 30_000 });
  await id(page, 'sale-change-tip').click();
  await id(page, 'change-tip').getByTestId('tip-for-Sami').click();
  await id(page, 'change-tip-save').click();
  await expect(id(page, 'change-tip')).toContainText(/paid out/i);
  const books = await journalTotals(s.owner.businessId);
  expect(books.debit).toBe(books.credit);
});
