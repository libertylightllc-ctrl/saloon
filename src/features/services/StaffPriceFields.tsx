/** Price By Person in a service's form (Release 7): someone's own price or time; empty is the usual one. Advanced and Team. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { StaffPrice } from '@/features/catalog/staffPrices';
import { LockNote } from '@/features/plan/PlanLock';
import { WholeField } from '@/features/prepaid/fields';
import { useEmployees } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, MoneyInput, Text } from '@/ui';

export function StaffPriceFields({ value, onChange, price }: {
  /** Everyone with a price or time of their own, also people of other branches: those stay as they are. */
  value: readonly StaffPrice[];
  onChange: (value: StaffPrice[]) => void;
  price: number | undefined;
}) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const people = (useEmployees(branch.id).data ?? []).filter((e) => takesClients(e.role_title));
  if (!people.length) return null;
  const set = (id: string, change: Partial<StaffPrice>) => {
    const now = value.find((v) => v.employee_id === id) ?? { employee_id: id, price_minor: null, duration_min: null };
    onChange([...value.filter((v) => v.employee_id !== id), { ...now, ...change }]);
  };
  return (
    <View style={styles.stack} testID="service-staff-prices">
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('staffPrices.title')}</Text>
        <Text variant="small" color="textSecondary">
          {price ? t('staffPrices.hintPrice', { amount: formatMoney(price) }) : t('staffPrices.hint')}
        </Text>
      </View>
      <LockNote feature="staff_prices">
        {people.map((e) => {
          const own = value.find((v) => v.employee_id === e.id);
          return (
            <Card key={e.id} variant="outlined" style={styles.card}>
              <Text variant="bodyStrong">{e.full_name}</Text>
              <View style={styles.pair}>
                <View style={styles.money}>
                  <MoneyInput label={t('services.fields.price')} value={own?.price_minor ?? null} onChange={(price_minor) => set(e.id, { price_minor })} testID={`person-price-${e.full_name}`} />
                </View>
                <View style={styles.flex}>
                  <WholeField label={t('pets.prices.minutes')} value={own?.duration_min ?? null} min={5} max={600} onChange={(duration_min) => set(e.id, { duration_min })} testID={`person-minutes-${e.full_name}`} />
                </View>
              </View>
            </Card>
          );
        })}
      </LockNote>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  head: { gap: 2 },
  card: { gap: spacing.sm, alignItems: 'stretch' },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  money: { flex: 1.5, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
});
