/**
 * The salon's logo as a round profile picture (the owner's logo brief, 16 Dec 2026): the owner's camera button on Your
 * Profile opens the picture, a crop step under a round frame (drag and zoom), then Save. Three pictures are kept: the
 * whole logo for receipts (600 × 200 here), the crop as a 512 × 512 square, and the picture as picked so it can be
 * cropped again. A wide logo starts whole inside the circle, on white (16 Dec 2026), and can be zoomed in to fill it.
 * Home, More and Your Profile show the crop; staff see the same logo but no camera button.
 */
import type { Page } from '@playwright/test';
import path from 'path';

import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { back, id, moreHolds, ownerOn, snap, staffOn, tab, text } from './support/ui';

const WIDE = path.join(__dirname, 'fixtures', 'logo.png'); // 1200 × 400: a purple circle on the left, a dark bar on the right

/** A stored logo's size, read from its PNG header. */
async function pngSize(file: string): Promise<[number, number]> {
  const url = admin.storage.from('logos').getPublicUrl(file).data.publicUrl;
  const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

/** The colour at a spot of a stored logo (its middle by default), as the browser draws it: red, green, blue, opacity. */
async function colourAt(page: Page, file: string, spot?: { x: number; y: number }): Promise<[number, number, number, number]> {
  const url = admin.storage.from('logos').getPublicUrl(file).data.publicUrl;
  return page.evaluate(async ({ src, spot }) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const [x, y] = spot ? [spot.x, spot.y] : [Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight / 2)];
    const [r, gr, b, a] = g.getImageData(x, y, 1, 1).data;
    return [r!, gr!, b!, a!] as [number, number, number, number];
  }, { src: url, spot });
}
const middleColour = (page: Page, file: string) => colourAt(page, file);

const purple = ([r, g, b]: number[]) => b! > 200 && r! < 150 && g! < 120;
const dark = ([r, g, b]: number[]) => r! < 60 && g! < 60 && b! < 70;
const white = ([r, g, b, a]: number[]) => r! > 250 && g! > 250 && b! > 250 && a! === 255;

async function branchLogo(branchId: string) {
  const { data } = await admin.from('branches').select('logo_path, logo_square_path, logo_source_path').eq('id', branchId).single();
  return data!;
}

/** Drags the picture in the crop step by `dx` points. */
async function drag(page: Page, dx: number) {
  const box = (await id(page, 'logo-crop-stage').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 12 });
  await page.mouse.up();
}

