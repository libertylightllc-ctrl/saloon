import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { formatBps, formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Avatar, ListRow, StatusPill, Text, useWide } from '@/ui';

import type { AttendanceRow, StaffMember } from './api';
import { ATTENDANCE_STATUS } from './attendanceStatus';
import { useRoleTitle } from './labels';

/**
 * One person on the Staff page: the job, since when they are in or on a break, what they sold today (the number Home shows to the same
 * logins), and their pay, by its name, for who may see it. On a phone the card is short (owner, 30 Dec 2026): the login is on the
 * person's own page.
 */
export function StaffRow({ person: s, day, sales }: { person: StaffMember; day?: AttendanceRow; sales?: number }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const roleTitle = useRoleTitle();
  const dates = useDates();
  const locked = useLocked();
  const phone = !useWide();
  const { business, role } = useWorkspace();
  const time = (at: string) => dates.at(at, business.timezone, 'HH:mm');
  const since =
    day?.status === 'on_break' && day.break_started_at
      ? t('attendance.onBreakSince', { time: time(day.break_started_at) })
      : day?.status === 'on_shift' && day.clock_in
        ? t('staff.inSince', { time: time(day.clock_in) })
        : null;
  const sold = sales === undefined ? null : labelled(t('home.salesToday'), formatMoney(sales), i18n.language);
  // On a phone these stand under the name and the pay, on the whole width of the card.
  const line = [since, sold].filter(Boolean).join(' · ');
  const pills = (
    <>
      {day ? <StatusPill status={ATTENDANCE_STATUS[day.status]} label={t(day.status === 'on_shift' ? 'home.staffState.on_shift' : `attendance.status.${day.status}`)} /> : null}
      {!s.active ? <StatusPill status="archived" label={t('staff.inactive')} /> : null}
      {s.wps_required ? <StatusPill tone="info" label={t('staff.wps')} /> : null}
      {s.roster.length === 0 ? <StatusPill tone="neutral" label={t('staff.noRoster')} /> : null}
    </>
  );
  const commission = s.commission_bps ? (
    <Text variant="small" color="textSecondary">
      {t('staff.commissionShort', { pct: formatBps(s.commission_bps) })}
    </Text>
  ) : null;
  return (
    <ListRow
      testID={`staff-${s.full_name}`}
      leading={<Avatar name={s.full_name} size={44} />}
      title={s.full_name}
      meta={[
        [roleTitle(s.role_title), s.employee_code].filter(Boolean).join(' · '),
        ...(phone ? [] : [since, sold].filter((x) => x !== null)),
        ...(phone ? [] : [s.username ? t('staff.login', { username: s.username }) : t('staff.noLogin')]),
      ]}
      badges={phone ? undefined : <View style={styles.badges}>{pills}</View>}
      footer={
        phone ? (
          <View style={styles.under}>
            {line ? (
              <Text variant="small" color="textSecondary">
                {line}
              </Text>
            ) : null}
            <View style={styles.badges}>
              {pills}
              {commission}
            </View>
          </View>
        ) : undefined
      }
      trailing={
        <View style={styles.trailing}>
          {/* No amount for logins that cannot see salaries: a manager saw "QAR 0.00" (fix list, 16 Nov). */}
          {can(role, 'viewPayroll') && (!locked('payroll') || s.base_salary_minor > 0) ? (
            <View style={styles.pay} testID={`staff-pay-${s.full_name}`}>
              <Text variant="small" color="textSecondary" align="end">
                {t('payroll.base')}
              </Text>
              <Text variant="bodyStrong" tabular testID={`staff-salary-${s.full_name}`}>
                {formatMoney(s.base_salary_minor)}
              </Text>
            </View>
          ) : null}
          {phone ? null : commission}
        </View>
      }
      chevron
      onPress={() => router.push({ pathname: '/staff/[id]', params: { id: s.employee_id } })}
    />
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  under: { flex: 1, minWidth: 0, gap: spacing.xs },
  trailing: { alignItems: 'flex-end', gap: 2 },
  pay: { alignItems: 'flex-end' },
});
