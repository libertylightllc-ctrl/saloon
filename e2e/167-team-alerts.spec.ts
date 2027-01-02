/**
 * Alerts about the team (2 Jan 2027, migration 258): the card on Home, the switches, the alerts in the bell, and what the
 * staff see. The database's job is run by hand here, at a time of our own. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, type Owner } from './support/api';
import { inDatabase } from './support/database';
import { expect, test } from './support/fixtures';
import { expectFits } from './support/petSalon';
import { id, ownerOn, staffOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = shots ? (['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const) : (['en', 'ar'] as const);
const height = 844;
test.use({ viewport: { width: 390, height } });

const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
async function seen(page: Page, name: string, focus?: string) {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height });
    if (focus) await id(page, focus).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(200);
    await expectFits(page, `${name} at ${width}`);
    if (shots && width === 390) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `e2e-results/shots/ta-${name}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height });
}

/** The switch itself, inside what carries the test id. */
const toggle = (page: Page, name: string) => id(page, `team-alerts-${name}`).locator('xpath=descendant-or-self::input');

const today = dubaiDate(0);
const at = (time: string, date = today) => `${date}T${time}:00+04:00`;
/** The job looks at the salons; here at a time of our own. */
const look = (time: string) => inDatabase(`select public.send_team_alerts('${at(time)}')`);
const clockedIn = (o: Owner, employee: string, time: string, date = today) =>
  admin.from('attendance').insert({ business_id: o.businessId, branch_id: o.branchId, employee_id: employee, business_date: date, clock_in: at(time, date) }).throwOnError();

/** A salon open all day, whose team used Clock In yesterday and starts at 9:00 today. */
async function team(o: Owner, names: string[]) {
  const { data } = await admin
    .from('employees')
    .insert(names.map((full_name) => ({ business_id: o.businessId, branch_id: o.branchId, full_name, role_title: 'staff', started_on: '2026-01-01' })))
    .select('id, full_name')
    .throwOnError();
  const people = names.map((n) => data!.find((e) => e.full_name === n)!.id as string);
  await admin
    .from('rosters')
    .insert(people.flatMap((employee_id) => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ employee_id, business_id: o.businessId, weekday, start_time: '09:00', end_time: '18:00' }))))
    .throwOnError();
  await clockedIn(o, people[0]!, '09:00', dubaiDate(-1));
  return people;
}

