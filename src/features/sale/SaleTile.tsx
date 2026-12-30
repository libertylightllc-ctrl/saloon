import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney, type Minor } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Icon, Text } from '@/ui';

/**
 * One thing to sell on the sale page (redesign, step 3). A tap anywhere on the tile adds one; in the basket it shows minus,
 * how many and plus, always in one row (owner, 30 Dec 2026). Names wrap in full, never "…".
 */
export function SaleTile({
  name,
  price,
  qty,
  onChange,
  width,
  testID,
  children,
}: {
  name: string;
  price: Minor;
  qty: number;
  onChange: (n: number) => void;
  /** Wider screens: the tile's exact width, so every row lines up; phones: two per row. */
  width?: number;
  /** `${testID}-add`, `${testID}-plus`, `${testID}-minus`. */
  testID: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const chosen = qty > 0;
  return (
    <View
      style={[
        styles.tile,
        { borderRadius: radius.card, borderColor: chosen ? colors.primary500 : colors.border, backgroundColor: chosen ? colors.primary50 : colors.surface },
        width ? { flexBasis: width, flexGrow: 0, width } : null,
      ]}
    >
      <Pressable
        onPress={() => onChange(Math.min(99, qty + 1))}
        accessibilityRole="button"
        accessibilityLabel={chosen ? t('common.increase', { item: name }) : t('common.addItem', { item: name })}
        testID={`${testID}-${chosen ? 'plus' : 'add'}`}
        style={({ pressed }) => [StyleSheet.absoluteFill, { borderRadius: radius.card }, pressed && { backgroundColor: colors.primary50 }]}
      />
      <View style={styles.words}>
        <Text variant="bodyStrong" weight="semibold">
          {name}
        </Text>
        {children}
      </View>
      {/* Price and count sit at the tile's foot, so a row of tiles lines up when one name takes two lines. */}
      <View style={styles.foot}>
        <Text variant="bodyStrong" weight="bold" tabular style={styles.price}>
          {formatMoney(price)}
        </Text>
        {/* One piece: where the price leaves no room beside it, all of it goes under the price. */}
        <View style={styles.stepper}>
          {chosen ? (
            <>
              <Pressable
                onPress={() => onChange(qty - 1)}
                accessibilityRole="button"
                accessibilityLabel={t('common.decrease', { item: name })}
                hitSlop={6}
                testID={`${testID}-minus`}
                style={({ pressed }) => [styles.circle, styles.tap, { backgroundColor: colors.surface, borderColor: colors.primary500, borderWidth: 1 }, pressed && styles.pressed]}
              >
                <Icon name="minus" size={16} strokeWidth={2} color={colors.primaryText} />
              </Pressable>
              <Text variant="bodyStrong" weight="bold" align="center" tabular style={styles.count} testID={`${testID}-count`}>
                {String(qty)}
              </Text>
            </>
          ) : null}
          {/* The tile itself is the button: a tap on the plus goes to it. */}
          <View style={[styles.circle, { backgroundColor: chosen ? colors.primaryAction : colors.primary50 }]} testID={`${testID}-mark`}>
            <Icon name="plus" size={18} strokeWidth={2} color={chosen ? colors.onPrimary : colors.primaryText} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexBasis: '46%', flexGrow: 1, minHeight: 104, borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  words: { gap: 2, pointerEvents: 'none' },
  foot: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 6, pointerEvents: 'box-none' },
  price: { flexGrow: 1, pointerEvents: 'none' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, pointerEvents: 'box-none' },
  count: { minWidth: 24, pointerEvents: 'none' },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  tap: { pointerEvents: 'auto' },
  pressed: { opacity: 0.6 },
});
