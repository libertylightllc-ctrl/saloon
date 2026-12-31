import fr from '@/locales/fr.json';

import { labelled, NBSP, spacesPunctuation } from './punctuation';

/** Every text of a language file with its key ("auth.landing.tryFree"). */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k));
  }
  return [];
}

// Notes for translators ("_review") are not shown to anyone.
const french = texts(fr).filter(([key]) => !key.split('.').some((part) => part.startsWith('_')));

describe('French spacing before : ; ? ! (the owner, 15 Dec 2026)', () => {
  it('reads every French text', () => {
    expect(french.length).toBeGreaterThan(4000);
  });

  it('never has an ordinary space before them, so no line starts with one', () => {
    const wrong = french.filter(([, text]) => / [:;?!]/.test(text)).map(([key]) => key);
    expect(wrong).toEqual([]);
  });

  it('always has the non-breaking space: none is stuck to the word before', () => {
    // A web address ("https://"), a clock ("10:30") and a date pattern ('HH:mm') are not punctuation.
    const stuck = /[^\s \d'"({[][;?!]|[^\s \d'"({[]:(?=\s|$)/;
    const wrong = french.filter(([, text]) => stuck.test(text)).map(([key, text]) => `${key}: ${text}`);
    expect(wrong).toEqual([]);
  });

  it('keeps the examples the owner saw on one line with their words', () => {
    expect(fr.home.setup.body).toContain(`Suivante${NBSP}: {{next}}`);
    expect(fr.home.tipsPart).toBe(`Pourboires${NBSP}: {{amount}}`);
  });
});

describe('labelled', () => {
  it('joins a label and its value the French way in French', () => {
    expect(labelled('Pourboires', 'USD 10.00', 'fr')).toBe(`Pourboires${NBSP}: USD 10.00`);
    expect(labelled('Total', '5,00 $', 'fr-CA')).toBe(`Total${NBSP}: 5,00 $`);
  });

  it('keeps the colon next to the word in every other language', () => {
    for (const language of ['en', 'ar', 'hi', 'ur', 'es', 'pt', undefined, null]) {
      expect(labelled('Tips', 'USD 10.00', language)).toBe('Tips: USD 10.00');
    }
    expect(spacesPunctuation('pt')).toBe(false);
  });
});
