/**
 * Bring Your Data (Release 5): services, customers and bookings from real CSV and Excel files, with every question; an
 * import that loses its connection or its page; phone contacts; Undo; the Saloqo team's way; who may do it; and the new
 * boxes on a customer. Every person is invented.
 */
import { admin, createOwner, createStaff, dubaiDate, employeeOf, makePlatformAdmin } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { csv, DO_IT, expectFits, give, HUB, importAll, people, toCheck, xlsx } from './support/imports';
import { field, id, idStarts, ownerOn, staffOn, tab, text } from './support/ui';

const customers = async (businessId: string) =>
  (await admin.from('customers').select('id, name, phone, phone_digits, email, birthday, allergies, tags, marketing_opt_in, notes').eq('business_id', businessId).order('name')).data!;

test('customers from a real Excel file: columns, questions, offers, what stays out, and Undo', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { data: old } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Rania Karim', phone: '+971 50 000 0001' }).select('id').single();
  await ownerOn(page, mode, owner.email, owner.password);
  // From the new salon's first steps.
  await id(page, 'home-setup-bring').click();
  await expect(page).toHaveURL(new RegExp(HUB));
  // The Excel reader is a file of its own: not fetched before an Excel file is chosen.
  const file = xlsx([
    ['Customer list'],
    ['Client', 'Mobile number', 'Email', 'Date of birth', 'Tags', 'Accepts marketing', 'Card number'],
    ['Lina Karim', '+971 50 000 0001', 'lina@example.com', null, null, 'Yes', null],
    ['نورة مثال', 971500000002, 'noura@example.com', { date: '1990-04-23' }, 'VIP, Bride', 'Yes', '4111 1111 1111 1111'],
    ['Omar Sample', { raw: '9.71E+11' }, null, null, null, 'No', null],
    ['Huda Sample', '12', 'huda@example.com', null, null, null, null],
    [null, '+971 50 000 0009', null, null, null, null, null],
  ]);
  await id(page, 'bring-self').click();
  await expect(id(page, 'import-file')).toBeVisible();
  await page.waitForLoadState('networkidle');
  // By its address, not its kind: the development server hands program files over as plain requests, the website as scripts.
  const scripts: string[] = [];
  page.on('request', (r) => /\.(js|bundle)$/.test(new URL(r.url()).pathname) && scripts.push(r.url()));
  await give(page, 'import-file', 'clients.xlsx', file);
  await expect(id(page, 'import-found')).toContainText('Customers');
  expect(scripts.length).toBeGreaterThan(0);
  await id(page, 'import-continue').click();
  await expect(id(page, 'import-column-1')).toContainText('+971 50 000 0001');
  await expect(id(page, 'import-column-6')).toContainText('never imported');
  await expect(id(page, 'import-phones')).toContainText("Can't be read");
  // Two said yes in the file; the owner confirms it.
  await expect(id(page, 'import-offers')).toContainText('2');
  await id(page, 'import-offers-ok').click();
  await id(page, 'import-continue').click();

  await expect(id(page, 'import-ask-person')).toContainText('Rania Karim');
  await expect(id(page, 'import-ask-value')).toContainText('Phone damaged by Excel');
  await expect(id(page, 'import-out')).toContainText('No name');
  await expect(id(page, 'import-start')).toBeDisabled();
  await id(page, 'import-q-person-1-new').click();
  // Omar and Huda without their phones.
  await id(page, 'import-all-value-without').click();
  await importAll(page);
  await expect(id(page, 'import-counts-customers_added')).toHaveText('4');

  const now = await customers(owner.businessId);
  expect(now.map((c) => c.name).sort()).toEqual(['Huda Sample', 'Lina Karim', 'Omar Sample', 'Rania Karim', 'نورة مثال'].sort());
  expect(now.find((c) => c.name === 'نورة مثال')).toMatchObject({ phone_digits: '971500000002', email: 'noura@example.com', birthday: '1904-04-23', tags: ['VIP', 'Bride'], marketing_opt_in: true });
  expect(now.find((c) => c.name === 'Rania Karim')!.id).toBe(old!.id);
  expect(now.find((c) => c.name === 'Omar Sample')).toMatchObject({ phone: null, marketing_opt_in: false });
  const { data: kept } = await admin.from('import_rows').select('*').eq('business_id', owner.businessId);
  expect(JSON.stringify(kept)).not.toContain('4111');

  // The rows that stayed out, as a file.
  const [download] = await Promise.all([page.waitForEvent('download'), id(page, 'import-download-out').click()]);
  expect(download.suggestedFilename()).toContain('.csv');

  // Undo: a customer with a new note stays, and why.
  await id(page, 'import-done').click();
  await expect(id(page, 'bring-import-customers')).toBeVisible();
  const huda = now.find((c) => c.name === 'Huda Sample')!;
  await owner.client.from('customers').update({ notes: 'Prefers mornings' }).eq('id', huda.id);
  await id(page, 'bring-import-customers').click();
  await expect(id(page, 'import-days-left')).toHaveText('Days left to undo: 7');
  await id(page, 'import-undo').click();
  await id(page, 'import-undo-yes').click();
  await expect(id(page, 'import-status-undone')).toBeVisible();
  await expect(id(page, 'import-kept')).toContainText('Huda Sample');
  expect((await customers(owner.businessId)).map((c) => c.name)).toEqual(['Huda Sample', 'Rania Karim']);
});

