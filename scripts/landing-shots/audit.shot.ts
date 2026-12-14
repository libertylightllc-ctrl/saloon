/**
 * The A-to-Z audit (owner's request of 14 Dec 2026): every screen and pop-up of the app in its 7 languages, on demo
 * salons of the 4 types, on a fresh local database (never the live one). Not part of the test suite; runs on GitHub
 * from branch ci-audit only. Each screen gets a screenshot and the checks of audit-dom.ts; nothing is asserted, every
 * finding is written down.
 *
 *   AUDIT_PART=screens AUDIT_TYPE=gents AUDIT_LANGS=en,ar   every screen at 390 px, and at 1280 px for en and ar
 *   AUDIT_PART=popups AUDIT_LANGS=fr                       every pop-up one tap away on the owner's screens (ladies salon)
 *   AUDIT_PART=website AUDIT_SITE=http://127.0.0.1:8097    every website page in the 7 languages, and its links
 *
 * Writes e2e-results/audit/<part>/… (JPEG screenshots) and e2e-results/audit/<part>-<job>.jsonl (one line per screen).
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { createClient } from '@supabase/supabase-js';
import type { Browser, Page } from '@playwright/test';

import {
  admin,
  createOwner,
  createStaff,
  makePlatformAdmin,
  sellCustom,
  type Owner,
} from '../../e2e/support/api';
import { ANON_KEY, SUPABASE_URL, uid } from '../../e2e/support/env';
import { test } from '../../e2e/support/fixtures';
import { field, id, signInOwner, signInStaff } from '../../e2e/support/ui';
import { flatten, inPageAudit, wordsFor, type Finding, type Words } from './audit-dom';
import { afternoonZone, dateIn, LANGS, SETS, type Lang } from './demo';
import { localize, makeDay, makeMonth, makeSalon, type Made } from './setup';

type SalonKey = 'gents' | 'ladies' | 'unisex' | 'wellness';
const PART = process.env.AUDIT_PART ?? 'screens';
const TYPE = (process.env.AUDIT_TYPE ?? 'ladies') as SalonKey;
const RUN_LANGS = (process.env.AUDIT_LANGS?.split(',') ?? [...LANGS]) as Lang[];
const JOB =
  PART === 'screens'
    ? `${TYPE}-${RUN_LANGS.join('')}`
    : PART === 'popups'
      ? RUN_LANGS.join('')
      : 'site';
const OUT = 'e2e-results/audit';
const LOG = `${OUT}/${PART}-${JOB}.jsonl`;
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 800 };

const ALL = Object.fromEntries(
  LANGS.map((l) => [l, flatten(JSON.parse(readFileSync(`src/locales/${l}.json`, 'utf8')))]),
);
const WORDS: Record<string, Words> = Object.fromEntries(LANGS.map((l) => [l, wordsFor(ALL, l)]));

const REPORTS = [
  'monthly',
  'staff',
  'closing',
  'stock',
  'shortages',
  'no_shows',
  'customers',
  'vat',
  'tax_codes',
];
const OWNER_SCREENS: [string, string][] = [
  ['home', '/'],
  ['queue', '/queue'],
  ['quick-sale', '/sale'],
  ['customers', '/customers'],
  ['more', '/more'],
  ['appointment-new', '/appointment/new'],
  ['approvals', '/approvals'],
  ['attendance', '/attendance'],
  ['cash-closing', '/cash-closing'],
  ['cash-closing-day', '/cash-closing/{closingDate}'],
  ['compliance', '/compliance'],
  ['compliance-doc', '/compliance/doc'],
  ['customer', '/customers/{customer}'],
  ['customer-form', '/customers/form'],
  ['deliveries', '/deliveries'],
  ['delivery', '/deliveries/{delivery}'],
  ['delivery-new', '/deliveries/new'],
  ['expenses', '/expenses'],
  ['expense', '/expenses/{expense}'],
  ['expense-new', '/expenses/new'],
  ['inventory', '/inventory'],
  ['inventory-item', '/inventory/{item}'],
  ['inventory-count', '/inventory/count'],
  ['inventory-form', '/inventory/form'],
  ['inventory-opening', '/inventory/opening'],
  ['notifications', '/notifications'],
  ['payroll', '/payroll'],
  ['payroll-adjustments', '/payroll/adjustments'],
  ['plan', '/plan'],
  ['profile', '/profile'],
  ['purchases', '/purchases'],
  ['purchase', '/purchases/{purchase}'],
  ['purchase-new', '/purchases/new'],
  ['reports', '/reports'],
  ...REPORTS.map((t): [string, string] => [`report-${t}`, `/reports?type=${t}`]),
  ['accounts', '/accounts'],
  ['accounts-close-period', '/accounts/close-period'],
  ['sales', '/sales'],
  ['sale', '/sales/{sale}'],
  ['services', '/services'],
  ['service-categories', '/services/categories'],
  ['service-form', '/services/form'],
  ['settings-backup', '/settings/backup'],
  ['settings-branch', '/settings/branch'],
  ['settings-branches', '/settings/branches'],
  ['settings-controls', '/settings/controls'],
  ['settings-tax', '/settings/tax'],
  ['settings-tax-items', '/settings/tax-items'],
  ['settings-team', '/settings/team'],
  ['staff', '/staff'],
  ['staff-member', '/staff/{employee}'],
  ['staff-form', '/staff/form'],
  ['staff-logins', '/staff/logins'],
  ['support', '/support'],
];
const ROLE_SCREENS: {
  name: string;
  role: 'cashier' | 'staff' | 'accountant';
  manager?: boolean;
  screens: [string, string][];
}[] = [
  {
    name: 'front-desk',
    role: 'cashier',
    screens: [
      ['home', '/'],
      ['queue', '/queue'],
      ['quick-sale', '/sale'],
      ['closing', '/closing-tab'],
      ['more', '/more'],
    ],
  },
  {
    name: 'stylist',
    role: 'staff',
    screens: [
      ['home', '/'],
      ['my-pay', '/pay'],
      ['my-clients', '/customers/mine'],
      ['more', '/more'],
      ['profile', '/profile'],
    ],
  },
  {
    name: 'accountant',
    role: 'accountant',
    screens: [
      ['home', '/'],
      ['reports', '/reports-tab'],
      ['accounts', '/accounts-tab'],
      ['more', '/more'],
    ],
  },
  {
    name: 'manager',
    role: 'cashier',
    manager: true,
    screens: [
      ['home', '/'],
      ['more', '/more'],
      ['payroll', '/payroll'],
    ],
  },
];
const PUBLIC_SCREENS: [string, string][] = [
  ['welcome', '/welcome'],
  ['sign-in', '/sign-in'],
  ['sign-up', '/sign-up'],
  ['forgot-password', '/forgot-password'],
  ['contact', '/contact'],
  ['privacy', '/privacy'],
  ['terms', '/terms'],
  ['booking-page', '/b/{slug}?app=1'],
  ['booking-page-unknown', '/b/no-such-salon-0000?app=1'],
  ['my-booking', '/booking/{bookingToken}'],
  ['receipt-link', '/r/{receipt}'],
  ['not-found', '/no-such-page'],
];
const CONSOLE_TABS = [
  'overview',
  'salons',
  'pilot',
  'settings',
  'support',
  'accounts',
  'plans',
  'cards',
  'activity',
  'audit',
];
/** Buttons the pop-up sweep never taps: they end the session, reload, or switch the person or language. */
const SKIP_IDS =
  /^(tab-|sign-out|terms-check-sign-out|more-refresh|app-refresh|refresh-error|more-switch|switch-|console-billing-switch|online-booking-switch|sidebar-)/;

