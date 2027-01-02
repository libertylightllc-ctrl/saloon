/**
 * The bottom sheet on the web (speed project, 13 Dec 2026). Phones use @gorhom/bottom-sheet (BottomSheet.tsx), which
 * brings the animation and gesture libraries — about 1 MB of code that every web page downloaded up front. Here the
 * same sheet is built on React Native Web's Modal, which is already a proper dialog: it keeps keyboard focus inside,
 * closes on Escape and hides the page behind it from screen readers. Same props, same look: rounded top corners, a
 * grab handle, a dimmed backdrop (a button named "Close") and a centred panel on wide screens.
 */
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DirectionView, screenPadding, spacing, useDirection, useTheme } from '@/theme';

import type { BottomSheetProps } from './BottomSheet';
import { FooterErrorContext } from './layoutContext';
import { useWide } from './layoutSize';
import { useReducedMotion } from './motion';
import { Text } from './Text';

export type { BottomSheetProps } from './BottomSheet';

const SHEET_MAX_WIDTH = 640;

/** The sheet rises from the bottom as the backdrop fades in (React Native Web's CSS keyframes). */
const RISE = {
  animationKeyframes: { '0%': { transform: 'translateY(40%)' }, '100%': { transform: 'translateY(0%)' } },
  animationDuration: '260ms',
  animationTimingFunction: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
} as unknown as ViewStyle;

export function BottomSheet({ open, onClose, title, children, snapPoints }: BottomSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  // The dialog is drawn outside the app's page area, so it takes the app's direction (Arabic, Urdu) with it.
  const direction = useDirection();
  // A snap point (e.g. '92%' for the checkout) is a fixed height; without one the sheet fits its content.
  const height = snapPoints?.[snapPoints.length - 1];

  return (
    // Closing is at once, without a fade. While React Native Web fades a dialog out it still holds the keyboard focus,
    // and gives it back to the opening button only at the end: that scrolled the page back to that button, and a tap
    // made in that third of a second was lost (Dec 2026).
    <Modal visible={open} transparent animationType={open && !reduce ? 'fade' : 'none'} onRequestClose={onClose} aria-label={title}>
      <DirectionView direction={direction} style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              borderTopStartRadius: theme.radius.sheet,
              borderTopEndRadius: theme.radius.sheet,
            },
            height === undefined ? styles.fit : { height: height as ViewStyle['height'] },
            wide ? { width: Math.min(SHEET_MAX_WIDTH, width - 2 * spacing['2xl']), alignSelf: 'center' } : null,
            reduce ? null : RISE,
          ]}
        >
          <View style={styles.handle}>
            <View style={[styles.indicator, { backgroundColor: theme.colors.border }]} />
          </View>
          <ScrollView
            style={height === undefined ? styles.scrollFit : styles.scrollFill}
            contentContainerStyle={[styles.content, { paddingBottom: spacing['2xl'] + insets.bottom }]}
            keyboardShouldPersistTaps="handled"
          >
            {title ? (
              <Text variant="h3" accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            {/* What goes wrong in a sheet shows in the sheet, not on the page behind it. */}
            <FooterErrorContext.Provider value={null}>{children}</FooterErrorContext.Provider>
          </ScrollView>
        </View>
      </DirectionView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', overflow: 'hidden' },
  fit: { maxHeight: '92%' },
  handle: { alignItems: 'center', paddingVertical: 10 },
  indicator: { width: 40, height: 4, borderRadius: 2 },
  scrollFit: { flexGrow: 0, flexShrink: 1 },
  scrollFill: { flex: 1 },
  content: { paddingHorizontal: screenPadding, paddingTop: spacing.sm, gap: spacing.lg },
});
