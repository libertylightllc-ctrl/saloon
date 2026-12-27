import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { CountBadge } from './CountBadge';
import { useOnBand } from './layoutContext';
import { ScrollRow } from './ScrollRow';
import { Text } from './Text';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
  /** Something waiting there: a red count beside the label (as on a menu row); none when 0 or missing. */
  badge?: number;
}

export interface SegmentTabsProps<K extends string> {
  items: readonly TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** White labels on the navy band. Detected automatically inside <HeaderBand>. */
  onBand?: boolean;
  /** Each tab gets `${testID}-${key}`. */
  testID?: string;
}

/**
 * Gents: underline tabs (white on the band, teal on white). Ladies: pill tabs — active is a
 * filled pill (Fashly "Popular / Facial / Hair").
 * On a computer or tablet the tabs wrap onto a second line, so every name shows in full. On a phone they scroll, with the
 * arrow, and the chosen one is always in full view.
 */
export function SegmentTabs<K extends string>({
  items,
  value,
  onChange,
  onBand: onBandProp,
  testID,
}: SegmentTabsProps<K>) {
  const theme = useTheme();
  const insideBand = useOnBand();
  const onBand = onBandProp ?? insideBand;
  const { colors } = theme;
  const pill = theme.variants.segmentTabs === 'pill';

  const tabs = items.map((item) => {
        const active = item.key === value;
        const label = item.count === undefined ? item.label : `${item.label} ${item.count}`;
        const badge = item.badge && item.badge > 0 ? item.badge : 0;
        const ink = pill
          ? active
            ? colors.onPrimary
            : colors.text
          : onBand
            ? active
              ? colors.onHeader
              : colors.onHeaderMuted
            : active
              ? colors.primaryText
              : colors.textSecondary;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            testID={testID ? `${testID}-${item.key}` : undefined}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={badge ? `${label}, ${badge}` : label}
            hitSlop={pill ? 4 : 0}
            style={[
              pill ? styles.pill : styles.line,
              pill && {
                borderRadius: theme.radius.sm,
                backgroundColor: active ? colors.primaryAction : 'transparent',
              },
            ]}
          >
            <View style={styles.labelRow}>
              <Text
                variant="bodyStrong"
                weight={active ? 'semibold' : 'regular'}
                style={{ color: ink }}
                tabular
              >
                {label}
              </Text>
              {badge ? <CountBadge count={badge} testID={testID ? `${testID}-${item.key}-badge` : undefined} /> : null}
            </View>
            {!pill ? (
              <View
                style={[
                  styles.underline,
                  {
                    backgroundColor: active
                      ? onBand
                        ? colors.headerMark
                        : colors.primary500
                      : 'transparent',
                  },
                ]}
              />
            ) : null}
          </Pressable>
        );
  });

  return (
    <ScrollRow
      wraps
      contentContainerStyle={[styles.row, pill ? styles.pillRow : styles.lineRow]}
      accessibilityRole="tablist"
      chosen={items.findIndex((i) => i.key === value)}
    >
      {tabs}
    </ScrollRow>
  );
}

/** The spec's name for the same component (03-SCREENS). */
export const PillTabs = SegmentTabs;

const styles = StyleSheet.create({
  row: { flexGrow: 1 },
  pillRow: { gap: spacing.sm },
  lineRow: { columnGap: spacing.xl },
  pill: { minHeight: 36, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  line: { minHeight: 44, justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.sm },
  underline: { height: 3, borderRadius: 2, alignSelf: 'stretch' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
