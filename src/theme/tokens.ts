/**
 * Shared design scale (docs/02-DESIGN-SYSTEM.md §1). gents.ts and ladies.ts build a `Theme`
 * with the same keys; components only read semantic names through useTheme().
 */
import type { TextStyle } from 'react-native';

/** The salon types (website brief 5.4 added unisex and wellness, 2026-10-23; Release 6 pet grooming); each has its own
 * look and words. */
export const MODES = ['gents', 'ladies', 'unisex', 'wellness', 'pets'] as const;
export type Mode = (typeof MODES)[number];

export function isMode(value: unknown): value is Mode {
  return MODES.includes(value as Mode);
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

/** Screen side padding. */
export const screenPadding = 20;

/** Minimum tap target. */
export const tapTarget = 44;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 28,
  pill: 999,
} as const;

export const neutrals = {
  white: '#FFFFFF',
  n20: '#F1F3F5',
  n30: '#EFEFEF',
  n40: '#E1E1E1',
  n50: '#BEBEBE',
  n60: '#9F9F9F',
  n70: '#767676',
  n80: '#626262',
  n90: '#3D3D3D',
  n100: '#222222',
  /** Print ink: thermal receipt printers print black only, no grey. */
  ink: '#000000',
} as const;

export interface SemanticSet {
  main: string;
  surface: string;
  border: string;
  hover: string;
  pressed: string;
}

export const semantic: Record<'success' | 'info' | 'warning' | 'orange' | 'error', SemanticSet> = {
  // Status chips (redesign brief, Part 4): paid / balanced teal-50 + teal-700, pending #FFF4E5 + warning, failed /
  // difference #FDECEA + error. `pressed` is the chip's text colour; `main` its icon and border colour.
  success: {
    main: '#0B6B5E',
    surface: '#E3F6F2',
    border: '#B2E8DD',
    hover: '#095A4F',
    pressed: '#0B6B5E',
  },
  info: {
    main: '#33425A',
    surface: '#EEF1F5',
    border: '#D5DCE5',
    hover: '#26324A',
    pressed: '#1A2436',
  },
  warning: {
    main: '#B45309',
    surface: '#FFF4E5',
    border: '#FBD9A8',
    hover: '#9A4708',
    pressed: '#B45309',
  },
  // Release 3.1 (H 30): the Member badge's grace days in orange, apart from the amber of "Due Soon" (warning).
  orange: {
    main: '#C2410C',
    surface: '#FFEDD5',
    border: '#FDC9A1',
    hover: '#9A3412',
    pressed: '#B93A0A',
  },
  error: {
    main: '#B42318',
    surface: '#FDECEA',
    border: '#F7C5BF',
    hover: '#9B1D14',
    pressed: '#B42318',
  },
};

export type Tone = keyof typeof semantic | 'primary' | 'neutral';

/** Colours an owner can give each employee (timeline columns, avatars). Stored per employee. */
export const staffColours = [
  '#0B6B5E',
  '#F28A2E',
  '#1E90D6',
  '#33425A',
  '#5FB8A9',
  '#E0A800',
  '#00A862',
  '#9AA7B4',
] as const;

/**
 * Parts of one total in a chart (the console's new salons by country): after teal-700, mint, navy and two greys,
 * apart from each other (redesign brief, Part 4: no purple). The rest ("Other") is grey.
 */
/** How customers paid (Home, design step 2): the same four colours in every look, with the words' colour on each. */
export const chartMix = {
  card: { fill: '#A8345F', ink: '#FFFFFF' },
  cash: { fill: '#2A9D8F', ink: '#0B1220' },
  wallet: { fill: '#5B6FC4', ink: '#FFFFFF' },
  deposits: { fill: '#B7791F', ink: '#0B1220' },
} as const;

export const chartSeries = ['#8FE3D4', '#33425A', '#9AA7B4', '#5FB8A9'] as const;

/** Initials avatars when no employee colour or photo exists: pastel fill + dark ink (≥ 4.5:1). */
export const avatarPalette = [
  { fill: '#E3F6F2', ink: '#0B6B5E' },
  { fill: '#EEF1F5', ink: '#1A2436' },
  { fill: '#FFEBD9', ink: '#8A4210' },
  { fill: '#FFF6D6', ink: '#6E5200' },
  { fill: '#E0F4FF', ink: '#0B5A8A' },
  { fill: '#DDF5EA', ink: '#0B6B45' },
] as const;

