import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Fragment, useCallback, useContext, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { screenPadding, spacing, useTheme } from '@/theme';

import { FooterErrorContext, HeaderOverlapContext, PageWidthContext, ScreenNoticeContext } from './layoutContext';
import { PAGE_MAX_WIDTH, useWide } from './layoutSize';

export interface ScreenProps {
  header?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  /** After everything else, over the full width, scrolling with the page (the website's footer on Privacy, Terms, Contact). */
  pageEnd?: ReactNode;
  /** Sticky bar at the bottom (checkout, save…). */
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /**
   * 'gradient' uses the look's backgroundGradient when it has one; Midnight & Mint has none, so every screen sits
   * on the flat grey work area (surface-alt).
   */
  background?: 'gradient' | 'flat';
  /** Pull the first card up over the gents band (Home's "Expected cash" card). */
  overlapHeader?: boolean;
  /** Pad for the home indicator. Off inside tabs, where the tab bar does it. */
  insetBottom?: boolean;
  bodyStyle?: StyleProp<ViewStyle>;
  /**
   * Tablets and computers: 'page' keeps lists and forms at a readable width, centred; 'full' uses the whole width
   * beside the navigation (Home, Queue, Quick sale).
   */
  width?: 'page' | 'full';
}

/** Distance the body overlaps the band when `overlapHeader` is on. */
const OVERLAP = spacing['3xl'];

export function Screen({
  header,
  children,
  scroll = true,
  pageEnd,
  footer,
  refreshing = false,
  onRefresh,
  background = 'flat',
  overlapHeader,
  insetBottom = true,
  bodyStyle,
  width = 'page',
}: ScreenProps) {
  const theme = useTheme();
  const notice = useContext(ScreenNoticeContext);
  const [errors, setErrors] = useState<Record<string, ReactNode>>({});
  const showError = useCallback(
    (id: string, error: ReactNode) =>
      setErrors((all) => {
        if (!error && !(id in all)) return all;
        const { [id]: _old, ...others } = all;
        return error ? { ...others, [id]: error } : others;
      }),
    [],
  );
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const gradient = background === 'gradient' ? theme.backgroundGradient : null;
  // Wider screens draw a page header instead of the phone's band (see HeaderBand).
  const band = Boolean(header) && theme.variants.header === 'band' && !wide;
  const maxWidth = wide && width === 'page' ? PAGE_MAX_WIDTH : null;
  const sheet = theme.variants.body === 'sheet';
  const overlap = band && overlapHeader ? OVERLAP : 0;
  const bottomPad = insetBottom && !footer ? insets.bottom : 0;

  const body = (
    <View
      style={[
        styles.body,
        // Not scrolling: the body is exactly the space left, so a list inside can scroll (and draw only what shows).
        !scroll && styles.fill,
        sheet && {
          backgroundColor: theme.colors.surface,
          borderTopStartRadius: theme.radius.sheet,
          borderTopEndRadius: theme.radius.sheet,
        },
        { marginTop: -overlap, paddingTop: overlap ? 0 : spacing['2xl'] },
        { paddingBottom: spacing['2xl'] + bottomPad },
        wide && styles.wideBody,
        maxWidth !== null && { maxWidth, alignSelf: 'flex-start', width: '100%' },
        bodyStyle,
      ]}
    >
      {notice ? <View style={styles.notice}>{notice}</View> : null}
      {children}
    </View>
  );

  const content = (
    <HeaderOverlapContext.Provider value={overlap}>
      <PageWidthContext.Provider value={maxWidth}>
        {header}
        <FooterErrorContext.Provider value={footer ? showError : null}>{body}</FooterErrorContext.Provider>
        {pageEnd}
      </PageWidthContext.Provider>
    </HeaderOverlapContext.Provider>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <StatusBar style={band ? 'light' : 'dark'} />
      {gradient ? (
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {/* The header bar continues under the status bar. */}
      <View
        style={{
          height: insets.top,
          backgroundColor: band ? theme.colors.header : theme.colors.headerArea,
        }}
      />
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            contentContainerStyle={styles.grow}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={theme.colors.primary500}
                />
              ) : undefined
            }
          >
            {content}
          </ScrollView>
        ) : (
          <View style={styles.root}>{content}</View>
        )}
        {footer ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.divider,
                paddingBottom: spacing.md + (insetBottom ? insets.bottom : 0),
              },
              // Wider screens: the bar's content sits in the same column as the body above it.
              wide && styles.wideFooter,
            ]}
          >
            <View style={wide ? [styles.wideBody, maxWidth !== null && { maxWidth, width: '100%' }] : undefined}>
              {Object.keys(errors).length ? <View style={styles.errors}>{Object.entries(errors).map(([id, error]) => <Fragment key={id}>{error}</Fragment>)}</View> : null}
              {footer}
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flexGrow: 1 },
  notice: { marginBottom: spacing.lg },
  body: { flexGrow: 1, paddingHorizontal: screenPadding },
  wideBody: { paddingHorizontal: spacing['3xl'] },
  wideFooter: { paddingHorizontal: 0 },
  fill: { flex: 1, minHeight: 0 },
  errors: { gap: spacing.sm, marginBottom: spacing.md },
  footer: {
    paddingHorizontal: screenPadding,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
