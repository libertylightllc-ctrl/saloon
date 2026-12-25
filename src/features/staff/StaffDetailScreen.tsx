import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LeaveCard } from '@/features/leave/LeaveCard';
import { useLocked } from '@/features/plan/locks';
import { clockText } from '@/lib/clock';
import { formatDuration } from '@/lib/duration';
import { isUae } from '@/lib/countries';
import { formatBps, formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { showPhone } from '@/lib/phone';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Avatar, Button, Card, EmptyState, FormError, HeaderBand, QueryState, Screen, SectionHeader, StatusPill, Text, useToast } from '@/ui';

import { useAttendanceHistory, useRemoveStaff, useStaffDirectory, type StaffMember } from './api';
import { useRoleTitle, WEEKDAYS } from './labels';
import { LoginCard } from './LoginCard';
import { RemoveStaffSheet } from './RemoveStaffSheet';
import { RosterSheet } from './RosterSheet';

function Row({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text color="textSecondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="bodyStrong" tabular testID={testID}>
        {value}
      </Text>
    </View>
  );
}

/** One person: pay terms, weekly roster and recent attendance. The owner edits. */
export function StaffDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const locked = useLocked();
  const roleTitle = useRoleTitle();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business, branch, role } = useWorkspace();
  const staff = useStaffDirectory(business.id);
  const history = useAttendanceHistory(id);
  const [editingRoster, setEditingRoster] = useState(false);
  // The person being removed is held while the sheet is open: live sync drops someone removed completely from the
  // staff list before the removal answers, and the sheet must stay to finish (message, back to Staff).
  const [removing, setRemoving] = useState<StaffMember | null>(null);
  const person = staff.data?.find((s) => s.employee_id === id);
  const removeSheetFor = removing ?? person;
  const owner = can(role, 'manageStaff');
  const toast = useToast();
  const restore = useRemoveStaff(business.id, branch.id);

  return (
    <>
      <Screen header={<HeaderBand title={person?.full_name ?? t('staff.title')} subtitle={person ? roleTitle(person.role_title) : undefined} onBack />}>
        <QueryState query={staff}>
          {() =>
            !person ? (
              <EmptyState illustration="no-results" message={t('errors.not_found')} />
            ) : (
              <View style={styles.body}>
                <Card variant="outlined" style={styles.card}>
                  <View style={styles.row}>
                    <Avatar name={person.full_name} size={56} />
                    <View style={styles.flex}>
                      <Text variant="h4">{person.full_name}</Text>
                      <Text color="textSecondary">{person.username ? t('staff.login', { username: person.username }) : t('staff.noLogin')}</Text>
                    </View>
                  </View>
                  {person.employee_code ? <Row label={t('staff.fields.code')} value={person.employee_code} /> : null}
                  {/* No amount for logins that cannot see salaries (owner's fix list, 16 Nov). */}
                  {can(role, 'viewPayroll') && (!locked('payroll') || person.base_salary_minor > 0) ? (
                    <Row label={t('staff.fields.salary')} value={formatMoney(person.base_salary_minor)} testID="staff-detail-salary" />
                  ) : null}
                  <Row label={t('staff.fields.commission')} value={`${formatBps(person.commission_bps)}`} testID="staff-detail-commission" />
                  {isUae(business.country_code) ? (
                    <Row label={t('staff.wps')} value={person.wps_required ? t('staff.wpsYes') : t('staff.wpsNo')} />
                  ) : null}
                  {person.phone ? <Row label={t('staff.fields.phone')} value={showPhone(person.phone, business.country_code)} /> : null}
                  {owner ? (
                    <Button
                      label={t('common.edit')}
                      icon="pencil"
                      variant="outline"
                      size="md"
                      onPress={() => router.push({ pathname: '/staff/form', params: { id: person.employee_id } })}
                      testID="staff-edit"
                    />
                  ) : null}
                </Card>

                <LoginCard person={person} />

                <SectionHeader
                  title={t('staff.roster')}
                  actionLabel={can(role, 'manageRoster') ? t('staff.editRoster') : undefined}
                  onAction={can(role, 'manageRoster') ? () => setEditingRoster(true) : undefined}
                  testID="staff-roster-edit"
                />
                <Card variant="outlined" style={styles.card} testID="staff-roster">
                  {person.roster.length === 0 ? <Text color="textSecondary">{t('staff.noRosterHint')}</Text> : null}
                  {person.roster.length > 0
                    ? WEEKDAYS.map((d, i) => {
                        const shift = person.roster.find((r) => r.weekday === i);
                        return <Row key={d} label={t(`common.days.${d}`)} value={shift ? `${clockText(shift.start)}–${clockText(shift.end)}` : t('staff.off')} />;
                      })
                    : null}
                </Card>

                <LeaveCard person={person} />

                <SectionHeader title={t('staff.recentDays')} />
                <QueryState query={history} isEmpty={(rows) => rows.length === 0} empty={<Text color="textSecondary">{t('staff.noAttendance')}</Text>}>
                  {(rows) => (
                    <Card variant="outlined" style={styles.card}>
                      {rows.map((a) => (
                        <View key={a.id} style={styles.row} testID={`staff-day-${a.business_date}`}>
                          <Text style={styles.flex}>{dates.day(a.business_date, 'EEE d MMM')}</Text>
                          {/* The late pill before the times, so every day's times end in the same column. */}
                          {a.late ? <StatusPill tone="warning" label={t('attendance.lateBy', { time: formatDuration(t, a.late_minutes) })} /> : null}
                          <Text tabular>
                            {dates.at(a.clock_in, business.timezone, 'HH:mm')}–
                            {a.no_clock_out ? t('attendance.status.no_clock_out') : a.clock_out ? dates.at(a.clock_out, business.timezone, 'HH:mm') : '…'}
                          </Text>
                        </View>
                      ))}
                    </Card>
                  )}
                </QueryState>

                {owner && person.active ? (
                  <Button label={t('staff.remove.button')} icon="trash" variant="ghost" onPress={() => setRemoving(person)} testID="staff-remove" />
                ) : null}
                {owner && !person.active ? (
                  <Card variant="outlined" style={styles.card} testID="staff-archived">
                    <Text color="textSecondary">{t('staff.remove.archivedBody')}</Text>
                    <FormError error={restore.error} />
                    <Button
                      label={t('staff.remove.restore')}
                      icon="repeat"
                      variant="secondary"
                      loading={restore.isPending}
                      onPress={() =>
                        restore.mutate(
                          { employee_id: person.employee_id, action: 'restore' },
                          { onSuccess: () => toast(t('staff.remove.restored', { name: person.full_name })) },
                        )
                      }
                      testID="staff-restore"
                    />
                  </Card>
                ) : null}
              </View>
            )
          }
        </QueryState>
      </Screen>
      {person ? <RosterSheet person={person} open={editingRoster} onClose={() => setEditingRoster(false)} /> : null}
      {owner && removeSheetFor ? <RemoveStaffSheet person={removeSheetFor} open={removing !== null} onClose={() => setRemoving(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