export type FontWeightName = 'light' | 'regular' | 'medium' | 'semibold' | 'bold';

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  weight: FontWeightName;
}

export const typeScale = {
  /** The website's home page only (light headings, as in the product video): headline and section titles, each with a
   *  smaller size for phones. */
  hero: { fontSize: 60, lineHeight: 70, weight: 'light' },
  heroCompact: { fontSize: 38, lineHeight: 48, weight: 'light' },
  section: { fontSize: 44, lineHeight: 54, weight: 'light' },
  sectionCompact: { fontSize: 30, lineHeight: 40, weight: 'light' },
  lead: { fontSize: 18, lineHeight: 28, weight: 'regular' },
  display: { fontSize: 28, lineHeight: 36, weight: 'bold' },
  /** The one big number on Home. */
  amount: { fontSize: 34, lineHeight: 42, weight: 'bold' },
  /** A page's title in the header bar. */
  title: { fontSize: 24, lineHeight: 30, weight: 'bold' },
  h1: { fontSize: 24, lineHeight: 32, weight: 'bold' },
  h2: { fontSize: 20, lineHeight: 28, weight: 'bold' },
  h3: { fontSize: 18, lineHeight: 26, weight: 'bold' },
  h4: { fontSize: 16, lineHeight: 24, weight: 'semibold' },
  body: { fontSize: 15, lineHeight: 22, weight: 'regular' },
  bodyStrong: { fontSize: 15, lineHeight: 22, weight: 'semibold' },
  small: { fontSize: 13, lineHeight: 18, weight: 'regular' },
  /** The hours down the side of the calendar. */
  hour: { fontSize: 13, lineHeight: 18, weight: 'bold' },
  micro: { fontSize: 10, lineHeight: 14, weight: 'medium' },
} as const satisfies Record<string, TypeStyle>;

export type TypeVariant = keyof typeof typeScale;

export const tabularNums: TextStyle = { fontVariant: ['tabular-nums'] };

/**
 * Saloqo's own colours ("Midnight & Mint", midnight.json): the welcome pages, the sign-in screens, the booking link's
 * preview picture and the sidebar wear them, the same whichever salon type a visitor picks (like the app icon).
 */
export const brandPalette = {
  navy: '#0B1220',
  navyRaised: '#1A2436',
  glow: '#12343A',
  teal: '#8FE3D4',
  tealSoft: '#BDEFE8',
  tealDeep: '#0B6B5E',
  mist: '#F6F7F8',
  /** teal-50: the soft band behind a highlighted block . */
  tint: '#E3F6F2',
  ink: '#0B1220',
  inkMuted: '#5B6876',
  card: '#FFFFFF',
  hairline: '#E3E8EC',
  onNavy: '#FFFFFF',
  onNavyMuted: '#B8C4D0',
  navyLine: '#33425A',
  /** WhatsApp buttons: WhatsApp's green, dark enough for white text (5:1). */
  whatsapp: '#0E7A4F',
  phoneBezel: '#1A2436',
  phoneIsland: '#000000',
  /** Device mock-ups only (redesign brief, Part 1); cards have a hairline border and no shadow. */
  liftShadow: '0px 30px 80px rgba(0, 0, 0, 0.45)',
  cardShadow: '0px 1px 3px rgba(11, 18, 32, 0.08)',
  /** The salon's logo circle (logo brief, 16 Dec 2026): a soft shadow so it stands out on the coloured header. */
  logoShadow: '0px 2px 10px rgba(11, 18, 32, 0.28)',
  /** The logo crop: everything outside the round frame, dimmed. */
  cropShade: 'rgba(11, 18, 32, 0.62)',
} as const;

/**
 * "Continue with Google" as Google's branding rules ask (light button): white, a grey border, near-black words and
 * Google's four-colour "G" exactly as Google draws it — the same in every salon look.
 */
export const googleBrand = {
  surface: '#FFFFFF',
  border: '#747775',
  text: '#1F1F1F',
  blue: '#4285F4',
  green: '#34A853',
  yellow: '#FBBC05',
  red: '#EA4335',
} as const;

