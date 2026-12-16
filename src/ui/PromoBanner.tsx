import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { ContourPattern } from './ContourPattern';
import { Illustration, type IllustrationName } from './Illustration';
import { ProgressDashes } from './ProgressDashes';
import { Text } from './Text';

export interface PromoBannerProps {
  title: string;
  body?: string;
  actionLabel: string;
  onAction?: () => void;
  illustration?: IllustrationName;
  /** A quieter second action beside the button ("Not Now"). */
  secondary?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
  /** Setup progress, e.g. 4 of 6 steps. */
  progress?: { done: number; total: number };
}

/**
 * Band: navy card, white text, white pill button, art on the end side (Barber "30% Off").
 * Ladies: soft tinted card, dark heading, white rectangular button (Fashly "50% off").
 */
export function PromoBanner({
  title,
  body,
  actionLabel,
  onAction,
  illustration,
  progress,
  secondary,
  testID,
}: PromoBannerProps) {
  const theme = useTheme();
  const band = theme.variants.promo === 'band';

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          borderRadius: theme.radius.lg,
          backgroundColor: band ? theme.colors.band : theme.colors.primary50,
        },
      ]}
    >
      {band ? <ContourPattern color={theme.colors.bandLine} /> : null}
      <View style={styles.text}>
        <Text variant={band ? 'h3' : 'h2'} weight="bold" color={band ? 'onBand' : 'text'}>
          {title}
        </Text>
        {body ? (
          <Text variant="small" color={band ? 'onBandMuted' : 'textOnTint'} numberOfLines={5}>
            {body}
          </Text>
        ) : null}
        {progress ? (
          <ProgressDashes
            total={progress.total}
            current={progress.done}
            mode="progress"
            onBand={band}
          />
        ) : null}
        <View style={styles.action}>
          {band ? (
            <Button label={actionLabel} onPress={onAction} variant="inverse" size="sm" />
          ) : (
            <Pressable
              onPress={onAction}
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              hitSlop={4}
              style={({ pressed }) => [
                styles.rectButton,
                { backgroundColor: theme.colors.surface, borderRadius: 4 },
                pressed && styles.pressed,
              ]}
            >
              <Text variant="bodyStrong" weight="semibold">
                {actionLabel}
              </Text>
            </Pressable>
          )}
          {secondary ? (
            <Pressable
              onPress={secondary.onPress}
              accessibilityRole="button"
              accessibilityLabel={secondary.label}
              hitSlop={4}
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
              testID={secondary.testID}
            >
              <Text variant="bodyStrong" weight="semibold" color={band ? 'onBand' : 'textOnTint'}>
                {secondary.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {illustration ? <Illustration name={illustration} size={96} onBand={band} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
    minHeight: 148,
  },
  text: { flex: 1, gap: spacing.sm },
  action: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  secondary: { height: 36, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  rectButton: { height: 36, paddingHorizontal: spacing.xl, justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
