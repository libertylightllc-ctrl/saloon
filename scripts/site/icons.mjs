/**
 * The app's line icons (lucide, 1.75 stroke, as src/ui/Icon.tsx) as inline SVG for the website: the drawing is read
 * from the installed lucide package, so the two never differ. Names are the app's names.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = {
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
