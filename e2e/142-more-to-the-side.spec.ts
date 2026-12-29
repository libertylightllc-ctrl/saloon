/**
 * Rows that go on to the side (owner's layout brief, 28 Dec 2026): the round arrow only where there is more, tabs on a
 * second line on a computer, and the calendar's name buttons. With E2E_SHOTS=1 it also keeps pictures for review.
 */
import type { Locator, Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { countDay, soldOn } from './support/azCheck';
import { expect, test } from './support/fixtures';
import { ok, petSalon, visit } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { id, idStarts, ownerOn, pickPerson, queueView, shownPerson, staffOn, tab } from './support/ui';

const height = 844;
test.use({ viewport: { width: 390, height } });

const MORE = ['Mariam', 'Khalid', 'Noura', 'Yousef', 'Salma', 'Hamdan'];

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS !== '1') return;
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `e2e-results/shots/c-${name}.png` });
}

/** Fully on the screen, and not under an arrow. */
async function inFullView(page: Page, item: Locator) {
  await expect
    .poll(async () => {
      const box = (await item.boundingBox())!;
      // All arrows in one moment: one that goes away while the row moves must not be waited for.
      const arrows = await page.getByTestId(/^scroll-(before|after)$/).evaluateAll((all) => all.map((a) => {
        const { x, y, width, height: tall } = a.getBoundingClientRect();
        return { x, y, width, height: tall };
      }));
      const level = arrows.filter((a) => a.y < box.y + box.height && box.y < a.y + a.height);
      return box.x >= 0 && box.x + box.width <= page.viewportSize()!.width && level.every((a) => a.x + a.width <= box.x + 1 || box.x + box.width <= a.x + 1);
    })
    .toBe(true);
}

async function speak(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
}

/** Eight people; tomorrow Adam has two bookings, "any" one and Yousef one, and Sara none. */
async function team(s: Salon7) {
  const rows = ok(
    await admin
      .from('employees')
      .insert(MORE.map((full_name) => ({ business_id: s.owner.businessId, branch_id: s.owner.branchId, full_name, role_title: 'staff' })))
      .select('id, full_name'),
  )!;
  const yousef = rows.find((r) => r.full_name === 'Yousef')!.id as string;
  const day = dubaiDate(1);
  const at = (time: string, employee_id: string | null, customer_name: string) => ({
    business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name, employee_id, status: 'booked', source: 'phone',
    scheduled_at: `${day}T${time}:00+04:00`, duration_min: 60, business_date: day,
  });
  ok(await admin.from('appointments').insert([at('11:00', s.adamId, 'Rana Booker'), at('14:00', s.adamId, 'Omar Naser'), at('12:00', null, 'Lina Haddad'), at('13:00', yousef, 'Maya Saleh')]).select('id'));
}

