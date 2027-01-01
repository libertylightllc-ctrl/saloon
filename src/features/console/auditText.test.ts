/** Console → Changes in sentences (final brief E2), with the live log's own entries among the examples. */
import { formatBusinessDate } from '@/lib/dates';
import { i18n, initI18n } from '@/lib/i18n';
import arabic from '@/locales/ar.json';

import type { AuditRow } from './api';
import { auditSentence } from './auditText';

const row = (action: string, before: AuditRow['before'], after: AuditRow['after'], extra: Partial<AuditRow> = {}): AuditRow => ({
  id: action,
  actor: 'owner@saloqo.test',
  action,
  salon: null,
  subject: null,
  before,
  after,
  created_at: '2026-10-28T10:00:00Z',
  ...extra,
});
const say = (r: AuditRow, lng = 'en') =>
  auditSentence(r, i18n.getFixedT(lng) as (key: string, values?: Record<string, unknown>) => string, (d, p) => formatBusinessDate(d, p, lng));

const settings = { billing_enabled: false, pilot_free_days: 90, pilot_max_salons: 20, public_free_days: 30 };

beforeAll(async () => {
  await initI18n('en');
  if (!i18n.hasResourceBundle('ar', 'translation')) i18n.addResourceBundle('ar', 'translation', arabic);
});

it('settings: only what changed, by the names Console → Settings uses', () => {
  expect(say(row('settings', settings, { ...settings, pilot_max_salons: 15 }))).toBe('Pilot places: 20 → 15');
  expect(say(row('settings', { ...settings, billing_enabled: true }, { ...settings, public_free_days: 14 }))).toBe(
    'Billing: on → off · Free days for a new salon: 30 → 14',
  );
  expect(say(row('settings', settings, settings))).toBe('Settings saved, nothing changed');
  expect(say(row('settings:contact', { whatsapp_number: null, whatsapp_message: 'Hi' }, { whatsapp_number: '+971501234567', whatsapp_message: 'Hello' }))).toBe(
    'WhatsApp number: — → +971501234567 · WhatsApp message changed',
  );
  expect(say(row('settings:currency', { reporting_currency: 'USD' }, { reporting_currency: 'AED' }))).toBe('Reporting currency: USD → AED');
});

it('Settings → Company: what changed, an address only as changed, and why (still-open brief, Part 1.1)', () => {
  const r = row(
    'settings:company',
    { company_name: '', licence_number: 'CL-0001', company_address: 'Office 1' },
    { company_name: 'Cedar Labs FZ-LLC', licence_number: 'CL-0002', company_address: 'Office 2', reason: 'New licence' },
  );
  expect(say(r)).toBe('Company: Legal name: — → Cedar Labs FZ-LLC · Licence number: CL-0001 → CL-0002 · Address changed · New licence');
  expect(say({ ...r, after: { company_name: 'Cedar Labs FZ-LLC', licence_number: 'CL-0002', company_address: 'Office 2' } })).toBe(
    'Company: Legal name: — → Cedar Labs FZ-LLC · Licence number: CL-0001 → CL-0002 · Address changed',
  );
});

it('the price list: a currency added, a price changed, a currency taken off (Part 2.1)', () => {
  const qar = { '1': { branch_minor: 5000, login_minor: 1000 }, '6': { branch_minor: 27000, login_minor: 5400 }, '12': { branch_minor: 48000, login_minor: 9600 } };
  const plain = (s: string) => s.replace(/\u00a0/g, ' ');
  expect(plain(say(row('settings:prices', { currency: 'QAR', lengths: null }, { currency: 'QAR', lengths: qar, reason: 'Qatar launch' })))).toBe(
    'Prices, QAR: added (1 Month: QAR 50.00 a branch, QAR 10.00 each extra login · 6 Months: QAR 270.00 a branch, QAR 54.00 each extra login · ' +
      '12 Months: QAR 480.00 a branch, QAR 96.00 each extra login) · Qatar launch',
  );
  const up = { ...qar, '1': { branch_minor: 6000, login_minor: 1000 } };
  expect(plain(say(row('settings:prices', { currency: 'QAR', lengths: qar }, { currency: 'QAR', lengths: up, reason: 'Up' })))).toBe(
    'Prices, QAR: 1 Month a branch QAR 50.00 → QAR 60.00 · Up',
  );
  expect(say(row('settings:prices', { currency: 'QAR', lengths: up }, { currency: 'QAR', lengths: null, reason: 'Not yet' }))).toBe(
    'Prices, QAR: taken off the list · Not yet',
  );
});

