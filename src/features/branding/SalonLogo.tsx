/**
 * The salon's logo as a round profile picture (the owner's logo brief, 16 Dec 2026), the same for owners and staff:
 * Home's header (64), the More card (72, with the signed-in person's initials on its corner) and Your Profile (112,
 * with the owner's camera button). The logo fills the whole circle (the owner's 512 × 512 crop), inside a thin white
 * ring with a soft shadow. An older logo, not cropped yet: centred, filling the circle when roughly square, else whole
 * on white as before (the owner, 16 Dec 2026). Without a logo: the salon's initials in the salon type's tint and accent.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { logoUrl } from '@/features/settings/logo';
import { brandPalette, neutrals, useTheme } from '@/theme';
import { Icon, initials, Text } from '@/ui';

import { roughlySquare, wholeBox } from './cropMath';

/** A salon's initials: the first letters of its first two words ("River Road Beauty Parlour" → "RR"). */
export function salonInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => Array.from(word).find((c) => /\p{L}/u.test(c)))
    .filter((c): c is string => Boolean(c))
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase();
}

/** The picture the circles show: the owner's crop, else the whole logo (centred), else none. */
export function circlePath(branch: { logo_square_path?: string | null; logo_path?: string | null }): string | null {
  return branch.logo_square_path ?? branch.logo_path ?? null;
}

/** Older logos' width ÷ height, once measured (kept while the app is open, so a circle does not wait twice). */
const shapes = new Map<string, number>();

/** An older logo's width ÷ height; undefined until measured (1 when it cannot be). */
function useShape(uri: string | null): number | undefined {
  const [measured, setMeasured] = useState<{ uri: string; ratio: number } | null>(null);
  useEffect(() => {
    if (!uri || shapes.has(uri)) return;
    let live = true;
    const done = (ratio: number) => {
      shapes.set(uri, ratio);
      if (live) setMeasured({ uri, ratio });
    };
    Image.getSize(uri, (width, height) => done(width > 0 && height > 0 ? width / height : 1), () => done(1));
    return () => {
      live = false;
    };
  }, [uri]);
  if (!uri) return undefined;
  return shapes.get(uri) ?? (measured?.uri === uri ? measured.ratio : undefined);
}

/** The white ring: thin, a little thicker on the big circle. */
export const ringWidth = (size: number) => (size >= 96 ? 3 : 2);

export function SalonLogo({
  size,
  badge,
  onEdit,
  testID = 'salon-logo',
}: {
  size: number;
  /** The signed-in person's name: their initials on the circle's bottom corner (the More card). */
  badge?: string;
  /** The owner's camera button on the circle's bottom corner (Your Profile). */
  onEdit?: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { business, branch } = useWorkspace();
  const path = circlePath(branch);
  const [failed, setFailed] = useState<string | null>(null);
  const showLogo = path !== null && failed !== path;
  const uri = path ? logoUrl(path) : null;
  // The owner's crop is square; an older logo is measured first (hidden meanwhile, so it never jumps).
  const older = !branch.logo_square_path;
  const ratio = useShape(showLogo && older ? uri : null);
  const ring = ringWidth(size);
  const inner = size - ring * 2;
  const whole = older && ratio !== undefined && !roughlySquare(ratio, 1);
  const box = whole ? wholeBox(inner, ratio) : { width: inner, height: inner, borderRadius: size / 2 };
  const corner = Math.max(26, Math.round(size * 0.36));

  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <View
        accessibilityRole="image"
        accessibilityLabel={t('logoMenu.alt', { name: business.name })}
        testID={`${testID}-circle`}
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: ring,
            borderColor: neutrals.white,
            backgroundColor: showLogo ? neutrals.white : colors.primary50,
            boxShadow: brandPalette.logoShadow,
          },
        ]}
      >
        {showLogo && uri ? (
          <Image
            source={{ uri }}
            style={[box, { opacity: older && ratio === undefined ? 0 : 1 }]}
            resizeMode={whole ? 'contain' : 'cover'}
            onError={() => setFailed(path)}
            accessibilityIgnoresInvertColors
            testID={`${testID}-picture`}
          />
        ) : (
          <Text
            weight="semibold"
            align="center"
            style={{ color: colors.primaryText, fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.44) }}
            testID={`${testID}-letters`}
          >
            {salonInitials(business.name)}
          </Text>
        )}
      </View>
      {badge ? (
        <View
          testID={`${testID}-badge`}
          style={[
            styles.corner,
            {
              width: corner,
              height: corner,
              borderRadius: corner / 2,
              borderWidth: 2,
              borderColor: neutrals.white,
              backgroundColor: colors.primary50,
            },
          ]}
        >
          <Text weight="semibold" align="center" style={{ color: colors.primaryText, fontSize: Math.round(corner * 0.4), lineHeight: Math.round(corner * 0.5) }}>
            {initials(badge)}
          </Text>
        </View>
      ) : null}
      {onEdit ? (
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={t('logoMenu.open')}
          hitSlop={8}
          testID={`${testID}-edit`}
          style={[
            styles.corner,
            {
              width: corner,
              height: corner,
              borderRadius: corner / 2,
              borderWidth: 2,
              borderColor: neutrals.white,
              backgroundColor: colors.primaryAction,
            },
          ]}
        >
          <Icon name="camera" size={Math.round(corner * 0.5)} color={colors.onPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  corner: { position: 'absolute', bottom: -2, end: -2, alignItems: 'center', justifyContent: 'center' },
});
