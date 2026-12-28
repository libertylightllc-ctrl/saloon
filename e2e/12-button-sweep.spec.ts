/**
 * Button sweep: every visible button on every screen (M1–M4), in both modes and for each role.
 * Each tap must do something the person can see — navigate, open a sheet, change the screen,
 * or show a validation message — never nothing, never a crash, never an unbuilt route, never a
 * permission error. Deliberately disabled buttons are listed with their state.
 * The report is written to docs/button-sweep/button-sweep-<mode>-<role>.md.
 */
import { mkdirSync, writeFileSync } from 'fs';

import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, sellService, type Mode, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, ownerOn, queueView, staffOn } from './support/ui';

/** Covered by their own flows, and they end the session or change who can sign in. */
const SKIP: Record<string, string> = {
  'Sign Out': 'flow 9',
  'Disable Login': 'flow 9',
  'Enable Login': 'flow 9',
};
/** Buttons of one kind with a name each, covered elsewhere: the calendar's empty times (one per half hour). */
const SKIP_LIKE: [RegExp, string][] = [[/^New appointment at /, 'flow 98 (calendar)']];

interface Row {
  screen: string;
  button: string;
  result: string;
  ok: boolean;
}

const LIVE = ':not([aria-hidden="true"] *)';

/** Waits until the screen has loaded its data: network quiet and no loading placeholders. */
async function settle(page: Page) {
  await expect(page.locator(`[role="button"]${LIVE}, [role="tab"]${LIVE}`).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  // Loading spinners and placeholders have no value; a progress meter (Home's "6 of 7 steps done") does and stays.
  await expect(page.locator(`[role="progressbar"]:not([aria-valuenow])${LIVE}`)).toHaveCount(0, { timeout: 15_000 });
}

/** While a sheet is open only its own controls count (and the backdrop, labelled "Close"). */
async function visibleButtons(page: Page): Promise<{ name: string; disabled: boolean; selected: boolean }[]> {
  return page.evaluate((live) => {
    const dialogs = [...document.querySelectorAll('[aria-modal="true"]')] as HTMLElement[];
    const scope: ParentNode = dialogs[dialogs.length - 1] ?? document;
    const els = [
      ...scope.querySelectorAll(`[role="button"]${live}, [role="tab"]${live}, [role="radio"]${live}, button${live}`),
      ...(dialogs.length ? [...document.querySelectorAll('[role="button"][aria-label="Close"]')] : []),
    ] as HTMLElement[];
    const seen = new Set<string>();
    return els
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
      })
      .map((e) => ({
        name: (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim(),
        disabled: e.getAttribute('aria-disabled') === 'true' || (e as HTMLButtonElement).disabled === true,
        selected: ['aria-selected', 'aria-checked', 'aria-pressed'].some((a) => e.getAttribute(a) === 'true'),
      }))
      .filter((b) => b.name && !seen.has(b.name) && seen.add(b.name));
  }, LIVE);
}

/** What the person can perceive: address, text, selections, typed values, a printed receipt. */
async function perceivable(page: Page) {
  const dom = await page.evaluate(() => ({
    text: document.body.innerText,
    selected: [...document.querySelectorAll('[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"]')]
      .map((e) => (e as HTMLElement).getAttribute('aria-label') || (e as HTMLElement).innerText)
      .join('|'),
    values: [...document.querySelectorAll('input, textarea')].map((e) => (e as HTMLInputElement).value).join('|'),
    receipt: (document.querySelector('[data-printout]')?.shadowRoot?.querySelector('.printout') as HTMLElement | null)?.innerText ?? '',
  }));
  return { url: page.url(), ...dom };
}

