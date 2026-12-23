/** Bring Your Data (Release 5): made-up files for the tests, choosing one, and going through the steps. */
import type { Page } from '@playwright/test';

import { makeXlsx, type XlsxCell } from '../../src/features/import/xlsxFixture';
import { expect } from './fixtures';
import { id } from './ui';

export const HUB = '/settings/bring-data';
export const DO_IT = `${HUB}/import`;

export const xlsx = (rows: readonly (readonly XlsxCell[])[]) => Buffer.from(makeXlsx(rows));
export const csv = (rows: readonly (readonly (string | number)[])[]) => Buffer.from(rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'), 'utf8');
/** Invented people; the numbers follow a pattern no network gives out. */
export const people = (n: number, word = 'Sample') => [['Name', 'Phone', 'Notes'], ...Array.from({ length: n }, (_, i) => [`${word} ${String(i + 1).padStart(4, '0')}`, `+971 50 000 ${String(1000 + i)}`, ''])];

/** Taps a button that opens the phone's own file window, and gives it this file. */
export async function give(page: Page, button: string, name: string, buffer: Buffer) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), id(page, button).click()]);
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer });
}
/** The file, its columns as Saloqo guessed them, and the check. */
export async function toCheck(page: Page, name: string, buffer: Buffer, before?: (p: Page) => Promise<void>) {
  await give(page, 'import-file', name, buffer);
  await expect(id(page, 'import-found')).toBeVisible();
  await id(page, 'import-continue').click();
  await expect(id(page, 'import-column-0')).toBeVisible();
  await before?.(page);
  await id(page, 'import-continue').click();
}
export async function importAll(page: Page) {
  await expect(id(page, 'import-start')).toBeEnabled({ timeout: 30_000 });
  await id(page, 'import-start').click();
  await expect(id(page, 'import-counts')).toBeVisible({ timeout: 60_000 });
}
/** Nothing wider than the screen, no button cut off at its side, and no words wider than their button. */
export async function expectFits(page: Page, where: string) {
  const wrong = await page.evaluate(() => {
    const w = window.innerWidth;
    const cut = [...document.querySelectorAll('[role="button"],[role="tab"],[role="radio"],[role="checkbox"],input')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!(r.width > 0) || (r.left >= -1 && r.right <= w + 1) || e.closest('[aria-hidden="true"]')) return false;
      for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
      return true;
    });
    for (const b of document.querySelectorAll('[role="button"]')) {
      const box = b.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(b);
      const r = words.getBoundingClientRect();
      if (box.width > 0 && !b.closest('[aria-hidden="true"]') && (r.left < box.left - 1 || r.right > box.right + 1)) cut.push(b);
    }
    return { over: Math.max(0, document.documentElement.scrollWidth - w), cut: cut.map((e) => e.getAttribute('data-testid') ?? (e as HTMLElement).innerText.slice(0, 30)) };
  });
  expect([where, wrong]).toEqual([where, { over: 0, cut: [] }]);
}