interface Row {
  part: string;
  job: string;
  type?: string;
  role: string;
  lang: string;
  width: number;
  screen: string;
  path: string;
  shot?: string;
  flagged?: string;
  full?: boolean;
  findings: Finding[];
  errors: string[];
  note?: string;
  popup?: { button: string; testId?: string };
}

/** Runs one part; a failure is written down and the audit goes on. */
async function safe(what: Omit<Row, 'findings' | 'errors'>, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    record({
      ...what,
      findings: [],
      errors: [],
      note: `could not check: ${(e as Error).message.split('\n')[0]!.slice(0, 300)}`,
    });
  }
}

function record(row: Row) {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(LOG, `${JSON.stringify(row)}\n`);
}

const pageErrors = new WeakMap<Page, string[]>();
function watch(page: Page) {
  const list: string[] = [];
  pageErrors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message.split('\n')[0]!.slice(0, 200)));
  page.on('dialog', (d) => {
    list.push(`browser dialog: ${d.message().slice(0, 200)}`);
    void d.dismiss().catch(() => undefined);
  });
  return page;
}

async function settle(page: Page) {
  await page.waitForLoadState('domcontentloaded').catch(() => undefined);
  await page
    .locator('[role="button"], [role="tab"], a, input, [role="heading"]')
    .first()
    .waitFor({ state: 'visible', timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
  await page
    .locator('[role="progressbar"]:not([aria-hidden="true"] *)')
    .first()
    .waitFor({ state: 'detached', timeout: 12_000 })
    .catch(() => undefined);
  await page.waitForTimeout(700);
}

/** Puts the language's words on the page (once per page load). */
async function words(page: Page, lang: Lang) {
  const has = await page.evaluate(
    (l) =>
      Boolean((window as Window & { __auditWords?: Record<string, unknown> }).__auditWords?.[l]),
    lang,
  );
  if (!has) {
    await page.evaluate(
      ([l, w]) => {
        const win = window as Window & { __auditWords?: Record<string, unknown> };
        win.__auditWords ??= {};
        win.__auditWords[l as string] = w;
      },
      [lang, WORDS[lang]] as const,
    );
  }
}

const FLAG_STYLE =
  '[data-audit-flag]{outline:2px solid #ff0040 !important;outline-offset:1px !important}';

/** Screenshot, checks, a marked screenshot when something is flagged, and the rest of a long screen. */
async function capture(
  page: Page,
  base: Omit<Row, 'findings' | 'errors' | 'shot'>,
  currency: string,
  dialogOnly = false,
) {
  const lang = base.lang as Lang;
  const dir = `${OUT}/${base.part}/${base.type ?? 'site'}/${base.role}/${base.lang}-${base.width}`;
  const name = (
    base.popup ? `${base.screen}--${base.popup.testId ?? base.popup.button}` : base.screen
  )
    .replace(/[^\w.-]+/g, '_')
    .slice(0, 90);
  mkdirSync(dir, { recursive: true });
  const shot = `${dir}/${name}.jpg`;
  await page.screenshot({ path: shot, type: 'jpeg', quality: 70 });
  await words(page, lang);
  const findings = await page.evaluate(inPageAudit, { lang, dialogOnly, currency });
  let flagged: string | undefined;
  let full = false;
  const extra = dialogOnly
    ? 0
    : await page.evaluate(() => {
        let most = 0;
        for (const e of document.querySelectorAll('*')) {
          const s = getComputedStyle(e);
          if (/(auto|scroll)/.test(s.overflowY) && e.clientHeight > 100)
            most = Math.max(most, e.scrollHeight - e.clientHeight);
        }
        return most;
      });
  const vp = page.viewportSize()!;
  if (extra > 40) {
    await page.setViewportSize({ width: vp.width, height: Math.min(vp.height + extra, 7000) });
    await page.waitForTimeout(700);
    const more = await page.evaluate(inPageAudit, { lang, dialogOnly, currency });
    for (const f of more) {
      if (!findings.some((g) => g.kind === f.kind && g.text === f.text))
        findings.push({
          ...f,
          detail: [f.detail, 'lower down the screen'].filter(Boolean).join('; '),
        });
    }
    full = true;
  }
  if (findings.length || full) {
    const marked = findings.some((f) => f.box);
    if (marked) await page.addStyleTag({ content: FLAG_STYLE });
    flagged = `${dir}/${name}--${marked ? 'flagged' : 'full'}${full ? '-full' : ''}.jpg`;
    await page.screenshot({ path: flagged, type: 'jpeg', quality: 70 });
  }
  if (full) await page.setViewportSize(vp);
  const errors = (pageErrors.get(page) ?? []).splice(0);
  record({ ...base, shot, flagged, full, findings, errors });
  return findings;
}

async function useLang(page: Page, lang: Lang) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
}

async function openScreen(page: Page, path: string) {
  await page.goto(path).catch(() => undefined);
  await settle(page);
}

const fill = (path: string, ids: Record<string, string | undefined>) => {
  const missing = [...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).filter((k) => !ids[k]);
  return missing.length ? null : path.replace(/\{(\w+)\}/g, (_, k: string) => ids[k]!);
};

async function first<T = string>(
  table: string,
  column: string,
  filters: [string, string][],
): Promise<T | undefined> {
  let q = admin.from(table).select(column);
  for (const [k, v] of filters) q = q.eq(k, v);
  const { data } = await q.limit(1);
  return (data?.[0] as Record<string, T> | undefined)?.[column];
}

/** Everything a screen with an id in its address needs, plus a bill, a customer, a sale, a booking link. */
async function extras(made: Made, zone: string): Promise<Record<string, string | undefined>> {
  const { owner } = made;
  const must = async <T>(q: PromiseLike<{ data: T; error: unknown }>) => {
    const { data, error } = await q;
    if (error) console.warn('audit data:', JSON.stringify(error).slice(0, 200));
    return data;
  };
  await must(
    admin
      .from('customers')
      .insert({ business_id: owner.businessId, name: 'Carlos Mendes', phone: '+1 212 555 0188' }),
  );
  const supplier = (await must(
    owner.client.rpc('save_supplier', {
      p: { business_id: owner.businessId, name: 'Harbor Beauty Supply', terms_days: 30 },
    }),
  )) as unknown;
  const item = (await must(
    owner.client.rpc('save_item', {
      p: {
        business_id: owner.businessId,
        name: 'Shampoo 1 L',
        kind: 'retail',
        unit: 'pcs',
        reorder_level: 2,
      },
    }),
  )) as unknown;
  const supplierId =
    typeof supplier === 'string' ? supplier : (supplier as { id?: string } | null)?.id;
  const itemId = typeof item === 'string' ? item : (item as { id?: string } | null)?.id;
  if (supplierId) {
    await must(
      owner.client.rpc('post_purchase_bill', {
        p: {
          branch_id: owner.branchId,
          supplier_id: supplierId,
          invoice_ref: 'HB-1042',
          bill_date: dateIn(zone),
          note: null,
          client_ref: crypto.randomUUID(),
          lines: [
            {
              item_id: itemId,
              description: 'Shampoo 1 L',
              packs: 2,
              pack_size: 6,
              unit_price_minor: 4_800,
              vat_minor: 0,
              update_stock: Boolean(itemId),
            },
          ],
        },
      }),
    );
  }
  if (!(await first('sales', 'id', [['branch_id', owner.branchId]])))
    await sellCustom(owner.client, owner, { cash: 4_500 });
  const tea = await first('expense_categories', 'id', [
    ['business_id', owner.businessId],
    ['key', 'tea_food'],
  ]);
  if (tea && !(await first('expenses', 'id', [['branch_id', owner.branchId]]))) {
    await must(
      owner.client.rpc('record_expense', {
        p: {
          branch_id: owner.branchId,
          category_id: tea,
          amount_minor: 1_200,
          method: 'cash',
          note: null,
        },
      }),
    );
  }
  // The booking page for every type (the demo turns it on only for the barber shop), and one booking made on it.
  let slug = made.slug;
  if (!slug)
    slug = (await must(
      owner.client.rpc('set_online_booking', {
        p_branch: owner.branchId,
        p_on: true,
        p_slug: `demo-${owner.code}`,
      }),
    )) as string;
  let bookingToken: string | undefined;
  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = await first('services', 'id', [['business_id', owner.businessId]]);
  for (let d = 1; d <= 3 && !bookingToken && service; d += 1) {
    const { data: slots } = await anon.rpc('public_booking_slots', {
      p_slug: slug,
      p_date: dateIn(zone, d),
      p_services: [service],
      p_employee: null as unknown as string,
    });
    const list = (slots ?? []) as unknown as ({ starts_at?: string } | string)[];
    const at = list.map((s) => (typeof s === 'string' ? s : s.starts_at)).find(Boolean);
    if (!at) continue;
    const { data } = await anon.rpc('public_book', {
      p: {
        slug,
        service_ids: [service],
        employee_id: null,
        starts_at: at,
        name: 'Hannah Weber',
        phone: '+1 212 555 0199',
        notes: '',
      } as never,
    });
    bookingToken = (data as { token?: string } | null)?.token;
  }
  return {
    slug,
    bookingToken,
    sale: await first('sales', 'id', [['branch_id', owner.branchId]]),
    receipt: await first('sales', 'receipt_token', [['branch_id', owner.branchId]]),
    customer: await first('customers', 'id', [['business_id', owner.businessId]]),
    expense: await first('expenses', 'id', [['branch_id', owner.branchId]]),
    purchase:
      (await first('purchase_bills', 'id', [['branch_id', owner.branchId]])) ??
      (await first('purchase_bills', 'id', [['business_id', owner.businessId]])),
    delivery: (await first('deliveries', 'id', [['branch_id', owner.branchId]])) ?? undefined,
    item: await first('inventory_items', 'id', [['business_id', owner.businessId]]),
    employee: await first('employees', 'id', [['business_id', owner.businessId]]),
    closingDate:
      (await first('cash_closings', 'business_date', [['branch_id', owner.branchId]])) ??
      dateIn(zone),
  };
}

async function newPage(browser: Browser, zone: string, mode: string, size = PHONE) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: zone,
    hasTouch: true,
  });
  const page = watch(await ctx.newPage());
  await page.addInitScript((m) => localStorage.setItem('device.salonType', m), mode);
  return page;
}

