import { useRouter } from 'expo-router';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDashboard } from '@/features/dashboard/api';
import { MoreTile } from '@/features/more/MoreTile';
import { useBusinessRows } from '@/features/nav/navItems';
import { useLocked } from '@/features/plan/locks';
import { useTeam, type TeamMember } from '@/features/team/api';
import { branchToday } from '@/lib/branchDay';
import { formatMoney, sum } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Avatar, Button, EmptyState, Fold, HeaderBand, KpiCard, KpiGrid, ListRow, QueryState, Screen, SectionHeader, StatusPill } from '@/ui';

import { useAttendanceDay, useStaffDirectory, type StaffMember } from './api';
import { ManageLoginSheet } from './ManageLoginSheet';
import { SalonCodeCard } from './SalonCodeCard';
import { StaffRow } from './StaffRow';
import { TeamNow } from './TeamNow';

/**
 * Staff: everyone who works here with their pay, shifts and app login, in one place (owner and accountant). Logins
 * are made here too (Add staff → "Can sign in", or a person's page); people with only a login, such as an outside
 * accountant, are listed after the staff.
 */
export function StaffScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locked = useLocked();
  const { business, branch, role } = useWorkspace();
  const staff = useStaffDirectory(business.id);
  const today = useAttendanceDay(branch.id, branchToday(business.timezone));
  // Home's own numbers: a login that may not see each person's sales there gets none here.
  const sellers = useDashboard(branch.id).data?.staff_today;
  const salesOf = (id: string) => (levelOf(role, 'viewStaffSales') === 'yes' ? sellers?.find((p) => p.employee_id === id)?.sales_minor : undefined);
  const nav = useBusinessRows();
  const found = (key: string) => nav.filter((r) => r.key === key);
  /** The team's other pages. Attendance and Payroll follow this page's own rights, as before. */
  const pages = [
    ...(found('attendance').length ? found('attendance') : [{ key: 'attendance', icon: 'clock' as const, label: t('attendance.title'), href: '/attendance' as const }]),
    ...found('leave'),
    ...(found('payroll').length ? found('payroll') : can(role, 'viewPayroll') ? [{ key: 'payroll', icon: 'wallet' as const, label: t('payroll.title'), href: '/payroll' as const }] : []),
    ...found('commission'),
    { key: 'logins', icon: 'clipboard' as const, label: t('logins.title'), href: '/staff/logins' as const },
  ];
  const owner = can(role, 'manageStaff');
  const logins = can(role, 'manageUsers');
  const team = useTeam(business.id, logins);
  const [managing, setManaging] = useState<TeamMember | null>(null);
  /** People with a login but no staff record (an outside accountant). */
  const loginOnlyOf = (rows: StaffMember[]) => {
    const onStaff = new Set(rows.map((s) => s.member_id).filter(Boolean));
    return (team.data ?? []).filter((m) => m.role !== 'owner' && !onStaff.has(m.id));
  };

  return (
    <>
      <Screen
        refreshing={staff.isRefetching}
        onRefresh={() => {
          void staff.refetch();
          void today.refetch();
        }}
        header={
          <HeaderBand
            title={t('staff.title')}
            subtitle={t('staff.subtitle')}
            onBack
            right={owner ? <Button label={t('staff.add')} icon="plus" size="sm" variant="secondary" onPress={() => router.push('/staff/form')} testID="staff-add" /> : undefined}
          />
        }
      >
        <View style={styles.body}>
          <QueryState
            query={staff}
            isEmpty={(rows) => rows.length === 0 && loginOnlyOf(rows).length === 0}
            empty={<EmptyState illustration="no-results" icon="users" message={t('staff.empty')} hint={t('emptyHint.staff')} />}
          >
            {(rows) => {
              const active = rows.filter((s) => s.active);
              const loginOnly = loginOnlyOf(rows);
              const archived = rows.filter((s) => !s.active);
              const board = locked('attendance') ? undefined : today.data;
              const row = (s: StaffMember) => <StaffRow key={s.employee_id} person={s} sales={salesOf(s.employee_id)} day={s.active ? board?.find((a) => a.employee_id === s.employee_id) : undefined} />;
              return (
                <View style={styles.body}>
                  {board?.length ? <TeamNow rows={board} /> : null}
                  {active.map(row)}
                  {loginOnly.length ? <SectionHeader title={t('staff.loginOnly')} /> : null}
                  {loginOnly.map((m) => (
                    <ListRow
                      key={m.id}
                      testID={`member-${m.username}`}
                      leading={<Avatar name={m.display_name} size={44} />}
                      title={m.display_name}
                      meta={[[t(`roles.${m.role}`), `@${m.username}`].join(' · ')]}
                      trailing={m.active ? undefined : <StatusPill tone="neutral" label={t('team.disabled')} />}
                      chevron
                      onPress={() => setManaging(m)}
                    />
                  ))}
                  <View style={styles.tiles}>
                    {pages.map((p) => (
                      <MoreTile key={p.key} row={p} onPress={() => router.push(p.href)} testID={`staff-${p.key}`} />
                    ))}
                  </View>
                  <KpiGrid>
                    <KpiCard icon="users" label={t('staff.people')} value={String(active.length)} testID="staff-count" />
                    {/* Salaries: owner and accountant (a manager's list comes without them). */}
                    {can(role, 'viewPayroll') && !locked('payroll') ? (
                      <KpiCard icon="wallet" label={t('staff.salaries')} value={formatMoney(sum(active.map((s) => s.base_salary_minor)))} testID="staff-salaries" />
                    ) : null}
                  </KpiGrid>
                  {archived.length ? (
                    <Fold title={t('staff.archivedCount', { n: archived.length })} testID="staff-archived-list">
                      {archived.map(row)}
                    </Fold>
                  ) : null}
                </View>
              );
            }}
          </QueryState>
          {logins ? <SalonCodeCard canChange={role === 'owner'} /> : null}
        </View>
      </Screen>
      <ManageLoginSheet member={managing} onClose={() => setManaging(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
