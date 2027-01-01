/** An allergy text from before: the salon writes the product to avoid, then removes the old words itself (The Safe Way).
 *  The old alert alone, with no words: a product to avoid, or "Nothing To Avoid". */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { labelled } from '@/lib/punctuation';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text, useToast } from '@/ui';

export function OldAllergy({ customer }: { customer: { id: string; allergies: string | null; avoid_products: string | null; risk_flags: readonly string[] } }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const { business, branch } = useWorkspace();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('remove_old_allergy', { p_branch: branch.id, p_customer: customer.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast(t('customers.oldAllergy.removed'));
      return client.invalidateQueries({ queryKey: keys.customers(business.id) });
    },
  });
  const nothing = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('nothing_to_avoid', { p_branch: branch.id, p_customer: customer.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast(t('customers.oldAllergy.off'));
      return client.invalidateQueries({ queryKey: keys.customers(business.id) });
    },
  });
  const write = () => router.push({ pathname: '/customers/form', params: { id: customer.id } });
  if (!customer.allergies) {
    if (!customer.risk_flags.includes('allergy') || customer.avoid_products) return null;
    // No products to avoid at salons in Qatar: there the alert can only be switched off.
    const writes = business.country_code !== 'QA';
    return (
      <Card variant="tinted" style={styles.card} testID="old-alert">
        <Text>{t(writes ? 'customers.oldAllergy.alert' : 'customers.oldAllergy.alertOff')}</Text>
        <FormError error={nothing.error} />
        <View style={styles.row}>
          {writes ? <Button label={t('customers.oldAllergy.write')} size="md" onPress={write} testID="old-alert-write" /> : null}
          <Button label={t('customers.oldAllergy.nothing')} size="md" variant="outline" loading={nothing.isPending} onPress={() => nothing.mutate()} testID="old-alert-nothing" />
        </View>
      </Card>
    );
  }
  return (
    <Card variant="tinted" style={styles.card} testID="old-allergy">
      {asking && customer.avoid_products ? (
        <>
          <Text weight="semibold" testID="old-allergy-old">{labelled(t('customers.oldAllergy.title'), customer.allergies, i18n.language)}</Text>
          <Text weight="semibold" testID="old-allergy-new">{labelled(t('customers.fields.avoid'), customer.avoid_products, i18n.language)}</Text>
          <Text variant="h4">{t('customers.oldAllergy.covers')}</Text>
          <Text>{t('customers.oldAllergy.sure')}</Text>
        </>
      ) : (
        <Text>{t('customers.oldAllergy.body')}</Text>
      )}
      <FormError error={remove.error} />
      <View style={styles.row}>
        {!customer.avoid_products ? (
          <Button
            label={t('customers.oldAllergy.write')}
            size="md"
            onPress={write}
            testID="old-allergy-write"
          />
        ) : asking ? (
          <>
            <Button label={t('customers.oldAllergy.yes')} size="md" loading={remove.isPending} onPress={() => remove.mutate()} testID="old-allergy-sure" />
            <Button label={t('common.cancel')} size="md" variant="ghost" onPress={() => setAsking(false)} />
          </>
        ) : (
          <Button label={t('customers.oldAllergy.remove')} size="md" variant="outline" onPress={() => setAsking(true)} testID="old-allergy-remove" />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
