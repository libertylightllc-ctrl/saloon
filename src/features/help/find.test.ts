import en from '@/locales/en.json';

import { HELP_ARTICLES } from './articles';
import { articlesForScreen, searchArticles } from './find';
import { bareWord, plainStep, stepParts } from './model';
import { matchesScreen, pathOfFile } from './routes';

const word = (key: string) =>
  String(key.split('.').reduce<unknown>((d, k) => (d as Record<string, unknown>)[k], en));
const text = (a: (typeof HELP_ARTICLES)[number]) => a.text.en;

it('shows the app words in the reader language, without their filled-in parts', () => {
  expect(bareWord('Save Sale · {{amount}}')).toBe('Save Sale');
  expect(bareWord('Use Package ({{count}} left)')).toBe('Use Package');
  expect(stepParts('Tap [[sale.checkout]].', word)).toEqual([
    { text: 'Tap ', word: false },
    { text: 'Checkout', word: true },
    { text: '.', word: false },
  ]);
  expect(plainStep('Tap [[sale.save]] now', word)).toBe('Tap Save Sale now');
});

it('turns screen files into paths and matches open screens', () => {
  expect(pathOfFile('app/(app)/(tabs)/index.tsx')).toBe('/');
  expect(pathOfFile('app/(app)/customers/[id].tsx')).toBe('/customers/[id]');
  expect(matchesScreen('/customers/[id]', '/customers/0b1c-22')).toBe(true);
  expect(matchesScreen('/customers/[id]', '/customers/0b1c/x')).toBe(false);
  expect(matchesScreen('/sale', '/sale/')).toBe(true);
});

it('puts the screen own article first, and the ones the login can do before the rest', () => {
  const here = articlesForScreen(HELP_ARTICLES, '/sale', 'cashier');
  expect(here.map((a) => a.id)).toContain('sell-package');
  const roles = here.map((a) => a.roles.includes('cashier'));
  const firstNo = roles.indexOf(false);
  if (firstNo >= 0)
    expect(roles.slice(firstNo).every((r) => !r) || here[0]!.route === '/sale').toBe(true);
});

it("finds the owner's test question without AI", () => {
  expect(
    searchArticles(HELP_ARTICLES, 'How do I sell a package to a customer?', text, word)[0]?.id,
  ).toBe('sell-package');
  expect(searchArticles(HELP_ARTICLES, 'how do I', text, word)).toEqual([]);
});
