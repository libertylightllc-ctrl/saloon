import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { NavItem } from '@/features/nav/navItems';
import { spacing, useTheme } from '@/theme';
import { CountBadge, Icon, Text } from '@/ui';

/** One page on More: the icon over its name, a red count when something waits there, a lock when the plan leaves it out. */
export function MoreTile({ row, badge, onPress, testID }: { row: Pick<NavItem, 'key' | 'icon' | 'label' | 'locked'>; badge?: NavItem['badge']; onPress: () => void; testID?: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[row.label, badge?.count ? badge.label : null, row.locked ? t('plan.names.advanced') : null].filter(Boolean).join(', ')}
      testID={testID ?? `more-${row.key}`}
      style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? colors.primary50 : colors.surface, borderColor: colors.border, borderRadius: radius.md }]}
    >
      <Icon name={row.icon} size={22} color={colors.primaryText} />
      <Text variant="small" weight="semibold" align="center" style={styles.label}>
        {row.label}
      </Text>
      {row.locked ? (
        <View style={styles.corner} testID={`more-${row.key}-locked`}>
          <Icon name="lock" size={14} color={colors.textSecondary} />
        </View>
      ) : null}
      {badge ? <CountBadge count={badge.count} style={styles.corner} testID={`more-${row.key}-badge`} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Three in a row on a phone; with large text or long words the row takes two, then one.
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 100, minHeight: 78, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: spacing.sm },
  label: { maxWidth: '100%' },
  corner: { position: 'absolute', top: 6, end: 6 },
});
