/** Payroll: an advance and a bonus → work out the month → approve → the barber sees the whole payslip (C2) and its
 * PDF → pay by bank on the day it went out → tick the WPS transfer; the books balance; a cashier never reaches payroll. */
import { createOwner, createStaff, dubaiDate, employeeOf, sellCustom } from './support/api';
import { expect, test } from './support/fixtures';
import { approvePayroll, back, expectMoney, id, ownerOn, printedText, staffOn, tab, text } from './support/ui';

test('owner runs the month: advance, bonus, generate, approve, pay, WPS transfer sent; the barber sees the payslip', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { openingCash: 100_000 });
  const barber = await createStaff(owner, 'staff'); // 10% commission
  const cashier = await createStaff(owner, 'cashier');
  const accountant = await createStaff(owner, 'accountant');
  const employee = await employeeOf(barber.memberId);
  await owner.client.rpc('save_employee', {
    p: { business_id: owner.businessId, id: employee, full_name: barber.name, base_salary_minor: 350_000, commission_bps: 1000, wps_required: true,
      // On the staff since the month began, so the whole salary is due (C1 pays by days employed).
      started_on: `${dubaiDate().slice(0, 7)}-01` },
  });
  // AED 10.00 commission on the service; the AED 5.00 tip is the barber's, outside the salary.
  await sellCustom(owner.client, owner, { card: 10_500, tip: 500, employeeId: employee });

  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await id(page, 'more-staff').click();
  await id(page, 'staff-payroll').click();
  await id(page, 'payroll-adjustments').click();
  for (const [kind, amount] of [['advance', '500'], ['bonus', '200']] as const) {
    await id(page, 'adjustment-new').click();
    await id(page, `adjustment-person-${barber.name}`).click();
    await id(page, `adjustment-kind-${kind}`).click();
    await id(page, 'adjustment-amount').fill(amount);
    if (kind === 'advance') await id(page, 'adjustment-method-cash').click();
    await id(page, 'adjustment-save').click();
    await expect(text(page, 'Saved', true)).toBeVisible();
  }
  await expect(id(page, `adjustment-advance-${barber.name}`)).toContainText('500.00');
  await back(page);

  // 3,500 + 10 commission + 200 bonus − 500 advance = 3,210.
  await id(page, 'payroll-generate').click();
  await expect(text(page, 'Payroll worked out')).toBeVisible();
  await expect(id(page, `slip-${barber.name}`)).toContainText('3,210.00');
  // The line adds up (C3): base, commission, bonus and the advance paid back.
  await expect(id(page, `slip-${barber.name}`)).toContainText(/Base AED.3,500\.00 · Commission AED.10\.00 · Bonus AED.200\.00 · Advances −AED.500\.00/);
  // Only the owner approves (C4): the accountant sees the draft, no Approve button, and is told the owner approves.
  const books = await device();
  await staffOn(books, mode, owner.code, accountant.username, accountant.password);
  await books.goto('/payroll');
  await expect(id(books, 'payroll-draft-hint')).toContainText('until the owner approves');
  await expect(id(books, 'payroll-generate')).toBeVisible();
  await expect(id(books, 'payroll-approve').or(id(books, 'payroll-approve-early'))).toHaveCount(0);
  await approvePayroll(page);
  await expect(text(page, 'Payroll approved and posted to the books')).toBeVisible();

  // The barber's My pay tab.
  const phone = await device();
  await staffOn(phone, mode, owner.code, barber.username, barber.password);
  await tab(phone, 'pay');
  await expectMoney(phone, 'mypay-commission-value', 1_000);
  await expect(id(phone, 'mypay-advance')).toContainText('500.00');
  const slip = phone.locator('[data-testid^="mypay-slip-"]').filter({ visible: true }).first();
  await expect(slip).toContainText('3,210.00');
  await expect(slip).toContainText('To Pay');
  await expectMoney(phone, 'mypay-tips-value', 500);
  // The whole payslip (C2): who, which month, the days, the tips kept, and a PDF.
  await slip.click();
  await expect(id(phone, 'slip-name')).toHaveText(barber.name);
  await expect(id(phone, 'slip-days')).toHaveText(/^(\d+) of \1$/); // there all month
  await expect(id(phone, 'slip-status')).toHaveText('To Pay');
  await expectMoney(phone, 'slip-tips', 500);
  await expectMoney(phone, 'slip-advances', -50_000);
  await id(phone, 'slip-pdf').click();
  await expect.poll(() => printedText(phone)).toContain('Payslip');
  const pdf = await printedText(phone);
  expect(pdf).toContain(barber.name);
  expect(pdf).toContain('3,210.00');

  // Pay by bank on the day it went out (yesterday, when that is still this month), then the tick for the WPS transfer.
  await id(page, `slip-${barber.name}`).click();
  await expectMoney(page, 'slip-net', 321_000);
  await expect(id(page, 'slip-status')).toHaveText('To Pay');
  const paidOn = dubaiDate(-1).slice(0, 7) === dubaiDate().slice(0, 7) ? dubaiDate(-1) : dubaiDate();
  if (paidOn !== dubaiDate()) await id(page, `date-${paidOn}`).click();
  await id(page, 'slip-pay-bank').click();
  await expect(text(page, `${barber.name} paid`)).toBeVisible();
  await id(page, `slip-${barber.name}`).click();
  await expect(id(page, 'slip-status')).toHaveText(
    new RegExp(`^Paid on ${Number(paidOn.slice(8))} \\S+ ${paidOn.slice(0, 4)} · Bank Transfer$`),
  );
  await expect(text(page, 'Bank Transfer Not Ticked').first()).toBeVisible();
  await id(page, 'slip-wps-sent').click();
  await expect(text(page, 'Bank Transfer Sent').first()).toBeVisible();
  await id(page, 'slip-wps-undo').click();
  await id(page, 'slip-wps-sent').click();
  await expect(text(page, 'Bank Transfer Sent').first()).toBeVisible();
  await phone.reload();
  await expect(phone.locator('[data-testid^="mypay-slip-"]').filter({ visible: true }).first()).toContainText('Paid');

  // The books: the advance, the month and the payment; balanced.
  await page.goto('/accounts');
  await id(page, 'accounts-tab-journal').click();
  await expect(id(page, 'journal-staff_advance')).toHaveCount(1);
  await expect(id(page, 'journal-payroll')).toHaveCount(1);
  await expect(id(page, 'journal-payroll_payment')).toHaveCount(1);
  await id(page, 'accounts-tab-balance').click();
  await expect(text(page, 'Balanced: Yes')).toBeVisible();
  await expect(id(page, 'tb-salaries_expense')).toContainText('3,700.00'); // base + bonus
  await expect(id(page, 'tb-commission_expense')).toContainText('10.00');
  await expect(id(page, 'tb-salaries_payable')).not.toContainText('AED'); // nothing left owed
  await expect(id(page, 'tb-staff_advances')).not.toContainText('AED'); // advance recovered

  // A cashier never reaches payroll.
  const till = await device();
  await staffOn(till, mode, owner.code, cashier.username, cashier.password);
  await till.goto('/payroll');
  await expect(id(till, 'no-access')).toBeVisible();
});
