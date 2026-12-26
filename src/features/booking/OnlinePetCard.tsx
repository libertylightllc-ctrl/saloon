/** One pet on the booking page (Release 6): who it is, its size and coat, and its services at that size's price. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import type { Place } from '@/features/home/homeBooking';
import { COATS, KINDS, SIZES, weightIn, type Size } from '@/features/pets/petRules';
import type { CurrencyCode } from '@/lib/currencies';
import { spacing } from '@/theme';
import { Card, Chip, IconButton, Text, TextField } from '@/ui';

import type { BookingPage } from './api';
import { ServiceList } from './BookingPickers';
import { onlinePrice, withServices, type OnlinePet, type PetPageInfo } from './petApi';

export function OnlinePetCard({ pet, n, page, info, currency, place, onChange, onRemove }: {
  pet: OnlinePet;
  /** Its place on the page, from 1. */
  n: number;
  page: BookingPage;
  info: PetPageInfo;
  currency: CurrencyCode;
  /** At the salon, or at the customer's home (Release 6B): the services done there, at the price there. */
  place: Place;
  onChange: (patch: Partial<OnlinePet>) => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const known = pet.petId !== null;
  const limit = { small: info.small_max_g, medium: info.medium_max_g, large: info.large_max_g };
  const weight = (g: number) => `${weightIn(g, info.weight_unit)} ${info.weight_unit}`;
  const sizeText = (s: Size) => {
    const size = t(`pets.size.${s}`);
    if (pet.kind !== 'dog') return size;
    return s === 'giant' ? t('pets.online.over', { size, weight: weight(limit.large) }) : t('pets.online.upTo', { size, weight: weight(limit[s]) });
  };
  // Each service at this pet's own price, in the same list as every other salon's page.
  const priced = {
    ...page,
    services: page.services.map((s) => {
      const own = onlinePrice(s, pet, place);
      const minutes = own.minutes || null;
      return { ...s, price_minor: own.price, duration_min: minutes, home_price_minor: own.price, home_duration_min: minutes };
    }),
  };
  return (
    <Card variant="outlined" style={styles.card} testID={`online-pet-${n}`}>
      <View style={styles.head}>
        <Text variant="h4" style={styles.flex}>
          {known ? pet.name : t('pets.online.pet', { n })}
        </Text>
        {onRemove ? <IconButton icon="x" variant="plain" size={36} accessibilityLabel={t('common.remove')} onPress={onRemove} testID={`online-pet-remove-${n}`} /> : null}
      </View>
      {known ? null : (
        <>
          <TextField label={t('pets.fields.name')} value={pet.name} onChangeText={(name) => onChange({ name })} maxLength={40} testID={`online-name-${n}`} />
          <View style={styles.wrap}>
            {KINDS.map((k) => (
              <Chip key={k} label={t(`pets.kind.${k}`)} selected={pet.kind === k} onPress={() => onChange({ kind: k })} testID={`online-kind-${n}-${k}`} />
            ))}
          </View>
          <TextField label={t('pets.online.breed')} value={pet.breed} onChangeText={(breed) => onChange({ breed })} maxLength={60} testID={`online-breed-${n}`} />
        </>
      )}
      <Text variant="bodyStrong">{t('pets.fields.size')}</Text>
      <View style={styles.wrap}>
        {SIZES.map((s) => (
          <Chip key={s} label={sizeText(s)} selected={pet.size === s} onPress={() => onChange({ size: pet.size === s ? null : s })} testID={`online-size-${n}-${s}`} />
        ))}
      </View>
      <Text variant="bodyStrong">{t('pets.online.coat')}</Text>
      <View style={styles.wrap}>
        {COATS.map((c) => (
          <Chip key={c} label={t(`pets.coat.${c}`)} selected={pet.coat === c} onPress={() => onChange({ coat: pet.coat === c ? null : c })} testID={`online-coat-${n}-${c}`} />
        ))}
      </View>
      <View testID={`online-services-${n}`}>
        <ServiceList
          page={priced}
          currency={currency}
          place={place}
          picked={pet.serviceIds}
          onToggle={(id) => {
            const { serviceIds, addOnIds } = withServices(page, pet, pet.serviceIds.includes(id) ? pet.serviceIds.filter((x) => x !== id) : [...pet.serviceIds, id]);
            onChange({ serviceIds, addOnIds });
          }}
        />
      </View>
      <AddOnPicker
        services={page.services.filter((s) => pet.serviceIds.includes(s.id))}
        picked={pet.addOnIds}
        onChange={(addOnIds) => onChange({ addOnIds })}
        currency={currency}
        ask
        testID={`online-add-on-${n}`}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, alignItems: 'stretch' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
});
