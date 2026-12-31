/**
 * The salon's logo at the top of Home as a round profile picture (the owner's logo brief, 16 Dec 2026; it replaces the
 * 15 Dec "whole logo fitted on white"): the logo fills the whole circle, about 64 px, in a thin white ring with a soft
 * shadow. A logo uploaded before the crop step is shown centred: filling the circle when roughly square, whole on white
 * when wide (the owner, 16 Dec 2026); a cropped one shows the owner's 512 × 512 crop.
 * Without a logo: the salon's initials in the salon type's own tint and accent. Every salon type; on the right in
 * Arabic and Urdu.
 */
import type { Page } from '@playwright/test';
import { readFileSync } from 'fs';
import path from 'path';

import { createOwner, type Owner, type SalonMode } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, snap } from './support/ui';

const WIDE = path.join(__dirname, 'fixtures', 'logo.png'); // 1200 × 400
const SQUARE = path.join(__dirname, 'fixtures', 'logo-square.png'); // 400 × 400

/** Each salon type's circle without a logo: its tint behind its accent (the owner's palette, 15 Dec 2026). */
const TONE: Record<SalonMode, { fill: string; ink: string }> = {
  gents: { fill: 'rgb(227, 246, 242)', ink: 'rgb(11, 107, 94)' }, // #E3F6F2, #0B6B5E
  ladies: { fill: 'rgb(251, 234, 240)', ink: 'rgb(168, 52, 95)' }, // #FBEAF0, #A8345F
  unisex: { fill: 'rgb(230, 239, 250)', ink: 'rgb(31, 95, 168)' }, // #E6EFFA, #1F5FA8
  wellness: { fill: 'rgb(234, 243, 236)', ink: 'rgb(63, 110, 78)' }, // #EAF3EC, #3F6E4E
  pets: { fill: 'rgb(251, 240, 228)', ink: 'rgb(138, 75, 18)' }, // #FBF0E4, #8A4B12
};

async function upload(owner: Owner, file: string): Promise<string> {
  const at = `${owner.businessId}/${owner.branchId}-${crypto.randomUUID().slice(0, 8)}.png`;
  expect((await owner.client.storage.from('logos').upload(at, readFileSync(file), { contentType: 'image/png' })).error).toBeNull();
  return at;
}

/** A logo put on before the crop step (only the receipt picture): the circles show it centred. */
async function setOlderLogo(owner: Owner, file: string) {
  expect((await owner.client.rpc('set_branch_logo', { p_branch: owner.branchId, p_path: await upload(owner, file) })).error).toBeNull();
}

/** A logo saved with its crop: the circles show the crop. */
async function setCroppedLogo(owner: Owner, file: string, crop: string): Promise<string> {
  const square = await upload(owner, crop);
  const logo = await upload(owner, file);
  expect((await owner.client.rpc('save_branch_logo', { p_branch: owner.branchId, p_square: square, p_logo: logo })).error).toBeNull();
  return square;
}

/** The circle (its fill, ring, shadow, middle and size) and the picture or initials in it, once a picture has loaded. */
async function mark(page: Page) {
  await expect(id(page, 'home-salon-mark')).toBeVisible();
  return page.evaluate(() => {
    const circle = document.querySelector('[data-testid="home-salon-mark-circle"]') as HTMLElement;
    const picture = document.querySelector('[data-testid="home-salon-mark-picture"]') as HTMLElement | null;
    const letters = document.querySelector('[data-testid="home-salon-mark-letters"]') as HTMLElement | null;
    const style = getComputedStyle(circle);
    const c = circle.getBoundingClientRect();
    const ring = parseFloat(style.borderTopWidth) || 0;
    const img = picture?.querySelector('img') ?? null;
    const box = picture?.getBoundingClientRect();
    const fit = picture ? getComputedStyle(picture.firstElementChild as HTMLElement).backgroundSize : null;
    return {
      size: c.width,
      fill: style.backgroundColor,
      ringWidth: ring,
      ringColour: style.borderTopColor,
      shadow: style.boxShadow,
      middleX: c.left + c.width / 2,
      letters: letters?.textContent ?? null,
      ink: letters ? getComputedStyle(letters).color : null,
      picture: box
        ? { width: box.width, height: box.height, inner: c.width - ring * 2, fit, src: img?.getAttribute('src') ?? '', loaded: Boolean(img?.complete && img.naturalWidth > 0) && getComputedStyle(picture!).opacity === '1' }
        : null,
    };
  });
}

