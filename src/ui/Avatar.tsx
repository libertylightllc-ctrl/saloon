import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { avatarPalette, neutrals, readableOn, useTheme } from '@/theme';

import { Text } from './Text';

export interface AvatarProps {
  name: string;
  /** Employee colour (#RRGGBB). Otherwise a pastel is derived from the name. */
  color?: string;
  /** A photo, filling the circle. */
  uri?: string;
  /** A logo, drawn whole inside the circle on white (a wide logo is never cut). Falls back to the letters. */
  logo?: string;
  /** What the circle says instead of the name's initials (one letter for a salon). */
  letters?: string;
  /** The circle's fill and letter colour when it shows letters (a salon: its type's tint and accent). */
  tone?: { fill: string; ink: string };
  size?: number;
  /** White ring, for avatars on the navy band. */
  ring?: boolean;
  testID?: string;
}

export function initials(name: string): string {
  // Letters only: "Red 001" → "R", not "R0".
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words.slice(0, 1);
  return letters
    .map((w) => Array.from(w).find((c) => /\p{L}/u.test(c)) ?? '')
    .join('')
    .toLocaleUpperCase();
}

/** The first letter of a name: "Bella Salon & Spa" → "B", "4U Barbers" → "U". */
export function firstLetter(name: string): string {
  return (Array.from(name.trim()).find((c) => /\p{L}/u.test(c)) ?? '').toLocaleUpperCase();
}

/**
 * The biggest box of a logo's shape (width ÷ height) that fits whole inside a circle, with a little air around it: its
 * corners sit on a circle 88% as wide.
 */
export function logoBox(diameter: number, ratio: number): { width: number; height: number } {
  const r = ratio > 0 && Number.isFinite(ratio) ? ratio : 1;
  const height = Math.floor((diameter * 0.88) / Math.sqrt(1 + r * r));
  return { width: Math.floor(height * r), height };
}

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return h;
}

/** A logo's width ÷ height once known (square until then), or 'broken' when it cannot be loaded. */
function useLogoShape(uri: string | undefined): { uri?: string; ratio: number | 'broken' } {
  const [shape, setShape] = useState<{ uri?: string; ratio: number | 'broken' }>({ ratio: 1 });
  useEffect(() => {
    if (!uri) return;
    let live = true;
    Image.getSize(
      uri,
      (width, height) => live && setShape({ uri, ratio: width > 0 && height > 0 ? width / height : 1 }),
      () => live && setShape({ uri, ratio: 'broken' }),
    );
    return () => {
      live = false;
    };
  }, [uri]);
  // A shape measured for an earlier logo does not apply to this one.
  return shape.uri === uri ? shape : { uri, ratio: 1 };
}

export function Avatar({ name, color, uri, logo, letters, tone, size = 40, ring, testID }: AvatarProps) {
  const theme = useTheme();
  const shape = useLogoShape(logo);
  const [failed, setFailed] = useState<string | null>(null);
  const pair = avatarPalette[hash(name) % avatarPalette.length]!;
  const showLogo = Boolean(logo) && shape.ratio !== 'broken' && failed !== logo;
  const fill = showLogo ? neutrals.white : (tone?.fill ?? color ?? pair.fill);
  const ink = tone ? tone.ink : color ? readableOn(color, theme.colors.text, theme.colors.onAccent) : pair.ink;
  const border = ring ? 3 : 0;
  const box = logoBox(size - border * 2, shape.ratio === 'broken' ? 1 : shape.ratio);

  return (
    <View
      accessibilityLabel={name}
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fill,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: border,
        borderColor: theme.colors.surface,
      }}
    >
      {showLogo ? (
        <Image
          source={{ uri: logo }}
          style={box}
          resizeMode="contain"
          onError={() => setFailed(logo ?? null)}
          testID={testID ? `${testID}-logo` : undefined}
        />
      ) : uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <Text
          variant={size >= 56 ? 'h3' : size >= 36 ? 'bodyStrong' : 'micro'}
          weight="semibold"
          align="center"
          style={{ color: ink }}
          testID={testID ? `${testID}-letter` : undefined}
        >
          {letters ?? initials(name)}
        </Text>
      )}
    </View>
  );
}
