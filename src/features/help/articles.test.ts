/**
 * The help articles stay true to the app (Help A to Z, item 5): a test fails when an article names a button, screen or
 * setting the app no longer has, sends someone to a screen that does not exist, or leaves a screen without help.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

import { HELP_ARTICLES } from './articles';
import { HELP_GROUPS, wordKeys, type HelpText } from './model';
import { matchesScreen, pathOfFile } from './routes';

const LOCALES = { en, ar, hi, ur, es, fr, pt } as Record<string, unknown>;
const ROLES = ['owner', 'manager', 'cashier', 'staff', 'accountant'];

/** The 78 articles of the approved plan (20 Dec 2026), three for Special Hours (22 Dec 2026), and four for Home Service. */
const PLANNED = [
  'getting-started',
  'salon-details',
  'branches',
  'opening-hours',
  'special-hours',
  'breaks',
  'day-end',
  'salon-type',
  'add-to-phone',
  'language',
  'add-staff',
  'staff-login',
  'roles',
  'staff-branches',
  'staff-password',
  'quick-switch',
  'controls',
  'staff-leaves',
  'add-service',
  'service-categories',
  'change-price',
  'stop-service',
  'booking-page',
  'booking-link-google',
  'new-booking',
  'walk-in',
  'queue',
  'online-booking-alerts',
  'booking-notes',
  'home-service-setup',
  'home-booking',
  'home-visits',
  'quick-sale',
  'split-payment',
  'discount',
  'tips',
  'receipt',
  'refund',
  'find-sale',
  'tax',
  'google-review',
  'add-customer',
  'customer-numbers',
  'same-phone',
  'merge-customers',
  'customer-history',
  'sell-package',
  'make-package',
  'use-package',
  'make-membership',
  'sell-membership',
  'pause-membership',
  'member-card',
  'loyalty',
  'use-reward',
  'gift-cards',
  'gift-card-page',
  'prepaid-report',
  'cash-closing',
  'home-cash',
  'opening-cash',
  'expenses',
  'petty-cash',
  'suppliers-bills',
  'accounting',
  'close-period',
  'add-product',
  'opening-stock',
  'stock-count',
  'deliveries',
  'payroll',
  'commission',
  'my-pay',
  'attendance',
  'leave-request',
  'leave-approve',
  'approvals',
  'reports',
  'compliance',
  'hygiene-log',
  'notifications',
  'backup',
  'plan-billing',
  'plan-inactive',
  'plans-prices',
  'billing-periods',
  'starter-includes',
  'upgrade-plan',
  'price-country',
  'pay-commission',
  'product-list',
  'sign-in-problems',
  'delete-account',
  'help',
  'import-fresha',
  'import-booksy',
  'import-file',
  'import-team',
  'import-contacts',
  'import-undo',
  'import-stock',
  'import-gift-cards',
  'import-packages',
  'cancel-balance',
  'opening-balances',
  'customer-details',
  'pet-records',
  'pet-prices',
  'pet-settings',
  'pet-booking',
  'pet-visit',
  'pet-reminders',
  'bather-groomer',
  'pet-report-card',
  'pets-due',
  'grooming-van',
  'pet-report',
  'booking-rules',
  'approve-bookings',
  'add-ons',
  'price-by-person',
  'waitlist',
  'group-booking',
  'repeat-booking',
  'free-time',
  'team-alerts',
  'customer-flags',
  'cancellation-policy',
  'send-booking-link',
  'customer-reminders',
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const ROOT = join(__dirname, '../../..');
const SCREENS = files(join(ROOT, 'app'))
  .map((f) => f.slice(ROOT.length + 1))
  .filter((f) => f.endsWith('.tsx') && !f.includes('_layout') && !f.includes('+'));
const PATHS = SCREENS.map(pathOfFile);
/** Signed-in screens: each needs help behind its "?". */
const APP_SCREENS = SCREENS.filter((f) => f.startsWith('app/(app)/')).map(pathOfFile);

function word(dict: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (d, k) => (d && typeof d === 'object' ? (d as Record<string, unknown>)[k] : undefined),
      dict,
    );
}
const texts = (t: HelpText) => [
  t.title,
  t.short,
  ...t.steps,
  ...(t.problems ?? []).flatMap((p) => [p.q, p.a]),
];

it('has every article of the plan, each once, in a known group', () => {
  const ids = HELP_ARTICLES.map((a) => a.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect([...PLANNED].sort()).toEqual([...ids].sort());
  for (const a of HELP_ARTICLES) expect(HELP_GROUPS).toContain(a.group);
});

it('says who can do each task, and links only to articles that exist', () => {
  const ids = new Set(HELP_ARTICLES.map((a) => a.id));
  for (const a of HELP_ARTICLES) {
    expect(a.roles.length).toBeGreaterThan(0);
    for (const r of a.roles) expect(ROLES).toContain(r);
    for (const r of a.related ?? []) expect([a.id, ids.has(r)]).toEqual([a.id, true]);
  }
});

it('writes each English article in full', () => {
  for (const a of HELP_ARTICLES) {
    const t = a.text.en;
    expect([a.id, t.title.length > 5, t.short.length > 20, t.steps.length >= 2]).toEqual([
      a.id,
      true,
      true,
      true,
    ]);
  }
});

it('names only words the app has, in every language', () => {
  const missing: string[] = [];
  for (const a of HELP_ARTICLES) {
    for (const [lang, t] of Object.entries(a.text)) {
      for (const key of texts(t as HelpText).flatMap(wordKeys)) {
        for (const [code, dict] of Object.entries(LOCALES)) {
          if (typeof word(dict, key) !== 'string')
            missing.push(`${a.id} (${lang}): ${key} not in ${code}`);
        }
      }
    }
  }
  expect(missing).toEqual([]);
});

it('sends Take Me There only to screens that exist', () => {
  const bad: string[] = [];
  for (const a of HELP_ARTICLES) {
    if (a.route && !PATHS.includes(a.route)) bad.push(`${a.id}: ${a.route}`);
    for (const s of a.screens ?? []) if (!PATHS.includes(s)) bad.push(`${a.id}: ${s}`);
  }
  expect(bad).toEqual([]);
});

it('puts help behind the "?" of every signed-in screen', () => {
  const covered = (path: string) =>
    HELP_ARTICLES.some((a) =>
      [a.route, ...(a.screens ?? [])].some((s) => s && matchesScreen(s, path)),
    );
  expect(APP_SCREENS.filter((p) => !covered(p))).toEqual([]);
});
