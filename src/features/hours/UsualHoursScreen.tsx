/**
 * Branch Settings → Hours And Day End (owner): when the branch's day ends, its time zone and, if wanted, its usual
 * opening hours. All of it is optional; with nothing set a day ends at midnight and bookings follow the shifts.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession, useWorkspace } from '@/features/auth/session';
import { ZoneChoice } from '@/features/setup/ZonePicker';
import { useDates } from '@/lib/useDates';
import { zoneLabel } from '@/lib/zoneNames';
import { spacing } from '@/theme';
import { Button, FormError, HeaderBand, QueryState, Screen, SectionHeader, SwitchRow, Text, useToast } from '@/ui';

import { useBranchHours, useSetBranchDay, useSetWeekHours, type WeekHours } from './api';
import { DayEndChoice } from './DayEndChoice';
import { FIRST_HOURS } from './firstHours';
import { WEEKDAY_KEYS } from './labels';
import { RangesField } from './RangesField';
import { minuteText, minutesPastMidnight, rangesText, suggestedDayEnd, toRanges, type MinuteRange } from './time';

export function UsualHoursScreen() {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const hours = useBranchHours(branch.id);
  const { days } = useSession();
  return (
    <Screen header={<HeaderBand title={t('hours.usual.title')} subtitle={branch.name} onBack />}>
      <View style={styles.body}>
        <DayCard key={`${days?.next?.from ?? ''}-${days?.day_end_min ?? 0}-${days?.timezone ?? ''}`} />
        <QueryState query={hours}>{(h) => <WeekCard key={JSON.stringify(h.week)} week={h.week} />}</QueryState>
      </View>
    </Screen>
  );
}

function DayCard() {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { days, salonTimezone } = useSession();
  const { business, branch } = useWorkspace();
  const save = useSetBranchDay(business.id, branch.id);
  const salonZone = salonTimezone ?? business.timezone;
  // A change already on its way (from tomorrow) is what the form starts from.
  const now = { end: days?.next?.day_end_min ?? days?.day_end_min ?? 0, zone: days?.next?.timezone ?? days?.timezone ?? salonZone };
  const [end, setEnd] = useState(now.end);
  const [zone, setZone] = useState(now.zone);
  const [own, setOwn] = useState(now.zone !== salonZone);
  const chosen = own ? zone : salonZone;
  const changed = end !== now.end || chosen !== now.zone;
  return (
    <View style={styles.section}>
      <SectionHeader title={t('hours.usual.day')} />
      <DayEndChoice value={end} hint={t('hours.usual.dayHint')} onChange={setEnd} testID="branch-day-end" />
      <SwitchRow label={t('hours.usual.ownZone')} hint={own ? t('hours.usual.zoneHint') : zoneLabel(salonZone, t)} value={own} onChange={setOwn} testID="branch-own-zone" />
      {own ? <ZoneChoice value={zone} onChange={setZone} /> : null}
      {days?.next ? (
        <Text variant="small" color="textSecondary" testID="branch-day-next">
          {t('hours.usual.next', { date: dates.day(days.next.from, 'EEE d MMM'), time: days.next.day_end_min === 0 ? t('hours.dayEnd.midnight') : minuteText(days.next.day_end_min) })}
        </Text>
      ) : null}
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={!changed}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            { day_end_min: end, timezone: chosen === salonZone ? null : chosen },
            { onSuccess: ({ from }) => toast(t('hours.usual.daySaved', { date: dates.day(from, 'EEE d MMM') })) },
          )
        }
        testID="branch-day-save"
      />
    </View>
  );
}

const clocks = (r: readonly MinuteRange[]): MinuteRange[] => r.map(([a, b]) => [a % 1440, b % 1440]);

function WeekCard({ week }: { week: WeekHours[] }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { days } = useSession();
  const { business, branch } = useWorkspace();
  const save = useSetWeekHours(business.id, branch.id);
  const setDay = useSetBranchDay(business.id, branch.id);
  const openDays = (branch.opening_hours as { days?: number[] } | null)?.days ?? [0, 1, 2, 3, 4, 5, 6];
  const [draft, setDraft] = useState<Record<number, MinuteRange[]>>(() => Object.fromEntries(week.map((w) => [w.weekday, clocks(w.hours)])));
  const ready = Object.entries(draft).map(([d, r]) => ({ weekday: Number(d), hours: toRanges(r) }));
  const fits = ready.every((d) => d.hours);
  const past = minutesPastMidnight(...ready.map((d) => d.hours));
  const branchEnd = days?.next?.day_end_min ?? days?.day_end_min ?? 0;
  const needs = suggestedDayEnd(past, branchEnd);

  const submit = async () => {
    // A night that runs past the day's end needs a later one first; it is said above the button.
    if (needs > 0) {
      const zone = days?.next?.timezone ?? days?.timezone ?? business.timezone;
      await setDay.mutateAsync({ day_end_min: needs, timezone: zone });
    }
    await save.mutateAsync(ready as WeekHours[]);
    toast(t('hours.usual.saved'));
  };

  return (
    <View style={styles.section}>
      <SectionHeader title={t('hours.usual.week')} />
      <Text color="textSecondary">{t('hours.usual.weekHint')}</Text>
      {Object.keys(draft).length === 0 ? (
        <Button
          label={t('hours.usual.fill', { hours: rangesText(FIRST_HOURS, i18n.language) })}
          variant="secondary"
          size="md"
          onPress={() => setDraft(Object.fromEntries(openDays.map((d) => [d, FIRST_HOURS])))}
          testID="usual-fill"
        />
      ) : null}
      {WEEKDAY_KEYS.map((key, i) => {
        const r = draft[i];
        const without = () => Object.fromEntries(Object.entries(draft).filter(([d]) => Number(d) !== i));
        return (
          <View key={key} style={styles.day}>
            <SwitchRow
              label={t(`common.days.${key}`)}
              hint={r ? undefined : t('hours.usual.notSet')}
              value={Boolean(r)}
              // The next day starts from the one before it, so a week is quick to fill in.
              onChange={(on) => setDraft(on ? { ...draft, [i]: clocks(draft[(i + 6) % 7] ?? Object.values(draft)[0] ?? FIRST_HOURS) } : without())}
              testID={`usual-${key}`}
            />
            {r ? <RangesField value={r} onChange={(h) => setDraft({ ...draft, [i]: h })} testID={`usual-${key}-ranges`} /> : null}
          </View>
        );
      })}
      {needs > 0 ? <Text testID="usual-day-end">{t('hours.usual.needsEnd', { time: minuteText(needs) })}</Text> : null}
      <FormError error={setDay.error ?? save.error} />
      <Button label={t('common.save')} disabled={!fits} loading={save.isPending || setDay.isPending} onPress={() => void submit().catch(() => undefined)} testID="usual-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  day: { gap: spacing.sm },
});
