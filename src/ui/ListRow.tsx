import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { semantic, spacing, useTheme, type Tone } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ListMeta {
  text: string;
  icon?: IconName;
  /** Colour the icon (e.g. green map pin like the Barber kit). */
  iconColor?: string;
  /** primary: coloured like a link; error: something overdue or wrong. */
  tone?: Extract<Tone, 'primary' | 'error'>;
}

export interface ListRowProps {
  title: string;
  /** Lines the title may take before it is cut off; left out, all of it shows, on as many lines as it needs. */
  titleLines?: number;
  leading?: ReactNode;
  /** Small lines under the title. */
  meta?: (string | ListMeta)[];
  /** Badges row under the meta lines. */
  badges?: ReactNode;
  /** Price, status pill, action button… at the end. */
  trailing?: ReactNode;
  /** A row of actions under the content. */
  footer?: ReactNode;
  /**
   * A button beside the row (a "⋯" menu), outside the row's own tap area — a web page cannot put a button inside a
   * button. It sits before the chevron.
   */
  action?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  /** The row shown in the pane beside the list (tablets and computers). */
  selected?: boolean;
}

/** Gents: bordered card rows (Nearby Salons). Ladies: plain rows on the white sheet (Services). */
export function ListRow({
  title,
  titleLines,
  leading,
  meta = [],
  badges,
  trailing,
  footer,
  action,
  chevron,
  onPress,
  accessibilityLabel,
  testID,
  selected,
}: ListRowProps) {
  const theme = useTheme();
  const card = theme.variants.listRow === 'card';

  const chevronIcon = <Icon name="chevronRight" size={20} color={theme.colors.textSecondary} />;
  const content = (
    <>
      <View style={styles.main}>
        {leading}
        <View style={styles.body}>
          <Text variant="h4" numberOfLines={titleLines}>
            {title}
          </Text>
          {meta.map((line, i) => {
            const item = typeof line === 'string' ? { text: line } : line;
            return (
              <View key={i} style={styles.metaRow}>
                {item.icon ? (
                  <Icon
                    name={item.icon}
                    size={14}
                    color={item.iconColor ?? theme.colors.textSecondary}
                  />
                ) : null}
                <Text
                  variant="small"
                  color={item.tone === 'primary' ? 'primaryText' : 'textSecondary'}
                  style={[styles.flex, item.tone === 'error' && { color: semantic.error.hover }]}
                >
                  {item.text}
                </Text>
              </View>
            );
          })}
          {badges ? <View style={styles.badges}>{badges}</View> : null}
        </View>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
        {chevron && !action ? chevronIcon : null}
      </View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );

  const look = [
    styles.row,
    card
      ? {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.card,
          borderWidth: 1,
          borderColor: theme.colors.divider,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
        }
      : {
          paddingVertical: spacing.md,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.border,
        },
    selected &&
      (card
        ? { borderColor: theme.colors.primary400, borderWidth: 2, paddingVertical: spacing.md - 1, paddingHorizontal: spacing.lg - 1 }
        : { backgroundColor: theme.colors.primary50, paddingHorizontal: spacing.md, borderRadius: theme.radius.md }),
  ];

  if (!onPress)
    return (
      <View style={look} testID={testID}>
        {content}
      </View>
    );
  if (action)
    return (
      <View style={[look, styles.withAction]} testID={testID}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? title}
          accessibilityState={selected === undefined ? undefined : { selected }}
          style={({ pressed }) => [styles.grow, styles.row, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
        {action}
        {chevron ? (
          // The chevron opens the row too; the row's own button already says so to a screen reader.
          <Pressable onPress={onPress} aria-hidden focusable={false} importantForAccessibility="no-hide-descendants">
            {chevronIcon}
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [look, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.md },
  withAction: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grow: { flex: 1 },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  body: { flex: 1, gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  trailing: { alignItems: 'flex-end', gap: spacing.sm },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
});
