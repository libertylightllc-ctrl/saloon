import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Icon, ScrollRow, Text } from '@/ui';

/** The kinds of things to sell as chips (redesign, step 3), then Gift Card and Custom Item, which open their own sheet. */
export function SaleTabs({
  tabs,
  tab,
  onTab,
  onCustomItem,
  onGiftCard,
}: {
  tabs: { key: string; label: string }[];
  /** Null while something is typed in the search: none is chosen. */
  tab: string | null;
  onTab: (key: string) => void;
  onCustomItem: () => void;
  onGiftCard?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const add = (label: string, onPress: () => void, testID: string) => (
    <Pressable
      key={testID}
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [styles.chip, { borderColor: colors.fieldLine, borderStyle: 'dashed', backgroundColor: colors.surface }, pressed && styles.pressed]}
    >
      <Icon name="plus" size={14} strokeWidth={2} color={colors.primaryText} />
      <Text variant="small" weight="semibold" color="primaryText">
        {label}
      </Text>
    </Pressable>
  );
  return (
    <ScrollRow wraps contentContainerStyle={styles.row} accessibilityRole="tablist" chosen={Math.max(0, tabs.findIndex((x) => x.key === tab))}>
      {[
        ...tabs.map((x) => {
          const active = x.key === tab;
          return (
            <Pressable
              key={x.key}
              onPress={() => onTab(x.key)}
              accessibilityRole="tab"
              aria-selected={active}
              testID={`sale-tab-${x.key}`}
              style={({ pressed }) => [styles.chip, { borderColor: active ? colors.primaryAction : colors.fieldLine, backgroundColor: active ? colors.primaryAction : colors.surface }, pressed && styles.pressed]}
            >
              <Text variant="small" weight="semibold" color={active ? 'onPrimary' : 'text'}>
                {x.label}
              </Text>
            </Pressable>
          );
        }),
        ...(onGiftCard ? [add(t('giftCard.name'), onGiftCard, 'sale-gift-card')] : []),
        add(t('sale.customItem'), onCustomItem, 'custom-item'),
      ]}
    </ScrollRow>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, flexGrow: 1 },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.7 },
});
