/**
 * Turning billing on (still-open brief of 29 Nov 2026, Part 2.5), without switching it: the browser tests run with
 * billing on for everyone, and the brief asks for this to be tried without switching billing on for real. The page is
 * told billing is off (only the reading of that one setting is changed, in this browser), and before anything is done
 * the console names the salons that would lose access today, as the server counts them; 14 days' notice is the
 * default; "Switch on now" waits for BILLING typed. Cancel leaves everything as it was. The switch itself, both ways,
 * is checked in the database tests (supabase/tests/109_billing_on_notice.test.sql), which undo it.
 */
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';

import { admin, createOwner, dubaiDate, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test('turning billing on first says who would lose access today, and needs BILLING to do it now', async ({ page, mode }) => {
  test.skip(mode === 'ladies', 'one billing switch for the whole platform: looked at once');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  // A salon with no time left: one of those that would stop.
  await createOwner(mode, { plan: false });

  await page.route('**/rest/v1/platform_settings?**', async (route) => {
    const response = await route.fetch();
    const body: unknown = await response.json();
    const off = (r: Record<string, unknown>) => ('billing_enabled' in r ? { ...r, billing_enabled: false } : r);
    await route.fulfill({ response, json: Array.isArray(body) ? body.map(off) : off(body as Record<string, unknown>) });
  });
  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=settings');
  await id(page, 'console-billing-switch').click();

  await expect(id(page, 'console-billing-lose')).toContainText(/^[\d,]+ salons? will lose access today: /, { timeout: 30_000 });
  const shown = Number((await id(page, 'console-billing-lose').innerText()).match(/^([\d,]+)/)![1]!.replace(/,/g, ''));
  expect(shown).toBeGreaterThan(0);
  const until = format(parseISO(dubaiDate(14)), 'd MMM yyyy');
  await expect(page.getByText(`Each of these salons gets free time until ${until}`, { exact: false })).toBeVisible();

  await page.getByRole('tab', { name: 'Switch on now' }).click();
  await expect(id(page, 'console-billing-yes')).toBeDisabled();
  await id(page, 'console-billing-type').fill('billing');
  await expect(id(page, 'console-billing-yes')).toBeDisabled();
  await id(page, 'console-billing-type').fill('BILLING');
  await expect(id(page, 'console-billing-yes')).toBeEnabled();

  // Cancel: nothing changes.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(id(page, 'console-billing-switch')).toBeVisible();
  const { data } = await admin.from('platform_settings').select('billing_enabled').eq('id', true).single();
  expect(data!.billing_enabled).toBe(true);
});
