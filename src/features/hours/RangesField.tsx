/** Opening hours of a day as one or more ranges, each from and to; a time after midnight says so. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, IconButton, Text } from '@/ui';

import { DAY_MINUTES, toRanges, type MinuteRange } from './time';
import { TimeField } from './TimeField';

/** The database keeps up to four ranges a day. */
const MOST = 4;

export function RangesField({ label, value, onChange, testID }: { label?: string; value: MinuteRange[]; onChange: (ranges: MinuteRange[]) => void; testID: string }) {
  const { t } = useTranslation();
  const ranges = toRanges(value);
  const set = (i: number, side: 0 | 1, minute: number) =>
    onChange(value.map((r, j) => (j === i ? ((side === 0 ? [minute, r[1]] : [r[0], minute]) as MinuteRange) : r)));
  const nextDay = (i: number, side: 0 | 1) => (ranges && ranges[i]![side] >= DAY_MINUTES ? t('hours.nextDay') : undefined);
  return (
    <View style={styles.wrap} testID={testID}>
      {label ? <Text variant="bodyStrong">{label}</Text> : null}
      {value.map((r, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.times}>
            <TimeField label={t('hours.from')} value={r[0] % DAY_MINUTES} onChange={(m) => set(i, 0, m)} note={nextDay(i, 0)} testID={`${testID}-${i}-from`} />
            <TimeField label={t('hours.to')} value={r[1] % DAY_MINUTES} onChange={(m) => set(i, 1, m)} note={nextDay(i, 1)} testID={`${testID}-${i}-to`} />
          </View>
          {value.length > 1 ? (
            <IconButton icon="x" variant="plain" size={36} accessibilityLabel={t('hours.removeRange')} onPress={() => onChange(value.filter((_, j) => j !== i))} testID={`${testID}-${i}-remove`} />
          ) : null}
        </View>
      ))}
      {!ranges ? (
        <Text variant="small" color="primaryText" accessibilityLiveRegion="polite" testID={`${testID}-problem`}>
          {t('hours.rangesProblem')}
        </Text>
      ) : null}
      {value.length < MOST ? (
        <Button
          label={t('hours.addRange')}
          icon="plus"
          variant="secondary"
          size="sm"
          onPress={() => {
            const start = (value.at(-1)![1] + 60) % DAY_MINUTES;
            onChange([...value, [start, (start + 180) % DAY_MINUTES]]);
          }}
          testID={`${testID}-add`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, alignItems: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  times: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
