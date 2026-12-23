/** Review pictures of Bring Your Data (only in the CI commit): two widths, seven languages. Every person is invented. */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, makePlatformAdmin } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { csv, DO_IT, expectFits, give, HUB, importAll, xlsx } from './support/imports';
import { id, idStarts, ownerOn, staffOn } from './support/ui';

test.skip(process.env.E2E_SHOTS !== '1', 'review pictures only');

for (const lang of ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt']) {
  test(`pictures ${lang}`, async ({ page, browser, mode }) => {
    test.setTimeout(900_000);
    const wrong: string[] = [];
    const owner = await createOwner(mode, { businessName: mode === 'gents' ? 'Al Barsha Gents' : 'Jumeirah Ladies Salon & Spa' });
    await admin.from('branches').update({ name: mode === 'gents' ? 'Al Barsha' : 'Jumeirah' }).eq('id', owner.branchId);
    const staff = await createStaff(owner, 'staff', { name: mode === 'gents' ? 'Bilal' : 'Aisha' });
    const platform = await createOwner(mode);
    await makePlatformAdmin(platform.email);
    await admin.from('customers').insert({ business_id: owner.businessId, name: 'Rania Karim', phone: '+971 50 000 0001' });
    const service = SERVICE[mode].name;
    const day = dubaiDate(3);
    const clients = xlsx([
      ['Client', 'Mobile number', 'Email', 'Date of birth', 'Tags', 'Accepts marketing', 'Card number', 'Allergies'],
      ['Lina Karim', '+971 50 000 0001', 'lina@example.com', '03/04/1990', 'VIP', 'Yes', '', ''],
      ['Omar Sample', { raw: '9.71E+11' }, '', '04/05/1988', '', 'No', '', ''],
      ['نورة مثال', '+971 50 000 0003', 'noura@example.com', '', 'Bride', 'Yes', '4111 1111 1111 1111', 'Latex'],
      ['Huda Sample', '12', '', '', '', '', '', ''],
      ['Salma Sample', '+971 50 000 0005', 'salma@example.com', '', 'VIP, Bride', '', '', ''],
      [null, '+971 50 000 0009', null, null, null, null, null, null],
    ]);
    const visits = csv([
      ['Client', 'Mobile', 'Appointment date', 'Time', 'Service', 'Team member', 'Price'],
      ['Salma Sample', '+971 50 000 0005', day, '12:00', 'Head rub', 'Aishah', '60'],
      ['Salma Sample', '+971 50 000 0005', '2025-03-24', '17:30', 'Colour', 'Aishah', '120'],
      ['Salma Sample', '+971 50 000 0005', '2024-11-02', '10:00', 'Cut', 'Aishah', '80'],
    ]);

    let width = 390;
    const snap = async (p: Page, name: string, at?: string) => {
      if (at) await id(p, at).first().evaluate((el) => el.scrollIntoView({ block: el.getAttribute('data-testid') === 'home-setup-bring' ? 'center' : 'start' })).catch(() => wrong.push(`${name} ${lang} ${width}: no ${at}`));
      await p.waitForTimeout(700);
      await expectFits(p, `${name} ${lang} ${width}`).catch((e) => wrong.push(String(e).slice(0, 400)));
      await p.screenshot({ path: `shots-out/${mode}/${name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
    };
    const look = async (p: Page, name: string, path: string, wait: string, at?: string) => {
      await p.goto(path);
      await expect(id(p, wait).first()).toBeVisible({ timeout: 30_000 }).catch(() => wrong.push(`${name} ${lang} ${width}: no ${wait}`));
      await snap(p, name, at);
    };
    const both = async (p: Page, run: () => Promise<void>) => {
      for (width of [390, 320]) {
        await p.setViewportSize({ width, height: width === 390 ? 844 : 700 });
        await run();
      }
    };
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    const steps = async () => {
      await page.goto(DO_IT);
      await expect(id(page, 'import-source')).toBeVisible();
      await id(page, 'import-source-fresha').click();
      await snap(page, 'choose');
      await give(page, 'import-file', 'clients.xlsx', clients);
      await expect(id(page, 'import-found')).toBeVisible();
      await snap(page, 'found', 'import-found');
      await id(page, 'import-continue').click();
      await expect(id(page, 'import-column-0')).toBeVisible();
      await snap(page, 'match');
      await id(page, 'import-column-0').click();
      await expect(id(page, 'import-field')).toBeVisible();
      await snap(page, 'match-choose');
      await id(page, 'import-field-name').click();
      await id(page, 'import-order-dmy').click();
      await snap(page, 'match-dates', 'import-order');
      await id(page, 'import-offers-ok').click();
      await snap(page, 'match-phones', 'import-phones');
      await id(page, 'import-continue').click();
      await expect(id(page, 'import-ask-person')).toBeVisible();
      await snap(page, 'check');
      await snap(page, 'check-questions', 'import-ask-value');
      await snap(page, 'check-out', 'import-out');
    };
    await both(page, async () => {
      if (width === 390) await look(page, 'home', '/', 'home-setup-bring', 'home-setup-bring');
      await look(page, 'hub', HUB, 'bring-self');
      await steps();
    });
    // Imported once, at the last width's check.
    await id(page, 'import-q-person-1-new').click();
    await id(page, 'import-all-value-without').click();
    await importAll(page);
    await page.waitForTimeout(1500);
    await both(page, () => snap(page, 'done'));
    await id(page, 'import-another').click();
    await give(page, 'import-file', 'appointments.csv', visits);
    await id(page, 'import-continue').click();
    await id(page, 'import-continue').click();
    await expect(id(page, 'import-name-services-0')).toBeVisible();
    await both(page, () => snap(page, 'names'));
    await id(page, 'import-name-services-0').click();
    await id(page, `import-pick-${service}`).click();
    await id(page, 'import-name-staff-0').click();
    await id(page, `import-pick-${staff.name}`).click();
    await id(page, 'import-continue').click();
    await expect(id(page, 'import-start')).toBeVisible({ timeout: 30_000 });
    await importAll(page);

    // The team's way.
    await page.goto(`${HUB}/team`);
    await give(page, 'team-file', 'clients.csv', csv([['Name', 'Phone'], ['Dana Sample', '+971 50 000 0061']]));
    await id(page, 'team-note').fill('Customers only, please.');
    await id(page, 'team-note').blur();
    await both(page, () => snap(page, 'team'));
    await id(page, 'team-consent').click();
    await id(page, 'team-send').click();
    await expect(id(page, 'bring-file-waiting')).toBeVisible();
    const team = await (await browser.newContext()).newPage();
    await ownerOn(team, mode, platform.email, platform.password);
    if (lang === 'en' || lang === 'ar') {
      await team.evaluate((l) => localStorage.setItem('settings.language', l), lang);
      await both(team, () => look(team, 'console', '/console?tab=imports', `console-import-${owner.code}`));
    } else await team.goto('/console?tab=imports');
    const card = id(team, `console-import-${owner.code}`).first();
    await card.getByTestId('console-import-open').click();
    await expect(id(team, 'import-found')).toBeVisible();
    if (lang === 'en' || lang === 'ar') await both(team, () => snap(team, 'console-file'));

    const { data: her } = await admin.from('customers').select('id').eq('business_id', owner.businessId).eq('name', 'Salma Sample').single();
    await admin.from('customers').update({ birthday: '1904-04-23', allergies: 'Latex' }).eq('id', her!.id);
    const { data: done } = await admin.from('imports').select('id, kind').eq('business_id', owner.businessId);
    const past = done!.find((i) => i.kind === 'customers')!.id;
    await both(page, async () => {
      await look(page, 'hub-files', HUB, 'bring-files', 'bring-files');
      await id(page, 'bring-file-working').click();
      await expect(id(page, 'bring-opened-by')).toBeVisible();
      await snap(page, 'file-sheet');
      await look(page, 'customer', `/customers/${her!.id}`, 'customer-boxes', 'customer-boxes');
      await snap(page, 'customer-old', 'customer-old-visits');
      await look(page, 'customer-form', `/customers/form?id=${her!.id}`, 'field-birthday-day', 'field-email');
      await page.goto('/queue');
      await id(page, 'queue-view-list').click();
      await id(page, 'queue-day-week').click();
      await expect(idStarts(page, 'queue-row-').first()).toBeVisible();
      await snap(page, 'queue');
      await look(page, 'past', `${HUB}/${past}`, 'import-undo');
      await id(page, 'import-undo').click();
      await expect(id(page, 'import-undo-yes')).toBeVisible();
      await snap(page, 'undo');
      await look(page, 'help', '/help/import-fresha', 'help-short');
    });
    const phone = await (await browser.newContext()).newPage();
    await staffOn(phone, mode, owner.code, staff.username, staff.password);
    await phone.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await both(phone, () => look(phone, 'stylist', `/customers/${her!.id}`, 'customer-boxes'));

    await id(page, 'import-undo-yes').waitFor({ state: 'detached' }).catch(() => undefined);
    await page.goto(`${HUB}/${past}`);
    await id(page, 'import-undo').click();
    await id(page, 'import-undo-yes').click();
    await expect(id(page, 'import-kept')).toBeVisible();
    await both(page, () => snap(page, 'undone'));
    console.log(`== ${mode} ${lang}: ${wrong.length} wrong`);
    for (const w of wrong) console.log('   ' + w.replace(/\n/g, ' '));
    expect(wrong).toEqual([]);
  });
}