it('the new plans: switched on, a price, a country and a salon’s country (22 Dec 2026)', () => {
  const plain = (s: string) => s.replace(/\u00a0/g, ' ');
  expect(say(row('settings:new_plans', { on: false }, { on: true, kept_old_price: 2, reason: 'Go-live' }))).toBe('New plans switched on. Salons keeping the old price: 2 · Go-live');
  const three = { '3': { branch_minor: 2997, person_minor: 0 } };
  expect(
    plain(say(row('settings:plan_prices', { list: 'standard', plan: 'starter', lengths: three }, { list: 'standard', plan: 'starter', lengths: { '3': { branch_minor: 3297, person_minor: 0 } }, reason: 'Up' }))),
  ).toBe('Standard Prices, Starter: 3 Months a branch USD 29.97 → USD 32.97 · Up');
  expect(say({ ...row('settings:lower_country', { included: true }, { included: false, reason: 'Moved' }), salon: null, subject: 'KE' })).toBe('Lower prices: Kenya taken off · Moved');
  expect(say(row('plan:country', { country: 'IN' }, { country: 'AE', whole_salon: false, reason: 'Lives in Dubai' }))).toContain('country for the price India → United Arab Emirates · Lives in Dubai');
});

it('tax: registered, a rate added, changed and taken off, in English and Arabic (Part 2.3)', () => {
  const ae = { vat_registered: false, trn: null, rates: [{ country_code: 'AE', rate_bps: 500 }] };
  const on = { vat_registered: true, trn: '100200300400500', rates: [{ country_code: 'AE', rate_bps: 500 }, { country_code: 'GB', rate_bps: 2000 }] };
  expect(say(row('settings:tax', ae, { ...on, reason: 'VAT registered' }))).toBe('Tax: registered for VAT · GB 20% added · VAT registered');
  const down = { ...on, rates: [{ country_code: 'AE', rate_bps: 550 }] };
  expect(say(row('settings:tax', on, { ...down, reason: 'New rates' }))).toBe('Tax: AE 5% → 5.5% · GB taken off (was 20%) · New rates');
  expect(say(row('settings:tax', down, { ...down, vat_registered: false, reason: 'Stopped' }))).toBe('Tax: no longer registered for VAT · Stopped');
  // Arabic: the app isolates each value put into right-to-left text (U+2068 … U+2069).
  expect(say(row('settings:tax', ae, { ...on, reason: 'سبب' }), 'ar').replace(/[\u2068\u2069]/g, '')).toBe(
    `الضريبة: ${arabic.console.audit.tax.registered} · ${arabic.console.audit.tax.added.replace('{{country}}', 'GB').replace('{{rate}}', '20')} · سبب`,
  );
});

it('a message to an owner says how and what ends when (owner’s brief, Part B6)', () => {
  const r = row('salon:contact', null, { channel: 'whatsapp', ending: 'free', until: '2026-11-28' }, { salon: 'Palm Salon' });
  expect(say(r)).toBe('Palm Salon: WhatsApp message to the owner opened, the free period ends 28 Nov 2026');
  expect(say({ ...r, after: { channel: 'email', ending: 'pilot', until: '2026-11-25' } })).toBe('Palm Salon: email to the owner opened, the pilot ends 25 Nov 2026');
  // From the salon's card (C3), about nothing ending.
  expect(say({ ...r, after: { channel: 'whatsapp' } })).toBe('Palm Salon: WhatsApp message to the owner opened');
  expect(say({ ...r, after: { channel: 'email' } })).toBe('Palm Salon: email to the owner opened');
});

