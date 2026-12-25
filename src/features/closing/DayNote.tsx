/** An earlier day with nothing to count (owner's choice of 25 Dec 2026): no cash moved, or it was counted on a later day. */
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import type { ClosingPreview, DayState } from './api';

type Quiet = Extract<DayState, 'no_cash' | 'counted_with' | 'not_needed'>;

/** The state of a day that needs no count of its own, or null. */
export function quietState(day: { day_state?: DayState | null }): Quiet | null {
  const s = day.day_state;
  return s === 'no_cash' || s === 'counted_with' || s === 'not_needed' ? s : null;
}

/** "No cash: nothing to count", "Counted with 14 Dec". */
export function useDayWords() {
  const { t } = useTranslation();
  const dates = useDates();
  return (state: Quiet, countedWith: string | null | undefined, body = false): string =>
    t(`closing.day.${state}${body ? '_body' : ''}` as 'closing.day.counted_with', { date: countedWith ? dates.day(countedWith, 'd MMM') : '' });
}

export function DayNote({ preview, state }: { preview: ClosingPreview; state: Quiet }) {
  const words = useDayWords();
  return (
    <Card variant="outlined" style={styles.card} testID="closing-day-note">
      <Text variant="h4">{words(state, preview.counted_with)}</Text>
      <Text color="textSecondary">{words(state, preview.counted_with, true)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.xs } });
