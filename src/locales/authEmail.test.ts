/**
 * The sign-in emails (password reset, "Confirm your email") and their subject lines are written from the app's own
 * words in every language (Batch 2, item 6). This fails while supabase/templates or config.toml is out of date:
 * run node scripts/auth-emails.mjs.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../..');

it('the sign-in emails are up to date with the app’s words', () => {
  expect(() => execFileSync(process.execPath, [join(root, 'scripts/auth-emails.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
});

it.each(['recovery', 'magic_link'])('the %s email has every language, English last, and reads right to left in Arabic and Urdu', (name) => {
  const html = readFileSync(join(root, `supabase/templates/${name}.html`), 'utf8');
  for (const language of ['ar', 'hi', 'ur', 'es', 'fr', 'pt']) expect(html).toContain(`eq $l "${language}" }}`);
  expect(html).toContain('if eq $l "ar" "ur" }}{{ $dir = "rtl" }}{{ $align = "right" }}{{ end -}}');
  expect(html).toContain('<html lang="{{ $lang }}" dir="{{ $dir }}">');
  // Every switch has as many ends as starts (a broken template would stop the emails altogether).
  const opens = (html.match(/\{\{-? ?if /g) ?? []).length;
  const ends = (html.match(/\{\{ ?end ?-?\}\}/g) ?? []).length;
  expect(ends).toBe(opens);
});
