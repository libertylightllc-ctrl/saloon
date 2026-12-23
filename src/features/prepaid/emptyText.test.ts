/** The empty Packages and Memberships pages give an example that suits the salon (owner, 20 Dec 2026). */
import { i18n, initI18n } from '@/lib/i18n';
import { MODES } from '@/theme/tokens';

const say = async (lang: string, key: string) => {
  await initI18n(lang as 'en');
  // Keys come in as plain strings here, so the typed t() is loosened for this test.
  const t = i18n.getFixedT(lang) as unknown as (k: string) => string;
  return t(key);
};

it('has a Packages example for every salon type, in every language', async () => {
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
    pets: 'Sell sessions upfront at a better price, for example 5 baths.',
  });
  for (const lang of ['ar', 'ur', 'hi', 'es', 'fr', 'pt']) {
    for (const m of MODES) {
      const text = await say(lang, `prepaid.packages.emptyText.${m}`);
      expect(text).not.toBe(`prepaid.packages.emptyText.${m}`);
      expect(text).toMatch(m === 'ladies' ? /10/ : /5/);
    }
  }
});

it('has a Memberships example for every salon type, in every language', async () => {
  const en = Object.fromEntries(
    await Promise.all(
      MODES.map(async (m) => [m, await say('en', `prepaid.memberships.emptyText.${m}`)]),
    ),
  );
  const start = 'Charge a monthly fee for set visits or a discount, for example';
  expect(en).toEqual({
    gents: `${start} 4 haircuts a month.`,
    ladies: `${start} 4 blow-dries a month.`,
    unisex: `${start} 4 haircuts a month.`,
    wellness: `${start} 2 facials a month.`,
    pets: `${start} 2 baths a month.`,
  });
  for (const lang of ['ar', 'ur', 'hi', 'es', 'fr', 'pt']) {
    for (const m of MODES) {
      const text = await say(lang, `prepaid.memberships.emptyText.${m}`);
      expect(text).not.toBe(`prepaid.memberships.emptyText.${m}`);
      // Arabic says two sessions with its own word for two (جلستا), not the digit.
      expect(text).toMatch(m === 'wellness' || m === 'pets' ? /2|جلستا/ : /4/);
    }
  }
  expect(await say('pt', 'prepaid.memberships.emptyText.wellness')).toMatch(/limpezas de pele/);
  expect(await say('pt', 'prepaid.packages.emptyText.wellness')).toMatch(/5 limpezas de pele/);
});
