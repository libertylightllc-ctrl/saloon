/**
 * Review screenshots for the logo job (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a throwaway
 * CI branch). Home, More and Your Profile for every salon type, as owner and as staff, at 390 px and 320 px, with no
 * logo, an older wide logo (as live salons have it until they crop), an older small square logo, and two crops (the
 * whole logo, then closer); the crop step, starting whole; and the two booking notes in Urdu and Arabic. Made-up salons, people and logos on a test database.
 * Pictures go to e2e-results/r1/logo/<type>/<who>-<state>/<screen>-<size>.jpg.
 */
/* eslint-disable no-restricted-syntax -- the made-up logos' own colours, drawn on a canvas */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, type Owner, type SalonMode } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, queueView, staffOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
type Size = (typeof SIZES)[number];
const OUT = 'e2e-results/r1/logo';
const TZ = 'Asia/Dubai';
const dateIn = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 86_400_000));
const at = (days: number, time: string) => new Date(`${dateIn(days)}T${time}:00+04:00`).toISOString();

/** Made-up salons: a name, the logo's letters and colour. */
const SALON: Record<SalonMode, { name: string; letters: string; colour: string; staff: [string, string] }> = {
  gents: { name: 'Al Barsha Gents', letters: 'AB', colour: '#1E2A38', staff: ['Rafiq Ali', 'Omar Khan'] },
  ladies: { name: 'Jumeirah Ladies Salon & Spa', letters: 'JL', colour: '#B0306A', staff: ['Aisha Rahman', 'Maria Lopez'] },
  unisex: { name: 'Marina Family Salon', letters: 'MF', colour: '#2B59C3', staff: ['Sami Haddad', 'Lina Saeed'] },
  wellness: { name: 'Palm Wellness Spa', letters: 'PW', colour: '#3E7C59', staff: ['Nour Aziz', 'Hana Malik'] },
};
const TYPES: Record<string, SalonMode[]> = { gents: ['gents', 'unisex'], ladies: ['ladies', 'wellness'] };

/** A made-up logo: a coloured round mark with letters, and the salon's name beside it (wide) or under it (square). */
async function drawLogo(page: Page, type: SalonMode, shape: 'wide' | 'square', width: number, height: number): Promise<Buffer> {
  const { name, letters, colour } = SALON[type];
  const data = await page.evaluate(
    ({ shape, width, height, name, letters, colour }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d')!;
      const wide = shape === 'wide';
      const r = wide ? height * 0.42 : width * 0.3;
      const cx = wide ? height * 0.5 : width / 2;
      const cy = wide ? height / 2 : height * 0.38;
      g.fillStyle = colour;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#FFFFFF';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `bold ${Math.round(r * 0.85)}px sans-serif`;
      g.fillText(letters, cx, cy);
      g.fillStyle = '#1F2933';
      let size = Math.round(wide ? height * 0.2 : height * 0.11);
      const room = wide ? width - height * 1.15 : width * 0.9;
      const font = () => (g.font = `bold ${size}px sans-serif`);
      font();
      while (g.measureText(name).width > room && size > 8) {
        size--;
        font();
      }
      if (wide) {
        g.textAlign = 'left';
        g.fillText(name, height * 1.05, height / 2);
      } else {
        g.fillText(name, width / 2, height * 0.84);
      }
      return canvas.toDataURL('image/png').split(',')[1]!;
    },
    { shape, width, height, name, letters, colour },
  );
  return Buffer.from(data, 'base64');
}

/** A logo as live salons have it today: only the receipt picture, no crop yet. */
async function setOlderLogo(owner: Owner, png: Buffer) {
  const path = `${owner.businessId}/${owner.branchId}-${Date.now()}.png`;
  const up = await owner.client.storage.from('logos').upload(path, png, { contentType: 'image/png' });
  if (up.error) throw up.error;
  const { error } = await owner.client.rpc('set_branch_logo', { p_branch: owner.branchId, p_path: path });
  if (error) throw error;
}

async function shot(page: Page, dir: string, file: string) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 72 });
}

