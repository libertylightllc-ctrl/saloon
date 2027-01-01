/** Above the customers: how many old allergy notes wait for a product, and who. Nothing when there are none. */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { BottomSheet, ListRow } from '@/ui';

export function OldAllergyList() {
  const { t } = useTranslation();
  const router = useRouter();
  const { business } = useWorkspace();
  const [open, setOpen] = useState(false);
  const old = useQuery({
    queryKey: [...keys.customers(business.id), 'old-allergies'],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, name')
        .eq('business_id', business.id)
        .not('allergies', 'is', null)
        .is('merged_into', null)
        .is('deleted_at', null)
        .order('name')
        .limit(200);
      if (error) throw error;
      return data;
    },
  }).data;
  if (!old?.length) return null;
  const title = t('customers.oldAllergy.list', { n: old.length });
  return (
    <View style={styles.gap}>
      <ListRow title={title} chevron onPress={() => setOpen(true)} testID="old-allergies" />
      <BottomSheet open={open} onClose={() => setOpen(false)} title={title}>
        <View style={styles.list}>
          {old.map((c) => (
            <ListRow
              key={c.id}
              title={c.name}
              chevron
              onPress={() => {
                setOpen(false);
                router.push({ pathname: '/customers/[id]', params: { id: c.id } });
              }}
              testID={`old-allergies-${c.name}`}
            />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { paddingBottom: spacing.md },
  list: { gap: spacing.sm },
});
