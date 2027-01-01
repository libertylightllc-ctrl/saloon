import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Chip, Text } from '@/ui';

import type { Appointment } from './api';

export type CancelledBy = 'customer' | 'salon';

/** Asked when money was paid in advance; a group or a family pays once, maybe on another visit of it. */
export const asksWhoCancels = (item: Pick<Appointment, 'deposit_status' | 'group_id'> | null) => item?.deposit_status === 'held' || Boolean(item?.group_id);

/** Less than the salon's hours before the visit: the advance payment stays with the salon when the customer cancels. */
export const isLateCancel = (item: Pick<Appointment, 'scheduled_at'>, hours: number, now = new Date()) =>
  now.getTime() >= new Date(item.scheduled_at).getTime() - hours * 3_600_000;

/** "Who cancels?" and what happens with the advance payment: the salon cancels, always the full money back (safe rule 6). */
export function WhoCancels({ item, value, onChange }: { item: Appointment; value: CancelledBy | null; onChange: (by: CancelledBy) => void }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const hours = Number((branch.settings as Record<string, unknown>).cancel_cutoff_hours ?? 12);
  // One payment for a whole group: it goes back when the last of them is cancelled.
  const held = item.deposit_status === 'held' && !item.group_id;
  const what = value === 'salon' ? 'salon' : isLateCancel(item, hours) ? 'late' : 'inTime';
  const back = what !== 'late';
  return (
    <View style={styles.stack} testID="who-cancels">
      <Text variant="bodyStrong">{t('queue.whoCancels.title')}</Text>
      <View style={styles.row}>
        {(['customer', 'salon'] as const).map((by) => (
          <Chip key={by} label={t(`queue.whoCancels.${by}`)} selected={value === by} onPress={() => onChange(by)} testID={`who-cancels-${by}`} />
        ))}
      </View>
      {value && held ? (
        <Text testID="who-cancels-money">
          {t(`queue.whoCancels.money.${what}`, { amount: formatMoney(item.deposit_minor), hours })}
          {back && item.deposit_method && item.deposit_method !== 'bank' ? ` ${t('queue.whoCancels.how', { method: t(`sale.methods.${item.deposit_method}`) })}` : ''}
        </Text>
      ) : null}
      {value && !held ? <Text testID="who-cancels-money">{t(`queue.whoCancels.group.${value}`, { hours })}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.sm }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });
