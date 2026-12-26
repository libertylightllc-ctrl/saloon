/** One pet of a visit being booked: what the groomer must know, its size, its services at that size's price. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { chosenAddOns } from '@/features/catalog/addOns';
import type { Category, Service } from '@/features/catalog/api';
import { ServiceChoices } from '@/features/catalog/ServiceChoices';
import { formatMoney } from '@/lib/money';
import type { Place } from '@/features/home/homeBooking';
import { spacing } from '@/theme';
import { Card, Chip, Text } from '@/ui';

import { hasAlerts, PetAlerts } from './PetAlerts';
import { petPrice, petVisit } from './petBooking';
import { SIZES, type Coat, type Size, type VaccinationState } from './petRules';

export function PetVisitCard({ name, coat, warnings = [], state, services, categories, size, serviceIds, addOnIds, place = 'salon', onSize, onServices, onAddOns, children }: {
  name: string;
  coat: Coat | null;
  warnings?: readonly string[];
  state?: VaccinationState;
  services: readonly Service[];
  categories: readonly Category[];
  size: Size | null;
  serviceIds: readonly string[];
  addOnIds: readonly string[];
  /** At home the prices and times are the ones there. */
  place?: Place;
  onSize: (size: Size | null) => void;
  onServices: (ids: string[]) => void;
  onAddOns: (ids: string[]) => void;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const total = petVisit(chosen, size, coat, place, chosenAddOns(chosen, addOnIds));
  return (
    <Card variant="outlined" style={styles.card} testID={`visit-pet-${name}`}>
      <Text variant="h4">{name}</Text>
      {hasAlerts(warnings, state) ? (
        <View style={styles.wrap}>
          <PetAlerts warnings={warnings} state={state} />
        </View>
      ) : null}
      <Text variant="bodyStrong">{t('pets.fields.size')}</Text>
      <View style={styles.wrap}>
        {SIZES.map((s) => (
          <Chip key={s} label={t(`pets.size.${s}`)} selected={size === s} onPress={() => onSize(size === s ? null : s)} testID={`visit-size-${name}-${s}`} />
        ))}
      </View>
      {coat ? (
        <Text variant="small" color="textSecondary">
          {t(`pets.coat.${coat}`)}
        </Text>
      ) : null}
      <Text variant="bodyStrong">{t('queue.services')}</Text>
      <ServiceChoices
        services={services.map((s) => ({ id: s.id, name: s.name, category_id: s.category_id, price: petPrice(s, size, coat, place).price }))}
        categories={categories}
        picked={serviceIds}
        onToggle={(id) => onServices(serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id])}
        testID={`visit-service-${name}`}
      />
      <AddOnPicker services={chosen} picked={addOnIds} onChange={onAddOns} testID={`visit-add-on-${name}`} />
      {children}
      {chosen.length ? (
        <Text color="textSecondary" testID={`visit-total-${name}`}>
          {t('queue.summaryLine', { minutes: total.minutes, amount: formatMoney(total.price) })}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, alignItems: 'stretch' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