/** Taps one button (found again by name on a freshly loaded screen) and describes what happened. */
async function tap(page: Page, url: string, name: string, prepare?: (p: Page) => Promise<void>): Promise<{ ok: boolean; result: string }> {
  const out = await tapOnce(page, url, name, prepare);
  if (!out.ok && url === '/attendance') {
    const see = () => page.evaluate(() => `${Math.round(performance.now())} ${(window as unknown as { __state: () => string }).__state()}`).catch(() => 'none');
    const first = await see();
    const drawn = await page.evaluate(() => new Promise<string>((done) => {
      let n = 0; const frame = () => { n++; requestAnimationFrame(frame); }; requestAnimationFrame(frame);
      setTimeout(() => done(`${document.visibilityState} focus=${document.hasFocus()} frames in 2 s: ${n}`), 2_000);
    }));
    await page.waitForTimeout(3_000);
    const later = await see();
    const log = await page.evaluate(() => (window as unknown as { __row?: string[] }).__row ?? []).catch(() => ['none']);
    console.log(`ROWFAULT ${name}: ${out.result.slice(0, 400)}\nROWLOG AT THE FAULT ${first} ${drawn} pages=${page.context().pages().length}\nROWLOG 3 SECONDS LATER ${later}\n` + log.map((l) => `ROWLOG ${l}`).join('\n'));
  }
  return out;
}
async function tapOnce(page: Page, url: string, name: string, prepare?: (p: Page) => Promise<void>): Promise<{ ok: boolean; result: string }> {
  await page.goto(url);
  await settle(page);
  if (prepare) {
    await prepare(page);
    await settle(page);
  }
  const dialog = page.locator('[aria-modal="true"]').last();
  const scope = (await dialog.count()) ? dialog : page.locator('body');
  const byName = (root: typeof scope) =>
    root
      .getByRole('button', { name, exact: true })
      .or(root.getByRole('tab', { name, exact: true }))
      .or(root.getByRole('radio', { name, exact: true }));
  const backdrop = name === 'Close' && (await dialog.count());
  const target = (backdrop ? page.getByRole('button', { name: 'Close', exact: true }) : byName(scope))
    .filter({ visible: true })
    .first();
  await target.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  if (!(await target.count())) return { ok: true, result: 'not present after reload (an earlier tap changed the data)' };
  // Selected on this fresh load although it was not when the buttons were listed: the day turned while the sweep ran,
  // so the next date is now "today" and chosen already (proof, 2026-10-18 00:00: "Sunday 18 October", New booking).
  const chosen = await target.evaluate((e) => ['aria-selected', 'aria-checked', 'aria-pressed'].some((a) => e.getAttribute(a) === 'true'));
  if (chosen) return { ok: true, result: 'already selected' };
  // A link opened in a new tab counts the moment the page asks for it (window.open, inside the tap): the tab itself can
  // take longer to appear than the effect window on a busy browser (proof, 2026-10-08: "Pay By Card" missed).
  await page.evaluate(() => {
    const w = window as Window & { __opened?: string; __openWatched?: boolean };
    if (!w.__openWatched) {
      const open = w.open.bind(w);
      w.open = (url?: string | URL, target?: string, features?: string) => {
        w.__opened = String(url ?? '');
        return open(url, target, features);
      };
      w.__openWatched = true;
    }
    w.__opened = '';
  });
  // The round arrow of a row that goes on to the side moves the row, and only an arrow may count that as its effect.
  const arrow = /^scroll-(before|after)$/.test((await target.getAttribute('data-testid')) ?? '');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('*')].map((e) => Math.round(e.scrollLeft)).filter(Boolean).join('|'));
  const rowsBefore = arrow ? await rows() : '';
  await page.evaluate((b) => (window as unknown as { __row?: string[] }).__row?.push(`TEST rows before [${b}] now ${performance.now()}`), rowsBefore);
  const pagesBefore = new Set(page.context().pages());

  const before = await perceivable(page);
  const errors: string[] = [];
  const onError = (e: Error) => errors.push(e.message);
  // "Choose Photo" opens the device's own photo picker, which a headless browser does not draw.
  let picker = false;
  const onChooser = () => (picker = true);
  // Exports (CSV, backup ZIP) arrive as a download on the web.
  let downloaded = '';
  const onDownload = (d: { suggestedFilename: () => string }) => (downloaded = d.suggestedFilename());
  // "Refresh App" reloads the page on the web: a fresh page load counts even when the reloaded screen looks the same
  // (proof, 2026-10-25: a light screen reloaded within the effect window, identical to before).
  let reloaded = false;
  const onLoad = () => (reloaded = true);
  // A payment link opens in a new tab (window.open); the tab is closed again straight away.
  let opened = '';
  const onTab = (tab: Page) => {
    opened = tab.url();
    void tab.waitForURL(/^https?:/, { timeout: 3_000 }).catch(() => undefined).then(() => {
      opened = tab.url() || opened;
      return tab.close();
    });
  };
  page.on('pageerror', onError);
  page.on('filechooser', onChooser);
  page.on('download', onDownload);
  page.on('domcontentloaded', onLoad);
  page.context().on('page', onTab);
  await target
    .click({ timeout: 5_000, ...(backdrop ? { position: { x: 12, y: 12 } } : {}) })
    .catch((e: Error) => errors.push(`click: ${[e.message.split('\n')[0], ...new Set(e.message.split('\n').slice(1).map((l) => l.trim().slice(0, 160)).filter((l) => /intercepts|stable|outside|scroll|detached/.test(l)))].join(' | ')}`));
  await page.waitForTimeout(900);
  page.off('pageerror', onError);
  page.off('filechooser', onChooser);
  page.off('download', onDownload);
  page.off('domcontentloaded', onLoad);
  page.context().off('page', onTab);
  const asked = await page.evaluate(() => (window as Window & { __opened?: string }).__opened ?? '').catch(() => '');
  if (asked && !opened) opened = asked;
  // A tab that opened after the window is closed here, so it cannot linger.
  for (const extra of page.context().pages()) if (!pagesBefore.has(extra)) await extra.close().catch(() => undefined);

  const after = await perceivable(page);
  const text = after.text;
  if (errors.length) return { ok: false, result: `ERROR ${errors[0]}` };
  if (picker) return { ok: true, result: 'opens the photo picker' };
  if (downloaded) return { ok: true, result: `downloads ${downloaded}` };
  if (opened) return { ok: true, result: `opens ${opened.startsWith('http') ? new URL(opened).host : 'a link'} in a new tab` };
  if (/Unmatched Route|This screen doesn't exist|doesn't exist/i.test(text)) return { ok: false, result: 'leads to an unbuilt route' };
  if (/Your role cannot do this|Something went wrong/.test(text) && !/Your role cannot do this|Something went wrong/.test(before.text))
    return { ok: false, result: 'shows an error' };
  if (after.receipt && after.receipt !== before.receipt) return { ok: true, result: `prints the receipt ("${after.receipt.trim().split('\n')[0]!.slice(0, 40)}")` };
  if (arrow && (await rows()) !== rowsBefore) return { ok: true, result: 'moves the row' };
  if (after.url !== before.url) return { ok: true, result: `opens ${new URL(after.url).pathname}` };
  if (after.text !== before.text) {
    const added = after.text.split('\n').find((l) => l.trim() && !before.text.includes(l.trim()));
    return { ok: true, result: added ? `shows "${added.trim().slice(0, 50)}"` : 'updates the screen' };
  }
  if (after.selected !== before.selected) return { ok: true, result: 'selects it' };
  if (after.values !== before.values) return { ok: true, result: 'fills in a value' };
  if (reloaded && after.url === before.url) return { ok: true, result: 'reloads the app' };
  return { ok: false, result: 'NO VISIBLE EFFECT' };
}

