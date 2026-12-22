/**
 * Add or change Special Hours: closed or open, one day or a range, different Friday hours or different hours for a
 * person when wanted, for this branch or several. Ramadan Hours and Suggested Holidays open it already filled in.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession, useWorkspace } from '@/features/auth/session';
import { useBranchPeople } from '@/features/leave/api';
import { Choice, Field } from '@/features/leave/parts';
import { useBranches } from '@/features/branches/api';
import { branchToday } from '@/lib/branchDay';
import type { BusinessDate } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, Chip, DateField, FormError, HeaderBand, QueryState, Screen, SectionHeader, SwitchRow, Text, TextField, useToast } from '@/ui';

import { fetchHoursBookings, useBranchHours, useRemoveSpecialHours, useSaveSpecialHours, type HolidayNames, type SpecialHours, type SpecialInput } from './api';
import { DayEndChoice } from './DayEndChoice';
import { nextRamadan, RAMADAN_NAMES } from './holidays/suggest';
import { useHoursWords } from './labels';
import { RangesField } from './RangesField';
import { minutesPastMidnight, suggestedDayEnd, toRanges, type MinuteRange } from './time';

/** Ramadan and other nights: 8 PM to 2 AM to start from; the owner changes them. */
const NIGHT: MinuteRange[] = [[1200, 120]];
const DAY: MinuteRange[] = [[600, 1320]];

interface Draft {
  group_id?: string;
  kind: 'closed' | 'open';
  name: string;
  holiday: string | null;
  names: HolidayNames | null;
  from: BusinessDate;
  to: BusinessDate;
  hours: MinuteRange[];
  friday: MinuteRange[] | null;
  /** Null: as suggested for the hours. */
  dayEnd: number | null;
  estimated: boolean;
  repeats: boolean;
  staff: { employee_id: string; hours: MinuteRange[] | null }[];
  branches: string[];
}

const clocks = (r: readonly MinuteRange[] | null): MinuteRange[] | null => r && r.map(([a, b]) => [a % 1440, b % 1440]);

const fromEntry = (s: SpecialHours): Draft => ({
  group_id: s.group_id,
  kind: s.kind,
  name: s.name ?? '',
  holiday: s.holiday,
  names: s.names,
  from: s.from,
  to: s.to,
  hours: clocks(s.hours) ?? DAY,
  friday: clocks(s.friday_hours),
  dayEnd: s.kind === 'open' && s.day_end_min > 0 ? s.day_end_min : null,
  estimated: s.estimated,
  repeats: s.repeats,
  staff: s.staff.map((p) => ({ employee_id: p.employee_id, hours: clocks(p.hours) })),
  branches: s.branches,
});

export function SpecialHoursForm() {
  const { t } = useTranslation();
  const { group } = useLocalSearchParams<{ group?: string }>();
  const { branch } = useWorkspace();
  const hours = useBranchHours(branch.id);
  if (group && !hours.data) {
    return (
      <Screen header={<HeaderBand title={t('hours.edit')} onBack />}>
        <QueryState query={hours}>{() => null}</QueryState>
      </Screen>
    );
  }
  return <Form key={group ?? 'new'} entry={hours.data?.special.find((s) => s.group_id === group)} />;
}

