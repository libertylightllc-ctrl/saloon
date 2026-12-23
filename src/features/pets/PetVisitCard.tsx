/** One pet of a visit being booked: what the groomer must know, its size, its services at that size's price. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Service } from '@/features/catalog/api';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, Chip, StatusPill, Text } from '@/ui';

import { petPrice, petVisit } from './petBooking';
import { SIZES, type Coat, type Size, type VaccinationState } from './petRules';

export function PetVisitCard({ name, coat, warnings = [], state, services, size, serviceIds, onSize, onServices, children }: {
  name: string;
  coat: Coat | null;
  warnings?: readonly string[];
  state?: VaccinationState;
  services: readonly Service[];
  size: Size | null;
  serviceIds: readonly string[];
  onSize: (size: Size | null) => void;
  onServices: (ids: string[]) => void;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const total = petVisit(chosen, size, coat);
  return (
    <Card variant="outlined" style={styles.card} testID={`visit-pet-${name}`}>
      <Text variant="h4">{name}</Text>
      {warnings.length || state?.expired.length || state?.missing.length ? (
        <View style={styles.wrap}>
          {warnings.map((w) => (
            <StatusPill key={w} tone="warning" label={w} />
          ))}
          {state?.expired.length ? <StatusPill tone="error" label={t('pets.vaccines.expired', { names: state.expired.join(', ') })} /> : null}
          {state?.missing.length ? <StatusPill tone="error" label={t('pets.vaccines.missing', { names: state.missing.join(', ') })} /> : null}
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
      <View style={styles.wrap}>
        {services.map((s) => {
          const on = serviceIds.includes(s.id);
          return (
            <Chip
              key={s.id}
              label={`${s.name} · ${formatMoney(petPrice(s, size, coat).price)}`}
              selected={on}
              onPress={() => onServices(on ? serviceIds.filter((id) => id !== s.id) : [...serviceIds, s.id])}
              testID={`visit-service-${name}-${s.name}`}
            />
          );
        })}
      </View>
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