/** Search only: what happens to the row of days, in order. */
async function record(page: Page) {
  await page.addInitScript(() => {
    if (location.pathname !== '/attendance') return;
    const log: string[] = []; (window as unknown as { __row: string[] }).__row = log;
    const add = (t: string) => { if (log.length < 600) log.push(`${Math.round(performance.now())} ${t}`); };
    let row: HTMLElement | null = null;
    const isRow = (e: unknown) => e instanceof HTMLElement && e === row;
    const at = () => (row ? `L${row.scrollLeft.toFixed(1)}/${row.scrollWidth - row.clientWidth}` : '-');
    const find = () => {
      if (row?.isConnected) return;
      let e = document.querySelector('[data-testid^="date-"]') as HTMLElement | null;
      while (e && !/auto|scroll/.test(getComputedStyle(e).overflowX)) e = e.parentElement;
      if (e && e !== row) { row = e; add(`ROW found ${at()} view=${row.clientWidth}`); }
    };
    for (const name of ['scroll', 'scrollTo', 'scrollBy', 'scrollIntoView'] as const) {
      const old = Element.prototype[name] as (...a: unknown[]) => unknown;
      (Element.prototype as unknown as Record<string, unknown>)[name] = function (this: Element, ...a: unknown[]) {
        find(); if (isRow(this) || row?.contains(this)) add(`CALL ${name} ${JSON.stringify(a)} at ${at()}`);
        const out = old.apply(this, a); if (isRow(this)) add(`  after ${at()}`); return out;
      };
    }
    addEventListener('scroll', (e) => { if (isRow(e.target)) add(`EVENT scroll ${at()}`); }, true);
    addEventListener('scrollend', (e) => { if (isRow(e.target)) add(`EVENT scrollend ${at()}`); }, true);
    for (const n of ['pointerdown', 'click', 'resize', 'visibilitychange', 'focusin']) addEventListener(n, (e) => add(`EVENT ${n} ${(e.target as HTMLElement)?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? ''} ${at()}`), true);
    // Quiet: nothing here asks the browser to draw.
    let last = '';
    (window as unknown as { __state: () => string }).__state = () => {
      find(); const box = row?.parentElement;
      return `${at()} view=${row?.clientWidth} arrows=[${[...(box?.querySelectorAll(':scope > div [data-testid^="scroll-"]') ?? [])].map((e) => e.getAttribute('data-testid')).join('+')}]`;
    };
    let ticks = performance.now();
    setInterval(() => { const n = performance.now(); if (n - ticks > 400) add(`BUSY ${Math.round(n - ticks)} ms`); ticks = n; const now = (window as unknown as { __state: () => string }).__state(); if (now !== last) { add(`SEEN ${now}`); last = now; } }, 100);
  });
}

