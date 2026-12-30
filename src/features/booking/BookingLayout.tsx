/**
 * How a booking page stands on the screen, the same for every salon (owner, 30 Dec 2026). A phone: one thing after the other, with
 * the button always at the bottom. A tablet: the same, in the middle. A computer: the services at the start; the person, the day, the
 * time and Book beside them.
 */
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { spacing } from '@/theme';
import { Card, Screen } from '@/ui';

import type { BookingSalon } from './api';
import { SalonBand } from './SalonBand';

/** One column, in the middle of a wide window. */
export const BOOKING_WIDTH = 720;
const TWO_COLUMNS = 1120;
const TWO_FROM = 900;

export function BookingLayout({ salon, what, when, end, footer }: {
  salon: BookingSalon;
  /** The salon, the services and where. */
  what: ReactNode;
  /** The person, the day, the time and the customer's details. */
  when: ReactNode;
  /** After everything else. */
  end: ReactNode;
  footer: ReactNode;
}) {
  const two = useWindowDimensions().width >= TWO_FROM;
  if (two)
    return (
      <Screen header={<SalonBand salon={salon} />} centre={TWO_COLUMNS}>
        <View style={styles.columns}>
          <View style={[styles.column, styles.body]} testID="booking-what">
            {what}
          </View>
          <View style={[styles.column, styles.body]} testID="booking-when-side">
            {when}
            <Card testID="booking-foot">{footer}</Card>
            {end}
          </View>
        </View>
      </Screen>
    );
  return (
    <Screen header={<SalonBand salon={salon} />} footer={footer} centre={BOOKING_WIDTH}>
      <View style={styles.body}>
        {what}
        {when}
        {end}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing['4xl'] },
  column: { flex: 1, minWidth: 0 },
  body: { gap: spacing['2xl'] },
});