it('a corrected free period names the salon, both dates and its length', () => {
  const r = row('free_period:record', { note: '7-day free trial', until: '2026-11-01' }, { note: '30-day free period', until: '2026-11-24' }, { salon: 'Cedar Cuts', actor: null });
  expect(say(r)).toBe('Cedar Cuts: free period changed from 1 Nov to 24 Nov 2026 (30-day free period)');
  expect(say({ ...r, after: { note: '30-day free period', until: '2027-01-05' } })).toBe(
    'Cedar Cuts: free period changed from 1 Nov 2026 to 5 Jan 2027 (30-day free period)',
  );
});

it('a salon’s access, the pilot codes and applications', () => {
  const access = (action: string, after: Record<string, unknown>, before: Record<string, unknown> = { access_type: 'trial', free_until: '2026-11-24', admin_note: null }) =>
    say(row(`access:${action}`, before, { access_type: 'trial', admin_note: null, ...after }, { salon: 'Amber Trims' }));
  expect(access('pilot', { access_type: 'pilot', free_until: '2027-01-29' })).toBe('Amber Trims: pilot salon, free until 29 Jan 2027');
  expect(access('extend', { free_until: '2026-12-24' })).toBe('Amber Trims: free time extended to 24 Dec 2026');
  expect(access('set_end', { free_until: '2026-12-01' })).toBe('Amber Trims: free until 1 Dec 2026 (was 24 Nov 2026)');
  expect(access('set_end', { free_until: '2026-12-01' }, { access_type: 'trial', free_until: null, admin_note: null })).toBe('Amber Trims: free until 1 Dec 2026');
  expect(access('end_now', { free_until: '2026-10-27' })).toBe('Amber Trims: free time ended');
  expect(access('comp', { access_type: 'comp' })).toBe('Amber Trims: free for good');
  expect(access('note', { admin_note: 'Paid cash at the shop' })).toBe('Amber Trims: note “Paid cash at the shop”');
  expect(access('note', { admin_note: null })).toBe('Amber Trims: note removed');

  expect(say(row('pilot_code:create', null, { days: 90, max_uses: 1, expires_on: '2026-11-30' }, { subject: 'RIVER-ROAD' }))).toBe(
    'Pilot code RIVER-ROAD made: 90-day free period, for 1 salon, valid until 30 Nov 2026',
  );
  expect(say(row('pilot_code:create', null, { days: 90, max_uses: 5, expires_on: null }, { subject: 'DXB5' }))).toBe('Pilot code DXB5 made: 90-day free period, for 5 salons');
  expect(say(row('pilot_code:disable', null, null, { subject: 'DXB5' }))).toBe('Pilot code DXB5 switched off');
  expect(say(row('pilot_application:approve', { status: 'new' }, { status: 'approved', code: 'K7Q2' }, { subject: 'Fade Lab' }))).toBe(
    'Fade Lab: pilot application approved, code K7Q2',
  );
  expect(say(row('pilot_application:decline', { status: 'new' }, { status: 'declined', code: null }, { subject: 'Demo pilot' }))).toBe('Demo pilot: pilot application declined');
});

it('a salon marked as a test salon, and back (final brief E1)', () => {
  expect(say(row('salon:test', { test: false }, { test: true }, { salon: 'River Road' }))).toBe('River Road: marked as a test salon');
  expect(say(row('salon:test', { test: true }, { test: false }, { salon: 'River Road' }))).toBe('River Road: no longer a test salon');
});

it('a plan request declined or answered with free time (owner’s brief C4)', () => {
  const asked = { months: 6, times: 2, first_asked_at: '2026-11-01T09:00:00Z' };
  expect(say(row('plan_request:decline', asked, { message: 'Card payments are not ready yet.' }, { salon: 'Palm Salon' }))).toBe(
    'Palm Salon: plan request (6 Months) declined · message to the owner: Card payments are not ready yet.',
  );
  expect(say(row('plan_request:offer', asked, { until: '2026-12-28', pilot: true }, { salon: 'Palm Salon' }))).toBe(
    'Palm Salon: plan request (6 Months) answered with a pilot until 28 Dec 2026',
  );
  expect(say(row('plan_request:offer', { ...asked, months: 1 }, { until: '2026-12-28', message: 'Enjoy' }, { salon: 'Palm Salon' }))).toBe(
    'Palm Salon: plan request (1 Month) answered with free time until 28 Dec 2026',
  );
});

