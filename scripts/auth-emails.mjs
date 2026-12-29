// Sign-in emails in the person's language (Batch 2, item 6, approved 14 Dec 2026): writes the password reset email
// (supabase/templates/recovery.html), the "Confirm your email" email (magic_link.html) and the one for a changed address
// (email_change.html, which can go to the old and the new address) from the app's own words
// (src/locales/*.json, "authEmail"), and their subject lines in supabase/config.toml (SUBJECT_WORDS below). Supabase
// fills them in with the account's saved language (user_metadata.language, kept up to date by the app); Arabic and
// Urdu read right to left; no language or one we don't have: English, exactly as before.
// Run after changing those words: node scripts/auth-emails.mjs. With --check it changes nothing and fails while a
// file is out of date (src/locales/authEmail.test.ts runs it).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OTHERS = ['ar', 'hi', 'ur', 'es', 'fr', 'pt'];
const RTL = ['ar', 'ur'];
const brand = JSON.parse(readFileSync(join(root, 'src/config/brand.json'), 'utf8'));
const words = Object.fromEntries(
  ['en', ...OTHERS].map((l) => [l, JSON.parse(readFileSync(join(root, 'src/locales', `${l}.json`), 'utf8')).authEmail]),
);

// A no-break space (French "Votre code :") is written as &nbsp;, so it survives being copied into Supabase's editor.
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
const text = (language, path) => {
  const value = path.split('.').reduce((node, key) => node?.[key], words[language]);
  if (typeof value !== 'string') throw new Error(`${language}: authEmail.${path} is missing`);
  if (/\{\{|\}\}/.test(value.replace(/\{\{app\}\}/g, ''))) throw new Error(`${language}: authEmail.${path} has an unknown {{…}}`);
  return value.replace(/\{\{app\}\}/g, brand.appName);
};
/** The words in the person's language: a Go template switch on $l, English last. */
const pick = (path, html = true) => {
  const of = (l) => (html ? escape(text(l, path)) : text(l, path));
  return `${OTHERS.map((l, i) => `{{ ${i ? 'else if' : 'if'} eq $l "${l}" }}${of(l)}`).join('')}{{ else }}${of('en')}{{ end }}`;
};
/** The account's language as text ("<nil>" when there is none), so a value of the wrong kind can never break the email. */
const LANGUAGE = '{{ $l := printf "%v" .Data.language }}';
const HEAD =
  `{{- ${LANGUAGE.slice(3, -3)} -}}` +
  `{{- $lang := "en" }}{{ $dir := "ltr" }}{{ $align := "left" -}}` +
  `{{- if eq $l ${OTHERS.map((l) => `"${l}"`).join(' ')} }}{{ $lang = $l }}{{ end -}}` +
  `{{- if eq $l ${RTL.map((l) => `"${l}"`).join(' ')} }}{{ $dir = "rtl" }}{{ $align = "right" }}{{ end -}}\n`;

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const P = `font-family:${FONT};font-size:16px;line-height:24px;color:#4A5663;`;
const page = ({ title, preheader, body }) => `${HEAD}<!DOCTYPE html>
<html lang="{{ $lang }}" dir="{{ $dir }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${title}</title>
<!--[if mso]><style>table,td,h1,p,a{font-family:Arial,sans-serif !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#F6F7F8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F6F7F8;">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E3E8EC;border-radius:12px;">
<tr><td bgcolor="#0B1220" align="{{ $align }}" style="background-color:#0B1220;padding:24px 32px;border-radius:12px 12px 0 0;">
<img src="${brand.website}/site/brand/logo-light.png" width="122" height="32" alt="${brand.appName}" style="display:block;width:122px;height:32px;border:0;outline:none;text-decoration:none;color:#FFFFFF;font-family:${FONT};font-size:20px;font-weight:600;">
</td></tr>
<tr><td style="padding:32px 32px 8px;${P}text-align:{{ $align }};">
<h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:30px;font-weight:700;color:#0B1220;">${title}</h1>
${body}
</td></tr>
<tr><td style="padding:20px 32px 24px;border-top:1px solid #E3E8EC;font-family:${FONT};font-size:13px;line-height:20px;color:#5B6876;text-align:{{ $align }};">${brand.appName} · <a href="${brand.website}" target="_blank" style="color:#5B6876;text-decoration:none;">${brand.website.replace(/^https?:\/\//, '')}</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;

const recovery = page({
  title: pick('reset.title'),
  preheader: `${pick('reset.code')} {{ .Token }}`,
  body: `<p style="margin:0 0 12px;${P}">${pick('reset.code')}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 0 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td dir="ltr" bgcolor="#F6F7F8" style="background-color:#F6F7F8;border:1px solid #E3E8EC;border-radius:10px;padding:14px 18px 14px 26px;font-family:${FONT};font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;color:#0B1220;">{{ .Token }}</td>
