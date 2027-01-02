/** Each login's alerts (brief B6) read in the app language from the alert's data, not the stored English text. */
import { i18n, initI18n } from '@/lib/i18n';
import { setActiveCurrency } from '@/lib/money';

import { notificationText, type Formats } from './text';

const f: Formats = { at: (iso) => `@${iso.slice(11, 16)}`, day: (date, pattern) => `${pattern}:${date}`, time: (iso, zone) => `${iso.slice(11, 16)} ${zone}` };
const words = (type: string, data: Record<string, unknown>) => notificationText({ type, title: 'stored', body: 'stored', data }, i18n.t, f);

// A salon in the UAE: amounts in AED (the app's default before a salon is known is USD).
beforeAll(() => {
  setActiveCurrency('AED');
  return initI18n('en');
});
afterAll(() => setActiveCurrency(null));

it('booking alerts for the stylist and the front desk', () => {
  const at = '2026-11-10T14:30:00Z';
  expect(words('booking_moved', { customer: 'Amal', at })).toEqual({ title: 'Booking moved', body: 'Amal · now @14:30' });
  expect(words('booking_moved', { customer: 'Amal', at, reassigned: true }).body).toBe('Amal · now with someone else');
  expect(words('booking_cancelled', { customer: 'Amal', at })).toEqual({ title: 'Booking cancelled', body: 'Amal · @14:30' });
  expect(words('client_arrived', { customer: null, at })).toEqual({ title: 'Client arrived', body: 'Guest is here' });
  expect(words('no_show', { customer: 'Amal', at }).title).toBe('No-show');
});

it('manager and accountant alerts', () => {
  expect(words('missed_clock_out', { name: 'Omar', date: '2026-11-09' }).body).toBe('Omar · EEE d MMM:2026-11-09 · no clock-out');
  expect(words('bill_due', { supplier: 'Gulf Beauty', due: '2026-11-12', left_minor: 14175 })).toEqual({
    title: 'Bill due EEE d MMM:2026-11-12',
    body: 'Gulf Beauty · AED\u00a0141.75 left to pay',
  });
  expect(words('month_ready', { month: '2026-10' }).body).toBe('MMMM yyyy:2026-10-01 is over: check it and close it.');
  expect(words('delivery_waiting', { number: 3 })).toEqual({ title: 'Delivery to price', body: 'Delivery 3 is waiting for prices' });
});

it('a refund request names the sale by its receipt, and an older alert by its number', () => {
  expect(words('refund_requested', { number: 1001, receipt_no: 'DT-000001', amount: 2000, reason: 'Unhappy' }).body).toContain('Sale DT-000001 ·');
  expect(words('refund_requested', { number: 1001, amount: 2000, reason: 'Unhappy' }).body).toContain('Sale #1001 ·');
});

it("the owner's money alerts: cash differences, refunds and discounts over the limit", () => {
  expect(words('cash_difference', { date: '2026-11-09', variance_minor: -2500, counted_by: 'Rana', reason: 'Gave wrong change' })).toEqual({
    title: 'Cash short AED\u00a025.00 on EEE d MMM:2026-11-09',
    body: 'Counted by Rana · Reason: Gave wrong change',
  });
  expect(words('cash_difference', { date: '2026-11-09', variance_minor: 3000, counted_by: 'Rana', reason: null }).title).toBe('Cash over AED\u00a030.00 on EEE d MMM:2026-11-09');
  expect(words('refund_made', { action: 'refund', amount: 5000, by: 'Rana', approved_by: 'Mona', reason: 'Unhappy' })).toEqual({
    title: 'Refund AED\u00a050.00',
    body: 'Rana · approved by Mona · Reason: Unhappy',
  });
  expect(words('refund_made', { action: 'deposit_refund', amount: 2000, by: 'Mona', approved_by: 'Mona', reason: null })).toEqual({
    title: 'Advance payment given back AED\u00a020.00',
    body: 'Mona',
  });
  expect(words('discount_over_limit', { action: 'discount', amount: 2500, limit: 1000, by: 'Rana', approved_by: 'Mona', reason: null }).title).toBe(
    'Discount 25% (limit 10%)',
  );
});

it('the answer to a plan request (console brief C4), with the team’s message as written', () => {
  expect(words('plan_activated', { until: '2027-01-27', months: 1 })).toEqual({ title: 'Your plan is on', body: 'Paid until d MMM yyyy:2027-01-27. Thank you!' });
  expect(words('plan_offer', { until: '2026-12-28', pilot: true, message: 'Try it with us.' })).toEqual({
    title: 'You have a pilot',
    body: 'Free until d MMM yyyy:2026-12-28. Try it with us.',
  });
  expect(words('plan_offer', { until: '2026-12-28', pilot: false })).toEqual({ title: 'You have more free time', body: 'Free until d MMM yyyy:2026-12-28.' });
  expect(words('plan_declined', { message: 'We cannot take 6 months by card yet.' })).toEqual({
    title: 'Your plan request was declined',
    body: 'We cannot take 6 months by card yet. You can ask again any time in More → Plan & Billing.',
  });
});

it('a support question marked solved asks whether it was solved (28 Nov, 1.3)', () => {
  expect(words('support_solved', {})).toEqual({
    title: 'Did this solve it?',
    body: 'Saloqo support marked your question solved. Tell us with 👍 or 👎 in Help & support.',
  });
});

it('an alert type the app has no words for shows the stored text', () => {
  expect(words('something_new', {})).toEqual({ title: 'stored', body: 'stored' });
});

it('names the service after the customer where the time follows', () => {
  const d = { customer: 'Amal', service: 'Gel Nails', at: '2026-11-10T14:30:00Z' };
  expect(words('booking_cancelled', d).body).toBe('Amal · Gel Nails · @14:30');
  expect(words('booking_moved', d).body).toBe('Amal · Gel Nails · now @14:30');
  // Someone else has it now: nothing about the booking beyond the name they already had.
  expect(words('booking_moved', { ...d, reassigned: true }).body).toBe('Amal · now with someone else');
});

it('leaves the dot out where a time is missing', () => {
  const d = { customer: 'Amal', service: 'Gel Nails' };
  for (const type of ['new_booking', 'online_booking', 'booking_moved', 'online_moved', 'booking_cancelled', 'no_show'])
    expect(words(type, d).body).toBe('Amal · Gel Nails');
  expect(words('booking_moved', { ...d, reassigned: true }).body).toBe('Amal · now with someone else');
});