test('services with another price and no category, then bookings to come and past visits', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const staff = await createStaff(owner, 'staff', { name: 'Aisha' });
  const employeeId = await employeeOf(staff.memberId);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(DO_IT);
  await toCheck(page, 'services.csv', csv([['Service', 'Price', 'Minutes'], ['Head Massage Sample', 60, 30], [SERVICE[mode].name, 999, 30]]), async (p) => {
    await expect(id(p, 'import-continue')).toBeDisabled();
    await id(p, 'import-category').fill('Extras');
  });
  await expect(id(page, 'import-ask-price')).toContainText(SERVICE[mode].name);
  await id(page, 'import-q-price-2-keep').click();
  await importAll(page);
  const { data: services } = await admin.from('services').select('name, price_minor, duration_min').eq('business_id', owner.businessId);
  expect(services!.find((s) => s.name === 'Head Massage Sample')).toMatchObject({ price_minor: 6_000, duration_min: 30 });
  expect(services!.filter((s) => s.name === SERVICE[mode].name)).toHaveLength(1);

  // Bookings: one to come (its service and person are not known by that name), one past, one cancelled.
  await id(page, 'import-another').click();
  const day = dubaiDate(3);
  await toCheck(
    page,
    'appointments.csv',
    csv([
      ['Client', 'Mobile', 'Appointment date', 'Time', 'Service', 'Team member', 'Price', 'Status'],
      ['Maryam Sample', '+971 50 000 0021', day, '12:00', 'Head rub', 'Aishah', '60', 'Confirmed'],
      ['Maryam Sample', '+971 50 000 0021', '2025-03-24', '17:30', 'Old colour', 'Someone', '120', 'Completed'],
      ['Noor Sample', '+971 50 000 0022', day, '15:00', 'Head rub', 'Aishah', '60', 'Cancelled'],
    ]),
  );
  await id(page, 'import-name-services-0').click();
  await id(page, 'import-pick-Head Massage Sample').click();
  await id(page, 'import-name-staff-0').click();
  await id(page, 'import-pick-Aisha').click();
  await id(page, 'import-continue').click();
  await expect(id(page, 'import-out')).toContainText('Cancelled');
  await importAll(page);
  await expect(id(page, 'import-counts-bookings_added')).toHaveText('1');
  await expect(id(page, 'import-counts-visits_added')).toHaveText('1');
  const { data: booked } = await admin.from('appointments').select('id, employee_id, import_id, status, customer_id').eq('branch_id', owner.branchId);
  expect(booked).toHaveLength(1);
  expect(booked![0]).toMatchObject({ employee_id: employeeId });
  expect(booked![0]!.import_id).not.toBeNull();
  // Nobody gets a message, and nothing is sold.
  expect((await admin.from('sales').select('id').eq('branch_id', owner.branchId)).data).toHaveLength(0);

  await page.goto('/queue');
  await id(page, 'queue-view-list').click();
  await id(page, 'queue-day-week').click();
  await expect(idStarts(page, 'queue-row-').first()).toContainText('Imported');
  await page.goto(`/customers/${booked![0]!.customer_id}`);
  await expect(id(page, 'customer-old-visits')).toContainText('Old colour');
  // Her page counts no visit of Saloqo's own.
  const { data: her } = await admin.from('customers').select('visit_count').eq('id', booked![0]!.customer_id!).single();
  expect(her!.visit_count).toBe(0);
});

