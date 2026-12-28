import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { errorCode } from '@/lib/errors';
import { phoneOk } from '@/lib/phone';
import { spacing } from '@/theme';
import { Button, FormError } from '@/ui';

import type { BookingSalon } from './api';

/** What went wrong with a booking; with a Call button where the only way on is to call the salon. */
export function BookingError({ error, currency, salon }: { error: unknown; currency: CurrencyCode; salon: Pick<BookingSalon, 'phone' | 'country_code'> }) {
  const { t } = useTranslation();
  const call = Boolean(error) && errorCode(error) === 'please_call' && salon.phone && phoneOk(salon.phone, salon.country_code) ? salon.phone : null;
  if (!error) return null;
  return (
    <View style={styles.box}>
      <FormError error={error} currency={currency} />
      {call ? (
        <Button label={t('booking.call')} icon="phone" onPress={() => void Linking.openURL(`tel:${call.replace(/[^\d+]/g, '')}`)} testID="booking-please-call" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: spacing.md } });
