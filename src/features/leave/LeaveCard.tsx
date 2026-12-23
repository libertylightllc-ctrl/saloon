/**
 * A person's page → Leave: days used and left this leave year, Days Per Year (owner), their leave, and Add Leave (the
 * owner, or a manager for someone else). Shown to the person, their branch's managers, the owner and the accountant.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { BottomSheet, Button, FormError, QueryState, SectionHeader, Text, TextField, useToast } from '@/ui';

import { useLeaveBalances, useLeaves, useSetLeaveAllowance, type Leave, type LeaveBalance } from './api';
import { LeaveBookingsSheet } from './LeaveBookingsSheet';
import { LeaveFormSheet, type BookingsTarget } from './LeaveFormSheet';
import { LeaveSheet } from './LeaveSheet';
import { formatDays, useLeaveTypeName } from './labels';
import { Balances, LeaveRow } from './parts';

export function LeaveCard({ person }: { person: { employee_id: string; member_id: string | null; full_name: string } }) {
  const { t } = useTranslation();
  const { business, member, role, employeeId } = useWorkspace();
  const self = employeeId === person.employee_id;
  const sees = self || can(role, 'manageRoster') || can(role, 'viewPayroll');
  const locked = useLocked()('leave');
  const adds = !locked && can(role, 'manageRoster') && (role === 'owner' || person.member_id !== member.id);
  const balances = useLeaveBalances(business.id, sees ? person.employee_id : null);
  const leaves = useLeaves(business.id, { employeeId: person.employee_id }, sees);
  const [adding, setAdding] = useState(false);
  const [allowances, setAllowances] = useState(false);
  const [picked, setPicked] = useState<Leave | null>(null);
  const [bookings, setBookings] = useState<BookingsTarget | null>(null);
  if (!sees) return null;

  return (
    <>
      <SectionHeader
        title={t('leave.title')}
        actionLabel={adds ? t('leave.add') : undefined}
        onAction={adds ? () => setAdding(true) : undefined}
        testID="staff-leave-add"
      />
      <QueryState query={balances}>{(rows) => <Balances rows={rows} testID="staff-leave-balances" />}</QueryState>
      {!locked && can(role, 'manageStaff') ? (
        <Button label={t('leave.allowance.button')} icon="calendar" variant="outline" size="md" onPress={() => setAllowances(true)} testID="staff-leave-allowances" />
      ) : null}
      <QueryState query={leaves} isEmpty={(rows) => rows.length === 0} empty={null}>
        {(rows) => (
          <View style={styles.list}>
            {rows.slice(0, 8).map((l) => (
              <LeaveRow key={l.id} leave={l} showName={false} onPress={() => setPicked(l)} />
            ))}
          </View>
        )}
      </QueryState>
      <LeaveFormSheet mode="add" open={adding} onClose={() => setAdding(false)} employee={{ id: person.employee_id, full_name: person.full_name }} onBookings={setBookings} />
      <LeaveSheet leave={picked} onClose={() => setPicked(null)} onBookings={setBookings} />
      <LeaveBookingsSheet target={bookings} onClose={() => setBookings(null)} />
      <BottomSheet open={allowances} onClose={() => setAllowances(false)} title={t('leave.allowance.title')}>
        {allowances && balances.data ? <AllowanceForm employeeId={person.employee_id} rows={balances.data} onDone={() => setAllowances(false)} /> : null}
      </BottomSheet>
    </>
  );
}

const DAYS = /^\d{1,3}([.,][05])?$/;
const CHANGE = /^-?\d{1,3}([.,][05])?$/;
const parse = (text: string) => Number(text.replace(',', '.'));

/** Days per year per type (empty: nothing counted) and this leave year's change by hand. Owner only. */
function AllowanceForm({ employeeId, rows, onDone }: { employeeId: string; rows: LeaveBalance[]; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const theme = useTheme();
  const typeName = useLeaveTypeName();
  const { business } = useWorkspace();
  const save = useSetLeaveAllowance(business.id);
  const [values, setValues] = useState(() =>
    Object.fromEntries(rows.map((r) => [r.leave_type_id, { days: r.allowance === null ? '' : formatDays(r.allowance), change: r.adjust ? formatDays(r.adjust) : '' }])),
  );
  const [saving, setSaving] = useState(false);
  const valid = Object.values(values).every((v) => (v.days === '' || DAYS.test(v.days.trim())) && (v.change === '' || CHANGE.test(v.change.trim())));
  const changed = rows.filter((r) => {
    const v = values[r.leave_type_id]!;
    const days = v.days.trim() === '' ? null : parse(v.days.trim());
    const change = v.change.trim() === '' ? 0 : parse(v.change.trim());
    return days !== r.allowance || change !== r.adjust;
  });

  const submit = async () => {
    setSaving(true);
    try {
      for (const r of changed) {
        const v = values[r.leave_type_id]!;
        await save.mutateAsync({
          employee_id: employeeId,
          leave_type_id: r.leave_type_id,
          days: v.days.trim() === '' ? null : parse(v.days.trim()),
          adjust: v.change.trim() === '' ? 0 : parse(v.change.trim()),
        });
      }
      toast(t('leave.allowance.saved'));
      onDone();
    } catch {
      // The error shows below the fields.
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Text color="textSecondary">{t('leave.allowance.hint')}</Text>
      {rows
        .filter((r) => r.active || r.allowance !== null)
        .map((r) => {
          const v = values[r.leave_type_id]!;
          const set = (patch: Partial<typeof v>) => setValues((all) => ({ ...all, [r.leave_type_id]: { ...v, ...patch } }));
          return (
            <View key={r.leave_type_id} style={styles.type} testID={`allowance-${r.key ?? r.leave_type_id}`}>
              <Text variant="bodyStrong">{typeName(r)}</Text>
              <View style={styles.fields}>
                <View style={styles.flex}>
                  <TextField
                    label={t('leave.allowance.perYear')}
                    value={v.days}
                    onChangeText={(days) => set({ days })}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    maxLength={5}
                    testID={`allowance-${r.key ?? r.leave_type_id}-days`}
                  />
                </View>
                <View style={styles.flex}>
                  <TextField
                    label={t('leave.allowance.change')}
                    value={v.change}
                    onChangeText={(change) => set({ change })}
                    keyboardType="numbers-and-punctuation"
                    maxLength={6}
                    testID={`allowance-${r.key ?? r.leave_type_id}-change`}
                  />
                </View>
              </View>
            </View>
          );
        })}
      {!valid ? <Text style={{ color: theme.colors.primaryText }}>{t('leave.allowance.invalid')}</Text> : null}
      <FormError error={save.error} />
      <Button label={t('common.save')} onPress={() => void submit()} disabled={!valid || changed.length === 0 || saving} loading={saving} testID="allowance-save" />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  type: { gap: spacing.xs },
  fields: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