test("the salon's initials, then an older wide logo shown whole, then the owner's crop", async ({ page, mode }) => {
  const owner = await createOwner(mode, { businessName: 'Noor Beauty Lounge' });
  await ownerOn(page, mode, owner.email, owner.password);

  // No logo: the salon's initials (its first two words), not the owner's, in the type's tint and accent.
  const none = await mark(page);
  expect(none.letters).toBe('NB');
  expect(none.picture).toBeNull();
  expect({ fill: none.fill, ink: none.ink }).toEqual(TONE[mode]);
  // About 64 px, a thin white ring and a soft shadow.
  expect(none.size).toBe(64);
  expect(none.ringWidth).toBe(2);
  expect(none.ringColour).toBe('rgb(255, 255, 255)');
  expect(none.shadow).not.toBe('none');
  await snap(page, 'home-logo-initials', mode);

  // A 320 px phone: the greeting has its own full-width line under the 64 px logo and the buttons (29 Dec 2026).
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(id(page, 'home-greeting')).toBeVisible();
  // Measured until the page has drawn itself again for the new width (it was read a moment too early once, 23 Dec 2026).
  await expect(async () => {
    const cut = await id(page, 'home-greeting').evaluate((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
    expect(cut).toBe(false);
    const buttons = await id(page, 'home-top-buttons').evaluate((el) => el.getBoundingClientRect().bottom);
    expect((await id(page, 'home-greeting').boundingBox())!.y).toBeGreaterThanOrEqual(buttons);
  }).toPass({ timeout: 10_000 });
  await snap(page, 'home-logo-320', mode);
  await page.setViewportSize({ width: 390, height: 844 });

  // An older wide logo (1200 × 400, no crop yet): shown whole on white, as before the crop step, until the owner crops
  // it — its corners on a circle 88% as wide as the inside of the ring (60 → 48 × 16).
  await setOlderLogo(owner, WIDE);
  await page.reload();
  await expect.poll(async () => (await mark(page)).picture?.loaded ?? false).toBe(true);
  const wide = await mark(page);
  expect(wide.letters).toBeNull();
  expect(wide.fill).toBe('rgb(255, 255, 255)');
  expect(wide.picture!.fit).toBe('contain');
  expect(wide.picture!.width / wide.picture!.height).toBeCloseTo(3, 0);
  expect(Math.hypot(wide.picture!.width, wide.picture!.height)).toBeCloseTo(0.88 * wide.picture!.inner, -1);
  await snap(page, 'home-logo-older-wide', mode);

  // Cropped: the circle shows the crop, not the whole logo.
  const square = await setCroppedLogo(owner, WIDE, SQUARE);
  await page.reload();
  await expect.poll(async () => (await mark(page)).picture?.loaded ?? false).toBe(true);
  expect((await mark(page)).picture!.src).toContain(square);
  await snap(page, 'home-logo-cropped', mode);
});

test('every salon type shows its initials in its own colours, then its logo; Arabic and Urdu put it on the right', async ({ device, mode }) => {
  test.skip(mode !== 'gents', 'one run covers every type');
  const types: SalonMode[] = ['gents', 'ladies', 'unisex', 'wellness'];
  for (const [i, type] of types.entries()) {
    const owner = await createOwner(type, { businessName: 'Noor Beauty Lounge' });
    const first = await device();
    await ownerOn(first, type, owner.email, owner.password);
    const none = await mark(first);
    expect(none.letters).toBe('NB');
    expect({ fill: none.fill, ink: none.ink }).toEqual(TONE[type]);
    await first.screenshot({ path: `e2e-results/shots/${type}-home-logo-initials.png` });
    await first.context().close();

    await (i % 2 ? setOlderLogo(owner, SQUARE) : setCroppedLogo(owner, WIDE, SQUARE));
    for (const language of ['en', 'ar', 'ur'] as const) {
      const page = await device();
      await page.addInitScript((code) => localStorage.setItem('settings.language', code), language);
      await ownerOn(page, type, owner.email, owner.password);
      await expect.poll(async () => (await mark(page)).picture?.loaded ?? false).toBe(true);
      const shown = await mark(page);
      expect(shown.picture!.width).toBeCloseTo(shown.picture!.inner, 0);
      // Left in English, right in Arabic and Urdu.
      if (language === 'en') expect(shown.middleX).toBeLessThan(195);
      else expect(shown.middleX).toBeGreaterThan(195);
      await page.screenshot({ path: `e2e-results/shots/${type}-home-logo-${language}.png` });
      await page.context().close();
    }
  }
});
