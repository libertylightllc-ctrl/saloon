/**
 * Where a service is done (Release 4): At Salon, At Home or Both, with its own price and time at home when they differ.
 * Shown once the branch uses Home Service, or for a service that already is at home.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Service, ServicePlace } from '@/features/catalog/api';
import { useHomeSettings } from '@/features/home/api';
import { Choice, Field } from '@/features/leave/parts';
import { useLocked } from '@/features/plan/locks';
import { WholeField } from '@/features/prepaid/fields';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { MoneyInput } from '@/ui';

export interface ServiceHome {
  place: ServicePlace;
  home_price_minor: number | null;
  home_duration_min: number | null;
}

const PLACES: ServicePlace[] = ['salon', 'home', 'both'];

export const homeOf = (service: Service | undefined): ServiceHome => ({
  place: service?.place ?? 'salon',
  home_price_minor: service?.home_price_minor ?? null,
  home_duration_min: service?.home_duration_min ?? null,
});

/** Whether the form asks; what it asks is sent only then. */
export function useAsksHome(service: Service | undefined): boolean {
  const home = useHomeSettings();
  const locked = useLocked()('home_service');
  return !locked && (home.on || (service?.place ?? 'salon') !== 'salon');
}

export function HomeServiceFields({
  value,
  onChange,
  price,
}: {
  value: ServiceHome;
  onChange: (value: ServiceHome) => void;
  /** The usual price: what is charged at home while no other price is given. */
  price: number | undefined;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <Field label={t('homeVisits.service.where')}>
        <Choice<ServicePlace>
          options={PLACES.map((key) => ({ key, label: t(`homeVisits.places.${key}`) }))}
          value={value.place}
          onChange={(place) => onChange({ ...value, place })}
          testID="service-place"
        />
      </Field>
      {value.place === 'salon' ? null : (
        <>
          <MoneyInput
            label={t('homeVisits.service.price')}
            hint={
              price
                ? t('homeVisits.service.priceHint', { amount: formatMoney(price) })
                : t('homeVisits.service.sameWhenEmpty')
            }
            value={value.home_price_minor}
            onChange={(home_price_minor) => onChange({ ...value, home_price_minor })}
            testID="service-home-price"
          />
          <WholeField
            label={t('homeVisits.service.minutes')}
            hint={t('homeVisits.service.minutesHint')}
            value={value.home_duration_min}
            min={5}
            max={600}
            onChange={(home_duration_min) => onChange({ ...value, home_duration_min })}
            testID="service-home-minutes"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
