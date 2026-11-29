import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { useExportSalon } from './dataApi';
import { PersonRequests } from './PersonRequests';
import { SalonDeletion } from './SalonDeletion';

/**
 * Data requests on a salon's sheet (still-open brief of 29 Nov 2026, Part 3.2). One reason for whatever is done here;
 * the server needs it and writes each request in Changes. Export all data gives the same ZIP as the salon's own
 * Backup & recovery; one person's data can be exported or deleted; a closed salon's data can be deleted.
 */
export function SalonData({ salon }: { salon: AdminSalon }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const ready = reason.trim().length >= 3;
  const exportAll = useExportSalon();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  return (
    <View style={styles.box} testID="console-data">
      <Text variant="bodyStrong">{t('console.data.title')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.data.hint')}
      </Text>
      <TextField label={t('console.data.reason')} value={reason} onChangeText={setReason} maxLength={200} testID="console-data-reason" />
      <View style={styles.box}>
        <Text variant="small" color="textSecondary">
          {t('console.data.exportAllHint')}
        </Text>
        <FormError error={exportAll.error} />
        <Button
          label={exportAll.isPending && progress ? t('console.data.exporting', { done: progress.done, total: progress.total }) : t('console.data.exportAll')}
          icon="download"
          variant="secondary"
          size="md"
          disabled={!ready}
          loading={exportAll.isPending && !progress}
          onPress={() =>
            exportAll.mutate(
              { salon, reason, onProgress: (done, total) => setProgress({ done, total }) },
              {
                onSuccess: () => toast(t('console.data.exported', { name: salon.name })),
                onSettled: () => setProgress(null),
              },
            )
          }
          testID="console-data-export"
        />
      </View>
      <PersonRequests salon={salon} reason={reason} ready={ready} />
      <SalonDeletion salon={salon} reason={reason} ready={ready} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
});