</tr></table>
</td></tr></table>
<p style="margin:0 0 16px;${P}">${pick('reset.note')}</p>`,
});

const confirm = page({
  title: pick('confirm.title'),
  preheader: pick('confirm.body'),
  body: `<p style="margin:0 0 16px;${P}">${pick('confirm.body')}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:8px 0 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#8FE3D4" style="background-color:#8FE3D4;border-radius:10px;mso-padding-alt:12px 24px;">
<a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:#0B1220;text-decoration:none;border-radius:10px;">${pick('confirm.button')}</a>
</td>
</tr></table>
</td></tr></table>
<p style="margin:0 0 12px;${P}">${pick('confirm.code')}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 0 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td dir="ltr" bgcolor="#F6F7F8" style="background-color:#F6F7F8;border:1px solid #E3E8EC;border-radius:10px;padding:14px 18px 14px 26px;font-family:${FONT};font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;color:#0B1220;">{{ .Token }}</td>
</tr></table>
</td></tr></table>
<p style="margin:0 0 16px;${P}">${pick('confirm.note')}</p>`,
});

const change = page({
  title: pick('change.title'),
  preheader: `${pick('change.body')} {{ .NewEmail }}`,
  body: `<p style="margin:0 0 12px;${P}">${pick('change.body')}</p>
<p dir="ltr" style="margin:0 0 16px;${P}font-weight:700;color:#0B1220;text-align:{{ $align }};">{{ .NewEmail }}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:8px 0 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#8FE3D4" style="background-color:#8FE3D4;border-radius:10px;mso-padding-alt:12px 24px;">
<a href="{{ .ConfirmationURL }}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:#0B1220;text-decoration:none;border-radius:10px;">${pick('change.button')}</a>
</td>
</tr></table>
</td></tr></table>
<p style="margin:0 0 16px;${P}">${pick('change.note')}</p>`,
});

/**
 * The subject lines are templates too, and Supabase takes at most 255 characters for one: a switch over all seven
 * languages came to 424, and Supabase refused it (14 Dec 2026). Arafath's choice (option 1): the subject is in Arabic,
 * Urdu or Hindi for those accounts and English for everyone else, in his words (short forms of the app's own). Spanish,
 * French and Portuguese accounts get the English subject; the email itself stays in their language.
 */
const SUBJECT_WORDS = {
  recovery: {
    ar: 'رمز إعادة تعيين كلمة المرور',
    ur: 'پاس ورڈ ری سیٹ کوڈ',
    hi: 'पासवर्ड रीसेट कोड',
    en: 'Your password reset code',
  },
  magic_link: {
    ar: 'أكّد بريدك الإلكتروني',
    ur: 'ای میل کی تصدیق کریں',
    hi: 'अपना ईमेल कन्फ़र्म करें',
    en: 'Confirm your email',
  },
  email_change: {
    ar: 'أكّد بريدك الجديد',
    ur: 'نئی ای میل کی تصدیق کریں',
    hi: 'नया ईमेल कन्फ़र्म करें',
    en: 'Confirm your new email',
  },
};
export const SUBJECT_LIMIT = 255;
const subject = (w) =>
  `{{$l:=printf "%v" .Data.language}}{{if eq $l "ar"}}${w.ar}{{else if eq $l "ur"}}${w.ur}` +
  `{{else if eq $l "hi"}}${w.hi}{{else}}${w.en}{{end}}`;
export const SUBJECTS = Object.fromEntries(Object.entries(SUBJECT_WORDS).map(([name, w]) => [name, subject(w)]));
for (const [name, line] of Object.entries(SUBJECTS))
  if ([...line].length > SUBJECT_LIMIT || line.length > SUBJECT_LIMIT)
    throw new Error(`${name}: the subject is ${[...line].length} characters; Supabase takes at most ${SUBJECT_LIMIT}`);

const configFile = join(root, 'supabase/config.toml');
let config = readFileSync(configFile, 'utf8');
for (const [name, subject] of Object.entries(SUBJECTS)) {
  const section = new RegExp(`(\\[auth\\.email\\.template\\.${name}\\]\\nsubject = )(.*)\\n`);
  if (!section.test(config)) throw new Error(`config.toml: no subject for ${name}`);
  // A TOML basic string: JSON's escapes are TOML's.
  config = config.replace(section, (_, start) => `${start}${JSON.stringify(subject)}\n`);
}

const outputs = [
  [join(root, 'supabase/templates/recovery.html'), recovery],
  [join(root, 'supabase/templates/magic_link.html'), confirm],
  [join(root, 'supabase/templates/email_change.html'), change],
  [configFile, config],
];
const check = process.argv.includes('--check');
let stale = 0;
for (const [file, content] of outputs) {
  if (readFileSync(file, 'utf8') === content) continue;
  if (check) {
    stale += 1;
    console.error(`out of date: ${file} (run node scripts/auth-emails.mjs)`);
  } else {
    writeFileSync(file, content);
    console.log(`wrote ${file}`);
  }
}
if (stale) process.exit(1);
