import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { countryName, dialCodeOf } from '@/lib/countries';
import { spacing } from '@/theme';
import { Button, Chip, FormError, Text, TextField, useToast } from '@/ui';

import { CountryFinder } from './CountryFinder';
import { useSetLowerCountry, type LowerCountry } from './plansApi';

/** The lower-price countries: tap one to take it off, or add one; both need a reason. */
export function LowerCountries({ countries }: { countries: LowerCountry[] }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const set = useSetLowerCountry();
  const [change, setChange] = useState<{ code: string | null; included: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const on = countries.filter((c) => c.included);
  const name = (code: string) => countryName(code, i18n.language);
  const dial = change?.code
    ? (countries.find((c) => c.code === change.code)?.dial ?? dialCodeOf(change.code))
    : '';
  const already = Boolean(change?.included && on.some((c) => c.code === change.code));
  const close = () => {
    setChange(null);
    setReason('');
    set.reset();
  };
  return (
    <View style={styles.box} testID="console-lower-countries">
      <Text variant="bodyStrong">{t('console.plansCard.countries', { count: on.length })}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.plansCard.countriesHint')}
      </Text>
      <View style={styles.wrap}>
        {on.map((c) => (
          <Chip
            key={c.code}
            label={name(c.code)}
            selected={change?.code === c.code && !change.included}
            onPress={() => setChange({ code: c.code, included: false })}
            testID={`lower-country-${c.code}`}
          />
        ))}
      </View>
      {change ? (
        <>
          {change.included ? (
            <CountryFinder
              label={t('console.plansCard.findCountry')}
              value={change.code}
              onChange={(code) => setChange({ code, included: true })}
              testID="lower-country-find"
            />
          ) : (
            <Text>{t('console.plansCard.takeOff', { country: name(change.code!) })}</Text>
          )}
          <TextField
            label={t('console.prices.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
            testID="lower-country-reason"
          />
          <FormError error={set.error} />
          <View style={styles.wrap}>
            <Button
              label={t(
                change.included
                  ? 'console.plansCard.addCountry'
                  : 'console.plansCard.removeCountry',
              )}
              size="md"
              disabled={!change.code || !dial || already || reason.trim().length < 3}
              loading={set.isPending}
              onPress={() =>
                set.mutate(
                  { code: change.code!, dial, included: change.included, reason },
                  {
                    onSuccess: () => {
                      toast(t('console.plansCard.saved'));
                      close();
                    },
                  },
                )
              }
              testID="lower-country-save"
            />
            <Button
              label={t('common.cancel')}
              size="md"
              variant="ghost"
              onPress={close}
              testID="lower-country-cancel"
            />
          </View>
        </>
      ) : (
        <View style={styles.wrap}>
          <Button
            label={t('console.plansCard.addCountry')}
            icon="plus"
            variant="outline"
            size="sm"
            onPress={() => setChange({ code: null, included: true })}
            testID="lower-country-add"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