/** How often this page draws, in half a second, on each screen's first load. */
async function draws(page: Page, screen: string) {
  const n = await page.evaluate(() => new Promise<string>((done) => {
    let k = 0, on = true; const frame = () => { k++; if (on) requestAnimationFrame(frame); }; requestAnimationFrame(frame);
    setTimeout(() => { on = false; done(`${k} ${document.visibilityState}`); }, 500);
  })).catch(() => '?');
  if (!/^\d\d+ visible/.test(n)) console.log(`DRAWS ${screen}: ${n}`);
}

async function sweepScreen(page: Page, rows: Row[], screen: string, url: string, prepare?: (p: Page) => Promise<void>) {
  await page.goto(url);
  await settle(page);
  if (prepare) {
    await prepare(page);
    await settle(page);
  }
  await draws(page, screen);
  for (const b of await visibleButtons(page)) {
    const like = SKIP_LIKE.find(([pattern]) => pattern.test(b.name));
    if (SKIP[b.name]) {
      rows.push({ screen, button: b.name, result: `covered by ${SKIP[b.name]}`, ok: true });
    } else if (like) {
      rows.push({ screen, button: b.name, result: `covered by ${like[1]}`, ok: true });
    } else if (b.disabled) {
      rows.push({ screen, button: b.name, result: 'disabled until the form is valid / state allows', ok: true });
    } else if (b.selected) {
      rows.push({ screen, button: b.name, result: 'already selected', ok: true });
    } else {
      const r = await tap(page, url, b.name, prepare);
      rows.push({ screen, button: b.name, ...r });
    }
  }
}

