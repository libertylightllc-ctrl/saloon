/** The empty Packages page gives an example that suits the salon (owner, 20 Dec 2026). */
import { i18n, initI18n } from '@/lib/i18n';
import { MODES } from '@/theme/tokens';

const say = async (lang: string, key: string) => {
  await initI18n(lang as 'en');
  // Keys come in as plain strings here, so the typed t() is loosened for this test.
  const t = i18n.getFixedT(lang) as unknown as (k: string) => string;
  return t(key);
};

it('has an example for every salon type, in every language', async () => {
  const en = Object.fromEntries(
    await Promise.all(
      MODES.map(async (m) => [m, await say('en', `prepaid.packages.emptyText.${m}`)]),
    ),
  );
  expect(en).toEqual({
    gents: 'Sell sessions upfront at a better price, for example 5 haircuts.',
    ladies: 'Sell sessions upfront at a better price, for example 10 blow-dries.',
    unisex: 'Sell sessions upfront at a better price, for example 5 haircuts.',
    wellness: 'Sell sessions upfront at a better price, for example 5 facials.',
  });
  for (const lang of ['ar', 'ur', 'hi', 'es', 'fr', 'pt']) {
    for (const m of MODES) {
      const text = await say(lang, `prepaid.packages.emptyText.${m}`);
      expect(text).not.toBe(`prepaid.packages.emptyText.${m}`);
      expect(text).toMatch(m === 'ladies' ? /10/ : /5/);
    }
  }
});
