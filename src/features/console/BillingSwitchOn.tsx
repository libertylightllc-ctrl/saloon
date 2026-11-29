import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, PillTabs, QueryState, Text, TextField } from '@/ui';

import { salonNames, useBillingPreview, useTurnBillingOn, type BillingWay } from './billingOnApi';

/**
 * Turning billing on (still-open brief of 29 Nov 2026, Part 2.5): first which salons would lose access today, then one
 * of two ways — 14 days' notice (the default: free time until then, and an email to their owners in their language)
 * or now, typed BILLING. The server does it in one step and writes it in Changes.
 */
export function BillingSwitchOn({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const preview = useBillingPreview(true);
  const turnOn = useTurnBillingOn();
  const [way, setWay] = useState<BillingWay>('notice');
  const [typed, setTyped] = useState('');

  return (
    <QueryState query={preview}>
      {(p) => (
        <View style={styles.box} testID="console-billing-confirm">
          <Text variant="bodyStrong" testID="console-billing-lose">
            {p.count === 0
              ? t('console.billing.noneLose')
              : t('console.billing.willLose', {
                  salons: t('console.billing.salons', { count: p.count }),
                  names: salonNames(p, (names, count) => t('console.billing.more', { names, count })),
                })}
          </Text>
          {p.test_count > 0 ? (
            <Text variant="small" color="textSecondary">
              {t('console.billing.testLose', { count: p.test_count })}
            </Text>
          ) : null}
          <PillTabs<BillingWay>
            items={[
              { key: 'notice', label: t('console.billing.wayNotice') },
              { key: 'now', label: t('console.billing.wayNow') },
            ]}
            value={way}
            onChange={(w) => {
              setWay(w);
              turnOn.reset();
            }}
            testID="console-billing-way"
          />
          <Text color="textSecondary">
            {way === 'notice' ? t('console.billing.noticeBody', { date: dates.day(p.notice_until, 'd MMM yyyy') }) : t('console.billing.nowBody')}
          </Text>
          {way === 'now' ? (
            <TextField label={t('console.billing.typeLabel')} value={typed} onChangeText={setTyped} autoCapitalize="characters" testID="console-billing-type" />
          ) : null}
          <FormError error={turnOn.error} />
          <View style={styles.row}>
            <Button
              label={t(way === 'notice' ? 'console.billing.turnOnNotice' : 'console.billing.turnOnNow')}
              variant={way === 'now' ? 'danger' : 'primary'}
              disabled={way === 'now' && typed.trim() !== 'BILLING'}
              loading={turnOn.isPending}
              onPress={() => turnOn.mutate({ way, confirm: typed }, { onSuccess: onDone })}
              testID="console-billing-yes"
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
          </View>
        </View>
      )}
    </QueryState>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