/** Home, More and Your Profile at one size. */
async function screens(page: Page, dir: string, size: Size) {
  await page.setViewportSize({ width: size.width, height: size.height });
  for (const [path, mark, screen] of [
    ['/', 'home-salon-mark', 'home'],
    ['/more', 'more-salon-logo', 'more'],
    ['/profile', 'profile-salon-logo', 'profile'],
  ] as const) {
    await page.goto(path);
    await expect(id(page, mark)).toBeVisible({ timeout: 30_000 });
    await shot(page, dir, `${screen}-${size.name}`);
  }
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
}

async function closeSheet(page: Page) {
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"], [aria-modal="true"]')).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 10_000 }).catch(() => undefined);
}

for (const index of [0, 1]) {
  test(`logo circles, salon type ${index + 1} of this look`, async ({ page, mode, device }, testInfo) => {
    const type = TYPES[mode]![index]!;
    const salon = SALON[type];
    const owner = await createOwner(type, { businessName: salon.name });
    await admin.from('branches').update({ name: salon.name }).eq('id', owner.branchId);
    const { error: nameError } = await admin.from('members').update({ display_name: 'Reem Rashid' }).eq('business_id', owner.businessId).eq('role', 'owner');
    if (nameError) throw nameError;
    const people = [];
    for (const name of salon.staff) {
      const login = await createStaff(owner, 'staff', { name });
      people.push({ ...login, emp: await employeeOf(login.memberId) });
    }
    const staff = await device();
    await ownerOn(page, type, owner.email, owner.password);
    // The welcome screen's choice on the staff phone; the salon's own type takes over once signed in.
    await staffOn(staff, mode, owner.code, people[0]!.username, people[0]!.password);
    const wide = await drawLogo(page, type, 'wide', 600, 200);
    const small = await drawLogo(page, type, 'square', 240, 240);
    const source = testInfo.outputPath('logo-source.png');
    writeFileSync(source, await drawLogo(page, type, 'wide', 1500, 500));

    const all = async (state: string) => {
      for (const size of SIZES) {
        await screens(page, `${OUT}/${type}/owner-${state}`, size);
        await screens(staff, `${OUT}/${type}/staff-${state}`, size);
      }
    };
    await all('1-none');
    await setOlderLogo(owner, wide);
    await all('2-older-wide');
    await setOlderLogo(owner, small);
    await all('3-older-small');

    // The crop step, from the owner's camera button on Your Profile: a wide logo starts whole inside the circle.
    const closer = async () => {
      // Zoom in twice (the logo fills the frame), then drag its round mark into the frame.
      await id(page, 'logo-crop-in').click();
      await id(page, 'logo-crop-in').click();
      const box = (await id(page, 'logo-crop-stage').boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      for (let i = 0; i < 4; i++) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + box.width * 0.4, y, { steps: 10 });
        await page.mouse.up();
      }
    };
    for (const size of [...SIZES].reverse()) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/profile');
      await id(page, 'profile-salon-logo-edit').click();
      await expect(id(page, 'logo-menu-choose')).toBeVisible();
      await shot(page, `${OUT}/${type}/crop`, `1-sheet-${size.name}`);
      const chooser = page.waitForEvent('filechooser');
      await id(page, 'logo-menu-choose').click();
      await (await chooser).setFiles(source);
      await expect(id(page, 'logo-crop')).toBeVisible();
      await shot(page, `${OUT}/${type}/crop`, `2-start-${size.name}`);
      await closer();
      await shot(page, `${OUT}/${type}/crop`, `3-closer-${size.name}`);
      // Zoomed back out all the way: the whole logo, in the middle of the circle again.
      for (let i = 0; i < 4; i++) await id(page, 'logo-crop-out').click();
      await shot(page, `${OUT}/${type}/crop`, `4-out-${size.name}`);
      if (size.name === '320') {
        await id(page, 'logo-crop-cancel').click();
        continue;
      }
      await id(page, 'logo-crop-save').click();
      await expect(id(page, 'logo-crop')).toHaveCount(0);
      await page.waitForTimeout(300);
      await shot(page, `${OUT}/${type}/crop`, `5-saved-${size.name}`);
    }
    await all('4-cropped-whole');

    // Cropped again, closer: the round mark fills the circle.
    await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
    await page.goto('/profile');
    const before = (await admin.from('branches').select('logo_square_path').eq('id', owner.branchId).single()).data!.logo_square_path;
    await id(page, 'profile-salon-logo-edit').click();
    await id(page, 'logo-menu-crop').click();
    await expect(id(page, 'logo-crop')).toBeVisible();
    await closer();
    await id(page, 'logo-crop-save').click();
    await expect(id(page, 'logo-crop')).toHaveCount(0);
    await expect
      .poll(async () => (await admin.from('branches').select('logo_square_path').eq('id', owner.branchId).single()).data!.logo_square_path)
      .not.toBe(before);
    await all('5-cropped-close');

    // Right to left: the cropped logo and the badge in Urdu and Arabic.
    for (const lang of ['ur', 'ar']) {
      for (const p of [page, staff]) await setLanguage(p, lang);
      await screens(page, `${OUT}/${type}/owner-6-cropped-${lang}`, SIZES[0]);
      await screens(staff, `${OUT}/${type}/staff-6-cropped-${lang}`, SIZES[0]);
    }
    for (const p of [page, staff]) await setLanguage(p, 'en');

    if (index !== 0) return;
    // The booking notes, on the first type of each look: Move This Booking? and the customer's Change Time page.
    const rows = [];
    for (let d = 0; d < 7; d++) {
      rows.push({ business_id: owner.businessId, employee_id: people[0]!.emp, weekday: d, start_time: '10:00', end_time: '19:00' });
      rows.push({ business_id: owner.businessId, employee_id: people[1]!.emp, weekday: d, start_time: '12:00', end_time: '21:00' });
    }
    const { error: rosterError } = await admin.from('rosters').insert(rows);
    if (rosterError) throw rosterError;
    const { data: customer, error: customerError } = await admin
      .from('customers')
      .insert({ business_id: owner.businessId, name: 'Sofia Rossi', phone: '+971 50 987 6543', language: 'ur' })
      .select('id')
      .single();
    if (customerError) throw customerError;
    const { data: svc } = await admin
      .from('services')
      .select('id, requires_room, duration_min')
      .eq('business_id', owner.businessId)
      .eq('status', 'active')
      .order('name');
    const service = (svc ?? []).find((s) => !s.requires_room && (s.duration_min ?? 0) >= 15)!.id as string;
    const { data: visit, error: bookError } = await owner.client.rpc('create_appointment', {
      p: {
        branch_id: owner.branchId, kind: 'booking', customer_id: customer.id, service_ids: [service],
        employee_id: people[0]!.emp, scheduled_at: at(3, '11:00'),
      },
    });
    if (bookError) throw bookError;
    const token = (await admin.from('appointments').select('booking_token').eq('id', visit as string).single()).data!.booking_token as string;
    const visitor = await device();
    for (const lang of ['ur', 'ar']) {
      await setLanguage(page, lang);
      await admin.from('customers').update({ language: lang }).eq('id', customer.id);
      for (const size of SIZES) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto('/queue');
        await queueView(page, 'list');
        await id(page, 'queue-day-week').click();
        await id(page, `queue-more-${visit as string}`).click();
        await id(page, 'action-move').click();
        await id(page, `move-staff-${people[1]!.name}`).click();
        await id(page, 'slot-14:00').click();
        await shot(page, `${OUT}/booking/${type}`, `move-pick-${lang}-${size.name}`);
        await id(page, 'move-next').click();
        await expect(id(page, 'move-yes')).toBeVisible();
        await shot(page, `${OUT}/booking/${type}`, `move-confirm-${lang}-${size.name}`);
        await closeSheet(page);

        await visitor.setViewportSize({ width: size.width, height: size.height });
        await visitor.goto(`/booking/${token}`);
        await visitor.evaluate((l) => localStorage.setItem('settings.language', l), lang);
        await visitor.goto(`/booking/${token}`);
        await id(visitor, 'booking-change-time').click();
        await id(visitor, `booking-day-${dateIn(4)}`).click();
        await expect(visitor.locator('[data-testid^="booking-time-"]').first()).toBeVisible();
        // The days and the whole grid of times in view.
        await id(visitor, `booking-day-${dateIn(4)}`).evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await visitor.mouse.wheel(0, -60);
        await shot(visitor, `${OUT}/booking/${type}`, `customer-change-time-${lang}-${size.name}`);
      }
    }
  });
}
