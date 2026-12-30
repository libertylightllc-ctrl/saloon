import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { spacing, useTheme } from '@/theme';

/** The amount due and Save Sale, always in view at the foot of checkout (on the web; in the phone apps at the end of it). */
export function CheckoutBar({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.divider }, Platform.OS === 'web' ? STICKY : null]}>{children}</View>;
}

const STICKY = { position: 'sticky', bottom: 0, zIndex: 1 } as unknown as ViewStyle;
const styles = StyleSheet.create({
  // Across the sheet's own side space, so nothing shows beside the bar while the bill scrolls under it.
  bar: { marginHorizontal: -spacing.xl, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, gap: spacing.sm, borderTopWidth: 1 },
});