async function ownerPage(browser: Browser, zone: string, made: Made) {
  const page = await newPage(browser, zone, made.salon.mode);
  await page.goto('/sign-in');
  await signInOwner(page, made.owner.email, made.owner.password);
  return page;
}

/** Signs back in when a tap ended the session. */
async function stillIn(page: Page, owner: Owner) {
  if (/sign-in|welcome/.test(page.url()) || (await id(page, 'sign-in-as-owner').count())) {
    await page.goto('/sign-in');
    await signInOwner(page, owner.email, owner.password);
  }
}

async function demoSalon(key: SalonKey, zone: string): Promise<Made> {
  const set = SETS.usd;
  const made = await makeSalon(set, set.salons[key], zone, set.day.opening);
  if (key === 'ladies') await makeDay(made, set, dateIn(zone, -1), dateIn(zone, -2));
  if (key === 'gents') await makeMonth(made.owner, set, dateIn(zone));
  return made;
}

test('A-to-Z audit', async ({ browser }) => {
  test.setTimeout(170 * 60_000);
  const zone = afternoonZone();
  const currency = SETS.usd.country.currency;

  if (PART === 'website') {
    await website(browser);
    return;
  }

  const key: SalonKey = PART === 'popups' ? 'ladies' : TYPE;
  const made = await demoSalon(key, zone);
  const ids = await extras(made, zone);

  if (PART === 'popups') {
    const page = await ownerPage(browser, zone, made);
    for (const lang of RUN_LANGS) {
      await localize(made, lang);
      await useLang(page, lang);
      for (const [screen, raw] of OWNER_SCREENS) {
        const path = fill(raw, ids);
        const what = {
          part: 'popups',
          job: JOB,
          type: key,
          role: 'owner',
          lang,
          width: PHONE.width,
          screen,
          path: path ?? raw,
        };
        if (path)
          await safe(what, () => popups(page, made, { lang, screen, path, currency, type: key }));
      }
    }
    return;
  }

  // Screens: the owner on a phone (and a computer for en/ar), then the public pages, then other logins, setup, console.
  for (const size of [PHONE, COMPUTER]) {
    const langs = RUN_LANGS.filter((l) => size === PHONE || l === 'en' || l === 'ar');
    if (!langs.length) continue;
    const page = await ownerPage(browser, zone, made);
    await page.setViewportSize(size);
    for (const lang of langs) {
      await localize(made, lang);
      await useLang(page, lang);
      for (const [screen, raw] of OWNER_SCREENS) {
        const path = fill(raw, ids);
        const base = {
          part: 'screens',
          job: JOB,
          type: key,
          role: 'owner',
          lang,
          width: size.width,
          screen,
          path: path ?? raw,
        };
        if (!path) {
          record({ ...base, findings: [], errors: [], note: 'no demo row for this screen' });
          continue;
        }
        await safe(base, async () => {
          await stillIn(page, made.owner);
          await openScreen(page, path);
          await capture(page, base, currency);
        });
      }
    }
    await page.context().close();

    const visitor = await newPage(browser, zone, made.salon.mode, size);
    await visitor.goto('/welcome');
    for (const lang of langs) {
      for (const [screen, raw] of PUBLIC_SCREENS) {
        const path = fill(raw, ids);
        const base = {
          part: 'screens',
          job: JOB,
          type: key,
          role: 'visitor',
          lang,
          width: size.width,
          screen,
          path: path ?? raw,
        };
        if (!path) {
          record({ ...base, findings: [], errors: [], note: 'no demo row for this screen' });
          continue;
        }
        await safe(base, async () => {
          await useLang(visitor, lang);
          await openScreen(visitor, path);
          await capture(visitor, base, currency);
        });
      }
    }
    await visitor.context().close();
  }

  if (key === 'ladies') {
    for (const r of ROLE_SCREENS) {
      await safe(
        {
          part: 'screens',
          job: JOB,
          type: key,
          role: r.name,
          lang: RUN_LANGS.join(','),
          width: PHONE.width,
          screen: 'sign-in',
          path: '/sign-in',
        },
        async () => {
          const login = await createStaff(made.owner, r.role, { name: `${r.name} demo` });
          if (r.manager)
            await made.owner.client.rpc('set_login_type', {
              p_member: login.memberId,
              p_role: 'manager',
            });
          const page = await newPage(browser, zone, made.salon.mode);
          await page.goto('/sign-in');
          await signInStaff(page, made.owner.code, login.username, login.password);
          for (const lang of RUN_LANGS) {
            await localize(made, lang);
            await useLang(page, lang);
            for (const [screen, path] of r.screens) {
              const base = {
                part: 'screens',
                job: JOB,
                type: key,
                role: r.name,
                lang,
                width: PHONE.width,
                screen,
                path,
              };
              await safe(base, async () => {
                await openScreen(page, path);
                await capture(page, base, currency);
              });
            }
          }
          await page.context().close();
        },
      );
    }
  }

  if (key === 'gents') {
    const what = {
      part: 'screens',
      job: JOB,
      type: 'gents',
      role: 'new-owner',
      lang: RUN_LANGS.join(','),
      width: PHONE.width,
      screen: 'setup',
      path: '/setup',
    };
    await safe(what, () => setupScreens(browser, zone, currency));
    await safe({ ...what, role: 'platform-owner', screen: 'console', path: '/console' }, () =>
      consoleScreens(browser, zone, currency, made),
    );
  }
});

