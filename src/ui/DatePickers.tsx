/** MonthSwitcher, DateStrip, TimeSlotGrid and SlotButtons — the Barber kit's "Select Date & Time". */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { clockText } from '@/lib/clock';
import { shiftMonth, type BusinessDate, type MonthKey } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';

import { chosenProps } from './chosen';
import { useOnBand } from './layoutContext';
import { IconButton } from './IconButton';
import { Text } from './Text';

export function MonthSwitcher({
  value,
  onChange,
  onBand: onBandProp,
}: {
  value: MonthKey;
  onChange: (month: MonthKey) => void;
  onBand?: boolean;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const insideBand = useOnBand();
  const onBand = onBandProp ?? insideBand;
  return (
    <View style={styles.month}>
      <IconButton
        icon="chevronLeft"
        size={32}
        variant={onBand ? 'surface' : 'tinted'}
        accessibilityLabel={t('common.previousMonth')}
        onPress={() => onChange(shiftMonth(value, -1))}
      />
      <Text variant="h4" align="center" color={onBand ? 'onHeader' : 'text'} style={styles.flex}>
        {dates.day(`${value}-01`, 'MMMM yyyy')}
      </Text>
      <IconButton
        icon="chevronRight"
        size={32}
        variant={onBand ? 'surface' : 'tinted'}
        accessibilityLabel={t('common.nextMonth')}
        onPress={() => onChange(shiftMonth(value, 1))}
      />
    </View>
  );
}

const DAY_WIDTH = 56;

export function DateStrip({
  dates,
  value,
  onChange,
}: {
  dates: readonly BusinessDate[];
  value: BusinessDate;
  onChange: (date: BusinessDate) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const names = useDates();
  const scroll = useRef<ScrollView>(null);
  const placed = useRef(false);
  // Opens with the chosen day in view (today sits at the end of a strip of past days), once, not on every tap.
  const showChosen = (viewport: number) => {
    const index = dates.indexOf(value);
    if (placed.current || index < 0 || !viewport) return;
    placed.current = true;
    const step = DAY_WIDTH + spacing.sm;
    const content = dates.length * step - spacing.sm;
    const x = Math.min(Math.max(0, index * step - (viewport - DAY_WIDTH) / 2), Math.max(0, content - viewport));
    // Right-to-left on the web scrolls with negative offsets from the start (the right edge).
    const rtlWeb = Platform.OS === 'web' && document.documentElement.dir === 'rtl';
    scroll.current?.scrollTo({ x: rtlWeb ? -x : x, animated: false });
  };
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
      onLayout={(e) => showChosen(e.nativeEvent.layout.width)}
    >
      {dates.map((date) => {
        const selected = date === value;
        return (
          <Pressable
            key={date}
            testID={`date-${date}`}
            onPress={() => onChange(date)}
            accessibilityRole="button"
            {...chosenProps(selected)}
            accessibilityLabel={names.day(date, 'EEEE d MMMM')}
            style={[
              styles.day,
              {
                borderRadius: theme.radius.md,
                backgroundColor: selected ? colors.primaryAction : colors.surface,
                borderColor: selected ? colors.primary500 : colors.border,
              },
            ]}
          >
            <Text
              variant="small"
              align="center"
              style={{ color: selected ? colors.onPrimary : colors.textSecondary }}
            >
              {names.day(date, 'EEE')}
            </Text>
            <Text
              variant="h3"
              align="center"
              tabular
              style={{ color: selected ? colors.onPrimary : colors.text }}
            >
              {names.day(date, 'd')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export interface TimeSlot {
  time: string;
  available: boolean;
}

export function TimeSlotGrid({
  slots,
  value,
  onChange,
}: {
  slots: readonly TimeSlot[];
  value?: string;
  onChange: (time: string) => void;
}) {
  return (
    <SlotButtons
      items={slots.map((slot) => ({
        key: slot.time,
        label: clockText(slot.time),
        available: slot.available,
        selected: slot.time === value,
        onPress: () => onChange(slot.time),
        testID: `slot-${slot.time}`,
      }))}
    />
  );
}

export interface SlotButton {
  key: string;
  label: string;
  /** The day in short, above a time that falls on another day than the one picked (after midnight on a late night). */
  day?: string;
  available: boolean;
  selected: boolean;
  onPress: () => void;
  testID: string;
}

/** How many time buttons fit a row `width` wide: four, or three when a quarter is too narrow for "12:30 PM". */
export function slotColumns(width: number): 3 | 4 {
  return width <= 0 || width >= SLOT_MIN_WIDTH * 4 + spacing.sm * 3 ? 4 : 3;
}

/**
 * Time buttons in an even grid (staff Move sheet and new booking, the customer's booking and Change Time pages):
 * every button the same width, every row lined up, the last row too (Arafath, 16 Dec 2026: "a neat grid").
 */
export function SlotButtons({ items }: { items: readonly SlotButton[] }) {
  const theme = useTheme();
  const { colors } = theme;
  const [width, setWidth] = useState(0);
  const columns = slotColumns(width);
  const size = width > 0 ? { width: Math.floor((width - spacing.sm * (columns - 1)) / columns) } : styles.slotFlexible;
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="slot-grid">
      {items.map((item) => (
        <Pressable
          key={item.key}
          testID={item.testID}
          disabled={!item.available}
          onPress={item.onPress}
          accessibilityRole="button"
          {...chosenProps(item.selected)}
          aria-disabled={!item.available}
          accessibilityLabel={item.day ? `${item.day} ${item.label}` : item.label}
          style={[
            styles.slot,
            size,
            {
              borderRadius: theme.radius.button,
              backgroundColor: item.selected ? colors.primaryAction : item.available ? colors.surface : colors.inputFill,
              borderColor: item.selected ? colors.primaryAction : item.available ? colors.border : colors.inputFill,
            },
          ]}
        >
          {item.day ? (
            <Text
              variant="small"
              align="center"
              numberOfLines={1}
              style={{ color: item.selected ? colors.onPrimary : item.available ? colors.textSecondary : colors.textDisabled }}
            >
              {item.day}
            </Text>
          ) : null}
          <Text
            variant="bodyStrong"
            align="center"
            tabular
            numberOfLines={1}
            style={[
              { color: item.selected ? colors.onPrimary : item.available ? colors.text : colors.textDisabled },
              !item.available && styles.strike,
            ]}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The narrowest time button that still holds "12:30 PM" (14 px) on one line, with room either side. */
const SLOT_MIN_WIDTH = 76;

const styles = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  strip: { gap: spacing.sm },
  day: { width: DAY_WIDTH, height: 72, borderWidth: 1, justifyContent: 'center', gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Four to a row, or three when a quarter of the row is too narrow for "12:30 PM" on one line (a 320 px phone).
  slot: { height: 44, borderWidth: 1, justifyContent: 'center' },
  // Before the row has been measured.
  slotFlexible: { flexBasis: SLOT_MIN_WIDTH, minWidth: '22%', flexGrow: 1 },
  strike: { textDecorationLine: 'line-through' },
});
