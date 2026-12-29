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

it.each(['recovery', 'magic_link', 'email_change'])('the %s email has every language, English last, and reads right to left in Arabic and Urdu', (name) => {
  const html = readFileSync(join(root, `supabase/templates/${name}.html`), 'utf8');
  for (const language of ['ar', 'hi', 'ur', 'es', 'fr', 'pt']) expect(html).toContain(`eq $l "${language}" }}`);
  expect(html).toContain('if eq $l "ar" "ur" }}{{ $dir = "rtl" }}{{ $align = "right" }}{{ end -}}');
  expect(html).toContain('<html lang="{{ $lang }}" dir="{{ $dir }}">');
  // Every switch has as many ends as starts (a broken template would stop the emails altogether).
  const opens = (html.match(/\{\{-? ?if /g) ?? []).length;
  const ends = (html.match(/\{\{ ?end ?-?\}\}/g) ?? []).length;
  expect(ends).toBe(opens);
});

it('writes the French no-break space before a colon as &nbsp;, so pasting the email into Supabase keeps it', () => {
  const html = readFileSync(join(root, 'supabase/templates/recovery.html'), 'utf8');
  expect(html).toContain('{{ else if eq $l "fr" }}Votre code&nbsp;:');
  for (const name of ['recovery', 'magic_link', 'email_change']) {
    expect(readFileSync(join(root, `supabase/templates/${name}.html`), 'utf8')).not.toMatch(/[\u00a0\u202f]/);
  }
});

/** The subject lines in supabase/config.toml, by template (a TOML basic string reads as a JSON string). */
const subjects = (): Record<string, string> => {
  const config = readFileSync(join(root, 'supabase/config.toml'), 'utf8');
  return Object.fromEntries(
    [...config.matchAll(/^\[auth\.email\.(?:template|notification)\.(\w+)\]\nsubject = (".*")$/gm)].map((m) => [
      m[1]!,
      JSON.parse(m[2]!) as string,
    ]),
  );
};

it('the email for a changed address names the new one, and nothing else of the person', () => {
  const html = readFileSync(join(root, 'supabase/templates/email_change.html'), 'utf8');
  expect(html.match(/\{\{ \.NewEmail \}\}/g)).toHaveLength(2);
  expect(html.match(/\{\{ \.ConfirmationURL \}\}/g)).toHaveLength(1);
  expect(html).not.toMatch(/\.Email |\.Token/);
});

it('no subject line is longer than the 255 characters Supabase takes', () => {
  const all = subjects();
  expect(Object.keys(all)).toEqual(expect.arrayContaining(['recovery', 'magic_link', 'email_change']));
  for (const [name, subject] of Object.entries(all)) {
    expect([name, [...subject].length <= 255]).toEqual([name, true]);
    expect([name, subject.length <= 255]).toEqual([name, true]);
  }
});

it('the subject lines are Arafath’s: Arabic, Urdu and Hindi, English for everyone else (14 Dec 2026)', () => {
  expect(subjects()).toMatchObject({
    magic_link:
      '{{$l:=printf "%v" .Data.language}}{{if eq $l "ar"}}أكّد بريدك الإلكتروني{{else if eq $l "ur"}}ای میل کی تصدیق کریں{{else if eq $l "hi"}}अपना ईमेल कन्फ़र्म करें{{else}}Confirm your email{{end}}',
    recovery:
      '{{$l:=printf "%v" .Data.language}}{{if eq $l "ar"}}رمز إعادة تعيين كلمة المرور{{else if eq $l "ur"}}پاس ورڈ ری سیٹ کوڈ{{else if eq $l "hi"}}पासवर्ड रीसेट कोड{{else}}Your password reset code{{end}}',
  });
});
