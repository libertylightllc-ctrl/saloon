/** Where a home visit is: the address and its note, the distance and the fee, and Directions in the maps app chosen. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Button, Icon, Text } from '@/ui';

import { addressText, type Address } from './address';
import { directionsUrl } from './links';
import { useHomeText } from './useHomeText';

export interface PlaceOfVisit {
  address: Address;
  lat: number | null;
  lng: number | null;
  distance_m: number | null;
  fee_minor: number;
}

export function VisitPlace({
  place,
  directions = true,
}: {
  place: PlaceOfVisit;
  directions?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { business } = useWorkspace();
  const { distance } = useHomeText(business.country_code);
  const address = addressText(place.address);
  const to = {
    lat: place.lat === null ? null : Number(place.lat),
    lng: place.lng === null ? null : Number(place.lng),
    address: place.address,
  };
  const google = directionsUrl('google', to);
  const apple = directionsUrl('apple', to);
  return (
    <View style={styles.stack} testID="visit-place">
      <View style={styles.row}>
        <Icon name="mapPin" size={16} color={theme.colors.textSecondary} />
        <Text style={styles.flex} testID="visit-address">
          {address || t('homeVisits.address.gone')}
        </Text>
      </View>
      {place.address.note ? (
        <Text variant="small" color="textSecondary">
          {place.address.note}
        </Text>
      ) : null}
      <Text variant="small" color="textSecondary">
        {[
          place.distance_m === null
            ? null
            : t('homeVisits.quote.distance', { distance: distance(place.distance_m) }),
          `${t('homeVisits.travelFee')}: ${formatMoney(Number(place.fee_minor))}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {directions && google && apple ? (
        <View style={styles.wrap}>
          <Button
            label={t('homeVisits.directions.google')}
            icon="navigation"
            size="sm"
            variant="secondary"
            href={google}
            external
            testID="directions-google"
          />
          <Button
            label={t('homeVisits.directions.apple')}
            icon="navigation"
            size="sm"
            variant="secondary"
            href={apple}
            external
            testID="directions-apple"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
});
