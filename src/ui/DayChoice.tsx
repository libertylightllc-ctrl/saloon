/** "When?": Today, Yesterday or Other Day; the row of days opens only for another day (redesign, step 4). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { spacing } from '@/theme';

import { DateStrip } from './DatePickers';
import { SegmentTabs } from './SegmentTabs';

type Day = 'today' | 'yesterday' | 'other';

export function DayChoice({
  today,
  value,
  onChange,
  days = Array.from({ length: 14 }, (_, i) => shiftBusinessDate(today, i - 13)),
  testID,
}: {
  today: BusinessDate;
  value: BusinessDate;
  onChange: (date: BusinessDate) => void;
  /** What the row offers; the last two weeks when not given. */
  days?: readonly BusinessDate[];
  testID: string;
}) {
  const { t } = useTranslation();
  const yesterday = shiftBusinessDate(today, -1);
  const [other, setOther] = useState(value !== today && value !== yesterday);
  const now: Day = other ? 'other' : value === yesterday ? 'yesterday' : 'today';
  return (
    <View style={styles.box}>
      <SegmentTabs<Day>
        field
        items={(['today', 'yesterday', 'other'] as const).map((key) => ({ key, label: t(`common.when.${key}`) }))}
        value={now}
        onChange={(key) => {
          setOther(key === 'other');
          if (key !== 'other') onChange(key === 'today' ? today : yesterday);
        }}
        testID={testID}
      />
      {other ? (
        <DateStrip
          dates={days}
          value={value}
          onChange={onChange}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: spacing.md } });
