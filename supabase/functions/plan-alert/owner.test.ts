/**
 * The email to a salon owner when the console answers their plan request (owner's brief C4): in their language, with
 * the salon, the date and the team's message.
 */
import { OWNER_EMAIL_TEXT } from '../_shared/ownerEmailText';
import { limitReached, neverArrived, ownerEmailMessage, tryNumber, type OwnerEmail } from './owner';

const base: OwnerEmail = {
  id: 'e1',
  kind: 'plan_declined',
  data: { message: 'We cannot take 6 months by card yet.' },
  language: 'en',
  salon: 'Palm Salon',
  owner_name: 'Layla',
  email: 'layla@palm.test',
};

it('a declined request: why, and where to ask again', () => {
  const m = ownerEmailMessage(base, OWNER_EMAIL_TEXT.en);
  expect(m.subject).toBe('About your Saloqo plan request');
  expect(m.text).toBe(
    [
      'Hello Layla,',
      'We can’t switch on the plan you asked for Palm Salon right now.',
      'We cannot take 6 months by card yet.',
      'You can ask again any time in More → Settings → Plan & Billing.',
      'If you have any questions, just reply to this email.',
      'The Saloqo team',
    ].join('\n\n'),
  );
});

it('a pilot or free time offered, and a payment recorded, with the date in words', () => {
  const pilot = ownerEmailMessage({ ...base, kind: 'plan_offer', data: { pilot: true, until: '2026-12-28', message: 'Try it with us' } }, OWNER_EMAIL_TEXT.en);
  expect(pilot.subject).toBe('Your Saloqo pilot');
  expect(pilot.text).toContain('Palm Salon is on a pilot until 28 December 2026, free of charge.\n\nTry it with us\n\n');
  const free = ownerEmailMessage({ ...base, kind: 'plan_offer', data: { pilot: false, until: '2026-12-28' }, owner_name: null }, OWNER_EMAIL_TEXT.en);
  expect(free.subject).toBe('More free time on Saloqo');
  expect(free.text.startsWith('Hello,\n\nPalm Salon has more free time on Saloqo, until 28 December 2026.\n\nIf you have')).toBe(true);
  // A payment's note is the team's own: never in the email.
  const paid = ownerEmailMessage({ ...base, kind: 'plan_activated', data: { until: '2027-01-27', months: 1, message: 'Bank transfer ref 1234' } }, OWNER_EMAIL_TEXT.en);
  expect(paid.subject).toBe('Your Saloqo plan is on');
  expect(paid.text).toContain('your plan is on until 27 January 2027.');
  expect(paid.text).not.toContain('Bank Transfer');
});

it('someone with no salon (C7): a reminder to set it up, and the warning before the account is deleted', () => {
  const none = { ...base, salon: null, data: { joined: '2026-10-01' } };
  const reminder = ownerEmailMessage({ ...none, kind: 'setup_reminder' }, OWNER_EMAIL_TEXT.en);
  expect(reminder.subject).toBe('Set up your salon on Saloqo');
  expect(reminder.text).toContain('You signed up for Saloqo on 1 October 2026, but your salon is not set up yet.');
  expect(reminder.text).toContain('sign in at https://www.saloqo.com and follow the steps.');
  const warning = ownerEmailMessage({ ...none, kind: 'account_delete_warning', data: { joined: '2026-10-01', delete_on: '2026-12-05' } }, OWNER_EMAIL_TEXT.en);
  expect(warning.subject).toBe('Your Saloqo account will be deleted on 5 December 2026');
  expect(warning.text).toBe(
    [
      'Hello Layla,',
      'You signed up for Saloqo on 1 October 2026 but have not set up a salon. We will delete your account and its details on 5 December 2026.',
      'To keep it, just sign in at https://www.saloqo.com before then.',
      'If you have any questions, just reply to this email.',
      'The Saloqo team',
    ].join('\n\n'),
  );
  const urdu = ownerEmailMessage({ ...none, language: 'ur', kind: 'setup_reminder' }, OWNER_EMAIL_TEXT.ur);
  expect(urdu.subject).toBe('Saloqo پر اپنا سیلون سیٹ کریں');
});

