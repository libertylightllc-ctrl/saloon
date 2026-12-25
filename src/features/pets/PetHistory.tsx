/** A pet's last groom and, one tap away, every visit: the day, what was done and who did it. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, ListRow, Text } from '@/ui';

import type { PetWork } from './api';

export function PetHistory({ name, visits }: { name: string; visits: readonly PetWork[] }) {
  const { t } = useTranslation();
  const dates = useDates();
  const router = useRouter();
  const { role } = useWorkspace();
  const [open, setOpen] = useState(false);
  const last = visits[0];
  if (!last) return null;
  const mayOpen = can(role, 'viewSales');
  return (
    <View style={styles.stack}>
      <Text variant="small" testID={`pet-last-${name}`}>
        {t('pets.history.last', { date: dates.day(last.business_date, 'd MMM yyyy') })}
      </Text>
      <Button label={t('pets.history.open', { n: visits.length })} icon="clock" size="sm" variant="secondary" onPress={() => setOpen(true)} testID={`pet-history-${name}`} />
      <BottomSheet open={open} onClose={() => setOpen(false)} title={`${name} · ${t('customers.history')}`} snapPoints={['92%']}>
        <View style={styles.stack} testID="pet-history">
          {visits.map((v) => (
            <ListRow
              key={v.sale_id}
              title={v.services.join(' + ')}
              meta={[dates.day(v.business_date, 'd MMM yyyy'), ...(v.staff_name ? [v.staff_name] : [])]}
              chevron={mayOpen}
              onPress={
                mayOpen
                  ? () => {
                      setOpen(false);
                      router.push({ pathname: '/sales/[id]', params: { id: v.sale_id } });
                    }
                  : undefined
              }
            />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.md, alignItems: 'stretch' } });
