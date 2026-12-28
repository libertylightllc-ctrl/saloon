/**
 * A row that goes on to the side reads its real place itself (safeguard, 28 Dec 2026): after loading, after a new size and
 * when an arrow is tapped its arrows are right, even when the browser never tells it that it moved. And a moment later at
 * any other time; and a tapped arrow moves the row also when the browser's smooth slide never starts.
 */
import type { Page } from '@playwright/test';

import { createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn } from './support/ui';

test.use({ viewport: { width: 390, height: 844 } });

/** The row of days, moved without a word to the app. */
const moveTo = (page: Page, where: 'start' | 'end') =>
  idStarts(page, 'date-').first().evaluate((day, to) => {
    let row = day as HTMLElement;
    while (!/auto|scroll/.test(getComputedStyle(row).overflowX)) row = row.parentElement!;
    const way = getComputedStyle(row).direction === 'rtl' ? -1 : 1;
    row.scrollLeft = to === 'start' ? 0 : way * row.scrollWidth;
  }, where);

const arrows = async (page: Page, before: number, after: number) => {
  await expect(id(page, 'scroll-before')).toHaveCount(before);
  await expect(id(page, 'scroll-after')).toHaveCount(after);
};

for (const lang of ['en', 'ar'] as const) {
  test(`the arrows are right although the browser says nothing: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode);
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    // From now on no page hears that something was scrolled.
    await page.addInitScript(() => window.addEventListener('scroll', (e) => e.stopImmediatePropagation(), true));

    // After loading: it opens on today, at the end.
    await page.goto('/attendance');
    await expect(idStarts(page, 'date-').last()).toBeInViewport({ timeout: 30_000 });
    await arrows(page, 1, 0);

    // A tap on an arrow that is no longer right: it goes, and the other one comes.
    await moveTo(page, 'start');
    await id(page, 'scroll-before').click();
    await arrows(page, 0, 1);
    await idStarts(page, 'date-').first().click({ timeout: 5_000 });

    // A tap that moves the row, then the way back.
    await id(page, 'scroll-after').click();
    await expect(id(page, 'scroll-before')).toHaveCount(1);

    // After a new size.
    await moveTo(page, 'start');
    await page.setViewportSize({ width: 430, height: 844 });
    await expect.poll(async () => {
      const day = (await idStarts(page, 'date-').first().boundingBox())!;
      const arrow = await id(page, 'scroll-before').count();
      return arrow === 0 && day.width > 0;
    }).toBe(true);
    await expect(id(page, 'scroll-after')).toHaveCount(1);

    // Moved by something else, long after loading: the arrow does not stay over the first day.
    await page.waitForTimeout(1_500);
    await moveTo(page, 'end');
    await arrows(page, 1, 0);
    await page.waitForTimeout(1_500);
    await idStarts(page, 'date-').first().click({ timeout: 5_000 });
    await arrows(page, 0, 1);
  });

  test(`not even a wrong arrow covers a day: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode);
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.addInitScript(() => window.addEventListener('scroll', (e) => e.stopImmediatePropagation(), true));
    await page.goto('/attendance');
    await expect(idStarts(page, 'date-').last()).toBeInViewport({ timeout: 30_000 });
    await arrows(page, 1, 0);
    await page.waitForTimeout(1_500);
    // In one breath: the row goes back to its start and the arrow is still there, wrong. The first day can be tapped.
    const seen = await idStarts(page, 'date-').first().evaluate((day) => {
      let row = day as HTMLElement;
      while (!/auto|scroll/.test(getComputedStyle(row).overflowX)) row = row.parentElement!;
      row.scrollLeft = 0;
      const own = day.getBoundingClientRect();
      const wrong = document.querySelector('[data-testid="scroll-before"]')!.getBoundingClientRect();
      const hit = [0.1, 0.5, 0.9].every((part) => day.contains(document.elementFromPoint(own.left + own.width * part, own.top + own.height / 2)));
      return { hit, apart: wrong.right <= row.getBoundingClientRect().left || wrong.left >= row.getBoundingClientRect().right };
    });
    expect(seen).toEqual({ hit: true, apart: true });
  });

  test(`a tapped arrow moves the row although the smooth slide never starts: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode);
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.addInitScript(() => {
      const scroll = Element.prototype.scroll as (this: Element, to: ScrollToOptions) => void;
      Element.prototype.scroll = function (this: Element, to: ScrollToOptions) {
        if (to.behavior !== 'smooth') scroll.call(this, to);
      } as typeof Element.prototype.scroll;
    });
    await page.goto('/attendance');
    await expect(idStarts(page, 'date-').last()).toBeInViewport({ timeout: 30_000 });
    await arrows(page, 1, 0);
    await id(page, 'scroll-before').click();
    await expect(id(page, 'scroll-after')).toHaveCount(1, { timeout: 2_000 });
  });
}
