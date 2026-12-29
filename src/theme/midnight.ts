/**
 * Saloqo's "Midnight & Mint" look for the app (premium redesign brief, Part 4), from the colours the website also
 * reads (midnight.json). The men's salon and barbershop look is exactly this; the other salon types change its accent
 * (salonLook.ts).
 *
 * - Navy bands and sidebar, the work area in surface-alt, white cards with a hairline border.
 * - The new look (owner, 29 Dec 2026, step 1): primary buttons teal-700 with white words; mint with navy words is for the next
 *   step on dark ground (the header, dark cards). Links, icons, ticks and selected marks are teal-700.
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
    primaryAction: M['teal-700'],
    primaryActionPressed: '#095A4F',
    onPrimary: M.white,
    darkAction: M.mint,
    darkActionPressed: '#6FD3C2',
    onDarkAction: M['navy-950'],
    onAccent: M.white,
    primaryText: M['teal-700'],
    band: M['navy-950'],
    onBand: M['on-dark'],
    onBandMuted: M['nav-on-dark'],
    bandLine: M['line-dark'],
    bandRaised: M['navy-800'],
    barOnDark: '#4A5F7A',
    navMark: M.mint,
    header: M['navy-950'],
    onHeader: M['on-dark'],
    onHeaderMuted: M['nav-on-dark'],
    headerMark: M.mint,
    headerTrack: '#22324A',
    background: '#F3F6F8',
    headerArea: '#F3F6F8',
    surface: M.white,
    text: M['navy-950'],
    textSecondary: M.muted,
    textOnTint: M.body,
    textDisabled: M['on-dark-muted'],
    border: M.hairline,
    fieldLine: '#CBD5DC',
    track: '#E3E9ED',
    divider: M.hairline,
    gridLine: '#6F7E8D',
    gridLineSoft: '#BEC8D2',
    gridBand: '#EEF2F6',
    gridOff: '#D3DAE1',
    gridOffStripe: '#B4BFCA',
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
  radius: { ...radius, button: 16, card: 20, header: 24, field: 16, thumb: radius.md, sheet: radius.xl },
  // Cards carry a hairline border and no shadow; the few floating controls keep a faint one.
  shadow: { boxShadow: '0px 1px 3px rgba(11, 18, 32, 0.08)' },
  sizes: { buttonLg: 52, buttonMd: 44, buttonSm: 36, category: 56 },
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
