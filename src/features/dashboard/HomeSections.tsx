import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useActivityText } from '@/features/activity/activityText';
import { useWorkspace } from '@/features/auth/session';
import { formatDuration } from '@/lib/duration';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Avatar, ListRow, SectionHeader, StatusPill, Text, type StatusKey } from '@/ui';

import type { Dashboard } from './api';

type StaffPerson = NonNullable<Dashboard['staff_today']>[number];

/**
 * What someone is doing now, from the roster and the clock (owner's app check A5): "Day off", "Not in yet", then
 * "Late · not in", then "Absent" for a shift nobody clocked in to; "On shift", "With client". "Available" is left for
 * someone with no roster at all who has not clocked in (a salon that does not use rosters).
 */
export function staffPill(person: Pick<StaffPerson, 'busy' | 'status'>, t: TFunction): { status: StatusKey; label: string } {
  if (person.busy) return { status: 'in_progress', label: t('home.staffState.with_client') };
  switch (person.status ?? 'available') {
    case 'on_shift':
      return { status: 'completed', label: t('home.staffState.on_shift') };
    case 'on_break':
      return { status: 'pending_approval', label: t('attendance.status.on_break') };
    case 'done':
      return { status: 'cancelled', label: t('attendance.status.done') };
    case 'not_in':
      return { status: 'waiting', label: t('attendance.status.not_in') };
    case 'late_not_in':
      return { status: 'overdue', label: t('attendance.status.late_not_in') };
    case 'absent':
      return { status: 'expired', label: t('attendance.status.absent') };
    case 'off':
      return { status: 'cancelled', label: t('attendance.status.off') };
    case 'on_leave':
      return { status: 'cancelled', label: t('attendance.status.on_leave') };
    default:
      return { status: 'completed', label: t('home.staffState.available') };
  }
}

export function StaffToday({ data }: { data: Dashboard }) {
  const { t, i18n } = useTranslation();
  const staff = data.staff_today ?? [];
  if (staff.length === 0) return null;
  return (
    <View style={styles.block}>
      <SectionHeader title={t('home.staffToday')} />
      {staff.map((person) => (
        <ListRow
          key={person.employee_id}
          testID={`home-staff-${person.name}`}
          title={person.name}
          leading={<Avatar name={person.name} color={person.colour ?? undefined} size={44} />}
          meta={[
            t('home.staffLine', { services: t('home.servicesCount', { count: Number(person.services) }), sales: labelled(t('sales.title'), formatMoney(person.sales_minor), i18n.language) }),
            ...(person.late_minutes ? [t('attendance.lateBy', { time: formatDuration(t, person.late_minutes) })] : []),
          ]}
          trailing={
            <>
              {person.commission_minor !== null ? (
                <View style={styles.named}>
                  <Text variant="small" color="textSecondary">
                    {t('commission.title')}
                  </Text>
                  <Text variant="bodyStrong" weight="semibold" tabular>
                    {formatMoney(person.commission_minor)}
                  </Text>
                </View>
              ) : null}
              <StatusPill {...staffPill(person, t)} />
            </>
          }
        />
      ))}
    </View>
  );
}

export function RecentActivity({ data }: { data: Dashboard }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const activityText = useActivityText();
  const { business, role } = useWorkspace();
  const router = useRouter();
  const items = data.activity ?? [];
  if (items.length === 0) return null;
  return (
    <View style={styles.block}>
      <SectionHeader
        title={t('home.recentActivity')}
        actionLabel={can(role, 'viewAccounting') ? t('home.viewAuditTrail') : undefined}
        onAction={can(role, 'viewAccounting') ? () => router.push({ pathname: '/accounts', params: { tab: 'history' } }) : undefined}
      />
      {items.map((item, i) => (
        <View key={`${item.at}-${i}`} style={styles.activity} testID="activity-row">
          <Avatar name={item.actor ?? '—'} size={32} />
          <Text variant="small" style={styles.flex}>
            {item.actor ? labelled(item.actor, activityText(item.summary), i18n.language) : activityText(item.summary)}
          </Text>
          <Text variant="small" color="textSecondary" tabular>
            {dates.when(item.at, business.timezone)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  flex: { flex: 1 },
  named: { alignItems: 'flex-end' },
  activity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