async function seed(owner: Owner, mode: Mode) {
  const svc = SERVICE[mode];
  const { data: customer } = await owner.client
    .from('customers')
    .insert({ business_id: owner.businessId, name: 'Sweep Customer', phone: '+971 50 111 2222' })
    .select('id')
    .single();
  const sale = await sellService(owner.client, owner, svc.name);
  const { data: service } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', svc.name).single();
  await owner.client.rpc('create_appointment', {
    p: { branch_id: owner.branchId, kind: 'walk_in', guest_name: 'Sweep Walk-in', service_ids: [service!.id] },
  });
  // M2: an expense, a supplier bill, a retail product on the shelf.
  const { data: tea } = await admin.from('expense_categories').select('id').eq('business_id', owner.businessId).eq('key', 'tea_food').single();
  const { data: expense } = await owner.client.rpc('record_expense', {
    p: { branch_id: owner.branchId, category_id: tea!.id, amount_minor: 1500, method: 'cash', note: 'Sweep tea' },
  });
  const { data: supplierId } = await owner.client.rpc('save_supplier', {
    p: { business_id: owner.businessId, name: 'Sweep Supplier', terms_days: 30 },
  });
  const { data: bill } = await owner.client.rpc('post_purchase_bill', {
    p: { branch_id: owner.branchId, supplier_id: supplierId, lines: [{ description: 'Towels', qty: 2, unit_cost_minor: 1500 }] },
  });
  const { data: itemId } = await owner.client.rpc('save_item', {
    p: { business_id: owner.businessId, name: 'Sweep Oil', kind: 'retail', sell_price_minor: 5000, reorder_level: 2 },
  });
  await owner.client.rpc('set_opening_stock', { p_branch: owner.branchId, p_items: [{ item_id: itemId, qty: 5, unit_cost_minor: 2000 }] });
  return {
    customerId: customer!.id as string,
    saleId: sale.sale_id,
    serviceId: service!.id as string,
    expenseId: (expense as { expense_id: string }).expense_id,
    billId: (bill as { bill_id: string }).bill_id,
    itemId: itemId as string,
    branchId: owner.branchId,
    employeeId: (await admin.from('employees').select('id').eq('business_id', owner.businessId).neq('role_title', 'cashier').limit(1).single()).data!.id as string,
  };
}

function report(mode: Mode, role: string, rows: Row[]) {
  // Straight into docs: the test runner empties e2e-results at the start of every run.
  mkdirSync('docs/button-sweep', { recursive: true });
  const lines = [
    `# Button sweep — ${mode} — ${role}`,
    '',
    '| Screen | Button | Result |',
    '|---|---|---|',
    ...rows.map((r) => `| ${r.screen} | ${r.button.replace(/\|/g, '/')} | ${r.ok ? '' : '❌ '}${r.result.replace(/\|/g, '/')} |`),
  ];
  writeFileSync(`docs/button-sweep/button-sweep-${mode}-${role}.md`, lines.join('\n'));
}

test.describe.configure({ timeout: 2_400_000 });
// The sweep writes its own report; a trace over hundreds of page loads runs to gigabytes.
test.use({ trace: 'off', screenshot: 'off' });

/**
 * The owner's screens, in two halves so each runs well inside its time limit as the app grows (2026-10-01: one owner
 * sweep of every screen ran past 40 minutes). Every screen is still swept; each half signs in and seeds its own salon.
 */
const OWNER_PARTS = ['day to day', 'back office'] as const;

