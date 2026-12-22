/**
 * Settings → Leave Types (owner). Saloqo sets no rules: Annual, Sick, Unpaid and Other come ready, named in each
 * person's language until renamed; the owner renames them, switches any off, sets their pay and how their yearly days
 * count, adds their own, and picks when the leave year starts.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession, useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, HeaderBand, ListRow, QueryState, Screen, SectionHeader, StatusPill, SwitchRow, TextField, useToast } from '@/ui';

import { LEAVE_COUNTS, LEAVE_PAYS, useLeaveTypes, useSaveLeaveType, useSetLeaveYear, type LeaveCounts, type LeavePay, type LeaveType } from './api';
import { useLeaveWords } from './labels';
import { Choice, Field } from './parts';

type YearFrom = 'january' | 'joining';

export function LeaveTypesScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const words = useLeaveWords();
  const locked = useLocked();
  const { reload } = useSession();
  const { business } = useWorkspace();
  const types = useLeaveTypes(business.id);
  const setYear = useSetLeaveYear(business.id);
  const yearFrom: YearFrom = business.leave_year_from === 'joining' ? 'joining' : 'january';
  const [editing, setEditing] = useState<LeaveType | 'new' | null>(null);

  return (
    <>
      <Screen header={<HeaderBand title={t('leave.settings.title')} subtitle={t('leave.settings.subtitle')} onBack />}>
        <View style={styles.body}>
          <Field label={t('leave.settings.year')} hint={t('leave.settings.yearHint')}>
            <Choice<YearFrom>
              options={[
                { key: 'january', label: t('leave.settings.january') },
                { key: 'joining', label: t('leave.settings.joining') },
              ]}
              value={yearFrom}
              onChange={(from) =>
                setYear.mutate(from, {
                  onSuccess: () => {
                    void reload();
                    toast(t('leave.settings.yearSaved'));
                  },
                })
              }
              testID="leave-year"
            />
          </Field>
          <FormError error={setYear.error} />

          <SectionHeader title={t('leave.settings.title')} actionLabel={locked('leave') ? undefined : t('leave.settings.add')} onAction={() => setEditing('new')} testID="leave-type-add" />
          <QueryState query={types}>
            {(rows) => (
              <View style={styles.list}>
                {rows.map((type) => (
                  <ListRow
                    key={type.id}
                    testID={`leave-type-row-${type.key ?? type.name}`}
                    title={words.typeName(type)}
                    meta={[`${words.pay(type.pay)} · ${t(`leave.counts.${type.counts}`)}`]}
                    badges={!type.active ? <StatusPill tone="neutral" label={t('leave.settings.off')} /> : undefined}
                    chevron
                    onPress={() => setEditing(type)}
                  />
                ))}
              </View>
            )}
          </QueryState>
        </View>
      </Screen>
      <BottomSheet open={editing !== null} onClose={() => setEditing(null)} title={t('leave.settings.edit')}>
        {editing ? <TypeForm key={editing === 'new' ? 'new' : editing.id} type={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </BottomSheet>
    </>
  );
}

function TypeForm({ type, onDone }: { type: LeaveType | null; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const words = useLeaveWords();
  const { business } = useWorkspace();
  const save = useSaveLeaveType(business.id);
  const [name, setName] = useState(type?.name ?? '');
  const [pay, setPay] = useState<LeavePay>(type?.pay ?? 'full');
  const [counts, setCounts] = useState<LeaveCounts>(type?.counts ?? 'every_day');
  const [active, setActive] = useState(type?.active ?? true);
  // A starter may be left without a name (it reads in each person's language); the owner's own types need one.
  const starterName = type?.key ? t(`leave.types.${type.key}`) : null;
  const ready = (name.trim() !== '' || Boolean(starterName)) && !save.isPending;

  return (
    <>
      <TextField
        label={t('leave.settings.name')}
        hint={starterName ? t('leave.settings.nameHint', { name: starterName }) : undefined}
        placeholder={starterName ?? undefined}
        value={name}
        onChangeText={setName}
        maxLength={40}
        testID="leave-type-name"
      />
      <Field label={t('leave.fields.pay')} hint={t('leave.payHint')}>
        <Choice options={LEAVE_PAYS.map((key) => ({ key, label: words.pay(key) }))} value={pay} onChange={setPay} testID="leave-type-pay" />
      </Field>
      <Field label={t('leave.settings.counts')} hint={t('leave.settings.countsHint')}>
        <Choice options={LEAVE_COUNTS.map((key) => ({ key, label: t(`leave.counts.${key}`) }))} value={counts} onChange={setCounts} testID="leave-type-counts" />
      </Field>
      {type ? <SwitchRow label={t('leave.settings.active')} hint={t('leave.settings.activeHint')} value={active} onChange={setActive} testID="leave-type-active" /> : null}
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={!ready}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            { ...(type ? { id: type.id, active } : {}), name: name.trim(), pay, counts },
            {
              onSuccess: () => {
                toast(t('leave.settings.saved'));
                onDone();
              },
            },
          )
        }
        testID="leave-type-save"
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
});