for (const lang of ['en', 'ar', 'ur'] as const) {
  test(`the calendar: a button for each person with their bookings, and the arrow: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode);
    await team(s);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/');
    await tab(page, 'queue');
    await queueView(page, 'calendar');
    await expect(id(page, 'calendar-people')).toBeVisible({ timeout: 30_000 });
    await id(page, 'calendar-next-day').click();

    // Not on someone without a booking. "Any" has one: it stands first, before the people (owner, 28 Dec 2026).
    const chosen = shownPerson(page);
    await expect(chosen).toHaveAttribute('data-testid', 'calendar-who-any');
    const count = async (who: Locator) => Number((await who.getAttribute('aria-label'))?.match(/(\d+)\D*$/)?.[1]);
    expect(await count(chosen)).toBe(1);
    await expect.poll(() => count(id(page, `calendar-who-${s.adamId}`))).toBe(2);
    await inFullView(page, chosen);
    // Who has bookings comes first, then the others.
    await expect
      .poll(async () => (await idStarts(page, 'calendar-who-').evaluateAll((all) => all.map((w) => w.getAttribute('aria-label')?.match(/(\d+)\D*$/)?.[1] ?? '?'))).join(' '))
      .toMatch(/^[12] [12] [12]( 0)+$/);
    await expect(id(page, 'scroll-after')).toHaveCount(1);
    await shot(page, `calendar-${mode}-${lang}-390`);

    // The arrow moves the names, then shows on the other side too; at the end only there.
    await id(page, 'scroll-after').click();
    await expect(id(page, 'scroll-before')).toHaveCount(1);
    await page.waitForTimeout(500);
    await shot(page, `calendar-moved-${mode}-${lang}-390`);
    for (let i = 0; i < 6 && (await id(page, 'scroll-after').count()); i++) {
      await id(page, 'scroll-after').click();
      await page.waitForTimeout(500);
    }
    await expect(id(page, 'scroll-after')).toHaveCount(0);
    await inFullView(page, idStarts(page, 'calendar-who-').last());

    // The person stays when the day changes, bookings or not.
    await pickPerson(page, 'Yousef');
    await inFullView(page, shownPerson(page));
    await id(page, 'calendar-next-day').click();
    await expect(shownPerson(page)).toContainText('Yousef');
    expect(await count(shownPerson(page))).toBe(0);

    await id(page, 'calendar-prev-day').click();
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(id(page, `cal-col-${s.adamId}`)).toBeVisible();
      await expect(id(page, 'calendar-people')).toHaveCount(0);
      if (width === 1024) {
        await expect(id(page, 'scroll-after')).toHaveCount(1);
        await id(page, 'scroll-after').click();
        await expect(id(page, 'scroll-before')).toHaveCount(1);
        await page.waitForTimeout(500);
        // The times stay where they were.
        const times = (await id(page, 'cal-times').boundingBox())!;
        const box = (await id(page, 'queue-calendar').boundingBox())!;
        expect(Math.abs(lang === 'en' ? times.x - box.x : times.x + times.width - box.x - box.width)).toBeLessThanOrEqual(2);
      }
      await shot(page, `calendar-wide-${mode}-${lang}-${width}`);
    }
  });

  test(`the reports and the queue: every tab can be read: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode);
    await team(s);
    for (const ago of [2, 1]) await countDay(s.owner, await soldOn(s.owner, ago, { cash: 12_000 * ago }));
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    // A phone: opens on a tab far along the row, in full view.
    await page.goto('/reports?type=leave');
    await expect(id(page, 'report-type-leave')).toBeVisible({ timeout: 30_000 });
    await inFullView(page, id(page, 'report-type-leave'));
    await expect(id(page, 'scroll-before').first()).toBeVisible();
    await shot(page, `reports-leave-${mode}-${lang}-390`);
    await page.goto('/reports?type=closing');
    await expect(id(page, 'report-table')).toBeVisible({ timeout: 30_000 });
    await inFullView(page, id(page, 'report-type-closing'));
    await shot(page, `reports-closing-${mode}-${lang}-390`);
    await id(page, 'report-table').evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await expect(id(page, 'scroll-after').last()).toBeInViewport();
    await shot(page, `reports-table-${mode}-${lang}-390`);

    // A computer: all of them, on two lines if need be, and nothing to scroll.
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => idStarts(page, 'report-type-').evaluateAll((els, w) => els.length > 5 && els.every((el) => {
          const box = el.getBoundingClientRect();
          return box.left >= 0 && box.right <= w && el.scrollWidth <= el.clientWidth + 1;
        }), width))
        .toBe(true);
      await id(page, 'report-table').evaluate((el) => el.scrollIntoView({ block: 'start', inline: 'nearest' }));
      await shot(page, `reports-table-${mode}-${lang}-${width}`);
      await id(page, 'report-type-closing').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await shot(page, `reports-closing-${mode}-${lang}-${width}`);
    }

    // The status row is there on a day with visits (owner, 30 Dec 2026).
    const day = dubaiDate();
    ok(
      await admin
        .from('appointments')
        .insert({
          business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Rana Booker', employee_id: s.adamId, status: 'booked',
          source: 'phone', scheduled_at: `${day}T23:30:00+04:00`, duration_min: 20, business_date: day,
        })
        .select('id'),
    );
    await page.setViewportSize({ width: 390, height });
    await page.goto('/');
    await tab(page, 'queue');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(id(page, 'queue-filter-cancelled')).toBeVisible();
    await shot(page, `queue-${mode}-${lang}-1440`);
    await page.setViewportSize({ width: 390, height });
    await id(page, 'queue-filter-no_show').click();
    await inFullView(page, id(page, 'queue-filter-no_show'));
    await shot(page, `queue-${mode}-${lang}-390`);
  });
}

