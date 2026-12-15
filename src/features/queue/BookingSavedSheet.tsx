import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { BottomSheet, Button, Text } from '@/ui';

import { SendBookingMessage } from './SendBookingMessage';

/**
 * After staff save a booking (Release 1): "Booking Saved", with Send On WhatsApp and Copy Message so the customer gets
 * the time and their private link to change or cancel. Shown only to logins that may see the customer's number.
 */
export function BookingSavedSheet({
  saved,
  onDone,
}: {
  saved: { id: string; name: string } | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={saved !== null} onClose={onDone} title={t('bookingMessage.savedTitle')}>
      {saved ? (
        <View style={styles.stack} testID="booking-saved">
          <Text color="textSecondary">{t('bookingMessage.savedHint', { name: saved.name })}</Text>
          <SendBookingMessage appointmentId={saved.id} kind="confirmed" />
          <Button label={t('common.done')} variant="ghost" onPress={onDone} testID="booking-saved-done" />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