/** The setup wizard, step by step, for a new owner per language (the last step is not sent). */
async function setupScreens(browser: Browser, zone: string, currency: string) {
  for (const lang of RUN_LANGS) {
    const email = `audit-setup-${uid()}@e2e.test`;
    const password = 'Owner1234!';
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Sara Ali' },
    });
    if (error) throw error;
    await admin.from('email_confirmations').insert({ user_id: data.user.id, email, how: 'admin' });
    const page = await newPage(browser, zone, 'gents');
    await page.goto('/sign-in');
    await useLang(page, lang);
    await page.goto('/sign-in');
    await settle(page);
    await id(page, 'sign-in-as-owner').click();
    await field(page, 'email').fill(email);
    await field(page, 'password').fill(password);
    await id(page, 'sign-in-submit').click();
    await id(page, 'setup-next').waitFor({ state: 'visible', timeout: 30_000 });
    const steps: [string, (() => Promise<void>) | null][] = [
      ['setup-1-type', null],
      ['setup-2-salon-name', () => field(page, 'businessName').fill('Northside Barbers')],
      ['setup-3-country', null],
      ['setup-4-branch', () => field(page, 'branchName').fill('Main Street')],
      ['setup-5-opening-cash', () => field(page, 'openingCash').fill('400')],
    ];
    for (const [i, [screen, prepare]] of steps.entries()) {
      await settle(page);
      if (prepare) await prepare().catch(() => undefined);
      await capture(
        page,
        {
          part: 'screens',
          job: JOB,
          type: 'gents',
          role: 'new-owner',
          lang,
          width: PHONE.width,
          screen,
          path: '/setup',
        },
        currency,
      );
      if (i < steps.length - 1)
        await id(page, 'setup-next')
          .click()
          .catch(() => undefined);
    }
    await page.context().close();
  }
}