test('a lost connection and a closed page: the import carries on, and nobody is added twice', async ({ page, mode, context }) => {
  test.setTimeout(150_000);
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(DO_IT);
  const file = csv(people(450));
  await toCheck(page, 'people.csv', file);
  // The connection drops after the first 200 rows.
  let sent = 0;
  await page.route('**/rest/v1/rpc/import_rows_add', async (route) => {
    sent += 1;
    if (sent === 2) {
      await context.setOffline(true);
      await route.abort('internetdisconnected');
    } else await route.continue();
  });
  await expect(id(page, 'import-start')).toContainText('450');
  await id(page, 'import-start').click();
  await expect(id(page, 'import-waiting')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'import-progress')).toContainText('200 of 450');
  await context.setOffline(false);
  await expect(id(page, 'import-counts-customers_added')).toHaveText('450', { timeout: 60_000 });

  // The page is closed half way.
  await page.unroute('**/rest/v1/rpc/import_rows_add');
  await id(page, 'import-another').click();
  const more = csv(people(450, 'Other').map((r, i) => (i ? [r[0]!, `+971 50 001 ${1000 + i}`, ''] : r)));
  await toCheck(page, 'more.csv', more);
  let calls = 0;
  await page.route('**/rest/v1/rpc/import_rows_add', (route) => (++calls === 2 ? new Promise(() => {}) : route.continue()));
  await id(page, 'import-start').click();
  await expect(id(page, 'import-progress')).toContainText('200 of 450', { timeout: 30_000 });
  await page.goto('about:blank');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto(HUB);
  await expect(id(page, 'bring-running')).toContainText('200 of 450');
  await id(page, 'bring-carry-on').click();
  // Another file is refused; the same one carries on by itself.
  await give(page, 'import-file', 'people.csv', file);
  await expect(id(page, 'import-problem')).toContainText('Another import is half done');
  await give(page, 'import-file', 'more.csv', more);
  await expect(id(page, 'import-counts-customers_added')).toHaveText('450', { timeout: 60_000 });
  expect((await admin.from('customers').select('id', { count: 'exact', head: true }).eq('business_id', owner.businessId)).count).toBe(900);
});

test('phone contacts from a .vcf, and files that can’t be read say why', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(HUB);
  await id(page, 'bring-contacts').click();
  const card = (name: string, phone: string) => `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${name}\r\nTEL;TYPE=CELL:${phone}\r\nEND:VCARD\r\n`;
  await give(page, 'import-file', 'list.csv', csv(people(2)));
  await expect(id(page, 'import-problem')).toContainText('.vcf');
  await toCheck(page, 'contacts.vcf', Buffer.from(card('Huda Sample', '+971 50 000 0031') + card('نور مثال', '0500000032')));
  await importAll(page);
  expect((await customers(owner.businessId)).map((c) => c.phone_digits)).toEqual(expect.arrayContaining(['971500000031', '971500000032']));

  await page.goto(DO_IT);
  for (const [name, body, says] of [
    ['notes.xlsx', Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0, 1, 2, 3]), 'not a list'],
    ['broken.xlsx', xlsx([['Name'], ['Lina']]).subarray(0, 300), "can't be opened"],
    ['old.xls', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]), 'old Excel file'],
    ['long.csv', csv(people(5_001)), 'more than 5,000 rows'],
    ['empty.csv', Buffer.from(''), 'nothing to read'],
  ] as const) {
    await give(page, 'import-file', name, Buffer.from(body));
    await expect(id(page, 'import-problem')).toContainText(says);
  }
  // Prices in another currency stop it.
  await give(page, 'import-file', 'prices.csv', csv([['Service', 'Category', 'Price'], ['Cut Sample', 'Hair', '£25'], ['Wash Sample', 'Hair', '£10']]));
  await id(page, 'import-continue').click();
  await expect(id(page, 'import-currency')).toContainText('GBP');
  await expect(id(page, 'import-continue')).toBeDisabled();
});

