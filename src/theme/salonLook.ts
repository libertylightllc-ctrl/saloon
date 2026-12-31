/**
 * Each salon type's own look (owner's brief of 13 Dec 2026, part 3): Midnight & Mint (midnight.ts) with the type's
 * colour in the header bar, the primary buttons (white words), links, ticks and chosen marks, the current page's mark in
 * the sidebar and the charts. The navy sidebar, white cards, grey work area and status colours stay the same for every
 * type. The colours live in midnight.json (<type>-accent, <type>-tint), which the website's salon cards also read.
 */
import M from './midnight.json';
import { midnight } from './midnight';
import { type Mode, type Theme } from './tokens';

const WHITE = '#FFFFFF';

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/** `share` of `a` mixed with the rest of `b`, as #RRGGBB. */
export function mix(a: string, b: string, share: number): string {
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((v, i) => Math.round(v * share + y[i]! * (1 - share)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The look for a salon type whose colour is `accent` (text-safe on white, white text on it) and soft tint `tint`. */
export function salonLook(mode: Mode, accent: string, tint: string): Theme {
  const ramp = {
    primary50: tint,
    primary100: mix(accent, WHITE, 0.18),
    primary200: mix(accent, WHITE, 0.32),
    // A light tone: the sidebar's current-page mark and chart highlights on navy.
    primary300: mix(accent, WHITE, 0.55),
    primary400: mix(accent, WHITE, 0.85),
    primary500: accent,
    primary600: mix(accent, '#000000', 0.85),
    primary700: mix(accent, '#000000', 0.68),
  };
  return {
    ...midnight,
    mode,
    colors: {
      ...midnight.colors,
      ...ramp,
      primaryAction: accent,
      primaryActionPressed: ramp.primary600,
      onPrimary: WHITE,
      onAccent: WHITE,
      primaryText: accent,
      navMark: ramp.primary300,
      header: accent,
      onHeader: WHITE,
      onHeaderMuted: tint,
      headerMark: WHITE,
      headerTrack: mix(accent, '#000000', 0.82),
      categoryFills: [tint],
      categoryIcons: [accent],
      thumbFills: [tint, '#EEF1F5'],
      thumbIcons: [accent, M['navy-800']],
    },
  };
}
