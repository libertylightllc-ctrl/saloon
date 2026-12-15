/**
 * "Before" review screenshots for bookings release 1, taken on main (not a test: runs only with E2E_SHOTS=1, in the
 * screenshots job of a throwaway CI branch). The same salon, people and bookings as the "after" pictures, on the
 * screens as they are today: the queue list, a booking's details, Home, Branch Settings, the customer's page.
 */
import { mkdirSync } from 'node:fs';

import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const LANGS = ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt'] as const;
type Lang = (typeof LANGS)[number];
const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
  { name: 'desktop', width: 1280, height: 820 },
] as const;
type Size = (typeof SIZES)[number];
const OUT = 'e2e-results/r1-before';
const TZ = 'Asia/Dubai';

const dateIn = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 86_400_000));
const at = (days: number, time: string) => new Date(`${dateIn(days)}T${time}:00+04:00`).toISOString();

async function seed(mode: 'gents' | 'ladies') {
  const ladies = mode === 'ladies';
  const name = ladies ? 'Jumeirah Ladies Salon & Spa' : 'Al Barsha Gents';
  const owner: Owner = await createOwner(mode, { businessName: name });
  await admin
    .from('branches')
    .update({ name, address: ladies ? 'Jumeirah Beach Road, Dubai' : 'Al Barsha 1, Dubai' })
    .eq('id', owner.branchId);
  const staffNames = ladies ? ['Aisha Rahman', 'Maria Lopez', 'Sana Iqbal'] : ['Rafiq Ali', 'Omar Khan', 'Leo Santos'];
  const people: string[] = [];
  for (const n of staffNames) people.push(await employeeOf((await createStaff(owner, 'staff', { name: n })).memberId));
  const customers: Record<string, string> = {};
  for (const [n, phone] of [
    ['Layla Haddad', '+971 50 123 4567'],
    ['Kenji Sato', '+971 55 765 4321'],
    ['Priya Nair', '+971 52 234 5678'],
    ['Nadia Karim', null],
    ['Fatima Zahra', '+971 56 345 6789'],
    ['Sofia Rossi', '+971 50 987 6543'],
  ] as const) {
    const { data, error } = await admin.from('customers').insert({ business_id: owner.businessId, name: n, phone }).select('id').single();
    if (error) throw error;
    customers[n] = data.id as string;
  }
  const { data: svc } = await admin
    .from('services')
    .select('id, name, requires_room, duration_min')
    .eq('business_id', owner.businessId)
    .eq('status', 'active')
    .order('name');
  const plain = (svc ?? []).filter((s) => !s.requires_room && (s.duration_min ?? 0) >= 15);
  if (plain.length === 0) throw new Error('no services to book');
  const all = plain.map((x) => x.id as string);
  const s = [0, 1, 2, 3].map((i) => all[i % all.length]!);
  const book = async (customer: string | null, emp: string | null, days: number, time: string, services: string[], guest?: string) => {
    const { data, error } = await owner.client.rpc('create_appointment', {
      p: {
        branch_id: owner.branchId, kind: 'booking', customer_id: customer ? customers[customer] : null, guest_name: guest ?? null,
        service_ids: services, employee_id: emp, scheduled_at: at(days, time),
      },
    });
    if (error) throw new Error(`${customer ?? guest} ${time}: ${error.message}`);
    return data as string;
  };
  const [a, m] = [people[0]!, people[1]!];
  const tomorrow = {
    layla: await book('Layla Haddad', a, 1, '10:00', [s[0]!, s[1]!]),
    kenji: await book('Kenji Sato', a, 1, '13:00', [s[2]!]),
    priya: await book('Priya Nair', m, 1, '12:30', [s[3] ?? s[0]!]),
    nadia: await book('Nadia Karim', m, 1, '15:00', [s[1]!]),
    fatima: await book('Fatima Zahra', null, 1, '16:00', [s[0]!]),
    hana: await book(null, m, 1, '18:00', [s[2]!], 'Hana'),
  };
  // Today only online bookings have a private link; these two get one as if booked online.
  const later = await book('Sofia Rossi', a, 3, '11:00', [s[0]!]);
  const token = (n: number) => `r1before${String(n).padStart(4, '0')}${Math.random().toString(36).slice(2, 14)}`.slice(0, 24).padEnd(24, 'x');
  const tokenLater = token(1);
  const tokenSoon = token(2);
  await admin.from('appointments').update({ booking_token: tokenLater }).eq('id', later);
  await admin.from('appointments').update({ booking_token: tokenSoon }).eq('id', tomorrow.layla);
  const serviceName = (svc ?? []).find((x) => x.id === s[0])!.name as string;
  return { owner, tomorrow, tokenLater, tokenSoon, serviceName };
}

