/** The pets of an online booking (Release 6): the ones the salon knows (private link only), a card for each, and Another Pet. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Place } from '@/features/home/homeBooking';
import type { CurrencyCode } from '@/lib/currencies';
import { spacing } from '@/theme';
import { Button, Chip, SectionHeader, Text } from '@/ui';

import type { BookingPage } from './api';
import { OnlinePetCard } from './OnlinePetCard';
import { knownPet, MAX_PETS, type KnownPet, type OnlinePet, type PetPageInfo } from './petApi';

export function OnlinePets({ page, info, currency, place, known, pets, onAdd, onChange, onTyped }: {
  page: BookingPage;
  info: PetPageInfo;
  currency: CurrencyCode;
  place: Place;
  known: KnownPet[];
  pets: OnlinePet[];
  onAdd: () => void;
  /** Something that changes the time or the price. */
  onChange: (pets: OnlinePet[]) => void;
  /** A name or a breed: the time stays. */
  onTyped: (pets: OnlinePet[]) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('pets.online.title')} />
      {page.salon.tax_added ? (
        <Text variant="small" color="textSecondary">
          {t('booking.taxAdded', { tax: page.salon.tax_name })}
        </Text>
      ) : null}
      {known.length ? (
        <View style={styles.wrap}>
          {known.map((k) => {
            const on = pets.some((p) => p.petId === k.id);
            return (
              <Chip
                key={k.id}
                icon="paw"
                label={k.name}
                selected={on}
                onPress={() => (on ? onChange(pets.filter((p) => p.petId !== k.id)) : pets.length < MAX_PETS && onChange([...pets, knownPet(k)]))}
                testID={`online-known-${k.name}`}
              />
            );
          })}
        </View>
      ) : null}
      {pets.map((p, i) => (
        <OnlinePetCard
          key={p.key}
          pet={p}
          n={i + 1}
          page={page}
          info={info}
          currency={currency}
          place={place}
          onChange={(patch) => {
            const next = pets.map((x) => (x.key === p.key ? { ...x, ...patch } : x));
            if ('name' in patch || 'breed' in patch) onTyped(next);
            else onChange(next);
          }}
          onRemove={pets.length > 1 || known.length ? () => onChange(pets.filter((x) => x.key !== p.key)) : undefined}
        />
      ))}
      {pets.length < MAX_PETS ? <Button label={t('pets.online.another')} icon="plus" variant="secondary" onPress={onAdd} testID="online-add-pet" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