it('a closed salon reopened, with why (owner’s brief C5)', () => {
  const r = row('salon:reopen', { close_note: 'Asked to stop' }, { reason: 'The owner paid again' }, { salon: 'Palm Salon' });
  expect(say(r)).toBe('Palm Salon: reopened · The owner paid again');
  const paid = row('salon:reopen', {}, { reason: 'The owner paid again', paid_until: '2026-12-20' }, { salon: 'Palm Salon' });
  expect(say(paid)).toBe('Palm Salon: reopened · The owner paid again · paid time back until 20 Dec 2026');
});

it('someone with no salon: a reminder, a deletion asked for, called off or done (owner’s brief C7)', () => {
  const who = { subject: 'Layla' };
  expect(say(row('account:setup_reminder', null, { language: 'ar' }, who))).toBe('Layla: setup reminder sent (العربية)');
  expect(say(row('account:delete', null, { reason: 'Never set up a salon', after: '2026-12-05' }, who))).toBe(
    'Layla: account to be deleted on 5 Dec 2026 · Never set up a salon',
  );
  expect(say(row('account:keep', { reason: 'Never set up a salon' }, null, who))).toBe('Layla: account kept, the deleting called off');
  expect(say(row('account:kept', { reason: 'x' }, { because: 'signed_in' }, who))).toBe('Layla: signed in again, the account stays');
  expect(say(row('account:kept', { reason: 'x' }, { because: 'salon' }, who))).toBe('Layla: set up a salon, the account stays');
  expect(say(row('account:deleted', { reason: 'Never set up a salon' }, null, who))).toBe('Layla: account deleted · Never set up a salon');
});

it('a kind of change it does not know keeps the old form rather than hiding it', () => {
  expect(say(row('something:new', { a: 1 }, { a: 2 }, { salon: 'X' }))).toBe('something:new · X · a: 1 → a: 2');
});

it('in Arabic, with its own number forms', () => {
  expect(say(row('settings', settings, { ...settings, pilot_max_salons: 15 }), 'ar')).toMatch(/^\u2068?أماكن البرنامج التجريبي\u2069?: \u2068?20\u2069? ← \u2068?15\u2069?$/);
  const free = (days: number) => say(row('free_period:record', { note: '7-day free trial', until: '2026-11-01' }, { note: `${days}-day free period`, until: '2026-11-24' }, { salon: 'Cedar Cuts' }), 'ar');
  expect(free(30)).toContain('فترة مجانية مدتها');
  expect(free(30)).toMatch(/30\u2069? يومًا\u2069?\)$/);
  expect(free(7)).toMatch(/7\u2069? أيام\u2069?\)$/);
});

it('a payment marked Test or Void, or counted again, reads as a sentence (owner’s brief A4)', () => {
  const pay = { amount_minor: 4299, currency: 'USD', months: 1, paid_on: '2026-10-12', reason: 'Paid by us to try it' };
  // Money is written with a no-break space after the currency.
  const plain = (r: AuditRow) => say(r).replace(/\u00a0/g, ' ');
  expect(plain(row('payment:mark', { mark: null }, { ...pay, mark: 'test' }, { salon: 'Amber Trims' }))).toBe(
    'Amber Trims: payment of USD 42.99 on 12 Oct 2026 marked Test (Paid by us to try it)',
  );
  expect(plain(row('payment:mark', { mark: 'test' }, { ...pay, mark: null, reason: 'It was real' }, { salon: 'Amber Trims' }))).toBe(
    'Amber Trims: payment of USD 42.99 on 12 Oct 2026 counted again (It was real)',
  );
});

it('billing switched on, with notice or now (Part 2.5)', () => {
  expect(say(row('billing:on', { billing_enabled: false }, { billing_enabled: true, way: 'notice', salons: 3, test_salons: 1, until: '2026-12-13' }))).toBe(
    'Billing switched on with 14 days’ notice for 3 salons (until 13 Dec 2026)',
  );
  expect(say(row('billing:on', { billing_enabled: false }, { billing_enabled: true, way: 'now', salons: 1, test_salons: 0, until: null }))).toBe(
    'Billing switched on now: 1 salon stopped',
  );
});