test('the owner is told once, chooses, and hears who is not in yet and who came', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const [sami, omar, rana, lina, huda] = await team(owner, ['Sami Demo', 'Omar Demo', 'Rana Demo', 'Lina Demo', 'Huda Demo']);
  // Here before these alerts came.
  await admin.from('members').update({ created_at: '2026-06-01T08:00:00Z' }).eq('business_id', owner.businessId).throwOnError();
  await ownerOn(page, mode, owner.email, owner.password);

  const card = id(page, 'home-team-alerts');
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/');
    await expect(card).toBeVisible();
    await seen(page, `home-${mode}-${lang}`, 'home-team-alerts');
  }
  await speak(page, 'en');
  await page.goto('/');
  await id(page, 'home-team-alerts-see').click();
  await expect(id(page, 'team-alerts')).toBeVisible();
  // This browser has no alerts: said beside the switches.
  await expect(id(page, 'team-alerts-device')).toContainText('You see them only in the bell.');
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/notification-settings');
    await expect(toggle(page, 'not-in')).toBeChecked();
    await expect(toggle(page, 'clocked-in')).not.toBeChecked();
    await expect(toggle(page, 'clocked-out')).not.toBeChecked();
    await expect(toggle(page, 'new-device')).toBeChecked();
    await seen(page, `switches-${mode}-${lang}`, 'team-alerts');
  }
  await speak(page, 'en');
  await page.goto('/notification-settings');
  await id(page, 'team-alerts-clocked-in').click();
  await id(page, 'team-alerts-clocked-out').click();
  await expect.poll(async () => (await admin.from('team_alert_prefs').select('clocked_in, clocked_out, not_in').eq('business_id', owner.businessId)).data).toEqual([
    { clocked_in: true, clocked_out: true, not_in: true },
  ]);
  // A branch that counts late after 20 minutes.
  const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single().throwOnError();
  await admin.from('branches').update({ settings: { ...(branch!.settings as object), late_grace_min: 20 } }).eq('id', owner.branchId).throwOnError();
  await page.reload();
  await expect(id(page, 'team-alerts-late')).toContainText('after 20 minutes');
  await seen(page, `late-${mode}`, 'team-alerts');
  await id(page, 'team-alerts-after-30').click();
  await expect(id(page, 'team-alerts-late')).toHaveCount(0);
  await expect.poll(async () => ((await admin.from('branches').select('settings').eq('id', owner.branchId).single()).data!.settings as { not_in_after_min?: number }).not_in_after_min).toBe(30);
  await page.goto('/');
  await expect(id(page, 'tab-index')).toBeVisible();
  await expect(card).toHaveCount(0);

  // 9:30: two are in, three are not; one of them comes at 9:41.
  await clockedIn(owner, sami!, '08:57');
  await clockedIn(owner, omar!, '09:12');
  look('09:29');
  look('09:30');
  await clockedIn(owner, rana!, '09:41');
  look('09:45');
  await admin.from('attendance').update({ clock_out: at('18:05') }).eq('employee_id', sami!).eq('business_date', today).throwOnError();
  look('18:10');
  void lina;
  void huda;
  for (const lang of LANGS) {
    await speak(page, lang);
    await page.goto('/notifications');
    await id(page, 'notifications-tab-other').click();
    await expect(id(page, 'notification-staff_not_in')).toContainText('Rana Demo');
    await expect(id(page, 'notification-staff_clocked_in')).toHaveCount(2);
    await expect(id(page, 'notification-staff_clocked_out')).toContainText('Sami Demo');
    await seen(page, `bell-${mode}-${lang}`);
  }
  await speak(page, 'en');
  await page.goto('/notifications');
  await id(page, 'notifications-tab-other').click();
  const missing = id(page, 'notification-staff_not_in');
  await expect(missing).toContainText('3 people are not in yet');
  await expect(missing).toContainText('Huda Demo, Lina Demo, Rana Demo');
  await expect(missing).toContainText('Came: Rana Demo 9:41');
  await id(page, 'notifications-settings').filter({ visible: true }).click();
  await expect(id(page, 'team-alerts')).toBeVisible();
});

test('a staff member on a phone the salon does not know: the owner hears it; they read that alerts exist, and see no switches', async ({ page, browser, mode }) => {
  const owner = await createOwner(mode);
  const desk = await createStaff(owner, 'cashier', { name: 'Dina Desk' });
  await staffOn(page, mode, owner.code, desk.username, desk.password);
  await expect(id(page, 'clock-team-note')).toBeVisible();
  for (const lang of shots ? LANGS : (['en'] as const)) {
    await speak(page, lang);
    await page.goto('/');
    await expect(id(page, 'clock-team-note')).toBeVisible();
    await seen(page, `staff-${mode}-${lang}`, 'clock-card');
  }
  await speak(page, 'en');
  await page.goto('/notification-settings');
  await expect(id(page, 'push-device')).toBeVisible();
  await expect(id(page, 'team-alerts')).toHaveCount(0);
  await expect.poll(async () => (await admin.from('notifications').select('title').eq('business_id', owner.businessId).eq('type', 'staff_new_device')).data).toEqual([
    { title: 'Dina Desk signed in on a new device' },
  ]);
  const other = await browser.newContext({ viewport: { width: 390, height } });
  const boss = await other.newPage();
  await ownerOn(boss, mode, owner.email, owner.password);
  await boss.goto('/notifications');
  await id(boss, 'notifications-tab-other').click();
  await expect(id(boss, 'notification-staff_new_device')).toContainText('Dina Desk signed in on a new device');
  await seen(boss, `device-${mode}`);
  await id(boss, 'notification-staff_new_device').click();
  await expect(boss).toHaveURL(/\/staff\//);
  await other.close();
});
