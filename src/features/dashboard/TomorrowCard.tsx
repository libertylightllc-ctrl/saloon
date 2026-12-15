import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { messageNumber, useBookingMessage, useSendBookingMessage, useTomorrowBookings, type TomorrowBooking } from '@/features/queue/messageApi';
import { useDates } from '@/lib/useDates';
import { can } from '@/lib/permissions';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Card, Icon, SectionHeader, Text } from '@/ui';

const SHOWN = 5;

/**
 * Home → "Tomorrow's Bookings" (Release 1): each booking with "Send Reminder" (WhatsApp from this phone), and a tick
 * with the time once someone sent it. Hidden when nothing is booked; five at most, then "See All" (decision 6).
 */
export function TomorrowCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch, role, rules } = useWorkspace();
  const sends = can(role, 'customerContacts', rules);
  const list = useTomorrowBookings(branch.id, can(role, 'viewQueue', rules));
  const rows = list.data ?? [];
  if (rows.length === 0) return null;
  const sent = rows.filter((r) => r.sent_at).length;

  return (
    <View style={styles.block} testID="home-tomorrow">
      <SectionHeader
        title={t('home.tomorrow.title')}
        actionLabel={rows.length > SHOWN ? t('home.tomorrow.seeAll') : undefined}
        onAction={() => router.push({ pathname: '/queue', params: { day: 'tomorrow' } })}
      />
      <Card style={styles.card}>
        <Text variant="small" color="textSecondary" testID="home-tomorrow-progress">
          {t('home.tomorrow.progress', { sent, total: rows.length })}
        </Text>
        {rows.slice(0, SHOWN).map((row) => (
          <Row key={row.id} row={row} sends={sends} />
        ))}
      </Card>
    </View>
  );
}

function Row({ row, sends }: { row: TomorrowBooking; sends: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const message = useBookingMessage(sends && row.has_phone ? row.id : null);
  const { send } = useSendBookingMessage(branch.id);
  const ctx = message.data;
  const ready = ctx ? messageNumber(ctx) !== '' : false;
  const line = [row.services, row.staff_name].filter(Boolean).join(' · ');

  return (
    <View style={[styles.row, { borderTopColor: theme.colors.divider }]} testID={`tomorrow-${row.id}`}>
      <Text weight="semibold" tabular style={styles.time}>
        {dates.at(row.scheduled_at, business.timezone, 'HH:mm')}
      </Text>
      <View style={styles.flex}>
        <Text weight="medium" numberOfLines={1}>
          {row.customer_name ?? t('queue.guest')}
        </Text>
        {line ? (
          <Text variant="small" color="textSecondary" numberOfLines={1}>
            {line}
          </Text>
        ) : null}
        {sends && !row.has_phone ? (
          <Text variant="small" color="textSecondary">
            {t('bookingMessage.noPhone')}
          </Text>
        ) : null}
      </View>
      {row.sent_at ? (
        <View style={styles.sent} testID={`tomorrow-sent-${row.id}`}>
          <Icon name="circleCheck" size={16} color={semantic.success.pressed} />
          <Text variant="small" color="textSecondary">
            {t('bookingMessage.sent', { time: dates.at(row.sent_at, business.timezone, 'HH:mm') })}
          </Text>
        </View>
      ) : null}
      {sends ? (
        <Button
          label={t('home.tomorrow.send')}
          icon="messageCircle"
          size="sm"
          variant={row.sent_at ? 'ghost' : 'secondary'}
          disabled={!ready}
          onPress={() => ctx && send(ctx, 'reminder')}
          testID={`tomorrow-send-${row.id}`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  card: { gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
  },
  time: { minWidth: 56 },
  flex: { flex: 1, minWidth: 140 },
  sent: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