/** The platform console's tabs, as the platform owner. */
async function consoleScreens(browser: Browser, zone: string, currency: string, made: Made) {
  await makePlatformAdmin(made.owner.email);
  const page = await ownerPage(browser, zone, made);
  await page.setViewportSize(COMPUTER);
  for (const lang of RUN_LANGS) {
    await useLang(page, lang);
    for (const tab of CONSOLE_TABS) {
      const path = `/console?tab=${tab}`;
      await openScreen(page, path);
      await capture(
        page,
        {
          part: 'screens',
          job: JOB,
          type: 'console',
          role: 'platform-owner',
          lang,
          width: COMPUTER.width,
          screen: `console-${tab}`,
          path,
        },
        currency,
      );
    }
  }
  await page.context().close();
}

interface Btn {
  name: string;
  testId?: string;
}

async function buttonsOn(page: Page): Promise<Btn[]> {
  return page.evaluate(() => {
    const seen = new Set<string>();
    const els = [
      ...document.querySelectorAll(
        '[role="button"], [role="radio"], [role="switch"], [role="checkbox"], button',
      ),
    ] as HTMLElement[];
    return els
      .filter((e) => {
        if (e.closest('[aria-hidden="true"]') || e.closest('[role="tablist"]')) return false;
        const r = e.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(e).visibility !== 'hidden' &&
          e.getAttribute('aria-disabled') !== 'true'
        );
      })
      .map((e) => ({
        name: (e.getAttribute('aria-label') || e.innerText || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80),
        testId: e.getAttribute('data-testid') ?? undefined,
      }))
      .filter(
        (b) =>
          (b.name || b.testId) && !seen.has(b.testId ?? b.name) && seen.add(b.testId ?? b.name),
      );
  });
}