it('a refund and a disputed card payment (Part 2.4)', () => {
  const plain = (r: AuditRow) => say(r).replace(/\u00a0/g, ' ');
  const after = { refunded_minor: 2000, amount_minor: 2000, paid_minor: 5000, currency: 'AED', months: 1, paid_on: '2026-11-29', reason: 'Closed two weeks' };
  expect(plain(row('payment:refund', { refunded_minor: 0 }, after, { salon: 'Palm Salon' }))).toBe(
    'Palm Salon: AED 20.00 refunded of the payment of AED 50.00 on 29 Nov 2026 (AED 30.00 left): Closed two weeks',
  );
  expect(plain(row('payment:dispute', null, { until: '2026-12-06', amount_minor: 1997, currency: 'USD' }, { salon: 'Blue Comb' }))).toBe(
    'Blue Comb: card payment of USD 19.97 disputed · access until 6 Dec 2026',
  );
});

it('a support conversation’s status, with the reason when nobody had answered (owner’s brief, Part E1)', () => {
  expect(say(row('support:stage', { stage: 'waiting_salon' }, { stage: 'solved' }, { salon: 'Palm Salon', subject: 'Layla' }))).toBe(
    'Support conversation with Layla, Palm Salon: Waiting For Salon → Solved',
  );
  expect(say(row('support:stage', { stage: 'waiting_team' }, { stage: 'closed', reason: 'Answered by phone' }, { subject: 'Omar' }))).toBe(
    'Support conversation with Omar, Not signed in: Waiting For You → Closed (Answered by phone)',
  );
});

it('answers on WhatsApp and saved replies (owner’s brief, Part E3)', () => {
  expect(say(row('support:whatsapp', null, { channel: 'whatsapp' }, { salon: 'Palm Salon', subject: 'Layla' }))).toBe(
    'Answered Layla, Palm Salon on WhatsApp',
  );
  const reply = { title: 'Receipts', body: 'Hi {name}' };
  expect(say(row('support:saved_reply', null, reply, { subject: 'Receipts' }))).toBe('Saved reply added: Receipts');
  expect(say(row('support:saved_reply', reply, { ...reply, body: 'Hello {name}' }, { subject: 'Receipts' }))).toBe(
    'Saved reply changed: Receipts',
  );
  expect(say(row('support:saved_reply', reply, { ...reply, title: 'Blank receipts' }, { subject: 'Blank receipts' }))).toBe(
    'Saved reply renamed: Receipts → Blank receipts',
  );
  expect(say(row('support:saved_reply', reply, { removed: true }, { subject: 'Receipts' }))).toBe('Saved reply removed: Receipts');
});

it('WhatsApp opened with only the greeting (28 Nov, 1.1)', () => {
  expect(say(row('support:whatsapp', null, { channel: 'whatsapp', answer: false }, { salon: 'Palm Salon', subject: 'Layla' }))).toBe(
    'WhatsApp opened to Layla, Palm Salon (greeting only)',
  );
  expect(say(row('support:whatsapp', null, { channel: 'whatsapp', answer: true }, { salon: 'Palm Salon', subject: 'Layla' }))).toBe(
    'Answered Layla, Palm Salon on WhatsApp',
  );
});

it('a support conversation marked as a test, and back (28 Nov, 1.4)', () => {
  expect(say(row('support:test', { test: false }, { test: true, reason: 'Our own test' }, { salon: 'Cedar Cuts', subject: 'Omar' }))).toBe(
    'Support conversation with Omar, Cedar Cuts marked as a test · Our own test',
  );
  expect(say(row('support:test', { test: true }, { test: false, reason: 'A real salon' }, { salon: 'Cedar Cuts', subject: 'Omar' }))).toBe(
    'Support conversation with Omar, Cedar Cuts counted again (not a test) · A real salon',
  );
});