it('in the owner’s language: Arabic, with its own menu path and Western digits', () => {
  const m = ownerEmailMessage({ ...base, language: 'ar', kind: 'plan_offer', data: { pilot: false, until: '2026-12-28' } }, OWNER_EMAIL_TEXT.ar);
  expect(m.subject).toBe('وقت مجاني إضافي على Saloqo');
  expect(m.text).toMatch(/^مرحبًا Layla،\n\nلدى Palm Salon وقت مجاني إضافي على Saloqo حتى 28 /);
  const no = ownerEmailMessage({ ...base, language: 'ar' }, OWNER_EMAIL_TEXT.ar);
  expect(no.text).toContain('المزيد ← الإعدادات ← الخطة والفوترة');
});

it('a disputed card payment (console Part 2.4): the salon works until the date, and where to pay again', () => {
  const m = ownerEmailMessage({ ...base, kind: 'payment_failed', data: { until: '2026-12-06' } }, OWNER_EMAIL_TEXT.en);
  expect(m.subject).toBe('Payment failed: Saloqo works until 6 December 2026');
  expect(m.text).toBe(
    [
      'Hello Layla,',
      'Your card payment for Palm Salon was disputed with your bank, so we cannot count it. Palm Salon keeps working until 6 December 2026.',
      'To keep using Saloqo after that, pay again in More → Settings → Plan & Billing.',
      'If you have any questions, just reply to this email.',
      'The Saloqo team',
    ].join('\n\n'),
  );
  const arabic = ownerEmailMessage({ ...base, language: 'ar', kind: 'payment_failed', data: { until: '2026-12-06' } }, OWNER_EMAIL_TEXT.ar);
  expect(arabic.subject).toMatch(/^فشل الدفع: يعمل Saloqo حتى 6 /);
});

it('billing switched on with notice (console Part 2.5): free until the date, and where to choose a plan', () => {
  const m = ownerEmailMessage({ ...base, kind: 'billing_notice', data: { until: '2026-12-13' } }, OWNER_EMAIL_TEXT.en);
  expect(m.subject).toBe('Saloqo plans start: free until 13 December 2026');
  expect(m.text).toContain('Saloqo is starting paid plans. Palm Salon keeps working free of charge until 13 December 2026.');
  expect(m.text).toContain('To keep using Saloqo after that, choose a plan in More → Settings → Plan & Billing.');
  expect(m.text).not.toContain('We cannot take 6 months by card yet.');
});

it('a closed salon’s data to be deleted (still-open brief, Part 3.2 / 3.3): the date, and how to keep it', () => {
  const asked = ownerEmailMessage({ ...base, kind: 'salon_delete', data: { delete_on: '2026-12-30' } }, OWNER_EMAIL_TEXT.en);
  expect(asked.subject).toBe('Palm Salon: its data will be deleted on 30 December 2026');
  expect(asked.text).toContain('Palm Salon is closed on Saloqo. As asked, all of its data (customers, bookings, sales, staff and files) will be deleted for good on 30 December 2026.');
  expect(asked.text).toContain('If you want a copy first, or want to keep it, reply to this email before then.');
  const kept = ownerEmailMessage({ ...base, kind: 'salon_retention', data: { delete_on: '2027-10-30', months: 12 } }, OWNER_EMAIL_TEXT.en);
  expect(kept.text).toContain('We keep a closed salon’s data for 12 months, so all of its data');
  const urdu = ownerEmailMessage({ ...base, language: 'ur', kind: 'salon_delete', data: { delete_on: '2026-12-30' } }, OWNER_EMAIL_TEXT.ur);
  expect(urdu.subject).toMatch(/^Palm Salon: اس کا ڈیٹا .*2026 کو حذف کر دیا جائے گا$/);
});

const ending = (kind: 'free_ending' | 'plan_ending', days: number, language: keyof typeof OWNER_EMAIL_TEXT = 'en') =>
  ownerEmailMessage({ ...base, kind, language, data: { until: '2027-01-15', days, step: days > 3 ? 14 : 3 } }, OWNER_EMAIL_TEXT[language]);