/** Taps every button on the screen, one at a time from a fresh load, and checks each pop-up that opens. */
async function popups(
  page: Page,
  made: Made,
  s: { lang: Lang; screen: string; path: string; currency: string; type: string },
) {
  await stillIn(page, made.owner);
  await openScreen(page, s.path);
  const list = (await buttonsOn(page))
    .filter((b) => !(b.testId && SKIP_IDS.test(b.testId)))
    .slice(0, 45);
  record({
    part: 'popups',
    job: JOB,
    type: s.type,
    role: 'owner',
    lang: s.lang,
    width: PHONE.width,
    screen: s.screen,
    path: s.path,
    findings: [],
    errors: [],
    note: `${list.length} buttons`,
  });
  for (const b of list) {
    await stillIn(page, made.owner);
    await openScreen(page, s.path);
    const target = b.testId
      ? page.locator(`[data-testid="${b.testId}"]`).filter({ visible: true }).first()
      : page.getByRole('button', { name: b.name, exact: true }).filter({ visible: true }).first();
    if (!(await target.count())) continue;
    const before = await page.locator('[aria-modal="true"]').count();
    await target.click({ timeout: 5_000 }).catch(() => undefined);
    await page.waitForTimeout(1_000);
    const after = await page.locator('[aria-modal="true"]').count();
    const errors = pageErrors.get(page) ?? [];
    if (after > before) {
      await page.waitForTimeout(400);
      await capture(
        page,
        {
          part: 'popups',
          job: JOB,
          type: s.type,
          role: 'owner',
          lang: s.lang,
          width: PHONE.width,
          screen: s.screen,
          path: s.path,
          popup: { button: b.name, testId: b.testId },
        },
        s.currency,
        true,
      );
    } else if (errors.length) {
      record({
        part: 'popups',
        job: JOB,
        type: s.type,
        role: 'owner',
        lang: s.lang,
        width: PHONE.width,
        screen: s.screen,
        path: s.path,
        popup: { button: b.name, testId: b.testId },
        findings: [],
        errors: errors.splice(0),
        note: 'tap without a pop-up',
      });
    }
  }
}

