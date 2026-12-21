import i18next from 'i18next';

import en from '@/locales/en.json';

import { formatDuration } from './duration';

const t = i18next.createInstance();
beforeAll(() => t.init({ lng: 'en', resources: { en: { translation: en } } }));

test('minutes and hours, then whole days above 48 hours', () => {
  expect(formatDuration(t.t, 37)).toBe('37 min');
  expect(formatDuration(t.t, 120)).toBe('2 h');
  expect(formatDuration(t.t, 697)).toBe('11 h 37 min');
  expect(formatDuration(t.t, 48 * 60)).toBe('48 h');
  expect(formatDuration(t.t, 844 * 60)).toBe('35 days');
});