it('before free time or a paid plan ends: 14 days and 3 days, from Team Saloqo (owner, 1 Jan 2027)', () => {
  expect(ending('free_ending', 14)).toEqual({
    subject: 'Your free time ends on 15 January 2027',
    text: [
      'Hello Layla,',
      'The free time of Palm Salon on Saloqo ends on 15 January 2027, in 14 days.',
      'To go on after that day, choose a plan in More → Settings → Plan & Billing. If you choose today, you keep every free day.',
      'Choose A Plan: https://www.saloqo.com/plan',
      'Nothing is charged by itself. Everything you have saved stays.',
      'If you have any questions, just reply to this email.',
      'Team Saloqo',
    ].join('\n\n'),
  });
  // The calm subject of the first one; the days stand in the text (owner, 2 Jan 2027).
  expect(ending('free_ending', 3).subject).toBe('Your free time ends on 15 January 2027');
  expect(ending('free_ending', 3).text).toContain('ends on 15 January 2027, in 3 days.');
  const paid = ending('plan_ending', 14);
  expect(paid.subject).toBe('Your plan ends on 15 January 2027');
  expect(paid.text).toContain('After that day you can still see everything, but new work can’t be saved until a plan is on.');
  expect(ending('plan_ending', 3).text).toContain('Choose one in More → Settings → Plan & Billing. If you pay early, you lose nothing.');
  expect(ending('plan_ending', 3, 'ar').text).toContain('المزيد ← الإعدادات ← الخطة والفوترة');
});

it('no word is left open in any language', () => {
  for (const language of Object.keys(OWNER_EMAIL_TEXT) as (keyof typeof OWNER_EMAIL_TEXT)[])
    for (const kind of ['free_ending', 'plan_ending'] as const)
      for (const days of [14, 13, 12, 3, 2, 1]) {
        const m = ending(kind, days, language);
        expect(`${m.subject} ${m.text}`).not.toMatch(/\{\{|undefined/);
        expect(m.text).toMatch(language === 'ar' && days < 3 ? (days === 1 ? /بعد يوم واحد/ : /بعد يومين/) : new RegExp(`\\b${days}\\b`));
        expect(m.text).toContain('Palm Salon');
        expect(m.text.match(/https:\S+/g)).toEqual(['https://www.saloqo.com/plan']);
      }
});

it('sent up to 2 days late, it says the days that are really left', () => {
  expect(ending('plan_ending', 13).text).toContain('ends on 15 January 2027, in 13 days.');
  expect(ending('plan_ending', 2).text).toContain('ends on 15 January 2027, in 2 days.');
  expect(ending('free_ending', 1).text).toContain('ends on 15 January 2027, in 1 day.');
  expect(ending('plan_ending', 2, 'ar').text).toMatch(/بعد يومين/);
});

it('only a connection that was never made counts as surely not sent', () => {
  expect(neverArrived(new TypeError('error sending request: client error (Connect): dns error: failed to lookup address'))).toBe(true);
  expect(neverArrived(new TypeError('tcp connect error: Connection refused (os error 111)'))).toBe(true);
  expect(neverArrived(new TypeError('error sending request: connection closed before message completed'))).toBe(false);
  expect(neverArrived(new Error('The signal has been aborted'))).toBe(false);
});

it('a second try has the same number, for every kind of email', () => {
  expect(tryNumber(base)).toBe('owner-e1-0');
  expect(tryNumber({ ...base, kind: 'plan_ending', data: { days: 14 } })).toBe('owner-e1-14');
  expect(tryNumber({ ...base, kind: 'account_delete_warning', data: { delete_on: '2027-02-01' } })).toBe('owner-e1-2027-02-01');
});

it('the limit for the day is not the same as too many at once', () => {
  expect(limitReached('{"name":"daily_quota_exceeded"}')).toBe(true);
  expect(limitReached('{"name":"monthly_quota_exceeded"}')).toBe(true);
  expect(limitReached('{"name":"rate_limit_exceeded"}')).toBe(false);
});
