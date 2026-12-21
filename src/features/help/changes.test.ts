/**
 * An article must not describe behaviour that a newer migration changed (owner, 21 Dec 2026): any migration after
 * HELP_REVIEWED_AT that changes a database function used by an article's screens fails this test, naming the
 * articles to re-read.
 */
import { ALL_HELP_ARTICLES as HELP_ARTICLES } from './articles/all';
import { changedFunctions, screenFiles, screenFunctions } from './changes';
import { HELP_REVIEWED_AT } from './reviewed';

const root = process.cwd();
const files = screenFiles(root);

function articlesTouched(after: number): string[] {
  const changed = changedFunctions(root, after);
  return HELP_ARTICLES.flatMap((a) => {
    const fns = new Set<string>();
    for (const screen of [a.route, ...(a.screens ?? [])]) {
      const file = screen ? files.get(screen.split('?')[0]!) : undefined;
      if (file) screenFunctions(root, file).forEach((f) => fns.add(f));
    }
    const hit = changed.filter((c) => fns.has(c.fn));
    return hit.length
      ? [
          `${a.id} (${[...new Set(hit.map((c) => `${c.fn} in migration ${c.migration}`))].join(', ')})`,
        ]
      : [];
  });
}

describe('help articles and newer migrations', () => {
  it('no migration after the last re-read changed a function an article describes', () => {
    expect(articlesTouched(HELP_REVIEWED_AT)).toEqual([]);
  });

  it('really finds them: migration 177 changed opening stock and checkout', () => {
    const touched = articlesTouched(176).map((t) => t.split(' ')[0]);
    expect(touched).toEqual(
      expect.arrayContaining(['opening-stock', 'quick-sale', 'sell-package']),
    );
  });

  it('knows the database functions behind each article', () => {
    const none = HELP_ARTICLES.filter((a) => {
      const file = a.route ? files.get(a.route.split('?')[0]!) : undefined;
      return file && screenFunctions(root, file).size === 0;
    }).map((a) => a.id);
    expect(none.length).toBeLessThan(HELP_ARTICLES.length / 4);
  });
});
