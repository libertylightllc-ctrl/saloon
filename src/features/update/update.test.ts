/** A new version of the app reloads the page only when nothing is going on, and never in a sale or a form. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { allCalm, decide, IDLE_MS, isCustomerPage, openScreens, type Moment } from './calm';

const root = join(__dirname, '../../..');
const free: Moment = { calmScreens: true, held: false, typing: false, dialog: false, saving: false, idleMs: IDLE_MS };

const tabs = (index: number) => ({
  name: '(tabs)',
  state: { type: 'tab', index, routes: ['index', 'queue', 'sale', 'customers', 'closing-tab', 'more'].map((name) => ({ name })) },
});
const app = (...over: { name: string; state?: unknown; params?: object }[]) => ({ type: 'stack', routes: [{ name: '(app)', state: { type: 'stack', routes: [tabs(0), ...over] } }] });

it('reloads by itself when nothing is typed, open, sold or saved', () => {
  expect(decide(free)).toBe('reload');
});

it.each([
  ['a sale or a count is in progress', { held: true }],
  ['someone is typing', { typing: true }],
  ['a sheet is open', { dialog: true }],
  ['a form is open', { calmScreens: false }],
])('only asks while %s, however long nobody touches it', (_, now) => {
  expect(decide({ ...free, ...now, idleMs: 24 * 3600_000 })).toBe('ask');
});

it('waits while something is saved or the screen was just touched', () => {
  expect(decide({ ...free, saving: true })).toBe('wait');
  expect(decide({ ...free, idleMs: IDLE_MS - 1 })).toBe('wait');
});

it('knows the open screens: the chosen tab and every page of the stack', () => {
  expect(openScreens(app())).toEqual(['']);
  expect(openScreens(app({ name: 'sales', state: { type: 'stack', routes: [{ name: 'index' }, { name: '[id]' }] } }))).toEqual(['', 'sales', 'sales/[id]']);
});

it('is calm on Home and lists; not with a form open, even under another page', () => {
  expect(allCalm(app(), '/')).toBe(true);
  expect(allCalm(app({ name: 'services', state: { type: 'stack', routes: [{ name: 'index' }] } }), '/services')).toBe(true);
  expect(allCalm(app({ name: 'services', state: { type: 'stack', routes: [{ name: 'index' }, { name: 'form' }] } }), '/services')).toBe(false);
  expect(allCalm(app({ name: 'appointment/new' }, { name: 'notifications' }), '/notifications')).toBe(false);
  expect(allCalm({ type: 'stack', routes: [{ name: '(auth)', state: { type: 'stack', routes: [{ name: 'sign-up' }] } }] }, '/sign-up')).toBe(false);
  expect(allCalm(undefined, '/')).toBe(false);
});

it('is not calm while the app still finds its first screen', () => {
  expect(allCalm({ type: 'stack', routes: [{ name: '(app)' }] }, '/')).toBe(false);
  expect(allCalm({ type: 'stack', routes: [{ name: '__root' }] }, '/')).toBe(false);
  expect(allCalm(app({ name: 'customers', params: { screen: 'form' } }), '/')).toBe(false);
  expect(allCalm(app(), '/add-to-phone')).toBe(false);
});

it('every form screen of the app counts as in the middle of something', () => {
  for (const form of ['appointment/new', 'appointment/group', 'customers/form', 'expenses/new', 'purchases/new', 'deliveries/new', 'inventory/count', 'inventory/form', 'inventory/opening', 'staff/form', 'services/form', 'hours/edit', 'home-visits/pay', 'settings/branch', 'settings/branches', 'plan/index', 'payroll/index']) {
    expect(existsSync(join(root, 'app/(app)', `${form}.tsx`))).toBe(true);
    expect(allCalm(app({ name: form }), '/')).toBe(false);
  }
});

it('leaves the customers’ own pages alone', () => {
  for (const path of ['/b/my-salon', '/booking/abc', '/card/abc', '/gift/abc', '/r/abc', '/report-card/abc']) expect(isCustomerPage(path)).toBe(true);
  for (const path of ['/', '/queue', '/sale', '/reports', '/gift-cards', '/pets-due']) expect(isCustomerPage(path)).toBe(false);
});

it('the sale and the cash count hold the update', () => {
  for (const file of ['src/features/sale/SaleScreen.tsx', 'src/features/closing/CountForm.tsx']) {
    expect(readFileSync(join(root, file), 'utf8')).toMatch(/useHoldUpdate\(/);
  }
});

it('the version file is never kept from an old visit', () => {
  const { headers } = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as { headers: { source: string; headers: unknown[] }[] };
  expect(headers.find((h) => h.source === '/version.json')?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-store' });
});
