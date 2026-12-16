/** Small pieces the leave screens share: a choice row, one leave as a list row, and days used and left. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, Chip, ListRow, StatusPill, Text } from '@/ui';

import type { Leave, LeaveBalance } from './api';
import { formatDays, STATUS_TONE, useLeaveWords } from './labels';

/** One choice from a few (type, pay, full or half day), as chips that wrap. */
export function Choice<K extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  testID?: string;
}) {
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" testID={testID}>
      {options.map((o) => (
        <Chip key={o.key} label={o.label} selected={value === o.key} onPress={() => onChange(o.key)} testID={testID ? `${testID}-${o.key}` : undefined} />
      ))}
    </View>
  );
}

/** A labelled field of the sheets: the label above, then its control. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="bodyStrong">{label}</Text>
      {children}
      {hint ? (
        <Text variant="small" color="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** One leave: the person (on a branch's list) or the type, its days, status and pay. */
export function LeaveRow({ leave, showName, onPress }: { leave: Leave; showName: boolean; onPress?: () => void }) {
  const words = useLeaveWords();
  const type = words.typeName(leave.leave_types);
  return (
    <ListRow
      testID={`leave-row-${leave.id}`}
      title={showName ? (leave.employees?.full_name ?? '—') : type}
      meta={[...(showName ? [type] : []), `${words.range(leave)} · ${words.length(leave)}`, ...(leave.note ? [leave.note] : [])]}
      badges={
        <View style={styles.badges}>
          <StatusPill tone={STATUS_TONE[leave.status]} label={words.status(leave.status)} />
          {leave.pay !== 'full' ? <StatusPill tone="neutral" label={words.pay(leave.pay)} /> : null}
        </View>
      }
      chevron={Boolean(onPress)}
      onPress={onPress}
    />
  );
}

/** Days used and left this leave year, per type that has days per year or was used. */
export function Balances({ rows, testID }: { rows: LeaveBalance[]; testID?: string }) {
  const { t } = useTranslation();
  const dates = useDates();
  const words = useLeaveWords();
  const shown = rows.filter((r) => r.allowance !== null || r.used > 0 || r.requested > 0);
  const year = rows[0];
  return (
    <Card variant="outlined" style={styles.card} testID={testID}>
      {year ? (
        <Text variant="small" color="textSecondary">
          {t('leave.balance.year', { from: dates.day(year.year_from, 'd MMM yyyy'), to: dates.day(year.year_to, 'd MMM yyyy') })}
        </Text>
      ) : null}
      {shown.length === 0 ? <Text color="textSecondary">{t('leave.empty.person')}</Text> : null}
      {shown.map((r) => (
        <View key={r.leave_type_id} style={styles.balance} testID={testID ? `${testID}-${r.key ?? r.leave_type_id}` : undefined}>
          <Text style={styles.typeName}>{words.typeName(r)}</Text>
          <View style={styles.end}>
            <Text variant="bodyStrong" tabular>
              {r.allowance !== null && r.remaining !== null
                ? t('leave.balance.left', { used: formatDays(r.used), remaining: formatDays(r.remaining), total: formatDays(r.allowance + r.adjust) })
                : t('leave.balance.used', { used: formatDays(r.used) })}
            </Text>
            {r.requested > 0 ? (
              <Text variant="small" color="textSecondary">
                {t('leave.balance.waiting', { days: words.days(r.requested) })}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  card: { gap: spacing.sm },
  // On a narrow phone the figures drop under the name instead of squeezing it to one word a line.
  balance: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: spacing.md, rowGap: 2 },
  typeName: { flexGrow: 1 },
  end: { alignItems: 'flex-end', flexGrow: 1, flexShrink: 1 },
});
