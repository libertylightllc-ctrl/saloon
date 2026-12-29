import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { phoneOk } from '@/lib/phone';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

/** The salon saved a number that can be called. */
export const canCall = (salon: { phone: string | null; country_code: string }) => Boolean(salon.phone && phoneOk(salon.phone, salon.country_code));

/** Your Booking (owner, 29 Dec 2026): the salon's number with Call and WhatsApp; nothing when it has not saved one. */
export function CallSalon({ salon, message, tooLate }: { salon: { phone: string | null; country_code: string }; message: string; tooLate?: string }) {
  const { t } = useTranslation();
  if (!canCall(salon) && !tooLate) return null;
  const whatsApp = canCall(salon) ? waNumber(salon.phone, dialCodeOf(salon.country_code)) : '';
  return (
    <Card variant="outlined" style={styles.card} testID="booking-contact">
      {tooLate ? <Text testID="booking-too-late">{tooLate}</Text> : null}
      {canCall(salon) ? (
        <>
          {/* A number reads from left to right in Arabic and Urdu too. */}
          <Text variant="bodyStrong" selectable tabular testID="booking-phone">
            {`\u2066${salon.phone!.trim()}\u2069`}
          </Text>
          <View style={styles.buttons}>
            <Button
              label={t('booking.call')}
              icon="phone"
              variant="outline"
              size="md"
              onPress={() => void Linking.openURL(`tel:${salon.phone!.replace(/[^\d+]/g, '')}`)}
              testID="booking-call"
            />
            {whatsApp ? (
              <Button
                label={t('branch.receiptModes.whatsapp')}
                icon="messageCircle"
                variant="outline"
                size="md"
                onPress={() => void Linking.openURL(`https://wa.me/${whatsApp}?text=${encodeURIComponent(message)}`)}
                testID="booking-whatsapp"
              />
            ) : null}
          </View>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
