import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { CountryFinder } from './CountryFinder';
import { otherCardCountry, useSalonPlans, useSetPriceCountry } from './plansApi';

/** The country a salon's price follows (locked for the owner after the first payment): only a platform owner changes it. */
export function PriceCountry({ salon }: { salon: AdminSalon }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const plans = useSalonPlans();
  const set = useSetPriceCountry();
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const p = plans.data?.get(salon.business_id);
  if (!p) return null;
  const name = (code: string) => countryName(code, i18n.language);
  return (
    <View style={styles.box} testID="console-price-country">
      <Text variant="bodyStrong">{t('console.priceCountry.title')}</Text>
      <Text>
        {t(
          p.price_list === 'lower' ? 'console.priceCountry.lower' : 'console.priceCountry.standard',
          { country: name(p.price_country) },
        )}
      </Text>
      {otherCardCountry(p) ? (
        <Text testID="console-card-country">
          {t('console.priceCountry.card', { country: name(p.card_country!) })}
        </Text>
      ) : null}
      {open ? (
        <>
          <CountryFinder
            label={t('console.plansCard.findCountry')}
            value={country}
            onChange={setCountry}
            testID="price-country-find"
          />
          <Text variant="small" color="textSecondary">
            {t('console.priceCountry.hint')}
          </Text>
          <TextField
            label={t('console.prices.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
            testID="price-country-reason"
          />
          <FormError error={set.error} />
          <View style={styles.row}>
            <Button
              label={t('console.priceCountry.save')}
              size="md"
              disabled={!country || country === p.price_country || reason.trim().length < 3}
              loading={set.isPending}
              onPress={() =>
                set.mutate(
                  { business: salon.business_id, country: country!, reason },
                  {
                    onSuccess: () => {
                      toast(t('console.priceCountry.saved'));
                      setOpen(false);
                      setReason('');
                    },
                  },
                )
              }
              testID="price-country-save"
            />
            <Button
              label={t('common.cancel')}
              size="md"
              variant="ghost"
              onPress={() => setOpen(false)}
              testID="price-country-cancel"
            />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <Button
            label={t('console.priceCountry.change')}
            variant="outline"
            size="sm"
            onPress={() => setOpen(true)}
            testID="price-country-change"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
