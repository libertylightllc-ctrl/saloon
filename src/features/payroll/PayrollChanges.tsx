import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatAt } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { radius, semantic, spacing } from '@/theme';
import { Icon, Text } from '@/ui';

import type { PayrollChanges } from './api';

/**
 * A draft that no longer fits its month (owner's A–Z check of 25 Dec 2026): when it was worked out, what the commission
 * comes to now and in the draft (or the net pay, when the commission is the same), and Work Out Again. The server
 * refuses approval until then.
 */
export function PayrollStaleBox({ changes, timezone, action }: { changes: PayrollChanges; timezone: string; action?: ReactNode }) {
  const { t } = useTranslation();
  const dates = useDates();
  const commission = changes.commission_now_minor !== changes.commission_draft_minor;
  const [now, here] = commission ? [changes.commission_now_minor, changes.commission_draft_minor] : [changes.net_now_minor, changes.net_draft_minor];
  return (
    <View style={[styles.stale, { backgroundColor: semantic.warning.surface, borderColor: semantic.warning.border }]} testID="payroll-stale">
      <View style={styles.head}>
        <Icon name="warning" size={20} color={semantic.warning.pressed} />
        <Text variant="bodyStrong" style={styles.flex} testID="payroll-stale-title">
          {t('payroll.stale.title', { date: formatAt(changes.generated_at, timezone, 'd MMM, HH:mm', dates.language) })}
        </Text>
      </View>
      {now === here ? null : (
        <Text testID="payroll-stale-amounts">{t(commission ? 'payroll.stale.commission' : 'payroll.stale.net', { now: formatMoney(now), here: formatMoney(here) })}</Text>
      )}
      <Text variant="small" testID="payroll-stale-why">
        {changes.changes > 0 ? t('payroll.changesSince', { count: changes.changes }) : t('payroll.changedSince')}
      </Text>
      {action}
    </View>
  );
}

/**
 * Since the work-out (owner's app check A1): when the month was worked out; and for an approved month, the commission on sales saved after the work-out
 * that it does not include, so the owner can pay it as a bonus.
 */
export function PayrollChangesNote({ changes, timezone }: { changes: PayrollChanges; timezone: string }) {
  const { t } = useTranslation();
  const dates = useDates();
  const at = formatAt(changes.generated_at, timezone, 'd MMM, HH:mm', dates.language);
  return (
    <View style={styles.box}>
      {changes.stale ? null : (
        <Text variant="small" color="textSecondary" testID="payroll-worked-out">
          {t('payroll.workedOutAt', { date: at })}
        </Text>
      )}
      {changes.missed_minor > 0 ? (
        <View style={styles.box} testID="payroll-missed">
          <Text variant="bodyStrong">{t('payroll.missedNote', { date: at, amount: formatMoney(changes.missed_minor) })}</Text>
          {changes.missed.map((m) => (
            <Text key={m.employee_id} variant="small" color="textSecondary">
              {t('payroll.missedLine', { name: m.full_name, amount: formatMoney(m.commission_minor) })}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stale: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'flex-start' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  box: { gap: spacing.xs },
});
