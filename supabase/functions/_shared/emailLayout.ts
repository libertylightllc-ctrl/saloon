// The HTML version of every email the app sends (premium redesign brief of 12 Dec 2026, Part 4.7): a navy band with the
// light logo, a white body and a mint button, in the "Midnight & Mint" colours (src/theme/midnight.json). It is made
// from the email's own plain text, which is still sent as it is, so the two never say different things: blank lines
// make paragraphs and web addresses become teal links. Tables and inline styles only, as email apps need. The auth
// emails (supabase/templates/*.html) are written by hand in the same layout. No imports, so the app's tests can check
// it too (emailLayout.test.ts).

export interface EmailButton {
  label: string;
  url: string;
}

export interface EmailLayoutOptions {
  /** A link to show as the mint button; it stays in the text too. */
  button?: EmailButton | null;
  /** The email's language: Arabic and Urdu read right to left. */
  language?: string;
  /** Lines in the small grey print above "Saloqo · www.saloqo.com" (the company's name and address). */
  footer?: string[];
}

const NAVY = '#0B1220';
const MINT = '#8FE3D4';
const BODY = '#4A5663';
const MUTED = '#5B6876';
const HAIRLINE = '#E3E8EC';
const PAGE = '#F6F7F8';
const LINK = '#0B6B5E';
const WHITE = '#FFFFFF';
/** No web fonts: email apps that have Inter use it, the rest fall back to their system font. */
const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
/** White "Saloqo" with the star, 304 × 80 px, shown 32 px tall. */
const LOGO = 'https://www.saloqo.com/site/brand/logo-light.png';
const SITE = 'https://www.saloqo.com';
const RTL = new Set(['ar', 'ur']);

/** Text made safe to put in HTML, attributes included. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const anchor = (url: string, label: string, style: string) =>
  `<a href="${escapeHtml(url)}" target="_blank" style="${style}">${escapeHtml(label)}</a>`;

/** One line, escaped, with its web addresses as teal links. A full stop, comma or bracket right after an address
 *  (as in "(chat: https://wa.me/…)") is not part of it. */
function linkify(line: string): string {
  let out = '';
  let last = 0;
  for (const m of line.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const url = m[0].replace(/[.,;:!?)\]'،۔]+$/, '');
    const start = m.index ?? 0;
    out +=
      escapeHtml(line.slice(last, start)) +
      anchor(url, url, `color:${LINK};text-decoration:underline;word-break:break-word;`);
    last = start + url.length;
  }
  return out + escapeHtml(line.slice(last));
}

/** A button every email app draws: the colour sits on the cell, as Outlook ignores padding on links (mso-padding-alt). */
function mintButton(b: EmailButton, align: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="${align}" style="padding:8px 0 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${MINT}" style="background-color:${MINT};border-radius:10px;mso-padding-alt:12px 24px;">
<a href="${escapeHtml(b.url)}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:600;color:${NAVY};text-decoration:none;border-radius:10px;">${escapeHtml(b.label)}</a>
</td></tr></table>
</td></tr></table>`;
}

/** The HTML email for `subject` and its plain `text`: the subject as the heading, then the text's paragraphs, the
 *  button, and the small print. */
export function emailHtml(subject: string, text: string, options: EmailLayoutOptions = {}): string {
  const language = /^[a-z]{2,3}$/.test(options.language ?? '')
    ? (options.language as string)
    : 'en';
  const dir = RTL.has(language) ? 'rtl' : 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const font = `font-family:${FONT};text-align:${align};`;
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const paragraphs = blocks
    .map(
      (b) =>
        `<p style="margin:0 0 16px;${font}font-size:16px;line-height:24px;color:${BODY};">${b.split('\n').map(linkify).join('<br>')}</p>`,
    )
    .join('\n');
  const site = anchor(SITE, 'www.saloqo.com', `color:${MUTED};text-decoration:none;`);
  const small = [
    ...(options.footer ?? [])
      .map((l) => l.trim())
      .filter(Boolean)
      .map(escapeHtml),
    `Saloqo · ${site}`,
  ];
  // What inboxes show next to the subject; without it they would show the logo's "Saloqo" and the heading again.
  const preview = escapeHtml((blocks[0] ?? '').replace(/\s+/g, ' '));
  return `<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${escapeHtml(subject)}</title>
<!--[if mso]><style>table,td,h1,p,a{font-family:Arial,sans-serif !important;}</style><![endif]-->
</head>
<body dir="${dir}" style="margin:0;padding:0;background-color:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="background-color:${PAGE};">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="max-width:560px;background-color:${WHITE};border:1px solid ${HAIRLINE};border-radius:12px;">
<tr><td bgcolor="${NAVY}" align="${align}" style="background-color:${NAVY};padding:24px 32px;border-radius:12px 12px 0 0;">
<img src="${LOGO}" width="122" height="32" alt="Saloqo" style="display:block;width:122px;height:32px;border:0;outline:none;text-decoration:none;color:${WHITE};font-family:${FONT};font-size:20px;font-weight:600;">
</td></tr>
<tr><td style="padding:32px 32px 8px;${font}font-size:16px;line-height:24px;color:${BODY};">
<h1 style="margin:0 0 16px;${font}font-size:22px;line-height:30px;font-weight:700;color:${NAVY};">${escapeHtml(subject)}</h1>
${paragraphs}
${options.button ? mintButton(options.button, align) : ''}
</td></tr>
<tr><td style="padding:20px 32px 24px;border-top:1px solid ${HAIRLINE};${font}font-size:13px;line-height:20px;color:${MUTED};">${small.join('<br>')}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}
