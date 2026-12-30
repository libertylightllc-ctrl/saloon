/** "Which day?": the next seven days that take bookings, then More Days (redesign, step 7). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing, tapTarget, useTheme } from '@/theme';
import { Button, Text } from '@/ui';
import { chosenProps } from '@/ui/chosen';

import { shownDays } from './shownDays';

/** A day's width where there is room. Four of them and their gaps fill a row, so a fifth never fits. */
const WIDE_TILE = 96;

export function DayTiles({ days, value, today, tomorrow, onChange }: {
  /** The days that take bookings, in order. */
  days: readonly BusinessDate[];
  value: BusinessDate | null;
  today: BusinessDate;
  tomorrow: BusinessDate;
  onChange: (day: BusinessDate) => void;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const { colors, radius } = useTheme();
  const wide = useWindowDimensions().width >= 480;
  const [all, setAll] = useState(false);
  const { shown, more } = shownDays(days, value, all);
  return (
    <View style={styles.block}>
      <View style={styles.grid}>
        {shown.map((d) => {
          const on = d === value;
          return (
            <Pressable
              key={d}
              onPress={() => onChange(d)}
              accessibilityRole="button"
              accessibilityLabel={`${d === today ? `${t('booking.today')}, ` : d === tomorrow ? `${t('booking.tomorrow')}, ` : ''}${dates.day(d, 'EEEE d MMMM')}`}
              {...chosenProps(on)}
              testID={`booking-day-${d}`}
              style={({ pressed }) => [
                styles.tile,
                wide && styles.tileWide,
                { borderRadius: radius.md, borderColor: on ? colors.primaryAction : colors.border, backgroundColor: on ? colors.primaryAction : colors.surface },
                pressed && styles.pressed,
              ]}
            >
              <Text variant="small" align="center" numberOfLines={1} color={on ? 'onPrimary' : 'textSecondary'}>
                {d === today ? t('booking.today') : dates.day(d, 'EEE')}
              </Text>
              <Text variant="h4" weight="bold" align="center" tabular color={on ? 'onPrimary' : 'text'}>
                {dates.day(d, 'd')}
              </Text>
              {/* The month where it starts anew, so that 31 and 1 are not read as one month. */}
              <Text variant="micro" align="center" numberOfLines={1} color={on ? 'onPrimary' : 'textSecondary'}>
                {dates.day(d, 'MMM')}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {more ? (
        <View style={styles.more}>
          <Button label={t('booking.moreDays')} variant="ghost" size="sm" onPress={() => setAll(true)} testID="booking-more-days" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  // Never more than four in a row, also on a computer: four above, three below (owner, 30 Dec 2026).
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, maxWidth: 4 * WIDE_TILE + 3 * spacing.sm },
  tile: { width: 76, flexGrow: 1, maxWidth: 110, minHeight: tapTarget + 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, paddingVertical: spacing.sm },
  tileWide: { width: WIDE_TILE, maxWidth: WIDE_TILE },
  more: { flexDirection: 'row' },
  pressed: { opacity: 0.8 },
});
