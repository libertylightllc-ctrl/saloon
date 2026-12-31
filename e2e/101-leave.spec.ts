/**
 * Staff leave (Release 2 Part A, the owner, 16 Dec 2026). Saloqo sets no rules: the owner names the types, their pay and
 * how days count. A stylist asks for leave from their own login; the owner (or a manager) approves or declines it, with
 * an alert each way. Approved leave takes the person out of booking times (the server refuses them too), shows "On
 * Leave", and lowers base pay at the day rate for unpaid and half-paid days; a Day Off is a warning with Book Anyway.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, openMore, ownerOn, staffOn, tab, text } from './support/ui';

const typeId = async (owner: Owner, key: string) =>
  (await admin.from('leave_types').select('id').eq('business_id', owner.businessId).eq('key', key).single()).data!.id as string;

const leaveOf = async (employeeId: string) =>
  (await admin.from('leaves').select('status, pay, half, start_date, end_date').eq('employee_id', employeeId).order('created_at')).data ?? [];

async function openLeave(page: Page) {
  await tab(page, 'more');
  await id(page, 'more-leave').click();
  await expect(text(page, 'Requests, days used and days left')).toBeVisible();
}

test('a stylist asks for leave; the owner approves it at half pay; both get an alert and the days count', async ({ page, browser, mode }) => {
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff', { name: `Sami ${mode}` });
  const employee = await employeeOf(stylist.memberId);
  const annual = await typeId(owner, 'annual');
  await owner.client.rpc('set_leave_allowance', { p_employee: employee, p_type: annual, p_days: 30 });

  // The stylist: only My Leave, with days used and left, and Request Leave.
  await staffOn(page, mode, owner.code, stylist.username, stylist.password);
  await openLeave(page);
  await expect(id(page, 'leave-tabs-requests')).toHaveCount(0);
  await expect(id(page, 'leave-balances-annual')).toContainText('0 used · 30 left of 30');
  await id(page, 'leave-request').click();
  await id(page, `leave-type-${annual}`).click();
  await expect(id(page, 'leave-type-pay')).toHaveText('Full Pay');
  await id(page, 'leave-length-afternoon').click();
  await expect(text(page, 'the morning ends and the afternoon starts in the middle of the shift')).toBeVisible();
  await id(page, 'leave-note').fill('Family visit');
  await id(page, 'leave-submit').click();
  await expect(text(page, 'Your request was sent for approval.')).toBeVisible();
  await expect(id(page, 'leave-balances-annual')).toContainText('0.5 Days waiting');
  await expect.poll(async () => leaveOf(employee)).toEqual([
    { status: 'requested', pay: 'full', half: 'afternoon', start_date: dubaiDate(0), end_date: dubaiDate(0) },
  ]);

  // The owner gets the alert, and decides on the Leave screen: half pay this time, with a reply.
  const ownerPage = await (await browser.newContext()).newPage();
  await ownerOn(ownerPage, mode, owner.email, owner.password);
  await expect
    .poll(async () => (await admin.from('notifications').select('type').eq('business_id', owner.businessId).eq('type', 'leave_requested')).data?.length)
    .toBe(1);
  await openLeave(ownerPage);
  await expect(id(ownerPage, 'leave-tabs-requests-badge')).toHaveText('1');
  const row = ownerPage.locator('[data-testid^="leave-row-"]').filter({ hasText: stylist.name });
  await expect(row).toContainText('Annual Leave');
  await expect(row).toContainText('Afternoon');
  await expect(row).toContainText('Family visit');
  await row.click();
  await expect(text(ownerPage, `Note from ${stylist.name}: Family visit`)).toBeVisible();
  await id(ownerPage, 'leave-detail-pay-half').click();
  await id(ownerPage, 'leave-detail-note').fill('Enjoy');
  await id(ownerPage, 'leave-approve').click();
  await expect(text(ownerPage, `Leave approved for ${stylist.name}.`)).toBeVisible();
  await expect(text(ownerPage, 'No leave is waiting for a decision.')).toBeVisible();
  await expect.poll(async () => (await leaveOf(employee))[0]).toMatchObject({ status: 'approved', pay: 'half' });
  await expect
    .poll(async () => (await admin.from('notifications').select('type, data').eq('member_id', stylist.memberId).eq('type', 'leave_approved')).data)
    .toEqual([expect.objectContaining({ data: expect.objectContaining({ note: 'Enjoy', half: 'afternoon' }) })]);

  // The stylist sees it approved, at half pay, and half a day used.
  await page.reload();
  await expect(id(page, 'leave-balances-annual')).toContainText('0.5 used · 29.5 left of 30');
  const mine = page.locator('[data-testid^="leave-row-"]').filter({ hasText: 'Annual Leave' });
  await expect(mine).toContainText('Approved');
  await expect(mine).toContainText('Half Pay');
});

test('leave takes the person out of bookings (the server refuses too); a Day Off warns with Book Anyway', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff', { name: `Rami ${mode}` });
  const employee = await employeeOf(stylist.memberId);
  const sick = await typeId(owner, 'sick');
  const day = dubaiDate(3);
  const { data: added, error } = await owner.client.rpc('add_leave', {
    p: { employee_id: employee, leave_type_id: sick, start_date: day, end_date: day },
  });
  expect(error).toBeNull();
  expect(added).toMatchObject({ bookings: [] });

  // Rami works every day but the weekday after the leave: that day is his Day Off.
  const offDay = dubaiDate(4);
  const off = new Date(`${offDay}T12:00:00Z`).getUTCDay();
  await admin.from('rosters').insert(
    [0, 1, 2, 3, 4, 5, 6]
      .filter((w) => w !== off)
      .map((weekday) => ({ business_id: owner.businessId, employee_id: employee, weekday, start_time: '10:00', end_time: '22:00' })),
  );

  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, `pick-service-${SERVICE[mode].name}`).click();
  await id(page, `staff-${stylist.name}`).click();
  await id(page, `date-${day}`).click();
  await expect(id(page, 'staff-day-leave')).toHaveText(`${stylist.name} is on leave that day.`);
  await expect(text(page, 'No free times this day. Try another day.')).toBeVisible();

  await id(page, `date-${offDay}`).click();
  await expect(id(page, 'staff-day-dayOff')).toContainText(`This is ${stylist.name}'s Day Off.`);
  await expect(id(page, 'appointment-submit')).toBeDisabled();
  await id(page, 'book-anyway').click();
  await expect(id(page, 'staff-day-dayOff')).toHaveCount(0);
  await expect(id(page, 'slot-12:00')).toBeEnabled();

  // The server refuses a booking on the leave day, whoever asks.
  const at = new Date(`${day}T08:00:00Z`).toISOString();
  const { data: svc } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
  const refused = await owner.client.rpc('create_appointment', {
    p: { branch_id: owner.branchId, kind: 'booking', employee_id: employee, service_ids: [svc!.id], scheduled_at: at },
  });
  expect(refused.error?.message).toBe('on_leave');
});

test('the owner sets leave types, the leave year and days per year; unpaid leave shows on the payslip', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff', { name: `Karim ${mode}` });
  const employee = await employeeOf(stylist.memberId);
  const month = dubaiDate(0).slice(0, 7);
  await admin.from('employees').update({ base_salary_minor: 310_000, started_on: `${month}-01` }).eq('id', employee);

  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'leaveTypes');
  await expect(id(page, 'leave-type-row-annual')).toContainText('Annual Leave');
  await expect(id(page, 'leave-type-row-annual')).toContainText('Full Pay · Every Day');
  await expect(id(page, 'leave-type-row-unpaid')).toContainText('No Pay · Every Day');

  // Rename Other to Emergency, at half pay, counting working days only.
  await id(page, 'leave-type-row-other').click();
  await id(page, 'leave-type-name').fill('Emergency');
  await id(page, 'leave-type-pay-half').click();
  await id(page, 'leave-type-counts-working_days').click();
  await id(page, 'leave-type-save').click();
  await expect(text(page, 'Leave type saved.')).toBeVisible();
  await expect(id(page, 'leave-type-row-other')).toContainText('Emergency');
  await expect(id(page, 'leave-type-row-other')).toContainText('Half Pay · Working Days Only');
  await id(page, 'leave-year-joining').click();
  await expect(text(page, 'Leave year saved.')).toBeVisible();
  await expect
    .poll(async () => (await admin.from('businesses').select('leave_year_from').eq('id', owner.businessId).single()).data?.leave_year_from)
    .toBe('joining');

  // Add Leave from the person's page: one unpaid day today.
  await page.goto(`/staff/${employee}`);
  await id(page, 'staff-leave-allowances').click();
  await id(page, 'allowance-annual-days').fill('25');
  await id(page, 'allowance-save').click();
  await expect(text(page, 'Days per year saved.')).toBeVisible();
  await expect(id(page, 'staff-leave-balances')).toBeVisible();
  await id(page, 'staff-leave-add').click();
  await id(page, `leave-type-${await typeId(owner, 'unpaid')}`).click();
  await id(page, 'leave-submit').click();
  await expect(text(page, `Leave added for ${stylist.name}.`)).toBeVisible();

  // Payroll: the base before leave, then Leave Deduction (3,100 ÷ days in the month for one day).
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const dayRate = Math.round(310_000 / days);
  const { error } = await owner.client.rpc('generate_payroll', { p_business: owner.businessId, p_period: month });
  expect(error).toBeNull();
  const { data: line } = await admin.from('payroll_lines').select('base_minor, leave_minor').eq('employee_id', employee).single();
  expect(line!.leave_minor).toBe(dayRate);
  await page.goto('/payroll');
  const slip = id(page, `slip-${stylist.name}`);
  await expect(slip).toContainText('Leave −');
  await slip.click();
  await expect(id(page, 'slip-leave')).toContainText(String(dayRate / 100));
  await expect(id(page, 'slip-leave-days')).toContainText('Unpaid Leave · 1 Day · No Pay');
});