/** The website: every home page, the app's public pages in each language, "not found", and every link on them. */
async function website(browser: Browser) {
  const site = process.env.AUDIT_SITE ?? 'http://127.0.0.1:8097';
  const pages: [string, (l: Lang) => string][] = [
    ['home', (l) => (l === 'en' ? '/' : `/${l}`)],
    ['not-found', () => '/no-such-page'],
  ];
  const checked = new Map<string, number | string>();
  for (const size of [PHONE, COMPUTER]) {
    for (const lang of RUN_LANGS.filter((l) => size === PHONE || l === 'en' || l === 'ar')) {
      const ctx = await browser.newContext({
        viewport: size,
        deviceScaleFactor: 1,
        locale: lang === 'en' ? 'en-US' : lang,
        timezoneId: 'Asia/Dubai',
      });
      const page = watch(await ctx.newPage());
      await page.addInitScript((l) => localStorage.setItem('settings.language', l), lang);
      for (const [screen, pathOf] of pages) {
        const path = pathOf(lang);
        const res = await page.goto(site + path).catch(() => null);
        await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => undefined);
        await page.waitForTimeout(800);
        const dir = `${OUT}/website/${lang}-${size.width}`;
        mkdirSync(dir, { recursive: true });
        const shot = `${dir}/${screen}.jpg`;
        await page.screenshot({ path: shot, type: 'jpeg', quality: 70, fullPage: true });
        await words(page, lang);
        const findings = await page.evaluate(inPageAudit, {
          lang,
          dialogOnly: false,
          currency: 'USD',
        });
        let flagged: string | undefined;
        if (findings.some((f) => f.box)) {
          await page.addStyleTag({ content: FLAG_STYLE });
          flagged = `${dir}/${screen}--flagged.jpg`;
          await page.screenshot({ path: flagged, type: 'jpeg', quality: 70, fullPage: true });
        }
        // Links: each address once.
        const links = await page.evaluate(() =>
          [...document.querySelectorAll('a[href]')].map((a) => (a as HTMLAnchorElement).href),
        );
        for (const href of links) {
          if (checked.has(href) || /^(mailto|tel|sms|whatsapp|javascript):/.test(href)) continue;
          const local = href.startsWith(site);
          const r = await page.request
            .get(href, { timeout: 15_000, maxRedirects: 5, failOnStatusCode: false })
            .catch((e: Error) => e.message.split('\n')[0]!);
          checked.set(href, typeof r === 'string' ? r : r.status());
          const status = checked.get(href)!;
          const bad = typeof status === 'string' || status >= 400;
          const expected404 = local && /no-such/.test(href);
          if (bad && !expected404)
            findings.push({
              kind: local ? 'broken-link' : 'outside-link',
              text: href.replace(site, ''),
              detail: `answers ${status}`,
            });
        }
        const errors = (pageErrors.get(page) ?? []).splice(0);
        record({
          part: 'website',
          job: JOB,
          role: 'visitor',
          lang,
          width: size.width,
          screen,
          path,
          shot,
          flagged,
          findings,
          errors,
          note: `status ${res?.status() ?? 'none'}`,
        });
      }
      await ctx.close();
    }
  }
  mkdirSync(dirname(`${OUT}/links.json`), { recursive: true });
  appendFileSync(`${OUT}/links.json`, JSON.stringify([...checked.entries()]));
}