test('Do It For Me: given with permission, opened on record, imported by the team, and the owner sees it all', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(`${HUB}/team`);
  await give(page, 'team-file', 'clients.xlsx', xlsx([['Name', 'Phone'], ['Lina Sample', '+971 50 000 0041'], ['Omar Sample', '+971 50 000 0042']]));
  await expect(id(page, 'team-file-name')).toContainText('clients.xlsx');
  await expect(id(page, 'team-send')).toBeDisabled();
  await id(page, 'team-note').fill('Customers only');
  await id(page, 'team-consent').click();
  await id(page, 'team-send').click();
  await expect(id(page, 'bring-file-waiting')).toBeVisible();
  const { data: request } = await admin.from('import_requests').select('id, file_path').eq('business_id', owner.businessId).single();

  // Another salon's owner can't open it, even knowing where it is.
  const stranger = await createOwner(mode);
  expect((await stranger.client.storage.from('imports').download(request!.file_path!)).error).not.toBeNull();

  const team = await device();
  await ownerOn(team, mode, platform.email, platform.password);
  await team.goto('/console?tab=imports');
  const card = id(team, `console-import-${owner.code}`);
  await expect(card).toContainText('Customers only');
  await card.getByTestId('console-import-open').click();
  await expect(id(team, 'import-found')).toBeVisible();
  await id(team, 'import-continue').click();
  await id(team, 'import-continue').click();
  await importAll(team);
  await id(team, 'import-done').click();
  await card.getByTestId('console-import-done').click();
  await card.getByTestId('console-import-close-yes').click();
  await expect(card.getByTestId('console-import-open')).toHaveCount(0);
  expect((await customers(owner.businessId)).map((c) => c.name)).toEqual(['Lina Sample', 'Omar Sample']);
  // The file is gone. The save goes on for a moment after the screen has closed.
  await expect
    .poll(async () => (await admin.from('import_requests').select('status, file_path').eq('id', request!.id).single()).data)
    .toEqual({ status: 'done', file_path: null });
  await team.goto('/console?tab=audit');
  await expect(id(team, 'audit-import:open_file').first()).toContainText('import file opened');

  await page.goto(HUB);
  await id(page, 'bring-file-done').click();
  await expect(id(page, 'bring-opened-by')).toHaveCount(1);
  await page.goto('/notifications');
  await expect(text(page, 'Your Data Is In Saloqo').first()).toBeVisible();
  // The import is the owner's to undo.
  await page.goto(HUB);
  await expect(id(page, 'bring-import-customers')).toContainText('By the Saloqo team');
});

test('a file taken back is deleted at once; one given back tells the owner what to do', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, owner.email, owner.password);
  const send = async () => {
    await page.goto(`${HUB}/team`);
    await give(page, 'team-file', 'clients.csv', csv(people(2)));
    await id(page, 'team-consent').click();
    await id(page, 'team-send').click();
    await expect(id(page, 'bring-file-waiting')).toBeVisible();
  };
  await send();
  await id(page, 'bring-file-waiting').click();
  await expect(id(page, 'bring-request')).toContainText('Nobody has opened it yet');
  await id(page, 'bring-take-back').click();
  await id(page, 'bring-take-back-yes').click();
  await expect(id(page, 'bring-file-taken_back')).toBeVisible();
  // Nobody can open it from now on; the job that runs every ten minutes deletes it.
  const { data: gone } = await admin.from('import_requests').select('id, status, file_path').eq('business_id', owner.businessId).single();
  expect(gone).toMatchObject({ status: 'taken_back', file_path: null });
  expect((await owner.client.storage.from('imports').list(owner.businessId)).data ?? []).toHaveLength(0);
  expect((await admin.from('file_deletions').select('id').eq('bucket', 'imports').like('path', `${owner.businessId}/%`)).data).toHaveLength(1);

  await send();
  const team = await device();
  await ownerOn(team, mode, platform.email, platform.password);
  await team.goto('/console?tab=imports');
  const card = id(team, `console-import-${owner.code}`).first();
  await card.getByTestId('console-import-open').click();
  await id(team, 'console-import-close-file').click();
  await card.getByTestId('console-import-back').click();
  await expect(card.getByTestId('console-import-close-yes')).toBeDisabled();
  await card.getByTestId('console-import-reason').fill('Please add the phone numbers and send it again.');
  await card.getByTestId('console-import-close-yes').click();
  await expect(card.getByTestId('console-import-open')).toHaveCount(0);
  await page.goto('/notifications');
  await expect(text(page, 'Please add the phone numbers and send it again.').first()).toBeVisible();
});

