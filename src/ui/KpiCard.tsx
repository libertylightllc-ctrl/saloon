import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { semantic, spacing, useTheme } from '@/theme';

import { Card } from './Card';
import { FitText } from './FitText';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface KpiDelta {
  /** e.g. "12%" */
  label: string;
  trend: 'up' | 'down';
  /** Whether this change is good news. Defaults to up = good. */
  good?: boolean;
}

export interface KpiCardProps {
  label: string;
  value: string;
  delta?: KpiDelta;
  sub?: string;
  /** Lines the sub may take before it is cut (4: French notes need them on a phone; Batch 2, item 10). */
  subLines?: number;
  icon?: IconName;
  /** Bigger value and an action slot (Home "Expected cash today"). */
  hero?: boolean;
  action?: ReactNode;
  /** The whole card opens something (the console's Overview cards open their list). */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function KpiCard({ label, value, delta, sub, subLines = 4, icon, hero, action, onPress, style, testID }: KpiCardProps) {
  const theme = useTheme();
  const good = delta ? (delta.good ?? delta.trend === 'up') : true;
  const tone = good ? semantic.success : semantic.error;
  // A note of several lines gets the card's width: the change badge goes above it, not beside it. On the Home cash
  // card the badge ("▼ 13% vs yesterday (USD 490.00)") always has its own line: beside the note and "Close day" it
  // squeezed the note to a sliver under the button on a phone.
  const stacked = Boolean(delta && (hero || sub?.includes('\n')));
  const badge = delta ? (
    <View style={[styles.delta, { backgroundColor: tone.surface }]}>
      <Text variant="micro" style={{ color: tone.pressed }} tabular>
        {`${delta.trend === 'up' ? '▲' : '▼'} ${delta.label}`}
      </Text>
    </View>
  ) : null;

  return (
    <Card
      style={[hero ? styles.hero : styles.card, style]}
      padding={spacing.xl}
      onPress={onPress}
      accessibilityLabel={onPress ? `${label}: ${value}` : undefined}
      testID={testID}
    >
      <View style={styles.labelRow}>
        {icon ? (
          <View style={[styles.iconWrap, { backgroundColor: theme.colors.primary50 }]}>
            <Icon name={icon} size={16} color={theme.colors.primary500} />
          </View>
        ) : null}
        <Text variant="small" color="textSecondary" numberOfLines={2} style={styles.flex}>
          {label}
        </Text>
      </View>
      <FitText variant={hero ? 'display' : 'h2'} weight="semibold" tabular testID={testID ? `${testID}-value` : undefined}>
        {value}
      </FitText>
      {stacked ? <View style={styles.badgeRow}>{badge}</View> : null}
      <View style={styles.footer}>
        <View style={[styles.flex, styles.subRow]}>
          {stacked ? null : badge}
          {sub ? (
            <Text variant="small" color="textSecondary" numberOfLines={subLines} style={styles.flex} testID={testID ? `${testID}-sub` : undefined}>
              {sub}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, minWidth: 156 },
  hero: { gap: spacing.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flexShrink: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  delta: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  badgeRow: { flexDirection: 'row' },
});