test('the owner uploads a logo, crops it in a round frame, crops it again, and takes it off', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { businessName: 'Noor Beauty Lounge' });
  const staff = await createStaff(owner, 'staff', { name: 'Aisha Rahman' });
  await ownerOn(page, mode, owner.email, owner.password);

  // More: the salon's initials (no logo yet) with the owner's own on the corner.
  await tab(page, 'more');
  await moreHolds(page, 'profile');
  await expect(id(page, 'more-salon-logo-letters')).toHaveText('NB');
  await expect(id(page, 'more-salon-logo-badge')).toBeVisible();
  await id(page, 'more-profile').click();

  // Your Profile: the big logo, 112 px, with the owner's camera button; no logo yet, so it goes straight to the picker.
  const big = (await id(page, 'profile-salon-logo-circle').boundingBox())!;
  expect(big.width).toBe(112);
  const chooser = page.waitForEvent('filechooser');
  await id(page, 'profile-salon-logo-edit').click();
  await (await chooser).setFiles(WIDE);

  // The crop step: a wide logo starts whole inside the round frame, on white, with a little air around its corners.
  await expect(id(page, 'logo-crop')).toBeVisible();
  await expect(text(page, 'Crop Your Logo')).toBeVisible();
  const frame = (await id(page, 'logo-crop-frame').boundingBox())!;
  const whole = (await id(page, 'logo-crop-picture').boundingBox())!;
  expect(whole.width / whole.height).toBeCloseTo(3, 1);
  expect(Math.hypot(whole.width, whole.height)).toBeCloseTo(0.88 * frame.width, -1);
  // It cannot get smaller than whole.
  await id(page, 'logo-crop-out').click();
  expect((await id(page, 'logo-crop-picture').boundingBox())!.width).toBeCloseTo(whole.width, 0);
  await snap(page, 'logo-crop-start', mode);
  // Zoom in twice (filling the frame), then drag the picture right: the purple circle on its left comes under the frame.
  await id(page, 'logo-crop-in').click();
  await id(page, 'logo-crop-in').click();
  for (let i = 0; i < 3; i++) await drag(page, 150);
  await snap(page, 'logo-crop-moved', mode);
  await id(page, 'logo-crop-save').click();
  await expect(text(page, 'Logo saved')).toBeVisible();
  await expect(id(page, 'logo-crop')).toHaveCount(0);

  // Kept: the whole logo for receipts (600 × 200), the 512 × 512 crop, the picture as picked (1200 × 400).
  const first = await branchLogo(owner.branchId);
  expect(await pngSize(first.logo_path!)).toEqual([600, 200]);
  expect(await pngSize(first.logo_square_path!)).toEqual([512, 512]);
  expect(await pngSize(first.logo_source_path!)).toEqual([1200, 400]);
  expect(purple(await middleColour(page, first.logo_square_path!))).toBe(true);
  await expect(id(page, 'profile-salon-logo-picture')).toBeVisible();
  await snap(page, 'profile-logo', mode);

  // Cropped again from the camera button's sheet: it starts centred and whole, and only the circle changes.
  await id(page, 'profile-salon-logo-edit').click();
  await id(page, 'logo-menu-crop').click();
  await expect(id(page, 'logo-crop')).toBeVisible();
  await id(page, 'logo-crop-save').click();
  await expect(id(page, 'logo-crop')).toHaveCount(0);
  // The first "Logo saved" may still show: wait for the new crop itself.
  await expect.poll(async () => (await branchLogo(owner.branchId)).logo_square_path).not.toBe(first.logo_square_path);
  const again = await branchLogo(owner.branchId);
  expect([again.logo_path, again.logo_source_path]).toEqual([first.logo_path, first.logo_source_path]);
  // The whole logo on white: the dark bar in the middle, white above it and in the corners.
  expect(await pngSize(again.logo_square_path!)).toEqual([512, 512]);
  expect(dark(await middleColour(page, again.logo_square_path!))).toBe(true);
  expect(white(await colourAt(page, again.logo_square_path!, { x: 2, y: 2 }))).toBe(true);
  expect(white(await colourAt(page, again.logo_square_path!, { x: 256, y: 120 }))).toBe(true);

  // Home and More show the crop (back from Your Profile, through Your Account, to the tabs first).
  await back(page);
  await back(page);
  await tab(page, 'index');
  await expect.poll(async () => id(page, 'home-salon-mark-picture').locator('img').getAttribute('src')).toContain(again.logo_square_path!);
  await tab(page, 'more');
  await moreHolds(page, 'profile');
  await expect(id(page, 'more-salon-logo-picture')).toBeVisible();

  // Staff: the same logo on More and Your Profile, no camera button.
  const phone = await device();
  await staffOn(phone, mode, owner.code, staff.username, staff.password);
  await tab(phone, 'more');
  await moreHolds(phone, 'profile');
  await expect(id(phone, 'more-salon-logo-picture')).toBeVisible();
  await expect(id(phone, 'more-salon-logo-badge')).toHaveText('AR');
  await id(phone, 'more-profile').click();
  await expect(id(phone, 'profile-salon-logo-picture')).toBeVisible();
  await expect(id(phone, 'profile-salon-logo-edit')).toHaveCount(0);

  // Taken off: the initials come back.
  await id(page, 'more-profile').click();
  await id(page, 'profile-salon-logo-edit').click();
  await id(page, 'logo-menu-remove').click();
  await expect(text(page, 'Logo removed')).toBeVisible();
  await expect(id(page, 'profile-salon-logo-letters')).toHaveText('NB');
  expect(await branchLogo(owner.branchId)).toEqual({ logo_path: null, logo_square_path: null, logo_source_path: null });
});
