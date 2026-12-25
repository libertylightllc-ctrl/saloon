import { i18n, initI18n } from '@/lib/i18n';

import { sessionsText } from './sessionsText';

beforeAll(() => initI18n('en'));

it('says which pet sizes a package is for, and nothing more elsewhere', () => {
  expect(sessionsText('Bath', { sessions: 5, sizes: ['small'] }, i18n.t)).toBe('Bath × 5 (Small)');
  expect(sessionsText('Bath', { sessions: 5, sizes: ['small', 'medium'] }, i18n.t)).toBe('Bath × 5 (Small, Medium)');
  expect([sessionsText('Haircut', { sessions: 10, sizes: null }, i18n.t), sessionsText('Haircut', { sessions: 10, sizes: [] }, i18n.t)]).toEqual(['Haircut × 10', 'Haircut × 10']);
});
