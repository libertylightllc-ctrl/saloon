/**
 * The salon's own mark at the top of Home (Arafath, 15 Dec 2026): the branch's logo from Branch Settings → Logo, drawn
 * whole on white like a profile picture (a wide logo is never cut); the first letter of the salon's name when the
 * branch has none, not the signed-in person's, in the salon type's own tint and accent (Arafath, 15 Dec 2026). Every
 * salon type, every language; on the right in Arabic and Urdu.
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
};

/** Puts a logo on the owner's branch the way Branch Settings does: into the salon's folder, then onto the branch. */
async function setLogo(owner: Owner, file: string) {
  const at = `${owner.businessId}/${owner.branchId}-${crypto.randomUUID().slice(0, 8)}.png`;
  expect((await owner.client.storage.from('logos').upload(at, readFileSync(file), { contentType: 'image/png' })).error).toBeNull();
  expect((await owner.client.rpc('set_branch_logo', { p_branch: owner.branchId, p_path: at })).error).toBeNull();
}

/** The circle (its fill, its middle, its inner radius) and the logo drawn in it, once the picture has loaded. */
async function mark(page: Page) {
  await expect(id(page, 'home-salon-mark')).toBeVisible();
  return page.evaluate(() => {
    const circle = document.querySelector('[data-testid="home-salon-mark"]') as HTMLElement;
    const logo = document.querySelector('[data-testid="home-salon-mark-logo"]') as HTMLElement | null;
    const c = circle.getBoundingClientRect();
    const ring = parseFloat(getComputedStyle(circle).borderTopWidth) || 0;
    const middle = { x: c.left + c.width / 2, y: c.top + c.height / 2 };
    const img = logo?.querySelector('img') ?? null;
    const box = logo?.getBoundingClientRect();
    const corners = box
      ? [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]].map(([x, y]) => Math.hypot(x! - middle.x, y! - middle.y))
      : [];
    return {
      fill: getComputedStyle(circle).backgroundColor,
      middleX: middle.x,
      inner: c.width / 2 - ring,
      letter: document.querySelector('[data-testid="home-salon-mark-letter"]')?.textContent ?? null,
      ink: (() => {
        const letter = document.querySelector('[data-testid="home-salon-mark-letter"]');
        return letter ? getComputedStyle(letter).color : null;
      })(),
      logo: box ? { width: box.width, height: box.height, farthest: Math.max(...corners), loaded: Boolean(img?.complete && img.naturalWidth > 0) } : null,
    };
  });
}

test('the salon letter, then a wide logo whole on white, then a square one', async ({ page, mode }) => {
  const owner = await createOwner(mode, { businessName: 'Noor Beauty Lounge' });
  await ownerOn(page, mode, owner.email, owner.password);

  // No logo: the salon's first letter, not the owner's.
  const none = await mark(page);
  expect(none.letter).toBe('N');
  expect(none.logo).toBeNull();
  expect({ fill: none.fill, ink: none.ink }).toEqual(TONE[mode]);
  await snap(page, 'home-mark-none', mode);

  await setLogo(owner, WIDE);
  await page.reload();
  await expect.poll(async () => (await mark(page)).logo?.loaded ?? false).toBe(true);
  const wide = await mark(page);
  expect(wide.fill).toBe('rgb(255, 255, 255)');
  expect(wide.letter).toBeNull();
  // The whole wide logo inside the circle, in its own shape (3 : 1), not cut to a square.
  expect(wide.logo!.farthest).toBeLessThanOrEqual(wide.inner);
  expect(wide.logo!.width / wide.logo!.height).toBeGreaterThan(2.7);
  await snap(page, 'home-mark-wide', mode);

  await setLogo(owner, SQUARE);
  await page.reload();
  await expect.poll(async () => (await mark(page)).logo?.loaded ?? false).toBe(true);
  const square = await mark(page);
  expect(square.fill).toBe('rgb(255, 255, 255)');
  expect(square.logo!.farthest).toBeLessThanOrEqual(square.inner);
  expect(Math.abs(square.logo!.width - square.logo!.height)).toBeLessThanOrEqual(1);
  await snap(page, 'home-mark-square', mode);
});

test('every salon type shows its letter in its own colours, then its logo; Arabic and Urdu put it on the right', async ({ device, mode }) => {
  test.skip(mode !== 'gents', 'one run covers all four types');
  const types: SalonMode[] = ['gents', 'ladies', 'unisex', 'wellness'];
  for (const [i, type] of types.entries()) {
    const owner = await createOwner(type, { businessName: 'Noor Beauty Lounge' });
    // No logo yet: the letter on the type's tint, in its accent.
    const first = await device();
    await ownerOn(first, type, owner.email, owner.password);
    const none = await mark(first);
    expect(none.letter).toBe('N');
    expect({ fill: none.fill, ink: none.ink }).toEqual(TONE[type]);
    await first.screenshot({ path: `e2e-results/shots/${type}-home-mark-letter.png` });
    await first.context().close();

    await setLogo(owner, i % 2 ? SQUARE : WIDE);
    for (const language of ['en', 'ar', 'ur'] as const) {
      const page = await device();
      await page.addInitScript((code) => localStorage.setItem('settings.language', code), language);
      await ownerOn(page, type, owner.email, owner.password);
      await expect.poll(async () => (await mark(page)).logo?.loaded ?? false).toBe(true);
      const shown = await mark(page);
      expect(shown.fill).toBe('rgb(255, 255, 255)');
      expect(shown.logo!.farthest).toBeLessThanOrEqual(shown.inner);
      // Left in English, right in Arabic and Urdu.
      if (language === 'en') expect(shown.middleX).toBeLessThan(195);
      else expect(shown.middleX).toBeGreaterThan(195);
      await page.screenshot({ path: `e2e-results/shots/${type}-home-mark-${language}.png` });
      await page.context().close();
    }
  }
});
