/**
 * A time of day picked from buttons (hour, then minutes) instead of typed, in the person's own clock: "8:00 PM" or
 * "20:00". The value is minutes after midnight, 0 to 1439.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Icon, SlotButtons, Text } from '@/ui';

import { minuteText } from './time';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = [0, 15, 30, 45];

export function TimeField({ label, value, onChange, note, testID }: { label: string; value: number; onChange: (minute: number) => void; note?: string; testID?: string }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const hour = Math.floor(value / 60) % 24;
  const minute = value % 60;
  return (
    <View style={[styles.wrap, open ? styles.whole : null]}>
      <Text variant="small" color="textSecondary">
        {label}
      </Text>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${minuteText(value)}`}
        aria-expanded={open}
        style={[
          styles.field,
          { borderColor: open ? theme.colors.primary400 : theme.colors.fieldLine, borderWidth: open ? 1.5 : 1, borderRadius: theme.radius.field, backgroundColor: theme.colors.surface },
        ]}
        testID={testID}
      >
        <Icon name="clock" size={18} color={theme.colors.textSecondary} />
        <Text variant="bodyStrong" tabular>
          {minuteText(value)}
        </Text>
      </Pressable>
      {note ? (
        <Text variant="small" color="textSecondary">
          {note}
        </Text>
      ) : null}
      {open ? (
        <View style={styles.panel} testID={testID ? `${testID}-panel` : undefined}>
          <SlotButtons
            items={HOURS.map((h) => ({
              key: `h${h}`,
              label: minuteText(h * 60),
              available: true,
              selected: h === hour,
              onPress: () => onChange(h * 60 + minute),
              testID: `${testID ?? 'time'}-h${h}`,
            }))}
          />
          <SlotButtons
            items={MINUTES.map((m) => ({
              key: `m${m}`,
              label: minuteText(hour * 60 + m),
              available: true,
              selected: m === minute,
              onPress: () => {
                onChange(hour * 60 + m);
                setOpen(false);
              },
              testID: `${testID ?? 'time'}-m${m}`,
            }))}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, flexBasis: 130, gap: spacing.xs },
  // While it is open the buttons need the whole width.
  whole: { flexBasis: '100%' },
  field: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  panel: { gap: spacing.md, paddingVertical: spacing.sm },
});
