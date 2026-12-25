import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { useDeleteSalonData, useKeepSalonData, useSalonDeletion } from './dataApi';
import { useConsoleTime } from './zone';

/**
 * "Delete salon data" on a closed salon's sheet (still-open brief of 29 Nov 2026, Part 3.2): with the reason above and
 * the salon's code typed, everything of the salon is deleted 30 days later and its owner is emailed now. While it
 * waits, the day is shown and "Keep data" calls it off (as reopening the salon does). The server checks each step and
 * writes it in Changes.
 */
export function SalonDeletion({ salon, reason, ready }: { salon: AdminSalon; reason: string; ready: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const time = useConsoleTime();
  const long = (d: string) => dates.day(d, 'd MMM yyyy');
  const waiting = useSalonDeletion(salon.business_id, Boolean(salon.closed_at));
  const remove = useDeleteSalonData();
  const keep = useKeepSalonData();
  const [asking, setAsking] = useState(false);
  if (!salon.closed_at) return null;
  const d = waiting.data;
  return (
    <View style={styles.box} testID="console-salon-deletion">
      <Text variant="bodyStrong">{t('console.data.salon.title')}</Text>
      <FormError error={waiting.error ?? keep.error} />
      {d ? (
        <>
          <Text variant="bodyStrong" testID="console-salon-deletion-date">
            {t('console.data.salon.waiting', { date: long(d.delete_on) })}
          </Text>
          <Text variant="small" color="textSecondary">
            {d.source === 'retention'
              ? t('console.data.salon.retention')
              : t('console.data.salon.asked', { date: time.day(d.created_at), reason: d.reason ?? '—' })}
          </Text>
          <Text variant="small" color="textSecondary">
            {d.emailed > 0 ? t('console.data.salon.emailed') : t('console.data.salon.notEmailed')}
          </Text>
          <Button
            label={t('console.data.salon.keep')}
            icon="check"
            variant="secondary"
            size="md"
            disabled={!ready}
            loading={keep.isPending}
            onPress={() => keep.mutate({ businessId: salon.business_id, reason }, { onSuccess: () => toast(t('console.data.salon.kept')) })}
            testID="console-data-keep"
          />
        </>
      ) : asking ? (
        <ConfirmDelete
          salon={salon}
          ready={ready}
          pending={remove.isPending}
          error={remove.error}
          onCancel={() => setAsking(false)}
          onConfirm={(typed) =>
            remove.mutate(
              { businessId: salon.business_id, reason, confirm: typed },
              {
                onSuccess: (r) => {
                  setAsking(false);
                  toast(t('console.data.salon.toast', { date: long(r.delete_on) }));
                },
              },
            )
          }
        />
      ) : (
        <>
          <Text variant="small" color="textSecondary">
            {t('console.data.salon.hint')}
          </Text>
          <Button
            label={t('console.data.salon.start')}
            icon="trash"
            variant="secondary"
            size="md"
            disabled={!ready || waiting.isLoading}
            onPress={() => {
              remove.reset();
              setAsking(true);
            }}
            testID="console-data-delete"
          />
        </>
      )}
    </View>
  );
}

/** What goes and what stays, then the salon's code typed. */
function ConfirmDelete({
  salon,
  ready,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  salon: AdminSalon;
  ready: boolean;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: (typed: string) => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  return (
    <View style={styles.box} testID="console-data-delete-confirm">
      <Text variant="bodyStrong">{t('console.data.salon.confirmTitle', { name: salon.name })}</Text>
      <Text color="textSecondary">{t('console.data.salon.confirmBody')}</Text>
      <TextField
        label={t('console.data.salon.typeCode', { code: salon.code })}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="none"
        autoCorrect={false}
        testID="console-data-delete-type"
      />
      <FormError error={error} />
      <View style={styles.row}>
        <Button
          label={t('console.data.salon.yes')}
          variant="danger"
          disabled={!ready || typed.trim().toLowerCase() !== salon.code.toLowerCase()}
          loading={pending}
          onPress={() => onConfirm(typed)}
          testID="console-data-delete-yes"
        />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
