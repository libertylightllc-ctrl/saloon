/**
 * Screen header, drawn per theme (02-DESIGN-SYSTEM §2):
 * - band: the header bar in the salon type's colour (colors.header; navy for men's salons) from the top of the screen, flat, with a
 *   white title at the start beside the back arrow and the actions at the end, and rounded bottom corners (owner, 29 Dec 2026).
 * - ladies: light header, centred dark title, square back button.
 */
import { usePathname } from 'expo-router';
import { useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { screenPadding, spacing, tapTarget, useTheme } from '@/theme';

import { BackButton } from './BackButton';
import {
  HeaderHelpContext,
  NavRootsContext,
  OnBandContext,
  PageCentredContext,
  useHeaderOverlap,
  usePageWidth,
} from './layoutContext';
import { useWide } from './layoutSize';
import { Text } from './Text';

export interface HeaderBandProps {
  title?: string;
  subtitle?: string;
  /** Shows the back button. Pass `true` to go back in the navigation stack. */
  onBack?: (() => void) | true;
  right?: ReactNode;
  /** Replaces the title row (Home: avatar + greeting, or the wordmark). */
  top?: ReactNode;
  /** Content under the title: search, tabs, chips. */
  children?: ReactNode;
}

export function HeaderBand({ title, subtitle, onBack, right, top, children }: HeaderBandProps) {
  const theme = useTheme();
  const overlap = useHeaderOverlap();
  const wide = useWide();
  const pageWidth = usePageWidth();
  const centred = useContext(PageCentredContext);
  const roots = useContext(NavRootsContext);
  const pathname = usePathname();
  const help = useContext(HeaderHelpContext);
  const band = theme.variants.header === 'band';

  // Tablets and computers: a page header — title at the start, actions at the end — lined up with the body.
  if (wide) {
    return (
      <View
        style={[
          styles.page,
          pageWidth !== null && { maxWidth: pageWidth, alignSelf: centred ? 'center' : 'flex-start', width: '100%' },
        ]}
      >
        {top ?? (
          <View style={styles.pageTitleRow}>
            {/* A page the side navigation opens directly is top-level here: no back arrow. */}
            {onBack && !roots?.has(pathname) ? (
              <BackButton onPress={onBack === true ? undefined : onBack} />
            ) : null}
            <View style={styles.title}>
              <Text variant="display" accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text color="textSecondary">{subtitle}</Text> : null}
            </View>
            {right || help ? (
              <View style={[styles.side, styles.sideEnd]}>
                {right}
                {help}
              </View>
            ) : null}
          </View>
        )}
        {top && subtitle ? <Text color="textSecondary">{subtitle}</Text> : null}
        {children}
      </View>
    );
  }

  const content = (
    <>
      {top ?? (
        <View style={styles.titleRow}>
          {onBack ? (
            <View style={styles.back}>
              <BackButton onPress={onBack === true ? undefined : onBack} />
            </View>
          ) : null}
          {/* A long title wraps to a second line beside the actions instead of ending in "…" (Batch 2, item 10);
              where even that has no room, the actions take the next line (layout brief, 28 Dec 2026). */}
          <Text
            variant="title"
            color={band ? 'onHeader' : 'text'}
            accessibilityRole="header"
            style={styles.phoneTitle}
          >
            {title ?? ''}
          </Text>
          <View style={[styles.side, styles.sideEnd, styles.phoneSide]}>
            {right}
            {help}
          </View>
        </View>
      )}
      {subtitle ? (
        <Text color={band ? 'onHeaderMuted' : 'textOnTint'} style={styles.subtitle}>
          {subtitle}
        </Text>
      ) : null}
      {children}
    </>
  );

  if (!band) {
    return <View style={[styles.header, styles.light]}>{content}</View>;
  }

  return (
    <View
      style={[
        styles.header,
        styles.band,
        {
          backgroundColor: theme.colors.header,
          borderBottomStartRadius: theme.radius.header,
          borderBottomEndRadius: theme.radius.header,
          paddingBottom: spacing.lg + overlap,
        },
      ]}
    >
      <OnBandContext.Provider value>{content}</OnBandContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: screenPadding, gap: spacing.md },
  band: { overflow: 'hidden', paddingTop: spacing.xs },
  light: { paddingBottom: spacing.xl },
  titleRow: { minHeight: 56, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', gap: spacing.sm },
  side: { minWidth: tapTarget, flexDirection: 'row', alignItems: 'center' },
  sideEnd: { justifyContent: 'flex-end', gap: spacing.sm },
  // The arrow's own space stands outside the page's edge, so the title keeps its room.
  back: { marginStart: -10, marginEnd: -spacing.xs },
  title: { flex: 1 },
  phoneTitle: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 116 },
  phoneSide: { marginStart: 'auto' },
  subtitle: { marginTop: -spacing.sm },
  page: { paddingHorizontal: spacing['3xl'], paddingTop: spacing['2xl'], gap: spacing.lg },
  pageTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
});
