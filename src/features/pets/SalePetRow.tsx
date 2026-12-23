/** Quick Sale at a pet salon (Release 6): which pet the next service is for; with nobody chosen, its size. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import { Chip, SwitchRow, Text } from '@/ui';

import { useCustomerPets } from './api';
import { petOfVisit, type SalePet, type usePetSale } from './petSale';
import { SIZES } from './petRules';

export function SalePetRow({ state, customerId, pet, onPet }: {
  state: ReturnType<typeof usePetSale>;
  customerId: string | null;
  pet: SalePet | null;
  onPet: (pet: SalePet | null) => void;
}) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const booked = state.visits.length > 0;
  const own = useCustomerPets(business.id, customerId ?? '', !booked && customerId !== null);
  const pets: SalePet[] = booked
    ? state.visits.map(petOfVisit)
    : customerId
      ? (own.data ?? []).filter((p) => p.gone_at === null).map((p) => ({ key: p.id, name: p.name, petId: p.id, size: p.size, coat: p.coat, appointmentId: null }))
      : [];
  const sizes: SalePet[] = booked ? [] : SIZES.map((size) => ({ key: size, name: null, petId: null, size, coat: null, appointmentId: null }));
  return (
    <View style={styles.stack} testID="sale-pets">
      {state.others.length ? (
        <SwitchRow
          label={t('pets.sale.together')}
          hint={state.others.map((a) => a.pets?.name).filter(Boolean).join(', ')}
          value={!state.alone}
          onChange={(v) => state.setAlone(!v)}
          testID="sale-together"
        />
      ) : null}
      <Text variant="bodyStrong">{t('pets.sale.for')}</Text>
      <View style={styles.wrap}>
        {pets.map((p) => (
          <Chip key={p.key} icon="paw" label={p.name ?? t('pets.visit.guest')} selected={pet?.key === p.key} onPress={() => onPet(pet?.key === p.key ? null : p)} testID={`sale-pet-${p.name}`} />
        ))}
        {sizes.map((p) => (
          <Chip key={p.key} label={t(`pets.size.${p.size!}`)} selected={pet?.key === p.key} onPress={() => onPet(pet?.key === p.key ? null : p)} testID={`sale-size-${p.size}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
