/**
 * Home names cash days that were never closed (the owner's answers to the A-to-Z report, 14 Dec 2026): the Expected Cash
 * card says it includes earlier days and when the drawer was last counted, and "Needs attention" names a day older than
 * the last week, with how many more after it.
 */
import { admin, createOwner, dubaiDate, sellCustom, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

/** A cash sale moved to `daysAgo` days before today (Dubai), as 24-books-reports does. */
async function cashOn(owner: Owner, daysAgo: number, cash: number): Promise<string> {
  const day = dubaiDate(-daysAgo);
  const sold = await sellCustom(owner.client, owner, { cash });
  for (const q of [
    admin.from('sales').update({ business_date: day }).eq('id', sold.sale_id),
    admin.from('journal_entries').update({ business_date: day }).eq('source_id', sold.sale_id),
  ]) {
    const { error } = await q;
    if (error) throw error;
  }
  return day;
}

/** "Sat 3 Oct" as Home writes it in English, with the year when it is not this year's. A day of the last week never has
 *  the year (pass `lastWeek`): on 1 January "Wed 30 Dec" is clear without it. */
function label(day: string, lastWeek = false): string {
  const year = !lastWeek && day.slice(0, 4) !== dubaiDate().slice(0, 4);
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })
    .format(new Date(`${day}T00:00:00Z`))
    .replace(/,/g, '');
}

test('Home says the expected cash includes earlier days, and names an old day that was never closed', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  // Counted and closed 31 days ago; cash 30 and 20 days ago (older than the last week) and 2 days ago, never closed.
  const counted = await cashOn(owner, 31, 5_000);
  const count = await owner.client.rpc('submit_cash_count', {
    p: { branch_id: owner.branchId, business_date: counted, counted_cash_minor: 5_000, submit: true, drawer_closed_confirmed: true },
  });
  if (count.error) throw count.error;
  const close = await owner.client.rpc('approve_cash_closing', { p_id: (count.data as { id: string }).id });
  if (close.error) throw close.error;
  const oldest = await cashOn(owner, 30, 2_000);
  await cashOn(owner, 20, 1_500);
  const recent = await cashOn(owner, 2, 1_000);

  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'kpi-expected-cash-sub')).toHaveText('What the drawer should hold now');
  // One short line, also on a phone (owner, 30 Dec 2026).
  await page.setViewportSize({ width: 360, height: 740 });
  expect((await id(page, 'kpi-expected-cash-sub').boundingBox())!.height).toBeLessThanOrEqual(20);
  await id(page, 'home-cash-note').click();
  await expect(id(page, 'home-cash-notes')).toContainText(`Includes earlier days · last count ${label(counted).replace(/ /g, '\u00a0')}`);
  // Leaves the sheet of the "?".
  await page.goto('/');
  await expect(id(page, 'attention-unclosed-older')).toContainText(`${label(oldest)} and 1 more day were not closed`);
  await expect(id(page, `attention-unclosed-${recent}`)).toContainText(`${label(recent, true)} was not closed`);
  await id(page, 'attention-unclosed-older-action').click();
  await expect(page).toHaveURL(new RegExp(`/cash-closing/${oldest}$`));
});
