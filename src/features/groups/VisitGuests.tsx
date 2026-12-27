/** The group a visit belongs to (Release 7 A-2): who booked, and each guest with their time and person. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { Appointment } from '@/features/queue/api';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { StatusPill, Text } from '@/ui';

import { useGuestGroup } from './api';
import { isGuestVisit } from './guests';

/** Each piece keeps its own direction: a name in Latin letters does not mix with an Arabic time beside it. */
export const ownWay = (text: string) => `\u2068${text}\u2069`;

/** On the row and the panel: one of a group, and one of a repeat. */
export function VisitBadges({ item }: { item: Appointment }) {
  const { t } = useTranslation();
  return (
    <>
      {isGuestVisit(item) ? <StatusPill tone="info" label={t('groups.badge')} /> : null}
      {item.series_id ? <StatusPill tone="info" label={t('repeat.badge')} /> : null}
    </>
  );
}

export function VisitGuests({ item }: { item: Appointment }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const group = useGuestGroup(item.branch_id, isGuestVisit(item) ? item.group_id : null).data;
  if (!group) return null;
  return (
    <View style={styles.stack} testID="visit-guests">
      <Text variant="bodyStrong">{t('groups.guests')}</Text>
      {group.customer_name ? <Text color="textSecondary">{t('groups.bookedBy', { name: group.customer_name })}</Text> : null}
      {group.guests.map((g) => (
        <View key={g.id} style={styles.row}>
          <Text weight={g.id === item.id ? 'semibold' : undefined} style={styles.flex}>
            {[g.name, dates.at(g.scheduled_at, business.timezone, 'HH:mm'), g.staff_name].filter((x) => x !== null).map(ownWay).join(' · ')}
          </Text>
          <StatusPill status={g.status} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
});