async function ownerSweep(page: Page, mode: Mode, part: (typeof OWNER_PARTS)[number]) {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  await createStaff(owner, 'staff', { name: SERVICE[mode].staff });
  const s = await seed(owner, mode);
  await ownerOn(page, mode, owner.email, owner.password);
  const addToBasket = async (p: Page) => {
    await id(p, `tile-${SERVICE[mode].name}-add`).click();
  };
  const openCheckout = async (p: Page) => {
    await addToBasket(p);
    await id(p, 'checkout').click();
    await expect(id(p, 'save-sale')).toBeVisible();
  };
  const screens: Record<(typeof OWNER_PARTS)[number], [string, string, ((p: Page) => Promise<void>)?][]> = {
    'day to day': [
      ['Home', '/'],
      ['Queue (list)', '/queue', (p) => queueView(p, 'list')],
      ['Queue (calendar)', '/queue', (p) => queueView(p, 'calendar')],
      ['New Walk-in', '/appointment/new?kind=walk_in'],
      ['New booking', '/appointment/new?kind=booking'],
      ['Quick Sale', '/sale'],
      ['Quick sale (basket)', '/sale', addToBasket],
      ['Checkout', '/sale', openCheckout],
      ['Customers', '/customers'],
      ['Customer profile', `/customers/${s.customerId}`],
      ['Customer form', `/customers/form?id=${s.customerId}`],
      ['More', '/more'],
      ['Services', '/services'],
      ['Service form', `/services/form?id=${s.serviceId}`],
      ['Categories', '/services/categories'],
      ['Sales', '/sales'],
      ['Sale detail', `/sales/${s.saleId}`],
      ['Branch Settings', '/settings/branch'],
      ['Expenses', '/expenses'],
      ['New Expense', '/expenses/new'],
      ['Expense detail', `/expenses/${s.expenseId}`],
      ['Purchases', '/purchases'],
      ['New Bill', '/purchases/new'],
      ['Bill detail', `/purchases/${s.billId}`],
      ['Cash Closing', '/cash-closing'],
      ['Inventory', '/inventory'],
      ['Item detail', `/inventory/${s.itemId}`],
      ['Item form', `/inventory/form?id=${s.itemId}`],
      ['Stock count', '/inventory/count'],
      ['Opening stock', '/inventory/opening'],
    ],
    'back office': [
      ['Accounting', '/accounts'],
      ['Staff', '/staff'],
      ['Staff profile', `/staff/${s.employeeId}`],
      ['Staff form', `/staff/form?id=${s.employeeId}`],
      ['Attendance', '/attendance'],
      ['Payroll', '/payroll'],
      ['Bonuses & Advances', '/payroll/adjustments'],
      ['Compliance', '/compliance'],
      ['Compliance · binder', '/compliance?tab=binder'],
      ['Compliance · hygiene', '/compliance?tab=hygiene'],
      ['Compliance · WPS & Montaji', '/compliance?tab=wps'],
      ['Compliance record', '/compliance/doc?type=trade_licence&branch=' + s.branchId],
      ['Notifications', '/notifications'],
      ['Reports', '/reports'],
      ['Reports · staff sales', '/reports?type=staff'],
      ['Reports · daily closing', '/reports?type=closing'],
      ['Reports · stock', '/reports?type=stock'],
      ['Reports · cash shortage', '/reports?type=shortages'],
      ['Reports · customers', '/reports?type=customers'],
      ['Reports · VAT', '/reports?type=vat'],
      ['Close Month', '/accounts/close-period'],
      ['Backup & Recovery', '/settings/backup'],
      ['Bring Your Data', '/settings/bring-data'],
      ['Bring Your Data · choose file', '/settings/bring-data/import'],
      ['Bring Your Data · do it for me', '/settings/bring-data/team'],
      ['Plan & Billing', '/plan'],
      ['Privacy Policy', '/privacy'],
      ['Terms Of Use', '/terms'],
    ],
  };
  const rows: Row[] = [];
  for (const [screen, url, prepare] of screens[part]) await sweepScreen(page, rows, screen, url, prepare);
  report(mode, `owner-${part.replace(/ /g, '-')}`, rows);
  expect(rows.filter((r) => !r.ok), 'buttons that failed').toEqual([]);
}

