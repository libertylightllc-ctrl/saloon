import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { tapTarget, useTheme } from '@/theme';

import { Icon } from './Icon';
import { useOnBand } from './layoutContext';
import { useGoBack } from './useGoBack';

/**
 * Gents: white arrow on the navy band (white circle with a dark arrow on light screens).
 * Ladies: filled 32-px rounded square with a white chevron.
 */
export function BackButton({ onPress }: { onPress?: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const back = useGoBack();
  const onBand = useOnBand();
  const square = theme.variants.iconButton === 'square';
  const size = square ? 32 : 40;
  const background = square
    ? theme.colors.primary500
    : onBand
      ? 'transparent'
      : theme.colors.surface;
  const ink = square ? theme.colors.onAccent : onBand ? theme.colors.onHeader : theme.colors.text;

  return (
    <Pressable
      onPress={onPress ?? back}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={(tapTarget - size) / 2 + 2}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: square ? theme.radius.sm : size / 2,
          backgroundColor: background,
        },
        !square && !onBand && theme.shadow,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={square ? 'chevronLeft' : 'arrowLeft'}
        size={square ? 18 : 22}
        strokeWidth={square ? 2.25 : 2}
        color={ink}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
});
