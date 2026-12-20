/**
 * Pause a membership (Release 3.1, H 31), in the customer page's sheet: the owner or a manager, for a running month, up
 * to the plan's pause days left this year, with a reason. The next payment moves by the same days; the database checks
 * and logs (pause_membership).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, Text, useToast } from '@/ui';

import { usePauseMembership, type CustomerMembership } from '../balances';
import { WholeField } from '../fields';
import { pauseNewDue, withLeft } from './look';
import { ReasonField } from './stepParts';

export function PauseForm({ m, onDone }: { m: CustomerMembership; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const pause = usePauseMembership(business.id, branch.id);
  const [days, setDays] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const max = m.max_pause_days ?? 0;
  const left = m.pause_days_left ?? 0;
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  const ok = days !== null && days >= 1 && days <= left && reason.trim().length >= 3;
  return (
    <View style={styles.form}>
      <Text variant="bodyStrong">{m.name}</Text>
      <Text variant="small" color="textSecondary" testID="pause-left">
        {t('prepaid.pause.left', withLeft({ max }, left))}
      </Text>
      <WholeField
        label={t('prepaid.pause.days')}
        value={days}
        min={1}
        max={Math.max(1, left)}
        onChange={setDays}
        testID="pause-days"
      />
      {days ? (
        <Text testID="pause-new-due">
          {t('prepaid.pause.newDue', { date: day(pauseNewDue(m.due_on, days)) })}
        </Text>
      ) : null}
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={pause.error} values={withLeft({ max }, left)} />
      <Button
        label={t('prepaid.pause.button')}
        disabled={!ok}
        loading={pause.isPending}
        onPress={() =>
          pause.mutate(
            { customer_membership_id: m.id, days: days ?? 0, reason: reason.trim() },
            {
              onSuccess: (r) => {
                toast(t('prepaid.common.pausedUntil', { date: day(r.paused_until) }));
                onDone();
              },
            },
          )
        }
        testID="pause-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
