import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

import { spacing, useTheme } from '@/theme';

export interface CardProps {
  children: ReactNode;
  /** elevated and outlined = white with a hairline border (no shadow) · tinted = soft primary */
  variant?: 'elevated' | 'outlined' | 'tinted';
  padding?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Card({
  children,
  variant = 'elevated',
  padding = spacing.lg,
  onPress,
  accessibilityLabel,
  style,
  testID,
}: CardProps) {
  const theme = useTheme();
  const look: StyleProp<ViewStyle> = [
    {
      borderRadius: theme.radius.card,
      padding,
      backgroundColor: variant === 'tinted' ? theme.colors.primary50 : theme.colors.surface,
    },
    // White cards with a hairline border and no shadow (redesign brief, Part 4).
    (variant === 'elevated' || variant === 'outlined') && { borderWidth: 1, borderColor: theme.colors.border },
    style,
  ];

  if (!onPress)
    return (
      <View style={look} testID={testID}>
        {children}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [look, pressed && styles.pressed]}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
