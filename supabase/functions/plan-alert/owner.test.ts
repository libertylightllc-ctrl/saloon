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

it('in the owner’s language: Arabic, with its own menu path and Western digits', () => {
  const m = ownerEmailMessage({ ...base, language: 'ar', kind: 'plan_offer', data: { pilot: false, until: '2026-12-28' } }, OWNER_EMAIL_TEXT.ar);
  expect(m.subject).toBe('وقت مجاني إضافي على Saloqo');
  expect(m.text).toMatch(/^مرحبًا Layla،\n\nلدى Palm Salon وقت مجاني إضافي على Saloqo حتى 28 /);
  const no = ownerEmailMessage({ ...base, language: 'ar' }, OWNER_EMAIL_TEXT.ar);
  expect(no.text).toContain('المزيد → الخطة والفوترة');
});
