import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { useReopenSalon } from './salonApi';

/**
 * C5 (owner's brief, Part C): reopen a closed salon, with a reason. The owner's login comes back on; staff are switched
 * on by the owner; paid time the closing cut short is not given back. Not when the owner deleted their account.
 */
export function ReopenSalon({ salon, onDone }: { salon: AdminSalon; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const reopen = useReopenSalon();
  const [reason, setReason] = useState('');
  if (salon.owner_deleted_at) {
    return (
      <Text variant="small" color="textSecondary" testID="console-reopen-none">
        {t('console.salons.reopenOwnerDeleted')}
      </Text>
    );
  }
  return (
    <View style={styles.box}>
      <Text variant="bodyStrong">{t('console.salons.reopen')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.salons.reopenHint')}
      </Text>
      <TextField label={t('console.salons.closeReason')} value={reason} onChangeText={setReason} maxLength={200} testID="console-reopen-reason" />
      <FormError error={reopen.error} />
      <Button
        label={t('console.salons.reopen')}
        icon="rotate"
        variant="secondary"
        disabled={reason.trim().length < 3}
        loading={reopen.isPending}
        onPress={() =>
          reopen.mutate(
            { business: salon.business_id, reason },
            {
              onSuccess: () => {
                toast(t('console.salons.reopenedToast', { name: salon.name }));
                onDone();
              },
            },
          )
        }
        testID="console-reopen-salon"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.lg },
});
