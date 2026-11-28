/** Reply on WhatsApp's message (pending work of 28 Nov, 1.1): a greeting in their language, then the answer, if any. */
import { i18n, initI18n } from '@/lib/i18n';
import arabic from '@/locales/ar.json';

import { supportWhatsAppMessage, supportWhatsAppText } from './supportWhatsApp';

const isolate = (s: string) => `⁨${s}⁩`;

beforeAll(async () => {
  await initI18n('en');
  if (!i18n.hasResourceBundle('ar', 'translation')) i18n.addResourceBundle('ar', 'translation', arabic);
});

it('names them and the salon, then the answer', () => {
  const t = i18n.getFixedT('en');
  expect(supportWhatsAppText({ name: 'Layla', salon: 'Palm Salon', language: 'en' }, ' Send a photo ', t)).toBe(
    'Hello Layla,\n\nThis is Saloqo support, about Palm Salon.\n\nSend a photo',
  );
});

it('with no name, salon or answer, still a greeting', () => {
  expect(supportWhatsAppText({ name: null, salon: null, language: 'en' }, '  ', i18n.getFixedT('en'))).toBe(
    'Hello,\n\nThis is Saloqo support.',
  );
});

it('in Arabic, with the names kept in their own direction', async () => {
  expect(await supportWhatsAppMessage({ name: 'Layla', salon: 'Palm Salon', language: 'ar' }, '')).toBe(
    `مرحبًا ${isolate('Layla')}،\n\nمعك دعم ${isolate('Saloqo')} بخصوص ${isolate('Palm Salon')}.`,
  );
});

it('an unknown language falls back to English', async () => {
  expect(await supportWhatsAppMessage({ name: 'Omar', salon: null, language: 'xx' }, 'Hi')).toBe(
    'Hello Omar,\n\nThis is Saloqo support.\n\nHi',
  );
});
