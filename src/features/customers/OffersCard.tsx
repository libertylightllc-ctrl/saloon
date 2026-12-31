/** On a customer's page: did they say yes to offers, on which day, and one tap to stop. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text, useToast } from '@/ui';

import { offersState, useMemberName, useOffersDay, useSetOffers, type Offers } from './offers';

export function OffersCard({ customer }: { customer: Offers & { id: string; offers_yes_by: string | null } }) {
  const on = useOffersDay();
  return on ? <Shown customer={customer} /> : null;
}

function Shown({ customer }: { customer: Offers & { id: string; offers_yes_by: string | null } }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const set = useSetOffers(customer.id);
  const state = offersState(customer);
  const by = useMemberName(state === 'yes' ? customer.offers_yes_by : null);
  const day = (d: string) => dates.day(d, 'd MMMM yyyy');
  const line =
    state === 'yes'
      ? [t('customers.offers.yes', { date: day(customer.offers_yes_on!) }), by ? t('customers.offers.by', { name: by }) : null].filter(Boolean).join(' · ')
      : state === 'stopped'
        ? t('customers.offers.stopped', { date: day(customer.offers_stopped_on!) })
        : t('customers.offers.notAsked');
  return (
    <Card variant="outlined" style={styles.card} testID="customer-offers">
      <Text variant="bodyStrong">{t('customers.offers.title')}</Text>
      <Text color="textSecondary" testID="customer-offers-line">
        {line}
      </Text>
      <FormError error={set.error} />
      <View style={styles.row}>
        <Button
          label={t(state === 'yes' ? 'customers.offers.stop' : 'customers.offers.say')}
          size="md"
          variant="outline"
          loading={set.isPending}
          onPress={() => set.mutate(state !== 'yes', { onSuccess: () => toast(t(state === 'yes' ? 'customers.offers.stoppedToast' : 'customers.offers.savedToast')) })}
          testID={state === 'yes' ? 'offers-stop' : 'offers-yes'}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row' },
});
