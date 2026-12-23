/** Add or change a weekly break: Friday Prayer, Lunch, Afternoon or the salon's own, for everyone or one person. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useBranchPeople } from '@/features/leave/api';
import { Choice, Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, FormError, Text, TextField, useToast } from '@/ui';

import { useRemoveBreak, useSaveBreak, type Break, type BreakKey } from './api';
import { WEEKDAY_KEYS } from './labels';
import { DAY_MINUTES, toRanges } from './time';
import { TimeField } from './TimeField';

export type BreakDraft = Partial<Break> & { key: BreakKey };

/** What each kind starts from; everything can be changed before saving. */
const PRESETS: Record<BreakKey, { weekdays: number[]; from: number; to: number }> = {
  friday_prayer: { weekdays: [5], from: 735, to: 810 },
  lunch: { weekdays: [0, 1, 2, 3, 4, 5, 6], from: 780, to: 840 },
  afternoon: { weekdays: [0, 1, 2, 3, 4, 5, 6], from: 960, to: 990 },
  own: { weekdays: [], from: 780, to: 840 },
};
const KEYS: BreakKey[] = ['friday_prayer', 'lunch', 'afternoon', 'own'];
const LONGEST = 480;

export function BreakSheet({ draft, onClose }: { draft: BreakDraft | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={draft !== null} onClose={onClose} title={t(draft?.id ? 'hours.breaks.edit' : 'hours.breaks.add')}>
      {draft ? <BreakForm draft={draft} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function BreakForm({ draft, onDone }: { draft: BreakDraft; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const people = useBranchPeople(branch.id);
  const save = useSaveBreak(business.id, branch.id);
  const remove = useRemoveBreak(business.id, branch.id);
  const [key, setKey] = useState<BreakKey>(draft.key);
  const [name, setName] = useState(draft.name ?? '');
  const [weekdays, setWeekdays] = useState(draft.weekdays ?? PRESETS[draft.key].weekdays);
  const [from, setFrom] = useState(draft.from_min ?? PRESETS[draft.key].from);
  const [to, setTo] = useState(draft.to_min ?? PRESETS[draft.key].to);
  const [person, setPerson] = useState(draft.employee_id ?? '');
  const range = toRanges([[from, to]])?.[0];
  const fits = Boolean(range) && range![1] - range![0] <= LONGEST;
  const ready = fits && weekdays.length > 0 && (key !== 'own' || name.trim().length > 0);

  const pick = (k: BreakKey) => {
    setKey(k);
    if (draft.id) return;
    setWeekdays(PRESETS[k].weekdays);
    setFrom(PRESETS[k].from);
    setTo(PRESETS[k].to);
  };

  return (
    <>
      <Field label={t('hours.breaks.kind')}>
        <Choice options={KEYS.map((k) => ({ key: k, label: t(`hours.breaks.names.${k}`) }))} value={key} onChange={pick} testID="break-kind" />
      </Field>
      {key === 'own' ? <TextField label={t('hours.fields.name')} value={name} onChangeText={setName} maxLength={40} testID="break-name" /> : null}
      <Field label={t('hours.breaks.days')}>
        <View style={styles.wrap}>
          {WEEKDAY_KEYS.map((d, i) => {
            const on = weekdays.includes(i);
            return (
              <Chip key={d} label={t(`common.days.${d}`)} selected={on} onPress={() => setWeekdays(on ? weekdays.filter((x) => x !== i) : [...weekdays, i].sort((a, b) => a - b))} testID={`break-day-${d}`} />
            );
          })}
        </View>
      </Field>
      <View style={styles.times}>
        <TimeField label={t('hours.from')} value={from % DAY_MINUTES} onChange={setFrom} testID="break-from" />
        <TimeField label={t('hours.to')} value={to % DAY_MINUTES} onChange={setTo} note={range && range[1] >= DAY_MINUTES ? t('hours.nextDay') : undefined} testID="break-to" />
      </View>
      {!fits ? (
        <Text variant="small" color="primaryText">
          {t('hours.breaks.tooLong')}
        </Text>
      ) : null}
      <Field label={t('hours.breaks.who')}>
        <Choice
          options={[{ key: '', label: t('hours.breaks.everyone') }, ...(people.data ?? []).map((p) => ({ key: p.id, label: p.full_name }))]}
          value={person}
          onChange={setPerson}
          testID="break-person"
        />
      </Field>
      <FormError error={save.error ?? remove.error} />
      <Button
        label={t('common.save')}
        disabled={!ready}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            {
              id: draft.id,
              branch_ids: [branch.id],
              employee_id: person || null,
              key,
              name: key === 'own' ? name.trim() : null,
              weekdays,
              from_min: range![0],
              to_min: range![1],
            },
            {
              onSuccess: () => {
                toast(t('hours.breaks.saved'));
                onDone();
              },
            },
          )
        }
        testID="break-save"
      />
      {draft.id ? (
        <Button
          label={t('hours.breaks.remove')}
          variant="outline"
          icon="trash"
          loading={remove.isPending}
          onPress={() =>
            remove.mutate(draft.id!, {
              onSuccess: () => {
                toast(t('hours.breaks.removed'));
                onDone();
              },
            })
          }
          testID="break-remove"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
