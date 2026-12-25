/** A pet service's price and minutes for each size, and what a coat adds. An empty size costs the usual price. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { COATS, SIZES } from '@/features/pets/petRules';
import { WholeField } from '@/features/prepaid/fields';
import { spacing } from '@/theme';
import { Card, MoneyInput, Text } from '@/ui';

import { halfFilled, type PetPrices } from './petPrices';

export function PetPriceFields({ value, onChange, showMissing, atHome = false }: {
  value: PetPrices;
  onChange: (value: PetPrices) => void;
  showMissing: boolean;
  /** Also done at home: each size may have its own price and time there. */
  atHome?: boolean;
}) {
  const { t } = useTranslation();
  const half = showMissing ? halfFilled(value) : [];
  return (
    <View style={styles.stack} testID="pet-prices">
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('pets.prices.title')}</Text>
        <Text variant="small" color="textSecondary">
          {t(atHome ? 'pets.prices.homeHint' : 'pets.prices.hint')}
        </Text>
      </View>
      {SIZES.map((size) => {
        const row = value.sizes[size];
        const set = (change: Partial<typeof row>) => onChange({ ...value, sizes: { ...value.sizes, [size]: { ...row, ...change } } });
        return (
          <Card key={size} variant="outlined" style={styles.card}>
            <Text variant="bodyStrong">{t(`pets.size.${size}`)}</Text>
            <View style={styles.pair}>
              <View style={styles.money}>
                <MoneyInput label={t('services.fields.price')} value={row.price_minor} onChange={(price_minor) => set({ price_minor })} testID={`size-price-${size}`} />
              </View>
              <View style={styles.flex}>
                <WholeField label={t('pets.prices.minutes')} value={row.duration_min} min={5} max={600} onChange={(duration_min) => set({ duration_min })} testID={`size-minutes-${size}`} />
              </View>
            </View>
            {atHome ? (
              <View style={styles.pair}>
                <View style={styles.money}>
                  <MoneyInput label={t('pets.prices.homePrice')} value={row.home_price_minor} onChange={(home_price_minor) => set({ home_price_minor })} testID={`size-home-price-${size}`} />
                </View>
                <View style={styles.flex}>
                  <WholeField label={t('pets.prices.homeMinutes')} value={row.home_duration_min} min={5} max={600} onChange={(home_duration_min) => set({ home_duration_min })} testID={`size-home-minutes-${size}`} />
                </View>
              </View>
            ) : null}
            {half.includes(size) ? (
              <Text variant="small" color="primaryText" accessibilityLiveRegion="polite">
                {t('pets.prices.both')}
              </Text>
            ) : null}
          </Card>
        );
      })}
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('pets.prices.coatTitle')}</Text>
        <Text variant="small" color="textSecondary">
          {t('pets.prices.coatHint')}
        </Text>
      </View>
      {COATS.map((coat) => {
        const row = value.coats[coat];
        const set = (change: Partial<typeof row>) => onChange({ ...value, coats: { ...value.coats, [coat]: { ...row, ...change } } });
        return (
          <Card key={coat} variant="outlined" style={styles.card}>
            <Text variant="bodyStrong">{t(`pets.coat.${coat}`)}</Text>
            <View style={styles.pair}>
              <View style={styles.money}>
                <MoneyInput label={t('pets.prices.extra')} value={row.extra_minor} onChange={(extra_minor) => set({ extra_minor })} testID={`coat-extra-${coat}`} />
              </View>
              <View style={styles.flex}>
                <WholeField label={t('pets.prices.extraMinutes')} value={row.extra_min} min={0} max={240} onChange={(extra_min) => set({ extra_min })} testID={`coat-minutes-${coat}`} />
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  head: { gap: 2 },
  card: { gap: spacing.sm, alignItems: 'stretch' },
  // Inputs line up even when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  // An amount needs more room than minutes on a narrow phone.
  money: { flex: 1.5, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
});
