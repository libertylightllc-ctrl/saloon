/**
 * The website downloads one language's help articles at a time (owner, 21 Dec): the English list and the help screens
 * must never import the other languages directly, and the website loader has every language.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
const imports = (src: string) =>
  [...src.matchAll(/from '([^']+)'|import\('([^']+)'\)/g)].map((m) => m[1] ?? m[2]);
const OTHERS = ['ar', 'hi', 'ur', 'es', 'fr', 'pt'];

test.each([
  'articles/index.ts',
  'useHelp.ts',
  'HelpScreen.tsx',
  'HelpArticleScreen.tsx',
  'find.ts',
  'notYet.ts',
  'notYetSearch.ts',
  'NotYetCard.tsx',
])('%s does not import the other languages', (f) => {
  for (const path of imports(read(f))) {
    expect(OTHERS.map((l) => `./${l}`)).not.toContain(path);
    expect(path).not.toMatch(/(articles|notYetTexts)\/(all|ar|hi|ur|es|fr|pt)$/);
  }
});

test('the website loads each language on its own', () => {
  const web = imports(read('articles/translations.web.ts'));
  for (const l of OTHERS) expect(web).toContain(`./${l}`);
  expect(read('articles/translations.web.ts')).not.toMatch(/^import \{[^}]*TEXTS/m);
});

test('the website loads each language of the "not yet" list on its own', () => {
  const web = imports(read('notYetTexts/load.web.ts'));
  for (const l of OTHERS) expect(web).toContain(`./${l}`);
  expect(read('notYetTexts/load.web.ts')).not.toMatch(/^import \{[^}]*NOT_YET/m);
});
