import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { semantic, spacing } from '@/theme';
import { Button, Icon, Skeleton, Text, useToast } from '@/ui';

import { autoKind, inSentence, type MessageKind } from './bookingMessage';
import { copyMessage, messageFor, messageNumber, useBookingMessage, useSendBookingMessage } from './messageApi';

/**
 * "Send On WhatsApp" and "Copy Message" for one booking (Release 1): after saving, in the booking's details, and
 * after a move (kind 'changed'). No number: the button is greyed out with "Add a phone number to send on WhatsApp".
 * A login that may not see the customer's number (a stylist, unless the owner allows it) sees none of this.
 */
export function SendBookingMessage({
  appointmentId,
  kind: asked,
  label,
}: {
  appointmentId: string;
  /** 'auto' in a booking's details: the confirmation, or a reminder when it is near or already confirmed. */
  kind: MessageKind | 'auto';
  /** The send button's words, e.g. "Tell The Customer On WhatsApp" after a move. */
  label?: string;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const message = useBookingMessage(appointmentId);
  const { send, log } = useSendBookingMessage(branch.id);

  if (message.isPending) return <Skeleton height={48} />;
  const ctx = message.data;
  if (!ctx || ctx.phone_hidden || !(asked === 'ready' ? ['waiting', 'in_progress', 'completed'] : [asked === 'cancelled' || asked === 'declined' ? 'cancelled' : 'booked']).includes(ctx.status)) return null;
  const to = messageNumber(ctx);
  // A booking the salon's own hours no longer fit: the message asks for another time.
  const kind = asked === 'auto' ? (ctx.hours_problem ? 'hours' : autoKind(ctx, new Date())) : asked;
  const sent = ctx.last_sent;

  return (
    <View style={styles.stack} testID="booking-message">
      <View style={styles.row}>
        <View style={styles.grow}>
          <Button
            label={label ?? t('sale.sendWhatsApp')}
            icon="messageCircle"
            disabled={!to}
            loading={log.isPending}
            onPress={() => send(ctx, kind)}
            testID="booking-send-whatsapp"
          />
        </View>
        <Button
          label={t('bookingMessage.copy')}
          icon="copy"
          variant="secondary"
          onPress={() => {
            void copyMessage(messageFor(ctx, kind)).then((how) => {
              if (how === 'copied') toast(t('bookingMessage.copied'));
            });
          }}
          testID="booking-copy-message"
        />
      </View>
      {!to ? (
        <Text variant="small" color="textSecondary" testID="booking-no-phone">
          {t('bookingMessage.noPhone')}
        </Text>
      ) : null}
      {sent ? (
        <View style={styles.sent} testID="booking-sent">
          <Icon name="check" size={14} color={semantic.success.pressed} />
          <Text variant="small" color="textSecondary">
            {sent.sent_by
              ? t('bookingMessage.sentBy', { when: inSentence(dates.when(sent.sent_at, business.timezone), i18n.language), name: sent.sent_by })
              : t('bookingMessage.sent', { time: inSentence(dates.when(sent.sent_at, business.timezone), i18n.language) })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, minWidth: 180 },
  sent: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
