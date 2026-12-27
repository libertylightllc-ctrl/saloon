/**
 * Repeat This Booking (Release 7 A-2), in the team's form: how often, how many visits, then every date with Free, Closed,
 * Day Off or Busy. A date that does not fit takes the nearest free time or is skipped.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, Card, FormError, QueryState, StatusPill, Stepper, SwitchRow, Text } from '@/ui';

import { isOpen, visitAt, type PlannedDate } from './dates';
import type { Repeat } from './useRepeat';

export function RepeatFields({ repeat: r }: { repeat: Repeat }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack} testID="repeat">
      <SwitchRow label={t('repeat.title')} hint={t('repeat.hint')} value={r.on} onChange={r.setOn} testID="repeat-on" />
      {r.active ? (
        <>
          <Count label={t('repeat.every')} text={t('repeat.weeks', { count: r.every })} value={r.every} min={1} max={12} onChange={r.setEvery} testID="repeat-every" />
          <Count label={t('repeat.visits')} text={t('repeat.visitsCount', { count: r.visits })} value={r.visits} min={2} max={12} onChange={r.setVisits} testID="repeat-visits" />
          <Text variant="bodyStrong">{t('repeat.dates')}</Text>
          {r.timeChosen ? <QueryState query={r.dates}>{(dates) => <Dates repeat={r} dates={dates} />}</QueryState> : <Text color="textSecondary">{t('repeat.timeFirst')}</Text>}
          <FormError error={r.save.error} />
        </>
      ) : null}
    </View>
  );
}

function Count({ label, text, value, min, max, onChange, testID }: { label: string; text: string; value: number; min: number; max: number; onChange: (n: number) => void; testID: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text weight="medium">{label}</Text>
        <Text variant="small" color="textSecondary" testID={`${testID}-text`}>
          {text}
        </Text>
      </View>
      <Stepper value={value} min={min} max={max} onChange={onChange} itemLabel={label} showAddAtZero={false} testID={testID} />
    </View>
  );
}

function Dates({ repeat: r, dates }: { repeat: Repeat; dates: PlannedDate[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const say = useDates();
  const { business } = useWorkspace();
  // The time stays on one line with its AM or PM.
  const when = (at: string) => `${say.at(at, business.timezone, 'EEE d MMM')} · ${say.at(at, business.timezone, 'HH:mm').replace(/ /g, '\u00a0')}`;
  return (
    <>
      <Card variant="outlined" style={styles.list}>
        {dates.map((d, i) => {
          const at = visitAt(d, r.answers);
          const open = isOpen(d, r.answers);
          const skipped = r.answers[d.at] === 'skip';
          return (
            <View key={d.at} style={[styles.date, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider }]} testID={`repeat-date-${i + 1}`}>
              <View style={styles.row}>
                <Text weight="medium" color={at || open ? 'text' : 'textSecondary'} style={styles.flex}>
                  {when(at ?? d.at)}
                </Text>
                <View>
                  <StatusPill tone={at ? 'success' : skipped ? 'neutral' : 'warning'} label={t(at ? 'repeat.free' : skipped ? 'repeat.skipped' : `repeat.${d.state}`)} />
                </View>
                {/* The first visit is the time chosen above. */}
                {i === 0 ? null : r.answers[d.at] ? (
                  <Button label={t('repeat.undo')} variant="ghost" size="sm" onPress={() => r.answer(d.at, null)} testID={`repeat-undo-${i + 1}`} />
                ) : !open ? (
                  <Button label={t('repeat.skip')} variant="ghost" size="sm" onPress={() => r.answer(d.at, 'skip')} testID={`repeat-skip-${i + 1}`} />
                ) : null}
              </View>
              {open ? (
                <>
                  {d.nearest ? null : (
                    <Text variant="small" color="textSecondary">
                      {t('repeat.noneNear')}
                    </Text>
                  )}
                  <View style={styles.answers}>
                    {d.nearest ? <Button label={t('repeat.use', { when: when(d.nearest) })} variant="secondary" size="sm" onPress={() => r.answer(d.at, 'nearest')} testID={`repeat-use-${i + 1}`} /> : null}
                    <Button label={t('repeat.skip')} variant="outline" size="sm" onPress={() => r.answer(d.at, 'skip')} testID={`repeat-skip-${i + 1}`} />
                  </View>
                </>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Text color={r.ready ? 'textSecondary' : 'primaryText'} testID="repeat-result">
        {t(r.chosen === null ? 'repeat.fix' : r.chosen.length < 2 ? 'repeat.two' : 'repeat.willBook', { count: r.chosen?.length ?? 0 })}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  list: { alignItems: 'stretch', paddingVertical: 0 },
  date: { gap: spacing.sm, paddingVertical: spacing.md },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
