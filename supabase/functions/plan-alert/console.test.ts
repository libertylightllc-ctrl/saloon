/** The email to hello@saloqo.com for each Console alert, and the summary of a full day (new salon alert, 29 Dec 2026). */
import { consoleMessage, type ConsoleAlert } from './console';

const salon: ConsoleAlert = { id: 'a1', kind: 'new_salon', at: '2026-12-28T14:56:00Z', salon: 'Glow Studio', code: 'glow-1', country: 'IN', type: 'unisex' };
const one = (a: ConsoleAlert) => consoleMessage({ email_id: 'e', summary: false, day: '2026-12-28', alerts: [a] });

it('a new salon: its name, country, type and the Dubai time, and a link to it', () => {
  const m = one(salon);
  expect(m.subject).toBe('New salon: Glow Studio');
  expect(m.text).toBe(
    'Salon: Glow Studio\nCountry: India\nSalon type: Unisex Salon\nWhen: 28 Dec 2026, 6:56 PM (Dubai time)\n\nOpen the salon: https://www.saloqo.com/console?tab=salons&salon=glow-1',
  );
  expect(m.button.url).toBe('https://www.saloqo.com/console?tab=salons&salon=glow-1');
});

it('a plan and a payment name the plan', () => {
  expect(one({ ...salon, kind: 'plan_chosen', plan: 'starter', months: 3 }).text).toContain('Plan: Starter, 3 months\n');
  expect(one({ ...salon, kind: 'card_paid', plan: 'team', months: 1, test: true }).subject).toBe('Test: Card payment: Glow Studio');
  const unfinished = one({ ...salon, kind: 'card_unfinished', plan: 'team', months: 1 });
  expect(unfinished.text).toContain('Started: 28 Dec 2026, 6:56 PM (Dubai time)\n\nThe card may have been refused');
});

it('money without a salon opens Card Payments; an application opens Pilot', () => {
  const lost = one({ id: 'a', kind: 'card_review', at: salon.at, months: 1 });
  expect(lost.subject).toBe('Card payment without a salon');
  expect(lost.text).toContain('No salon matched this payment.');
  expect(lost.button.url).toBe('https://www.saloqo.com/console?tab=cards');
  expect(one({ ...salon, code: undefined, kind: 'pilot' }).button.url).toBe('https://www.saloqo.com/console?tab=pilot');
});

it('the summary of a full day has one line for each', () => {
  const m = consoleMessage({ email_id: 'e', summary: true, day: '2026-12-28', alerts: [salon, { ...salon, kind: 'card_paid', plan: 'team', months: 12, at: '2026-12-28T20:05:00Z' }] });
  expect(m.subject).toBe('2 more Console alerts of 28 Dec 2026');
  expect(m.text).toContain('\n6:56 PM: New salon · Glow Studio · India · Unisex Salon\n12:05 AM: Card payment · Glow Studio · India · Unisex Salon · Team, 12 months\n');
});
