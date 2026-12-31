import { contrastRatio } from './contrast';
import { gents } from './gents';
import { ladies } from './ladies';
import { midnight } from './midnight';
import { mix } from './salonLook';
import { avatarPalette, brandPalette, chartSeries, neutrals, semantic, staffColours, type Theme } from './tokens';
import { pets } from './pets';
import { unisex } from './unisex';
import { wellness } from './wellness';
import { HEADER_DASH_FADE } from '@/ui/ProgressDashes';

/** Every key path in an object, so the two themes can be compared structurally. */
function shape(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
}

const themes: [string, Theme][] = [
  ['gents', gents],
  ['ladies', ladies],
  ['unisex', unisex],
  ['wellness', wellness],
  ['pets', pets],
];

describe('theme structure', () => {
  it('every look has exactly the same keys', () => {
    expect(shape(ladies).sort()).toEqual(shape(gents).sort());
    expect(shape(unisex).sort()).toEqual(shape(gents).sort());
    expect(shape(wellness).sort()).toEqual(shape(gents).sort());
    expect(shape(pets).sort()).toEqual(shape(gents).sort());
  });

  it('men\'s salons wear Midnight & Mint as it is', () => {
    expect({ ...gents, mode: 'gents' }).toEqual(midnight);
  });

  it.each([
    ['ladies', ladies, '#A8345F', '#FBEAF0'],
    ['unisex', unisex, '#1F5FA8', '#E6EFFA'],
    ['wellness', wellness, '#3F6E4E', '#EAF3EC'],
    ['pets', pets, '#8A4B12', '#FBF0E4'],
  ] as const)('%s: its own colour in the header, buttons and links; the sidebar, cards and work area stay (brief of 13 Dec 2026)', (_name, theme, accent, tint) => {
    const { colors } = theme;
    expect([colors.header, colors.primaryAction, colors.primaryText, colors.primary500]).toEqual([accent, accent, accent, accent]);
    expect(colors.primary50).toBe(tint);
    expect(colors.onPrimary).toBe('#FFFFFF');
    for (const key of ['band', 'bandRaised', 'onBand', 'onBandMuted', 'surface', 'background', 'text', 'border'] as const) {
      expect(colors[key]).toBe(midnight.colors[key]);
    }
    expect({ ...theme, mode: 'gents', colors: midnight.colors }).toEqual(midnight);
  });

  it('uses the approved look (owner, 29 Dec 2026, design step 1)', () => {
    const { colors } = midnight;
    expect(colors.band).toBe('#0B1220');
    expect(colors.background).toBe('#F3F6F8');
    expect([colors.primaryAction, colors.onPrimary]).toEqual(['#0B6B5E', '#FFFFFF']);
    expect([colors.darkAction, colors.onDarkAction]).toEqual(['#8FE3D4', '#0B1220']);
    expect(colors.primaryText).toBe('#0B6B5E');
    expect(colors.border).toBe('#E3E8EC');
    expect(semantic.success.surface).toBe('#E3F6F2');
    expect(semantic.warning.surface).toBe('#FFF4E5');
    expect(semantic.error.surface).toBe('#FDECEA');
    expect(midnight.radius).toMatchObject({ button: 16, card: 20, header: 24, field: 16, md: 12 });
    expect(midnight.sizes).toMatchObject({ buttonLg: 52, buttonMd: 44 });
  });

  it('has no purple, violet, lavender, coral or the old near-black anywhere in the look', () => {
    const json = JSON.stringify({ midnight, semantic, staffColours, chartSeries, avatarPalette, brandPalette }).toUpperCase();
    for (const old of ['6C45F2', '5A32DE', '4724B5', 'EFEAFD', 'F7F6FB', '0B0916', '15121F', 'EDE7FF', 'B892DB', 'F2777A', 'E0606A']) {
      expect(json).not.toContain(old);
    }
  });
});

describe.each(themes)('%s contrast (4.5:1 for text)', (_name, theme) => {
  const { colors } = theme;
  const AA = 4.5;

  it('keeps body and secondary text readable on white', () => {
    expect(contrastRatio(colors.text, colors.surface)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colors.textSecondary, colors.surface)).toBeGreaterThanOrEqual(AA);
  });

  it('keeps secondary text readable on the tinted backgrounds', () => {
    const backgrounds = [colors.background, ...(theme.backgroundGradient ?? [])];
    for (const bg of backgrounds) {
      expect(contrastRatio(colors.textOnTint, bg)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(colors.text, bg)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps coloured text readable on white and on tinted buttons', () => {
    expect(contrastRatio(colors.primaryText, colors.surface)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colors.primaryText, colors.primary50)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colors.primary700, colors.primary50)).toBeGreaterThanOrEqual(AA);
  });

  it('keeps status pills readable (surface background + pressed text)', () => {
    for (const set of Object.values(semantic)) {
      expect(contrastRatio(set.pressed, set.surface)).toBeGreaterThanOrEqual(AA);
    }
    expect(contrastRatio(neutrals.n80, neutrals.n20)).toBeGreaterThanOrEqual(AA);
  });
});

describe.each(themes)('%s text pairs (4.5:1)', (_name, theme) => {
  const { colors } = theme;
  it.each([
    ['words on the primary buttons', colors.onPrimary, colors.primaryAction],
    ['white on the accent fills (ticks, chosen days)', colors.onAccent, colors.primary500],
    ['the accent as text on white', colors.primaryText, colors.surface],
    ['white on the header bar', colors.onHeader, colors.header],
    ['white on the switch in the header bar', colors.onHeader, colors.headerTrack],
    ['quieter words on the header bar', colors.onHeaderMuted, colors.header],
    ['white on the navy sidebar', colors.onBand, colors.band],
    ['sidebar items on the navy band', colors.onBandMuted, colors.band],
    ['sidebar items on the current page', colors.onBand, colors.bandRaised],
    ['muted words on the work area', colors.textSecondary, colors.background],
    ['links on the work area', colors.primaryText, colors.background],
    ['white on the error red (delete buttons)', colors.onAccent, semantic.error.main],
  ])('%s', (_label, ink, ground) => {
    expect(contrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('marks stand out (3:1): the sidebar\'s current page on navy, a chosen tab on the header bar', () => {
    expect(contrastRatio(colors.navMark, colors.band)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.navMark, colors.bandRaised)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.headerMark, colors.header)).toBeGreaterThanOrEqual(3);
  });

  it('sign-up steps on the title bar: the current one is clear, the others are quieter but still there', () => {
    const others = mix(colors.headerMark, colors.header, HEADER_DASH_FADE);
    expect(contrastRatio(others, colors.header)).toBeGreaterThanOrEqual(1.5);
    expect(contrastRatio(colors.headerMark, others)).toBeGreaterThanOrEqual(2);
  });
});

describe('Midnight & Mint (men\'s salons)', () => {
  const { colors } = midnight;

  it('never sets mint words on white', () => {
    expect(contrastRatio(colors.darkAction, colors.surface)).toBeLessThan(2);
    expect(colors.primaryText).not.toBe(colors.darkAction);
    expect(contrastRatio(colors.onDarkAction, colors.darkAction)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('avatar palette', () => {
  it('every initials pair is readable', () => {
    for (const pair of avatarPalette) {
      expect(contrastRatio(pair.ink, pair.fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