test('a stylist opens on their own day, also when it is empty', async ({ page, mode }) => {
  const s = await salon7(mode);
  await team(s);
  await staffOn(page, mode, s.owner.code, s.sara.username, s.sara.password);
  await tab(page, 'queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  // Sara has none that day: still her own day, with a line that says so.
  await expect(shownPerson(page)).toContainText('Sara');
  await inFullView(page, shownPerson(page));
  await expect(id(page, 'calendar-none-mine')).toBeVisible();
  await expect(id(page, `cal-body-${s.saraId}`)).toBeVisible();
  await shot(page, `calendar-stylist-${mode}-en-390`);
  await pickPerson(page, 'Adam');
  await expect(id(page, 'calendar-none-mine')).toHaveCount(0);
});

for (const lang of ['en', 'ar'] as const) {
  test(`a computer: the calendar opens on the first person with a booking: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(150_000);
    const s = await salon7(mode);
    for (const name of ['Bina', 'Dana', 'Farah', 'Huda', 'Khalid', 'Mona', 'Noura']) ok(await admin.from('employees').insert({ business_id: s.owner.businessId, branch_id: s.owner.branchId, full_name: name, role_title: 'staff' }).select('id'));
    const zain = ok(await admin.from('employees').insert({ business_id: s.owner.businessId, branch_id: s.owner.branchId, full_name: 'Zain', role_title: 'staff' }).select('id').single())!.id as string;
    const day = dubaiDate(0);
    ok(await admin.from('appointments').insert({ business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Rana', employee_id: zain, status: 'booked', source: 'app', scheduled_at: `${day}T21:00:00+04:00`, business_date: day, duration_min: 60 }).select('id'));
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/');
    await tab(page, 'queue');
    await queueView(page, 'calendar');
    await expect(id(page, 'calendar-people')).toBeVisible({ timeout: 30_000 });
    await page.setViewportSize({ width: 1024, height: 860 });
    await expect(id(page, `cal-col-${zain}`)).toBeInViewport({ ratio: 0.1, timeout: 30_000 });
    await expect(id(page, 'scroll-before')).toHaveCount(1);
    // It stays where someone moves it.
    await id(page, 'scroll-before').click();
    await expect(id(page, 'scroll-after')).toHaveCount(1);
    await page.waitForTimeout(1500);
    await expect(id(page, 'scroll-after')).toHaveCount(1);
  });
}

test('a pet salon: the calendar', async ({ page, mode }) => {
  test.skip(mode !== 'gents', 'one look');
  const s = await petSalon();
  await visit(s, { pets: [{ pet_id: s.bella, employee_id: s.groomerId, bather_id: s.batherId }], kind: 'booking', at: `${dubaiDate(1)}T10:00:00+04:00` });
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  await expect(shownPerson(page)).toContainText('1');
  await shot(page, 'calendar-pets-en-390');
  await page.goto('/reports?type=leave');
  await inFullView(page, id(page, 'report-type-leave'));
  await shot(page, 'reports-leave-pets-en-390');
});

test('the field someone types in: one clear coloured border, and no second box inside', async ({ page, mode }) => {
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  const accent = (css: string) => css.match(/\d+/g)!.slice(0, 3).map(Number);
  /** Contrast with white. */
  const contrast = (css: string) => {
    const [r, g, b] = accent(css).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
  };
  // The browser draws its own box at any width, also 0: only the style "none" is no box.
  const look = (el: Locator) => el.evaluate((n) => { const c = getComputedStyle(n); return { width: parseFloat(c.borderTopWidth), color: c.borderTopColor, box: c.outlineStyle !== 'none' }; });
  await page.goto('/customers');
  const search = id(page, 'customers-search');
  await expect(search).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'customers-search-ring')).toHaveCount(0);
  // With the keyboard, as someone without a mouse comes to it.
  await search.focus();
  const ring = await look(id(page, 'customers-search-ring'));
  expect([ring.width, contrast(ring.color) >= 3, (await look(search)).box]).toEqual([2, true, false]);
  if (process.env.E2E_SHOTS === '1') await page.screenshot({ path: `e2e-results/shots/c-field-search-${mode}-390.png` });
  await page.goto('/customers/form');
  const field = page.getByRole('textbox').first();
  await expect(field).toBeVisible({ timeout: 30_000 });
  await field.blur();
  // Nothing moves: the text's place under its own label, and the height of the whole field, so what is below stays too.
  // Not its place on the page, which may still be loading.
  const place = () => field.evaluate((n) => { const all = n.parentElement!.parentElement!.getBoundingClientRect(); return [n.getBoundingClientRect().top - all.top, all.height]; });
  const before = await place();
  await field.focus();
  const line = await look(field.locator('xpath=../*[last()]'));
  expect([line.width, contrast(line.color) >= 3, (await look(field)).box]).toEqual([2, true, false]);
  expect(await place()).toEqual(before);
  if (process.env.E2E_SHOTS === '1') await page.screenshot({ path: `e2e-results/shots/c-field-form-${mode}-390.png` });
});

for (const lang of ['en', 'ar'] as const) {
  test(`the keyboard goes through the days: none of them ends under an arrow: ${lang}`, async ({ page, mode }) => {
    const s = await salon7(mode);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/expenses/new');
    const today = page.getByTestId(`date-${dubaiDate(0)}`).first();
    await expect(today).toBeVisible({ timeout: 30_000 });
    await inFullView(page, today);
    await today.focus();
    for (let back = 1; back <= 13; back += 1) {
      await page.keyboard.press('Shift+Tab');
      const day = page.getByTestId(`date-${dubaiDate(-back)}`).first();
      await expect(day).toBeFocused();
      await inFullView(page, day);
    }
    // The first day of all: chosen by the keyboard.
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(`date-${dubaiDate(-13)}`).first()).toHaveAttribute('aria-pressed', 'true');
  });
}
