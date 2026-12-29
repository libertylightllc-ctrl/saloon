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
  /** A question in a form: one full-width switch on the page (four choices: two rows). */
  field?: boolean;
  /** Each tab gets `${testID}-${key}`. */
  testID?: string;
}

/**
 * In the header bar two or three choices are one full-width switch, the chosen one white (owner, 29 Dec 2026). More choices, and
 * tabs on the page, have a line under the chosen word.
 * On a computer or tablet the tabs wrap onto a second line, so every name shows in full. On a phone they scroll, with the
 * arrow, and the chosen one is always in full view.
 */
export function SegmentTabs<K extends string>({
  items,
  value,
  onChange,
  onBand: onBandProp,
  field,
  testID,
}: SegmentTabsProps<K>) {
  const theme = useTheme();
  const insideBand = useOnBand();
  const onBand = onBandProp ?? insideBand;
  const { colors } = theme;
  const pill = theme.variants.segmentTabs === 'pill';
  if (field) return <Switch field items={items} value={value} onChange={onChange} testID={testID} />;
  if (onBand && !pill && items.length <= 3) return <Switch items={items} value={value} onChange={onChange} testID={testID} />;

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
                weight={active ? 'bold' : 'medium'}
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

function Switch<K extends string>({ items, value, onChange, field, testID }: Omit<SegmentTabsProps<K>, 'onBand'>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.track, items.length > 3 && styles.rows, { backgroundColor: field ? colors.track : colors.headerTrack }]} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === value;
        const label = item.count === undefined ? item.label : `${item.label} ${item.count}`;
        const badge = item.badge && item.badge > 0 ? item.badge : 0;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            testID={testID ? `${testID}-${item.key}` : undefined}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityLabel={badge ? `${label}, ${badge}` : label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.choice, field && styles.tall, items.length > 3 && styles.half, active && { backgroundColor: colors.surface }]}
          >
            <Text variant="bodyStrong" align="center" weight={active ? 'semibold' : 'medium'} style={[styles.word, { color: active ? colors.primaryText : field ? colors.text : colors.onHeader }]} tabular>
              {label}
            </Text>
            {badge ? <CountBadge count={badge} testID={testID ? `${testID}-${item.key}-badge` : undefined} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The spec's name for the same component (03-SCREENS). */
export const PillTabs = SegmentTabs;

const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14 },
  choice: { flex: 1, minHeight: 40, paddingHorizontal: spacing.xs, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  tall: { minHeight: 44 },
  rows: { flexWrap: 'wrap' },
  half: { flexBasis: '45%', flexGrow: 1 },
  word: { flexShrink: 1 },
  row: { flexGrow: 1 },
  pillRow: { gap: spacing.sm },
  lineRow: { columnGap: spacing.xl },
  pill: { minHeight: 36, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  line: { minHeight: 44, justifyContent: 'center', gap: spacing.xs, paddingTop: spacing.sm },
  underline: { height: 3, borderRadius: 2, alignSelf: 'stretch' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
