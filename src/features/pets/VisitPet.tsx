/** The pet of a visit, for the groomer (Release 6): what it is, its warnings, and where it is in its day. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Appointment } from '@/features/queue/api';
import { spacing } from '@/theme';
import { StatusPill, Text } from '@/ui';

/** "Rex · Sara Karim": the pet first, as the groomer looks for it. */
export const visitName = (item: Pick<Appointment, 'pets' | 'customer_name'>, guest: string): string =>
  [item.pets?.name, item.customer_name ?? guest].filter(Boolean).join(' · ');

export function PetBadges({ item }: { item: Appointment }) {
  const { t } = useTranslation();
  return (
    <>
      {(item.pets?.warnings ?? []).map((w) => (
        <StatusPill key={w} tone="warning" label={w} />
      ))}
      {item.picked_up_at ? (
        <StatusPill tone="info" label={t('pets.steps.pickedUp')} />
      ) : item.ready_at ? (
        <StatusPill tone="success" label={t('pets.steps.ready')} />
      ) : null}
    </>
  );
}

export function VisitPet({ item }: { item: Appointment }) {
  const { t } = useTranslation();
  const pet = item.pets;
  if (!pet && !item.pet_size) return null;
  const line = [
    pet ? t(`pets.kind.${pet.kind}`) : null,
    pet?.breed,
    item.pet_size ? t(`pets.size.${item.pet_size}`) : null,
    item.pet_coat ? t(`pets.coat.${item.pet_coat}`) : null,
  ].filter(Boolean);
  return (
    <View style={styles.stack} testID="visit-pet">
      <Text variant="bodyStrong">{pet?.name ?? t('pets.visit.guest')}</Text>
      <Text color="textSecondary">{line.join(' · ')}</Text>
      {pet?.allergies ? <Text>{`${t('pets.fields.allergies')}: ${pet.allergies}`}</Text> : null}
      {pet?.notes ? <Text>{pet.notes}</Text> : null}
      {item.let_in_reason ? <Text color="textSecondary">{t('pets.arrive.letIn', { reason: item.let_in_reason })}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 2, paddingVertical: spacing.xs } });