async function setLanguage(page: Page, lang: Lang) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
}

async function shot(page: Page, mode: string, feature: string, lang: Lang, size: Size) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(500);
  // Bringing a half-width field into view can slide a right-to-left page sideways: back to the start edge.
  await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollLeft) e.scrollLeft = 0; }));
  const dir = `${OUT}/${mode}/${feature}`;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${lang}-${size.name}.jpg`, type: 'jpeg', quality: 70 });
}

async function tomorrowList(page: Page) {
  await page.goto('/queue');
  await id(page, 'queue-day-tomorrow').click();
}

for (const lang of LANGS) {
  test(`before release 1, screenshots in ${lang}`, async ({ page, mode, device }) => {
    const salon = await seed(mode);
    await ownerOn(page, mode, salon.owner.email, salon.owner.password);
    await setLanguage(page, lang);
    for (const size of SIZES) {
      if (mode === 'gents' && size.name === '320') continue;
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await expect(idStarts(page, 'home-quick-').first()).toBeVisible();
      await shot(page, mode, 'home', lang, size);
      await tomorrowList(page);
      await expect(idStarts(page, 'queue-row-').first()).toBeVisible();
      await shot(page, mode, 'queue', lang, size);
      if (mode === 'gents') continue;
      await id(page, `${size.name === 'desktop' ? 'queue-row' : 'queue-more'}-${salon.tomorrow.kenji}`).click();
      await shot(page, mode, 'booking-details', lang, size);
      await page.keyboard.press('Escape');
      await tomorrowList(page);
      await id(page, `${size.name === 'desktop' ? 'queue-row' : 'queue-more'}-${salon.tomorrow.nadia}`).click();
      await shot(page, mode, 'no-phone', lang, size);
      await page.keyboard.press('Escape');

      // Saving a booking: a short message, back to the queue.
      await page.goto('/queue');
      await id(page, 'queue-new').click();
      await id(page, 'appt-kind-booking').click();
      await id(page, 'customer-search').fill('Layla');
      await id(page, 'customer-result-Layla Haddad').click();
      await id(page, `pick-service-${salon.serviceName}`).click();
      await id(page, `date-${dateIn(6)}`).click();
      await id(page, `slot-${10 + SIZES.indexOf(size)}:30`).click();
      await id(page, 'appointment-submit').click();
      await expect(page).toHaveURL(/\/queue/);
      await page.waitForTimeout(300);
      mkdirSync(`${OUT}/${mode}/booking-saved`, { recursive: true });
      await page.screenshot({ path: `${OUT}/${mode}/booking-saved/${lang}-${size.name}.jpg`, type: 'jpeg', quality: 70 });

      await page.goto('/settings/branch');
      const cutoff = id(page, 'field-cancel_cutoff_hours');
      await cutoff.scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 120);
      await shot(page, mode, 'reminder-note', lang, size);
    }
    if (mode === 'gents') return;
    const visitor = await device();
    await visitor.goto(`/booking/${salon.tokenLater}`);
    await setLanguage(visitor, lang);
    for (const size of SIZES) {
      await visitor.setViewportSize({ width: size.width, height: size.height });
      await visitor.goto(`/booking/${salon.tokenLater}`);
      await expect(id(visitor, 'booking-cancel')).toBeVisible();
      await shot(visitor, mode, 'customer-booking', lang, size);
    }
    // Too late to change: the salon's window is 48 hours and the booking is tomorrow.
    const { data: br } = await admin.from('branches').select('settings').eq('id', salon.owner.branchId).single();
    await admin
      .from('branches')
      .update({ settings: { ...((br?.settings as Record<string, unknown>) ?? {}), cancel_cutoff_hours: 48 } })
      .eq('id', salon.owner.branchId);
    for (const size of SIZES) {
      await visitor.setViewportSize({ width: size.width, height: size.height });
      await visitor.goto(`/booking/${salon.tokenSoon}`);
      await expect(id(visitor, 'booking-too-late')).toBeVisible();
      await id(visitor, 'booking-too-late').scrollIntoViewIfNeeded();
      await shot(visitor, mode, 'customer-too-late', lang, size);
    }
  });
}
