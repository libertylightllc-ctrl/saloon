import { COMMON_WARNINGS } from './petRules';
import { asKeys, SAVED_AS, warningKey } from './warnings';

const LANGUAGES = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'];

it('a usual warning saved in any language is still the usual warning', () => {
  LANGUAGES.forEach((language, i) => {
    const words = require(`@/locales/${language}.json`).pets.warning as Record<string, string>;
    for (const key of COMMON_WARNINGS) {
      expect(words[key]).toBeTruthy();
      expect(warningKey(SAVED_AS[key][i]!)).toBe(key);
      // The words shown today are found too, should they ever be typed by hand.
      expect(warningKey(words[key]!)).toBe(key);
    }
  });
});

it('saves keys, each once, and keeps the salon’s own words', () => {
  expect(asKeys(['Afraid of the dryer', 'noDryer', 'يعض', 'Hates cats'])).toEqual(['noDryer', 'bites', 'Hates cats']);
  expect(warningKey('Hates cats')).toBeNull();
});
