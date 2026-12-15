import { Image, View } from 'react-native';

import { readableOn, useTheme } from '@/theme';

import { Text } from './Text';

export interface AvatarProps {
  name: string;
  /** Employee colour (#RRGGBB): staff keep their own colour (the calendar uses it). Otherwise the salon type's colours. */
  color?: string;
  /** A photo, filling the circle. */
  uri?: string;
  /** What the circle says instead of the name's initials (one letter for a salon). */
  letters?: string;
  /** The circle's fill and letter colour when it shows letters. Otherwise the salon type's tint and accent (logo brief,
   * 16 Dec 2026: initials circles follow the salon type, e.g. rose on a Women's Beauty Parlour). */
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

export function Avatar({ name, color, uri, letters, tone, size = 40, ring, testID }: AvatarProps) {
  const theme = useTheme();
  const fill = tone?.fill ?? color ?? theme.colors.primary50;
  const ink = tone ? tone.ink : color ? readableOn(color, theme.colors.text, theme.colors.onAccent) : theme.colors.primaryText;
  const border = ring ? 3 : 0;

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
      {uri ? (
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