for (const part of OWNER_PARTS) {
  test(`owner (${part}): every button on every screen does something visible`, { tag: '@sweep' }, async ({ page, mode }) => {
    await ownerSweep(page, mode, part);
  });
}

test('cashier and staff: their buttons work and none hit a permission error', { tag: '@sweep' }, async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const cashier = await createStaff(owner, 'cashier');
  const staff = await createStaff(owner, 'staff');
  const s = await seed(owner, mode);

  await staffOn(page, mode, owner.code, cashier.username, cashier.password);
  await record(page);
  const rows: Row[] = [];
  const list = (p: Page) => queueView(p, 'list');
  const calendar = (p: Page) => queueView(p, 'calendar');
  for (const [screen, url, prepare] of [
    ['Home', '/'],
    ['Queue (list)', '/queue', list],
    ['Queue (calendar)', '/queue', calendar],
    ['Quick Sale', '/sale'],
    ['Customers', '/customers'],
    ['Customer profile', `/customers/${s.customerId}`],
    ['More', '/more'],
    ['Services', '/services'],
    ['Sales', '/sales'],
    ['Sale detail', `/sales/${s.saleId}`],
    ['Expenses', '/expenses'],
    ['New Expense', '/expenses/new'],
    ['Purchases', '/purchases'],
    ['New Bill', '/purchases/new'],
    ['Cash Closing', '/cash-closing'],
    ['Inventory', '/inventory'],
    ['Item detail', `/inventory/${s.itemId}`],
    ...Array.from({ length: 6 }, (_, n) => [`Attendance ${n + 1}`, '/attendance'] as [string, string]),
    ['Compliance · hygiene', '/compliance'],
    ['Notifications', '/notifications'],
  ] as [string, string, ((p: Page) => Promise<void>)?][])
    await sweepScreen(page, rows, screen, url, prepare);
  report(mode, 'cashier', rows);

  const phone = await device();
  await staffOn(phone, mode, owner.code, staff.username, staff.password);
  const staffRows: Row[] = [];
  for (const [screen, url, prepare] of [
    ['Home', '/'],
    ['Queue (list)', '/queue', list],
    ['Queue (calendar)', '/queue', calendar],
    ['More', '/more'],
    ['Services', '/services'],
    ['Inventory', '/inventory'],
    ['Item detail', `/inventory/${s.itemId}`],
    ['My Pay', '/pay'],
  ] as [string, string, ((p: Page) => Promise<void>)?][])
    await sweepScreen(phone, staffRows, screen, url, prepare);
  report(mode, 'staff', staffRows);

  expect([...rows, ...staffRows].filter((r) => !r.ok), 'buttons that failed').toEqual([]);
});

test('accountant: reports and books work read-only', { tag: '@sweep' }, async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const accountant = await createStaff(owner, 'accountant');
  await createStaff(owner, 'staff', { name: SERVICE[mode].staff });
  await seed(owner, mode);
  await staffOn(page, mode, owner.code, accountant.username, accountant.password);
  const rows: Row[] = [];
  for (const [screen, url] of [
    ['Home', '/'],
    ['Reports tab', '/reports-tab'],
    ['Reports · customers', '/reports?type=customers'],
    ['Accounting tab', '/accounts-tab'],
    ['Close Month', '/accounts/close-period'],
    ['More', '/more'],
    ['Expenses', '/expenses'],
    ['Purchases', '/purchases'],
    ['Staff', '/staff'],
    ['Payroll', '/payroll'],
  ] as const)
    await sweepScreen(page, rows, screen, url);
  report(mode, 'accountant', rows);
  expect(rows.filter((r) => !r.ok), 'buttons that failed').toEqual([]);
});