function Form({ entry }: { entry?: SpecialHours }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const words = useHoursWords();
  const params = useLocalSearchParams<{ preset?: string; holiday?: string; names?: string; from?: string; to?: string; estimated?: string; fixed?: string }>();
  const { business, branch, role } = useWorkspace();
  const { days } = useSession();
  const today = branchToday(business.timezone);
  const [draft, setDraft] = useState<Draft>(() => {
    if (entry) return fromEntry(entry);
    const ramadan = params.preset === 'ramadan' ? nextRamadan(today) : null;
    const from = params.from ?? ramadan?.from ?? today;
    return {
      kind: params.preset === 'ramadan' ? 'open' : 'closed',
      name: '',
      holiday: params.preset === 'ramadan' ? 'ramadan' : (params.holiday ?? null),
      names: params.preset === 'ramadan' ? RAMADAN_NAMES : params.names ? (JSON.parse(params.names) as HolidayNames) : null,
      from: from < today ? today : from,
      to: params.to ?? ramadan?.to ?? from,
      hours: params.preset === 'ramadan' ? NIGHT : DAY,
      friday: null,
      dayEnd: null,
      estimated: params.preset === 'ramadan' || params.estimated === '1',
      repeats: params.fixed === '1',
      staff: [],
      branches: [branch.id],
    };
  });
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const people = useBranchPeople(branch.id, draft.kind === 'open');
  const branches = useBranches(business.id);
  // A manager sees only the branches they work at (the database decides).
  const mine = branches.data ?? [];
  const save = useSaveSpecialHours(business.id, branch.id);
  const remove = useRemoveSpecialHours(business.id, branch.id);
  const [removing, setRemoving] = useState(false);

  const open = draft.kind === 'open';
  const hours = toRanges(draft.hours);
  const friday = draft.friday ? toRanges(draft.friday) : null;
  const staff = draft.staff.map((p) => ({ employee_id: p.employee_id, hours: p.hours ? toRanges(p.hours) : null, asked: Boolean(p.hours) }));
  const fits = !open || (Boolean(hours) && (!draft.friday || Boolean(friday)) && staff.every((p) => !p.asked || p.hours));
  const past = open ? minutesPastMidnight(hours, friday, ...staff.map((p) => p.hours)) : 0;
  const branchEnd = days?.day_end_min ?? 0;
  const dayEnd = past > branchEnd ? Math.max(draft.dayEnd ?? 0, draft.dayEnd !== null && draft.dayEnd >= past ? draft.dayEnd : suggestedDayEnd(past, branchEnd)) : 0;
  const hasFriday = draft.from !== draft.to;
  const ready = fits && draft.from <= draft.to && draft.branches.length > 0 && !save.isPending;
  const oneMonth = daysBetween(draft.from, draft.to) <= 31;

  const submit = () => {
    const input: SpecialInput = {
      ...(draft.group_id ? { group_id: draft.group_id } : {}),
      branch_ids: draft.branches,
      kind: draft.kind,
      name: draft.name.trim() || null,
      holiday: draft.holiday,
      names: draft.names,
      from: draft.from,
      to: draft.to,
      hours: open ? hours : null,
      friday_hours: open && hasFriday ? friday : null,
      day_end_min: open ? dayEnd : 0,
      estimated: draft.estimated,
      repeats: draft.repeats && oneMonth,
      staff: open ? staff.map(({ employee_id, hours: h }) => ({ employee_id, hours: h })) : [],
    };
    save.mutate(input, {
      onSuccess: async () => {
        toast(t('hours.saved'));
        // Bookings the new hours leave out: their list opens at once, to move, cancel or tell the customers.
        const left = await fetchHoursBookings(branch.id).catch(() => []);
        router.dismissTo({ pathname: '/hours', params: left.length > 0 ? { bookings: '1' } : {} });
      },
    });
  };

  return (
    <Screen
      header={<HeaderBand title={t(entry ? 'hours.edit' : params.preset === 'ramadan' ? 'hours.ramadan.title' : 'hours.add')} subtitle={branch.name} onBack />}
      footer={<Button label={t('common.save')} onPress={submit} disabled={!ready} loading={save.isPending} testID="hours-save" />}
    >
      <View style={styles.body}>
        {params.preset === 'ramadan' && !entry ? <Text color="textSecondary">{t('hours.ramadan.hint')}</Text> : null}
        <Field label={t('hours.fields.kind')}>
          <Choice options={(['closed', 'open'] as const).map((key) => ({ key, label: t(`hours.kind.${key}`) }))} value={draft.kind} onChange={(kind) => set({ kind })} testID="hours-kind" />
        </Field>
        <TextField
          label={t('hours.fields.name')}
          placeholder={words.holidayName(draft.names) ?? t('hours.fields.namePlaceholder')}
          hint={t('hours.fields.nameHint')}
          value={draft.name}
          onChangeText={(name) => set({ name })}
          maxLength={60}
          testID="hours-name"
        />
        <DateField
          label={t('hours.fields.from')}
          value={draft.from}
          min={entry && entry.from < today ? undefined : today}
          onChange={(d) => d !== '' && set({ from: d, to: draft.to < d ? d : draft.to })}
          testID="hours-from"
        />
        <DateField label={t('hours.fields.to')} value={draft.to} min={draft.from} onChange={(d) => d !== '' && set({ to: d })} testID="hours-to" />
        <SwitchRow label={t('hours.estimated')} hint={t('hours.estimatedHint')} value={draft.estimated} onChange={(estimated) => set({ estimated, ...(estimated ? { repeats: false } : {}) })} testID="hours-estimated" />
        {oneMonth && !draft.estimated ? (
          <SwitchRow label={t('hours.repeats')} hint={t('hours.repeatsHint')} value={draft.repeats} onChange={(repeats) => set({ repeats })} testID="hours-repeats" />
        ) : null}

        {open ? (
          <View style={styles.section}>
            <SectionHeader title={t('hours.fields.hours')} />
            <RangesField value={draft.hours} onChange={(h) => set({ hours: h })} testID="hours-ranges" />
            {hasFriday ? (
              <SwitchRow label={t('hours.friday')} value={draft.friday !== null} onChange={(on) => set({ friday: on ? [...draft.hours] : null })} testID="hours-friday" />
            ) : null}
            {hasFriday && draft.friday ? <RangesField value={draft.friday} onChange={(h) => set({ friday: h })} testID="hours-friday-ranges" /> : null}
            {past > branchEnd ? <DayEndChoice value={dayEnd} atLeast={past} hint={t('hours.dayEnd.forThese')} onChange={(m) => set({ dayEnd: m })} testID="hours-day-end" /> : null}
          </View>
        ) : null}

        {open ? (
          <View style={styles.section}>
            <SectionHeader title={t('hours.staff.title')} />
            <Text variant="small" color="textSecondary">
              {t('hours.staff.hint')}
            </Text>
            <View style={styles.wrap}>
              {(people.data ?? []).map((p) => {
                const on = draft.staff.some((x) => x.employee_id === p.id);
                return (
                  <Chip
                    key={p.id}
                    label={p.full_name}
                    selected={on}
                    onPress={() => set({ staff: on ? draft.staff.filter((x) => x.employee_id !== p.id) : [...draft.staff, { employee_id: p.id, hours: [...draft.hours] }] })}
                    testID={`hours-person-${p.id}`}
                  />
                );
              })}
            </View>
            {draft.staff.map((p) => {
              const change = (h: MinuteRange[] | null) => set({ staff: draft.staff.map((x) => (x.employee_id === p.employee_id ? { ...x, hours: h } : x)) });
              return (
                <View key={p.employee_id} style={styles.person}>
                  <SwitchRow
                    label={people.data?.find((x) => x.id === p.employee_id)?.full_name ?? '—'}
                    hint={p.hours ? undefined : t('hours.staff.off')}
                    value={p.hours !== null}
                    onChange={(works) => change(works ? [...draft.hours] : null)}
                    testID={`hours-person-works-${p.employee_id}`}
                  />
                  {p.hours ? <RangesField value={p.hours} onChange={change} testID={`hours-person-ranges-${p.employee_id}`} /> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {mine.length > 1 ? (
          <Field label={t('hours.fields.branches')}>
            <View style={styles.wrap}>
              {role === 'owner' ? (
                <Chip label={t('hours.allBranches')} selected={mine.every((b) => draft.branches.includes(b.id))} onPress={() => set({ branches: mine.map((b) => b.id) })} testID="hours-all-branches" />
              ) : null}
              {mine.map((b) => {
                const on = draft.branches.includes(b.id);
                return (
                  <Chip key={b.id} label={b.name} selected={on} onPress={() => set({ branches: on ? draft.branches.filter((x) => x !== b.id) : [...draft.branches, b.id] })} testID={`hours-branch-${b.id}`} />
                );
              })}
            </View>
          </Field>
        ) : null}

        <FormError error={save.error ?? remove.error} />
        {entry && can(role, 'manageHours') ? (
          removing ? (
            <View style={styles.section}>
              <Text>{t(entry.from < today ? 'hours.removeRunning' : 'hours.removeAsk')}</Text>
              <Button
                label={t('hours.remove')}
                variant="danger"
                loading={remove.isPending}
                onPress={() =>
                  remove.mutate(
                    { group_id: entry.group_id, branch_ids: draft.branches.length > 0 ? draft.branches : [branch.id] },
                    {
                      onSuccess: () => {
                        toast(t('hours.removed'));
                        router.dismissTo('/hours');
                      },
                    },
                  )
                }
                testID="hours-remove-confirm"
              />
            </View>
          ) : (
            <Button label={t('hours.remove')} variant="outline" icon="trash" onPress={() => setRemoving(true)} testID="hours-remove" />
          )
        ) : null}
      </View>
    </Screen>
  );
}

const daysBetween = (a: BusinessDate, b: BusinessDate) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  person: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
