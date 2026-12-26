import { initI18n, i18n } from '@/lib/i18n';

import { offerText } from './offerText';

beforeAll(() => initI18n('en'));
const salon = { name: 'Al Barsha Gents', timeZone: 'Asia/Dubai', bookingLink: 'https://www.saloqo.com/b/al-barsha' };
const row = { customer_name: 'Omar', services: ['Haircut'], options: ['Long'], pets: null };

it('says the day, the time, the services and how to answer', () => {
  const text = offerText(row, '2026-12-27T11:00:00Z', salon, i18n.getFixedT('en'), 'en');
  expect(text).toContain('Hello Omar,');
  expect(text).toMatch(/Sunday 27 December · 15:00/);
  expect(text).toContain('Services: Haircut, Long');
  expect(text.endsWith('https://www.saloqo.com/b/al-barsha')).toBe(true);
});
it('without online booking there is no link, and a pet is named', () => {
  const text = offerText({ ...row, options: [], pets: [{ name: 'Rex' }] }, '2026-12-27T11:00:00Z', { ...salon, bookingLink: null }, i18n.getFixedT('en'), 'en');
  expect(text).toContain('Services: Rex, Haircut');
  expect(text).not.toContain('http');
});
