/**
 * Pushes in the person's language (Batch 2, item 7): the push sender words each alert with a copy of the app's own
 * wording (./words.ts) and translations, so the phone says what the alerts list says. This fails while the copies are
 * out of date (run node scripts/push-words.mjs) or while the sender's small translator differs from the app's.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  formats,
  LANGUAGES,
  money,
  translator,
} from '../../../supabase/functions/send-push/translate';
import { CURRENCY_DECIMALS, PUSH_WORDS } from '../../../supabase/functions/send-push/pushWords';
import { notificationWords as pushNotificationWords } from '../../../supabase/functions/send-push/words';
import { consoleAlertWords } from '../../../supabase/functions/send-push/consoleWords';
import { i18n, initI18n, loadLanguage, type Language } from '@/lib/i18n';
import { CURRENCIES } from '@/lib/currencies';
import { setActiveCurrency } from '@/lib/money';
import { clockPattern, setTwelveHourClock, uses12HourClock } from '@/lib/clock';
import { formatAt } from '@/lib/dates';

import { notificationHref } from './links';
import { notificationPath } from './paths';
import { notificationText, type Formats } from './text';
import { NOTIFICATION_TYPES } from './words';

const TWELVE_HOUR_AT_START = uses12HourClock();

const root = join(__dirname, '../../..');
const PUSH_KEYS = [
  'notifications.types',
  'notifications.approvedBy',
  'approvalLog',
  'compliance.types',
  'queue.guest',
  'inventory.outCount',
  'inventory.lowShort',
  'more.title',
  'more.rows.plan',
  'leave.types',
  'leave.range',
  'leave.half',
  'remind.push',
  'console.alerts.kinds',
  'console.alerts.test',
  'console.alerts.noSalon',
  'console.plans.months',
  'console.alerts.dubai',
  'console.alerts.first',
  'plan.names',
  'auth.salonType',
];
type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, path = '', out: Record<string, string> = {}) => {
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith('_')) continue;
    const at = path ? `${path}.${key}` : key;
    if (typeof value === 'string') {
      if (PUSH_KEYS.some((p) => at === p || at.startsWith(`${p}.`) || at.startsWith(`${p}_`)))
        out[at] = value;
    } else flatten(value, at, out);
  }
  return out;
};

const f: Formats = {
  at: (iso) => `@${iso.slice(11, 16)}`,
  day: (date, pattern) => `${pattern}:${date}`,
  time: (iso, zone) => `${iso.slice(11, 16)} ${zone}`,
};
const FULL = {
  customer: 'Amal',
  at: '2026-12-15T10:30:00Z',
  date: '2026-12-14',
  due: '2026-12-20',
  month: '2026-11',
  expires_on: '2027-01-10',
  until: '2027-01-31',
  amount_minor: 14175,
  variance_minor: -2500,
  left_minor: 9000,
  sales_minor: 123450,
  doc_type: 'trade_licence',
  days: 3,
  name: 'Omar',
  item: 'Gloves',
  qty: 2,
  unit: 'pairs',
  number: 4,
  supplier: 'Gulf Beauty',
  branch: 'Al Barsha',
  minutes: 25,
  n: 2,
  period: '2026-11',
  preview: 'Can I add a branch?',
  from: 'Layla · Palm Salon',
  holder: 'Rana',
  limit: 1000,
  pct: 1500,
  sales: 7,
  reason: 'Gave wrong change',
  by: 'Rana',
  approved_by: 'Omar',
  amount: 2500,
  counted_by: 'Rana',
  message: 'Welcome aboard.',
  pending_closes: 1,
  out_of_stock: 2,
  low_stock: 3,
  type_key: 'annual',
  to: '2026-12-18',
};
const PERSON = { name: 'Omar', at: '2027-01-05T09:00:00Z' };
const PEOPLE = ['Ali', 'Ben', 'Cem', 'Dia'].map((name) => ({ ...PERSON, name }));
const VARIANTS: Record<string, Record<string, unknown>>[] = [
  {
    staff_not_in: { people: [PERSON] },
    staff_clocked_in: { people: [{ ...PERSON, late: 12 }] },
    staff_clocked_out: { people: [{ ...PERSON, worked: 515 }] },
    staff_new_device: { device: 'Chrome · Android' },
  },
  {
    staff_not_in: { people: [{ ...PERSON, came: '2027-01-05T09:25:00Z' }, ...PEOPLE] },
    staff_clocked_in: { people: PEOPLE },
    staff_clocked_out: { people: PEOPLE.slice(2) },
    low_stock: { out: true },
    document_due: { days: 0 },
    plan_ending: { days: 0, until: '2027-01-12' },
    booking_moved: { reassigned: true },
    refund_requested: { receipt_no: 'DT-000004' },
    plan_offer: { pilot: true },
    refund_made: { action: 'deposit_refund' },
    leave_requested: { half: 'morning' },
    leave_approved: { type_key: null, type: 'Emergency', note: 'Get well soon' },
  },
  {
    document_due: { days: 1 },
    plan_ending: { days: 14, until: '2027-01-12' },
    cash_difference: { variance_minor: 1200 },
    discount_over_limit: { limit: null },
    leave_declined: { to: null, note: 'Busy week' },
  },
];

beforeAll(async () => {
  setActiveCurrency('AED');
  await initI18n('en');
  for (const language of LANGUAGES) await loadLanguage(language as Language);
});
afterAll(() => setActiveCurrency(null));

it("the push sender has the app's wording, word for word (scripts/push-words.mjs)", () => {
  const source = readFileSync(join(root, 'src/features/notifications/words.ts'), 'utf8');
  const copy = readFileSync(join(root, 'supabase/functions/send-push/words.ts'), 'utf8');
  expect(copy).toBe(
    `// Copied by scripts/push-words.mjs from src/features/notifications/words.ts: do not edit by hand.\n${source}`,
  );
});

it('the push sender has the Console alert wording, word for word (scripts/push-words.mjs)', () => {
  const source = readFileSync(join(root, 'src/features/console/alertWords.ts'), 'utf8');
  const copy = readFileSync(join(root, 'supabase/functions/send-push/consoleWords.ts'), 'utf8');
  expect(copy).toBe(`// Copied by scripts/push-words.mjs from src/features/console/alertWords.ts: do not edit by hand.\n${source}`);
});

it.each(LANGUAGES)('a Console alert has all its words in %s', (language) => {
  const t = translator(language, PUSH_WORDS);
  for (const kind of ['new_salon', 'plan_chosen', 'card_paid', 'card_review', 'card_unfinished', 'card_disputed', 'pilot'])
    for (const type of ['gents', 'ladies', 'unisex', 'wellness', 'pets']) {
      const w = consoleAlertWords({ id: 'a', kind, at: '2026-12-28T14:56:00Z', salon: 'Glow', country: 'IN', type, plan: 'starter', months: 3, test: true }, t, {
        at: formats(language, 'Asia/Dubai').at,
        country: (code) => code,
      });
      expect(`${w.title} ${w.body}`).not.toMatch(/console\.|plan\.|auth\.|\{\{/);
      expect(w.body).toContain('Glow');
    }
  expect(t('console.alerts.first.title')).not.toContain('console.');
});

it('the push sender has the screens a website notification opens, word for word (scripts/push-words.mjs)', () => {
  const source = readFileSync(join(root, 'src/features/notifications/paths.ts'), 'utf8');
  const copy = readFileSync(join(root, 'supabase/functions/send-push/paths.ts'), 'utf8');
  expect(copy).toBe(
    `// Copied by scripts/push-words.mjs from src/features/notifications/paths.ts: do not edit by hand.\n${source}`,
  );
});

it.each([
  ['appointment', 'a1', {}],
  ['approval', null, {}],
  ['attendance', null, {}],
  ['cash_closing', null, { date: '2026-12-16' }],
  ['cash_closing', null, {}],
  ['delivery', 'd1', {}],
  ['delivery', null, {}],
  ['inventory_item', 'i1', {}],
  ['period', null, {}],
  ['purchase_bill', 'p1', {}],
  ['payroll_run', 'r1', {}],
  ['sale', 's1', {}],
  ['sale', null, {}],
  ['compliance_document', 'c1', {}],
  ['support', 't1', {}],
  ['support_console', 't1', {}],
  ['plan', null, {}],
  ['leave', 'l1', {}],
  [null, null, {}],
] as [string | null, string | null, Record<string, unknown>][])(
  'a website notification about %s (%s) opens the screen the app opens',
  (entity_type, entity_id, data) => {
    const n = { type: 'x', entity_type, entity_id, data };
    const href = notificationHref(n);
    const path =
      typeof href === 'string'
        ? href
        : Object.entries((href.params ?? {}) as Record<string, string>).reduce(
            (p, [key, value]) => p.replace(`[${key}]`, encodeURIComponent(value)),
            href.pathname as string,
          ).concat(href.pathname === '/queue' ? `?visit=${(href.params as { visit: string }).visit}` : '');
    expect(notificationPath(n)).toBe(path);
  },
);

it.each(LANGUAGES)(
  "the push sender has the app's %s words and every currency's decimals",
  (language) => {
    const locale = JSON.parse(
      readFileSync(join(root, 'src/locales', `${language}.json`), 'utf8'),
    ) as Tree;
    expect(PUSH_WORDS[language]).toEqual(flatten(locale));
    expect(CURRENCY_DECIMALS).toEqual(
      Object.fromEntries(Object.entries(CURRENCIES).map(([code, c]) => [code, c.decimals])),
    );
  },
);

it.each(LANGUAGES)('in %s, every alert pushed reads as in the app', (language) => {
  const app = i18n.getFixedT(language);
  const push = translator(language, PUSH_WORDS);
  for (const type of [...NOTIFICATION_TYPES, 'some_new_type']) {
    for (const variant of VARIANTS) {
      for (const data of [{}, { ...FULL, ...(variant[type] ?? {}) }]) {
        const alert = { type, title: 'Stored title', body: 'Stored body', data };
        expect([
          type,
          pushNotificationWords(alert, push, f, money('AED', CURRENCY_DECIMALS)),
        ]).toEqual([type, notificationText(alert, app, f)]);
      }
    }
  }
});

it("writes amounts and dates as the app does: the salon's currency, the language's names, Latin digits", () => {
  expect(money('KWD', CURRENCY_DECIMALS).amount(2100)).toBe('KWD 2.100');
  expect(money('AED', CURRENCY_DECIMALS).amount(-500)).toBe('-AED 5.00');
  expect(money('JPY', CURRENCY_DECIMALS).amount(1234567)).toBe('JPY 1,234,567');
  expect(money('AED', CURRENCY_DECIMALS).bps(887.5)).toBe('8.875%');
  const dubai = formats('ar', 'Asia/Dubai');
  expect(dubai.at('2026-12-15T10:30:00Z')).toBe('الثلاثاء 15 ديسمبر · 2:30 م');
  expect(formats('en', 'Asia/Dubai').day('2026-11-01', 'MMMM yyyy')).toBe('November 2026');
  expect(formats('hi', 'Asia/Kolkata').at('2026-12-15T10:30:00Z')).toMatch(/ · 4:00 PM$/);
  expect(formats('en', 'Not/AZone').at('2026-12-15T10:30:00Z')).toMatch(/ · 10:30 AM$/);
  expect(formats('en', 'Asia/Dubai').at('2026-12-15T20:05:00Z')).toMatch(/ · 12:05 AM$/);
});

it('writes times as the app does in each language (owner, 16 Dec 2026)', () => {
  const at = '2026-12-15T10:30:00Z';
  const time = (language: string) => formats(language, 'Asia/Dubai').at(at).split(' · ').pop();
  // 12-hour, as on a 12-hour phone; Urdu kept left to right.
  for (const language of ['en', 'ar', 'ur', 'hi']) {
    setTwelveHourClock(true);
    expect(time(language)).toBe(formatAt(at, 'Asia/Dubai', clockPattern('HH:mm'), language));
  }
  expect(time('ur')).toBe('\u20662:30 PM\u2069');
  expect(time('hi')).toBe('2:30 PM');
  // 24-hour, as phones in Spanish, French and Portuguese usually show.
  for (const language of ['es', 'fr', 'pt']) {
    setTwelveHourClock(false);
    expect(time(language)).toBe(formatAt(at, 'Asia/Dubai', clockPattern('HH:mm'), language));
    expect(time(language)).toBe('14:30');
  }
  setTwelveHourClock(TWELVE_HOUR_AT_START);
});
