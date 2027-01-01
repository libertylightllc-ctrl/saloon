import { readdirSync, readFileSync } from 'fs';

// The date of the terms and the privacy page is set by the owner in the Console: 29 December 2026 on live. A new date asks every
// owner to accept again and an old one would be wrong, so nothing that goes live may set it (owner, 30 Dec 2026).
const SET_IN_CONSOLE = '2026-12-29';
/** The last file on live when the owner set it. The files before it made the setting and the Console's own button. */
const ON_LIVE = '20261231000243';
/** Puts a date into the setting, a new default, a new version of the Console's button, or a call of it. */
const SETS =
  /(set|,)\s+(terms_version|terms_updated|privacy_updated)\s*=|column\s+(if\s+not\s+exists\s+)?(terms_version|terms_updated|privacy_updated)|admin_set_terms_version|admin_change_legal_page|platform_settings\s*\([^)]*(terms_version|terms_updated|privacy_updated)/i;
/** The split of the dates (owner, 30 Dec 2026): starts both pages at the date in force and leaves "accept again since" alone. */
const SPLIT = '20270104000255_split_dates.sql';

test('no new database file sets the date', () => {
  const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql'));
  const says = (f: string) => SETS.test(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  // The look itself works: it finds the file that made the setting.
  expect(files.filter((f) => f.slice(0, 14) <= ON_LIVE && says(f))).toContain('20261212000153_consents.sql');
  expect(files.filter((f) => f.slice(0, 14) > ON_LIVE && says(f))).toEqual([SPLIT]);
  // Outside the Console's own function it never writes "accept again since".
  const split = readFileSync(`supabase/migrations/${SPLIT}`, 'utf8');
  const start = split.slice(0, split.indexOf('create function public.admin_change_legal_page'));
  expect(start.length).toBeGreaterThan(1000);
  expect(start).not.toMatch(/(set|,)\s+terms_version\s*=/i);
});

test('no server function sets it', () => {
  const files = (readdirSync('supabase/functions', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter((f) => /terms_version|terms_updated|privacy_updated|admin_change_legal_page/i.test(readFileSync(`supabase/functions/${f}`, 'utf8')))).toEqual([]);
});

test('the date the page shows until the server answers is not an older one', () => {
  // Read from the file: the page itself loads parts that do not start in tests.
  const line = /LEGAL_UPDATED = \{.*\}/.exec(readFileSync('src/features/legal/LegalScreen.tsx', 'utf8'))?.[0] ?? '';
  const shown = line.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  expect(shown).toHaveLength(2);
  expect(shown.filter((d) => d < SET_IN_CONSOLE)).toEqual([]);
});
