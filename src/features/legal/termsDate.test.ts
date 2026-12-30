import { readdirSync, readFileSync } from 'fs';

// The date of the terms and the privacy page is set by the owner in the Console: 29 December 2026 on live. A new date asks every
// owner to accept again and an old one would be wrong, so nothing that goes live may set it (owner, 30 Dec 2026).
const SET_IN_CONSOLE = '2026-12-29';
/** The last file on live when the owner set it. The files before it made the setting and the Console's own button. */
const ON_LIVE = '20261231000243';
/** Puts a date into the setting, a new default, a new version of the Console's button, or a call of it. */
const SETS = /set\s+terms_version\b|column\s+(if\s+not\s+exists\s+)?terms_version|admin_set_terms_version|platform_settings\s*\([^)]*terms_version/i;

test('no new database file sets the date', () => {
  const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql'));
  const says = (f: string) => SETS.test(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  // The look itself works: it finds the file that made the setting.
  expect(files.filter((f) => f.slice(0, 14) <= ON_LIVE && says(f))).toContain('20261212000153_consents.sql');
  expect(files.filter((f) => f.slice(0, 14) > ON_LIVE && says(f))).toEqual([]);
});

test('no server function sets it', () => {
  const files = (readdirSync('supabase/functions', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  expect(files.length).toBeGreaterThan(10);
  expect(files.filter((f) => /terms_version/i.test(readFileSync(`supabase/functions/${f}`, 'utf8')))).toEqual([]);
});

test('the date the page shows until the server answers is not an older one', () => {
  // Read from the file: the page itself loads parts that do not start in tests.
  const shown = /LEGAL_UPDATED = '(\d{4}-\d{2}-\d{2})'/.exec(readFileSync('src/features/legal/LegalScreen.tsx', 'utf8'))?.[1];
  expect(shown).toBeDefined();
  expect(shown! >= SET_IN_CONSOLE).toBe(true);
});
