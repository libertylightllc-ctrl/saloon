/**
 * Saloqo's "Midnight & Mint" look for the app (premium redesign brief, Part 4), from the colours the website also
 * reads (midnight.json). Every salon type wears it; the words still follow the type (useTerms: Barber or Stylist).
 *
 * - Navy bands and sidebar, the work area in surface-alt, white cards with a hairline border.
 * - Primary buttons mint with navy words; links, icons, ticks and selected marks teal-700 (white on its fills).
 * - Mint is never text on white.
 */
import M from './midnight.json';
import { neutrals, radius, type Theme } from './tokens';

/** A teal ramp around teal-700 (primary500) and mint (primary300). */
const teal = {
  primary50: M['teal-50'],
  primary100: '#CDEFE8',
  primary200: '#B2E8DD',
  primary300: M.mint,
  primary400: '#3E9C8E',
  primary500: M['teal-700'],
  primary600: '#095A4F',
  primary700: '#074A41',
};

export const midnight: Theme = {
  mode: 'gents',
  colors: {
    ...teal,
    primaryAction: M.mint,
    primaryActionPressed: '#6FD3C2',
    onPrimary: M['navy-950'],
    onAccent: M.white,
    primaryText: M['teal-700'],
    band: M['navy-950'],
    onBand: M['on-dark'],
    onBandMuted: M['nav-on-dark'],
    bandLine: M['line-dark'],
    bandRaised: M['navy-800'],
    background: M['surface-alt'],
    headerArea: M['surface-alt'],
    surface: M.white,
    text: M['navy-950'],
    textSecondary: M.muted,
    textOnTint: M.body,
    textDisabled: M['on-dark-muted'],
    border: M.hairline,
    divider: M.hairline,
    inputFill: neutrals.n20,
    accent: M['chart-compare'],
    categoryFills: [M['teal-50']],
    categoryIcons: [M['teal-700']],
    thumbFills: [M['teal-50'], '#EEF1F5'],
    thumbIcons: [M['teal-700'], M['navy-800']],
    scrim: 'rgba(11, 18, 32, 0.5)',
    neutral: neutrals,
  },
  backgroundGradient: null,
  radius: { ...radius, button: 10, thumb: radius.md, sheet: radius.xl },
  // Cards carry a hairline border and no shadow; the few floating controls keep a faint one.
  shadow: { boxShadow: '0px 1px 3px rgba(11, 18, 32, 0.08)' },
  sizes: { buttonLg: 48, buttonMd: 44, buttonSm: 32, category: 56 },
  variants: {
    body: 'plain',
    header: 'band',
    segmentTabs: 'band',
    listAction: 'tinted',
    iconButton: 'circle',
    promo: 'band',
    homeTop: 'profile',
    listRow: 'card',
    sectionTitle: 'semibold',
    tabBarIndicator: true,
  },
};

/** Chart colours: teal-700 for the main bars and lines, mint for highlights, grey for comparisons. No purple. */
export const chartColors = {
  main: M['teal-700'],
  highlight: M.mint,
  compare: M['chart-compare'],
} as const;
