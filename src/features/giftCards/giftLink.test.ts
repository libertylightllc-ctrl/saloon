import { cardI18n } from '@/features/card/CardLanguage';
import { initI18n } from '@/lib/i18n';

import { giftCardOf, giftLink, giftMessage, giftStateKey } from './giftLink';

describe('gift card page', () => {
  beforeAll(async () => {
    await initI18n('en');
  });

  it('has its own private link', () => {
    expect(giftLink('https://www.saloqo.com/', 'abc')).toBe('https://www.saloqo.com/gift/abc');
  });

  it('a replaced or unknown link has no card', () => {
    expect(giftCardOf({ gone: true })).toBeNull();
    expect(giftCardOf(null)).toBeNull();
    expect(giftStateKey('expired')).toBe('status.expired');
  });

  it('the message names both people when both are on the card, with the words they wrote', async () => {
    const { t } = await cardI18n('en');
    expect(
      giftMessage(
        t,
        { salon: 'Al Barsha Gents', amount: 'AED 200', from: 'Omar', to: 'Sami', message: 'Enjoy!' },
        'https://x/gift/1',
      ),
    ).toBe(
      'Hi Sami, Omar sent you a Al Barsha Gents gift card for AED 200.\n"Enjoy!"\n\nOpen it to see the code and what is left:\nhttps://x/gift/1',
    );
    expect(
      giftMessage(t, { salon: 'Al Barsha Gents', amount: 'AED 200', to: 'Sami' }, 'L'),
    ).toContain('Here is your Al Barsha Gents gift card for AED 200.');
  });
});
