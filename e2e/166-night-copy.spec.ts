/**
 * Console → "Nightly Copy" (owner, 2 Jan 2027): before it is switched on (the real answer), a good week, a failed night
 * with a key that ends soon, and the pause. In every language; with E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits } from './support/petSalon';
import { salon7 } from './support/salon7';
import { id, ownerOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = ['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const;
test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(300_000);

const DAY = 86_400_000;
const first = Date.parse('2027-02-20T01:15:00Z');
const at = (back: number) => new Date(first - back * DAY).toISOString();
const day = (from: number) => new Date(Date.now() + from * DAY).toISOString().slice(0, 10);
const nights = Array.from({ length: 31 }, (_, i) => ({ id: `n${i}`, started_at: at(i), state: 'good', by_hand: i === 30, why: null as string | null, deleted_at: i > 28 ? at(i - 29) : null }));
const GOOD = {
  on: true, paused_until: null as string | null, key_ends_on: day(340), used_mb: 84, warn_mb: 200, limit_mb: 500, stop_mb: 400, peak_mb: 101, traffic_mb: 352, traffic_limit_mb: 5000, stored: 29, oldest: at(28).slice(0, 10),
  last: { at: at(0).replace('01:15', '01:16'), tables: 208, rows: 15840, parts: 3, mb: 2.6, outside: 'told' }, nights,
};
const STATES = {
  good: GOOD,
  failed: { ...GOOD, key_ends_on: day(9), nights: [{ ...nights[0]!, id: 'f', state: 'failed', why: 'the store answered 401 (open)' }, ...nights.slice(1)], last: { ...GOOD.last, at: at(1) } },
  paused: { ...GOOD, paused_until: new Date(Date.now() + 2 * 3_600_000).toISOString() },
};

async function picture(page: Page, name: string) {
  const card = id(page, 'console-night');
  await expect(id(page, 'console-night-space')).toBeVisible({ timeout: 30_000 });
  await card.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await expectFits(page, name);
  if (!shots) return;
  await page.waitForTimeout(400);
  await card.screenshot({ path: `e2e-results/shots/${name}.png` });
}

test('the Console shows the nightly copy', async ({ page, mode }) => {
  const s = await salon7(mode);
  await makePlatformAdmin(s.owner.email);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  const real = page.waitForResponse('**/rest/v1/rpc/admin_night_copies*');
  await page.goto('/console');
  const answer = await real;
  expect(answer.status()).toBe(200);
  expect((await answer.json()) as object).toMatchObject({ on: false, stored: 0, last: null, warn_mb: 200 });
  await picture(page, `night-${mode}-off-en`);
  await expect(id(page, 'console-night-now')).toHaveCount(0);

  let state: keyof typeof STATES = 'good';
  await page.route('**/rest/v1/rpc/admin_night_copies*', (r) => r.fulfill({ json: STATES[state] }));
  for (const lang of LANGS) {
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    for (state of ['good', 'failed', 'paused'] as const) {
      if (state === 'paused' && lang !== 'en') continue;
      await page.goto('/console');
      await picture(page, `night-${mode}-${state}-${lang}`);
    }
  }
});
