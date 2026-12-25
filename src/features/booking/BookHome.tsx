/**
 * The booking page's home part (Release 4): the address and pin, the travel fee, and a WhatsApp request when the salon
 * can't take the visit online (outside its areas, a small order, or the map doesn't open).
 */
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AddressForm, draftInput } from '@/features/home/AddressForm';
import { addressText } from '@/features/home/address';
import type { Place } from '@/features/home/homeBooking';
import { MAP_AVAILABLE } from '@/features/home/map/MapView';
import { PinPicker } from '@/features/home/map/PinPicker';
import { useHomeText } from '@/features/home/useHomeText';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Card, FormError, SectionHeader, SegmentTabs, Text } from '@/ui';

import type { BookingPage } from './api';
import type { HomePart } from './useHomePart';

export function BookHome({
  page,
  part,
  services,
  currency,
}: {
  page: BookingPage;
  part: HomePart;
  /** The names picked, for the WhatsApp request. */
  services: string[];
  currency: CurrencyCode;
}) {
  const { t } = useTranslation();
  const country = page.salon.country_code;
  const text = useHomeText(country);
  const home = page.home!;
  const salon = { lat: Number(home.lat), lng: Number(home.lng) };
  const { answer, draft, stop } = part;
  const noMap = part.mapFailed || !MAP_AVAILABLE;
  const problem =
    stop === 'outside'
      ? t('homeVisits.online.outside')
      : stop === 'below' && answer?.inside
        ? t('homeVisits.quote.below', {
            amount: formatMoney(Number(answer.min_order_minor), currency),
          })
        : stop === 'pin' && noMap
          ? t('homeVisits.online.noMap')
          : null;
  return (
    <View style={styles.stack} testID="booking-home">
      <AddressForm
        country={country}
        value={draft}
        onChange={part.setDraft}
        testID="booking-address"
      >
        <PinPicker
          value={draft.pin}
          onChange={(pin) => part.setDraft({ ...draft, pin })}
          center={salon}
          zoom={10}
          salon={salon}
          areas={home.areas}
          label={t('homeVisits.online.pin')}
          hint={t('homeVisits.online.pinHint')}
          onFail={() => part.setMapFailed(true)}
          testID="booking-pin"
        />
        {/* Right under the map, where the pin was just dropped. */}
        <FormError error={part.quote.error} />
        {answer?.inside ? (
          <Card variant="tinted" testID="booking-travel-fee">
            <Text variant="bodyStrong">
              {`${t('homeVisits.travelFee')}: ${formatMoney(Number(answer.fee_minor), currency)}`}
            </Text>
            <Text variant="small" color="textSecondary">
              {t('homeVisits.quote.distance', { distance: text.distance(answer.distance_m) })}
            </Text>
          </Card>
        ) : null}
        {problem ? (
          <AskOnWhatsApp
            page={page}
            problem={problem}
            services={services}
            address={addressText({
              country_code: country,
              lines: draftInput(country, draft).lines ?? {},
            })}
          />
        ) : null}
      </AddressForm>
    </View>
  );
}

/** At The Salon or At Home, when the salon does both. */
export function PlacePicker({ part, onChange }: { part: HomePart; onChange: (place: Place) => void }) {
  const { t } = useTranslation();
  if (!part.offered || part.onlyHome) return null;
  return (
    <View style={styles.stack}>
      <SectionHeader title={t('homeVisits.online.place')} />
      <SegmentTabs<Place>
        items={[
          { key: 'salon', label: t('homeVisits.places.salon') },
          { key: 'home', label: t('homeVisits.places.home') },
        ]}
        value={part.place}
        onChange={onChange}
        testID="booking-place"
      />
    </View>
  );
}

function AskOnWhatsApp({
  page,
  problem,
  services,
  address,
}: {
  page: BookingPage;
  problem: string;
  services: string[];
  address: string;
}) {
  const { t } = useTranslation();
  const to = waNumber(page.salon.phone, dialCodeOf(page.salon.country_code));
  const message = [
    t('homeVisits.online.request', { salon: page.salon.business_name }),
    services.length ? services.join(', ') : null,
    address || null,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <Card variant="outlined" style={styles.card} testID="booking-home-ask">
      <Text>{problem}</Text>
      {to ? (
        <Button
          label={t('homeVisits.online.ask')}
          icon="messageCircle"
          variant="secondary"
          onPress={() =>
            void Linking.openURL(`https://wa.me/${to}?text=${encodeURIComponent(message)}`)
          }
          testID="booking-home-whatsapp"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: spacing.md },
});