it('data requests: what was done and which record, never who (still-open brief, Part 3.2)', () => {
  expect(say(row('data:export', null, { reason: 'The owner asked by email' }, { salon: 'Palm Salon', subject: 'palm' }))).toBe(
    'Palm Salon: all data exported · The owner asked by email',
  );
  expect(say(row('data:person_export', null, { kind: 'staff', reason: 'Asked in writing' }, { salon: 'Palm Salon', subject: 'staff 1a2b3c4d' }))).toBe(
    'Palm Salon: data of one staff member exported (staff 1a2b3c4d) · Asked in writing',
  );
  expect(say(row('data:person_erase', null, { kind: 'customer', reason: 'Asked in writing' }, { salon: 'Palm Salon', subject: 'customer 1a2b3c4d' }))).toBe(
    'Palm Salon: personal data of one customer deleted (customer 1a2b3c4d) · Asked in writing',
  );
});

it('a closed salon’s data: to be deleted, kept, deleted with only its code left (still-open brief, Part 3.2)', () => {
  const palm = { salon: 'Palm Salon', subject: 'palm' };
  expect(say(row('salon:delete_data', null, { reason: 'The owner asked by email', delete_on: '2026-12-30' }, palm))).toBe(
    'Palm Salon: all data to be deleted on 30 Dec 2026 · The owner asked by email',
  );
  expect(say(row('salon:keep_data', null, { reason: 'Changed their mind' }, palm))).toBe('Palm Salon: data kept, the deleting called off · Changed their mind');
  expect(say(row('salon:keep_data', null, { because: 'reopened' }, palm))).toBe('Palm Salon: reopened, its data is kept');
  const gone = { salon: null, subject: 'palm' };
  expect(say(row('salon:data_deleted', null, { deleted_on: '2026-12-30', source: 'request' }, gone))).toBe('palm: all data deleted on 30 Dec 2026');
  expect(say(row('salon:data_deleted', null, { deleted_on: '2026-12-30', source: 'retention' }, gone))).toBe(
    'palm: all data deleted on 30 Dec 2026 (closed longer than data is kept)',
  );
});

it('how long closed salons are kept, and the daily job asking for one (still-open brief, Part 3.3)', () => {
  expect(say(row('settings:retention', { retention_months: 12 }, { retention_months: 24, reason: 'Our lawyer said two years', waiting_again: 2 }))).toBe(
    'Closed salons’ data kept for 24 months (was 12) · Our lawyer said two years · 2 salons waiting are no longer due',
  );
  expect(say(row('settings:retention', { retention_months: 24 }, { retention_months: 12, reason: 'Back to a year', waiting_again: 0 }))).toBe(
    'Closed salons’ data kept for 12 months (was 24) · Back to a year',
  );
  expect(say(row('salon:delete_data', null, { delete_on: '2026-12-30', source: 'retention', months: 12 }, { salon: 'Oak Fade', subject: 'oak' }))).toBe(
    'Oak Fade: all data to be deleted on 30 Dec 2026 (closed longer than 12 months)',
  );
  expect(say(row('settings:retention', null, { retention_months: 24 }))).toContain('settings:retention');
});

it('one page changed: small asks nobody, important asks everyone (owner, 30 Dec 2026)', () => {
  const b = { page: 'privacy', updated: '2026-12-29', terms_version: '2026-12-29' };
  const a = { page: 'privacy', updated: '2027-01-15', terms_version: '2026-12-29', reason: 'A clearer sentence' };
  expect(say(row('settings:terms', b, { ...a, important: false }))).toBe(
    'Privacy Policy: last updated 29 Dec 2026 → 15 Jan 2027, nobody asked · A clearer sentence',
  );
  expect(say(row('settings:terms', b, { ...a, important: true }))).toBe(
    'Privacy Policy: last updated 29 Dec 2026 → 15 Jan 2027, every owner asked to accept again · A clearer sentence',
  );
});

it('new terms: everyone asked to accept again (still-open brief, Part 3.4)', () => {
  expect(say(row('settings:terms', { terms_version: '2026-11-29' }, { terms_version: '2026-12-01', reason: 'New refunds section' }))).toBe(
    'Terms: 29 Nov 2026 → 1 Dec 2026, every owner asked to accept again · New refunds section',
  );
  expect(say(row('settings:terms', { terms_version: '2026-12-01', reason: 'x' }, { terms_version: '2026-12-01', reason: 'x' }, {}), 'ar')).toContain(
    'وطُلب من كل مالك القبول من جديد',
  );
});