test('only the owner brings data; the new boxes on a customer, and no products to avoid in Qatar', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const manager = await createStaff(owner, 'cashier', { name: 'Mona' });
  const promoted = await owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' });
  expect(promoted.error).toBeNull();
  const other = await device();
  await staffOn(other, mode, owner.code, manager.username, manager.password);
  await tab(other, 'more');
  await expect(id(other, 'more-customers').or(id(other, 'more-services')).first()).toBeVisible();
  await expect(id(other, 'more-bringData')).toHaveCount(0);
  await other.goto(HUB);
  await expect(id(other, 'bring-self')).toHaveCount(0);

  // A manager can fill the boxes.
  await other.goto('/customers/form');
  await field(other, 'name').fill('Salma Sample');
  await field(other, 'email').fill('not an email');
  await id(other, 'field-birthday-day').fill('31');
  await id(other, 'field-birthday-month').fill('4');
  await field(other, 'avoid').fill('No ammonia colour');
  await field(other, 'tags').fill('VIP, Bride');
  await id(other, 'customer-save').click();
  await expect(text(other, 'Enter a valid email')).toBeVisible();
  await field(other, 'email').fill('salma@example.com');
  await id(other, 'field-birthday-day').fill('23');
  await id(other, 'customer-save').click();
  await expect(id(other, 'customer-birthday')).toContainText('23 April');
  await expect(id(other, 'customer-avoid')).toContainText('No ammonia colour');
  await expect(id(other, 'customer-tags')).toContainText('Bride');
  expect((await customers(owner.businessId))[0]).toMatchObject({ birthday: '1904-04-23', email: 'salma@example.com', tags: ['VIP', 'Bride'] });

  const qatar = await createOwner(mode, { country: { country_code: 'QA', currency: 'QAR', timezone: 'Asia/Qatar', tax_name: 'VAT', tax_rate_bps: 0 } });
  await ownerOn(page, mode, qatar.email, qatar.password);
  await page.goto('/customers/form');
  await expect(field(page, 'email')).toBeVisible();
  await expect(field(page, 'avoid')).toHaveCount(0);
  await expect(id(page, 'risk-ask_products')).toHaveCount(0);
});

for (const lang of ['en', 'ar', 'ur', 'es', 'pt'])
  test(`fits a phone at 390 and 320 px: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode);
    await admin.from('customers').insert({ business_id: owner.businessId, name: 'Rania Karim', phone: '+971 50 000 0001' });
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    const file = csv([['Name', 'Phone', 'Email', 'Offers', 'Birthday'], ['Lina Karim', '+971 50 000 0001', '', 'yes', '03/04/1990'], ['Omar Sample', '12', '', '', '04/05/1991'], ['', '', '', '', '']]);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 760 });
      await page.goto(HUB);
      await expect(id(page, 'bring-self')).toBeVisible();
      await expectFits(page, `hub ${lang} ${width}`);
      await page.goto(`${HUB}/team`);
      await expect(id(page, 'team-file')).toBeVisible();
      await expectFits(page, `team ${lang} ${width}`);
      await page.goto(DO_IT);
      await give(page, 'import-file', 'a.csv', file);
      await expect(id(page, 'import-found')).toBeVisible();
      await expectFits(page, `choose ${lang} ${width}`);
      await id(page, 'import-continue').click();
      await id(page, 'import-order-dmy').click();
      await expectFits(page, `match ${lang} ${width}`);
      await id(page, 'import-continue').click();
      await expect(id(page, 'import-ask-person')).toBeVisible();
      await expectFits(page, `check ${lang} ${width}`);
      await page.goto('/customers/form');
      await expect(id(page, 'field-birthday-month')).toBeVisible();
      await expectFits(page, `customer ${lang} ${width}`);
    }
  });