export interface ThemeColors {
  primary50: string;
  primary100: string;
  primary200: string;
  primary300: string;
  primary400: string;
  primary500: string;
  primary600: string;
  primary700: string;
  /** Filled buttons, with onPrimary words: the salon type's colour. */
  primaryAction: string;
  primaryActionPressed: string;
  onPrimary: string;
  /** The next step on dark ground (a dark card, the calendar's names): mint with navy words, in every look. */
  darkAction: string;
  darkActionPressed: string;
  onDarkAction: string;
  /** Icons and words on a primary500 fill (a ticked box, a chosen day): white on teal-700. */
  onAccent: string;
  /** Coloured text on light backgrounds (links, "View all", active labels). */
  primaryText: string;
  /** The navy band behind a screen's title (and the sidebar), its words, its quieter words and its lines. */
  band: string;
  onBand: string;
  onBandMuted: string;
  bandLine: string;
  /** A raised surface on the band: the sidebar's current page, its account box. */
  bandRaised: string;
  /** A chart's bars on the dark card. */
  barOnDark: string;
  /** The current page's mark on the navy sidebar (and a promo card's marks): a light tone of the salon's colour. */
  navMark: string;
  /** The header bar behind a screen's title, in the salon type's colour (owner's brief of 13 Dec 2026, part 3); the
   *  sidebar stays navy (band). Its words, quieter words, marks (a chosen tab's underline). */
  header: string;
  onHeader: string;
  onHeaderMuted: string;
  headerMark: string;
  /** The ground of a switch inside the header bar (List / Calendar). */
  headerTrack: string;
  background: string;
  /** Top area behind a light header. */
  headerArea: string;
  surface: string;
  text: string;
  /** Secondary text on white surfaces (4.5:1). */
  textSecondary: string;
  /** Secondary text on tinted backgrounds (n80 keeps 4.5:1 there). */
  textOnTint: string;
  textDisabled: string;
  border: string;
  /** Around a field someone types in or opens. */
  fieldLine: string;
  /** The ground of a switch on the page. */
  track: string;
  divider: string;
  /** Tables and the calendar (owner, 28 Dec 2026): a line that is clearly seen, a lighter one between, the band on every
   *  second hour, and time nobody works with its stripes. */
  gridLine: string;
  gridLineSoft: string;
  gridBand: string;
  gridOff: string;
  gridOffStripe: string;
  inputFill: string;
  accent: string;
  /** Round category circles cycle through these (gents multicolour, ladies single tint). */
  categoryFills: readonly string[];
  categoryIcons: readonly string[];
  /** List thumbnails (placeholder art until real images). */
  thumbFills: readonly string[];
  thumbIcons: readonly string[];
  scrim: string;
  neutral: typeof neutrals;
}

export interface Theme {
  mode: Mode;
  colors: ThemeColors;
  /** A gradient behind a screen, or null for a flat background (Midnight & Mint is flat). */
  backgroundGradient: readonly [string, string, ...string[]] | null;
  radius: typeof radius & { button: number; card: number; header: number; field: number; thumb: number; sheet: number };
  /** Tinted, never grey (02-DESIGN-SYSTEM §1.6). boxShadow renders the tint on iOS, Android and web. */
  shadow: { boxShadow: string };
  sizes: { buttonLg: number; buttonMd: number; buttonSm: number; category: number };
  /** Signature differences between the two kits (02-DESIGN-SYSTEM §2). */
  variants: {
    /** band = navy band, white title, rounded bottom corners · light = dark title on a light header */
    header: 'band' | 'light';
    /** plain = content on the screen background · sheet = white sheet with rounded top corners */
    body: 'plain' | 'sheet';
    segmentTabs: 'band' | 'pill';
    listAction: 'tinted' | 'outlined';
    iconButton: 'circle' | 'square';
    promo: 'band' | 'photo';
    homeTop: 'profile' | 'wordmark';
    /** Gents list rows are bordered cards; ladies rows sit plain on the white sheet. */
    listRow: 'card' | 'plain';
    sectionTitle: FontWeightName;
    tabBarIndicator: boolean;
  };
}
