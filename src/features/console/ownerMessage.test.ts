import { i18n, initI18n } from '@/lib/i18n';

import { ownerMessageText } from './ownerMessage';

beforeAll(() => initI18n('en'));

it('a web address typed as a name does not become a link in our email', () => {
  const m = ownerMessageText(
    { business_id: 'b', name: 'https://evil.example/pay', owner_name: 'www.evil.example', email: 'a@test.local', whatsapp: null, language: 'en' },
    i18n.t,
    'en',
  );
  expect(`${m.subject} ${m.text}`).not.toMatch(/evil\.example|https?:/);
  expect(m.text).toContain('evil. example');
});
