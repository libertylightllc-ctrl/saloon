/**
 * The email to a salon owner when the console answers their plan request (owner's brief C4): in their language, with
 * the salon, the date and the team's message.
 */
import { OWNER_EMAIL_TEXT } from '../_shared/ownerEmailText';
import { ownerEmailMessage, type OwnerEmail } from './owner';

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
      'You can ask again any time in More → Plan & billing.',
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
  expect(paid.text).not.toContain('Bank transfer');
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
  expect(no.text).toContain('المزيد → الخطة والفوترة');
});

it('a disputed card payment (console Part 2.4): the salon works until the date, and where to pay again', () => {
  const m = ownerEmailMessage({ ...base, kind: 'payment_failed', data: { until: '2026-12-06' } }, OWNER_EMAIL_TEXT.en);
  expect(m.subject).toBe('Payment failed: Saloqo works until 6 December 2026');
  expect(m.text).toBe(
    [
      'Hello Layla,',
      'Your card payment for Palm Salon was disputed with your bank, so we cannot count it. Palm Salon keeps working until 6 December 2026.',
      'To keep using Saloqo after that, pay again in More → Plan & billing.',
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
  expect(m.text).toContain('To keep using Saloqo after that, choose a plan in More → Plan & billing.');
  expect(m.text).not.toContain('We cannot take 6 months by card yet.');
});
