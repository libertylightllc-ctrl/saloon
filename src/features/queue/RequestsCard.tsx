/**
 * Booking Requests (Release 7): with Approve Bookings First on, every online booking still waiting for the salon, whatever
 * its day, with Confirm and Decline. Pets or guests booked together are one request, in the name of who booked. Gone when nothing waits.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useGuestGroup } from '@/features/groups/api';
import { isGuestVisit } from '@/features/groups/guests';
import { ownWay } from '@/features/groups/VisitGuests';
import { formatMoney, sum } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, Text } from '@/ui';

import { useBookingRequests, type Appointment } from './api';
import { visitPrice, visitServices } from './visitServices';

export type OnAnswer = (item: Appointment, yes: boolean) => void;

export function RequestsCard({ onAnswer, busyId }: { onAnswer: OnAnswer; busyId: string | null }) {
  const { t } = useTranslation();
  const { branch, role } = useWorkspace();
  const rows = useBookingRequests(branch.id, role !== 'staff').data ?? [];
  const requests = rows.filter((a, i) => !a.group_id || rows.findIndex((x) => x.group_id === a.group_id) === i);
  if (!requests.length) return null;
  return (
    <View style={styles.list} testID="booking-requests">
      <SectionHeader title={t('requests.title', { count: requests.length })} />
      {requests.map((a) => (
        <RequestCard key={a.id} item={a} all={a.group_id ? rows.filter((x) => x.group_id === a.group_id) : [a]} onAnswer={onAnswer} busy={busyId === a.id} />
      ))}
    </View>
  );
}

function RequestCard({ item, all, onAnswer, busy }: { item: Appointment; all: Appointment[]; onAnswer: OnAnswer; busy: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const group = useGuestGroup(item.branch_id, isGuestVisit(item) ? item.group_id : null).data;
  const name = item.customer_name ?? t('queue.guest');
  return (
    <Card variant="outlined" style={styles.card} testID={`request-${name}`}>
      <Text variant="h4">{group?.customer_name ? `${ownWay(group.customer_name)} ${ownWay(`+${group.guests.length - 1}`)}` : name}</Text>
      <Text weight="semibold">{dates.at(item.scheduled_at, business.timezone, 'EEE d MMM · HH:mm')}</Text>
      {all.map((a) => (
        <Text key={a.id} color="textSecondary">
          {[a.pets?.name ?? (isGuestVisit(a) ? a.customer_name : null), visitServices(a).join(' + '), a.employees?.full_name].filter(Boolean).join(' · ')}
        </Text>
      ))}
      <Text color="textSecondary">{formatMoney(sum(all.map(visitPrice)))}</Text>
      {item.approval_until ? (
        <Text variant="small" color="textSecondary">
          {t('requests.until', { when: dates.at(item.approval_until, business.timezone, 'EEE d MMM · HH:mm') })}
        </Text>
      ) : null}
      <AnswerButtons item={item} onAnswer={onAnswer} busy={busy} />
    </Card>
  );
}

/** Confirm and Decline: on the card, in the visit beside the list and in the "…" menu. */
export function AnswerButtons({ item, onAnswer, busy }: { item: Appointment; onAnswer: OnAnswer; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.buttons}>
      <View style={styles.grow}>
        <Button label={t('requests.confirm')} icon="check" size="md" loading={busy} onPress={() => onAnswer(item, true)} testID="request-confirm" />
      </View>
      <View style={styles.grow}>
        <Button label={t('requests.decline')} icon="x" size="md" variant="outline" disabled={busy} onPress={() => onAnswer(item, false)} testID="request-decline" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.xs, alignItems: 'stretch' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.sm },
  grow: { flexGrow: 1, minWidth: 120 },
});
