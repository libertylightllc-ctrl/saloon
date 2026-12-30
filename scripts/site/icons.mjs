/**
 * The app's line icons (lucide, 1.75 stroke, as src/ui/Icon.tsx) as inline SVG for the website: the drawing is read
 * from the installed lucide package, so the two never differ. Names are the app's names.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = {
  arrowRight: 'arrow-right',
  banknote: 'banknote',
  boxes: 'boxes',
  calendar: 'calendar',
  calendarPlus: 'calendar-plus',
  chart: 'chart-column',
  check: 'check',
  chevronDown: 'chevron-down',
  chevronRight: 'chevron-right',
  clock: 'clock',
  flower: 'flower-2',
  globe: 'globe',
  languages: 'languages',
  mail: 'mail',
  mapPin: 'map-pin',
  menu: 'menu',
  messageCircle: 'message-circle',
  minus: 'minus',
  play: 'play',
  plus: 'plus',
  receipt: 'receipt-text',
  repeat: 'repeat-2',
  scissors: 'scissors',
  paw: 'paw-print',
  shield: 'shield-check',
  smartphone: 'smartphone',
  sparkles: 'sparkles',
  userCheck: 'user-check',
  users: 'users',
  x: 'x',
};

/** Brand marks lucide no longer ships: its own last drawings of them (same ISC licence, same line style), for the
 *  footer's social links (website fixes of 12 Dec 2026, C3). */
const DRAWN = {
  instagram: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
};

/** The official marks in their own colours (owner, 31 Dec 2026, the new footer): WhatsApp, Instagram and Facebook as each
 *  company draws them, on a 48 px tile; the envelope for the email. */
const MARKS = {
  whatsapp:
    '<rect width="48" height="48" rx="12" fill="#25D366"/><path transform="translate(9.6 9.6) scale(1.2)" fill="#fff" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>',
  instagram:
    '<defs><radialGradient id="ig-a" cx=".3" cy="1.07" r="1.05"><stop offset="0" stop-color="#FFDD55"/><stop offset=".1" stop-color="#FFDD55"/><stop offset=".5" stop-color="#FF543E"/><stop offset="1" stop-color="#C837AB"/></radialGradient><radialGradient id="ig-b" cx="-.1" cy="-.05" r=".75"><stop offset="0" stop-color="#3771C8"/><stop offset=".13" stop-color="#3771C8"/><stop offset="1" stop-color="#6600FF" stop-opacity="0"/></radialGradient></defs><rect width="48" height="48" rx="12" fill="url(#ig-a)"/><rect width="48" height="48" rx="12" fill="url(#ig-b)"/><g fill="none" stroke="#fff" stroke-width="2.8"><rect x="10.4" y="10.4" width="27.2" height="27.2" rx="8.2"/><circle cx="24" cy="24" r="6.4"/></g><circle cx="31.6" cy="16.4" r="1.9" fill="#fff"/>',
  facebook:
    '<circle cx="24" cy="24" r="23" fill="#fff"/><path transform="scale(2)" fill="#0866FF" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/>',
  email:
    '<rect width="48" height="48" rx="12" fill="#8FE3D4"/><g transform="translate(10.8 10.8) scale(1.1)" fill="none" stroke="#0B1220" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/></g>',
};
export const mark = (name) => `<svg class="mark" width="44" height="44" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${MARKS[name]}</svg>`;

const cache = new Map();

function shapes(root, name) {
  if (DRAWN[name]) return DRAWN[name];
  if (!cache.has(name)) {
    const file = FILES[name];
    if (!file) throw new Error(`Unknown icon: ${name}`);
    const source = readFileSync(join(root, 'node_modules', 'lucide-react-native', 'dist', 'esm', 'icons', `${file}.mjs`), 'utf8');
    const literal = /node:\s*(\[[\s\S]*?\])\s*,\s*aliases|node:\s*(\[[\s\S]*?\])\s*\n\};/.exec(source);
    if (!literal) throw new Error(`Cannot read the icon ${file}`);
    // The package's own data: an array of [tag, attributes] pairs.
    const node = new Function(`return ${literal[1] ?? literal[2]}`)();
    cache.set(
      name,
      node
        .map(([tag, attrs]) => {
          const list = Object.entries(attrs)
            .filter(([key]) => key !== 'key')
            .map(([key, value]) => `${key}="${value}"`)
            .join(' ');
          return `<${tag} ${list}/>`;
        })
        .join(''),
    );
  }
  return cache.get(name);
}

/** An icon as inline SVG; decorative (hidden from screen readers). `flip`: mirrored in right-to-left pages. */
export function icon(root, name, { size = 20, stroke = 1.75, cls = '', flip = false } = {}) {
  const classes = ['i', cls, flip ? 'flip' : ''].filter(Boolean).join(' ');
  return `<svg class="${classes}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shapes(root, name)}</svg>`;
}
