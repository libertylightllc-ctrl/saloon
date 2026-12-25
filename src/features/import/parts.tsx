/** Small pieces the import's screens share. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney, type CurrencyCode } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Card, Icon, StatusPill, Text, type IconName } from '@/ui';

import type { PlannedRow, Question, Reason } from './plan';

/** Why a row stays out, in words. */
export function useReason() {
  const { t, i18n } = useTranslation();
  return (reason: Reason, row?: Pick<PlannedRow, 'digits'>) => {
    const key = `bring.reason.${reason}`;
    return t((i18n.exists(key) ? key : 'bring.reason.not_saved') as 'bring.reason.invalid_phone', { n: row?.digits ?? 0 });
  };
}

export function useAnswerWords() {
  const { t } = useTranslation();
  return (q: Pick<Question, 'topic'>, option: Question['options'][number]) =>
    t(`bring.preview.answer.${option === 'new' ? (q.topic === 'person' ? 'new_person' : q.topic === 'balance' ? 'new_balance' : 'new_price') : option === 'keep' ? (q.topic === 'price' ? 'keep_price' : q.topic === 'balance' ? 'keep_balance' : 'keep_clash') : option}`);
}
/** A value from the file on a line of another language: a phone number keeps its order in Arabic and Urdu. */
export const own = (v: string) => (/^[+\d][\d\s()+-]*$/.test(v) ? `\u2066${v}\u2069` : `\u2068${v}\u2069`);
export const money = (minor: number, currency: string) => formatMoney(minor, currency as CurrencyCode);

/** One big choice on the first screen: an icon, a title and a line about it. */
export function BigChoice({ icon, title, body, badge, onPress, testID }: { icon: IconName; title: string; body: string; badge?: string; onPress: () => void; testID: string }) {
  const theme = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={title} style={styles.choice} testID={testID}>
      <View style={[styles.icon, { backgroundColor: theme.colors.primary50, borderRadius: theme.radius.md }]}>
        <Icon name={icon} size={24} color={theme.colors.primaryText} />
      </View>
      <View style={styles.flex}>
        <Text variant="h4">{title}</Text>
        <Text variant="small" color="textSecondary">
          {body}
        </Text>
        {badge ? <StatusPill tone="primary" label={badge} wrap /> : null}
      </View>
      <Icon name="chevronRight" size={20} color={theme.colors.textSecondary} />
    </Card>
  );
}

/** A line with a sign beside it: a warning, or something good to know. */
export function Note({ icon = 'alert', children, testID }: { icon?: IconName; children: string; testID?: string }) {
  return (
    <Card variant="tinted" style={styles.note} testID={testID}>
      <Icon name={icon} size={18} />
      <Text variant="small" style={styles.flex}>
        {children}
      </Text>
    </Card>
  );
}

/** How far it is, as a bar. */
export function Bar({ done, total, label }: { done: number; total: number; label: string }) {
  const theme = useTheme();
  const part = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: done }} style={[styles.bar, { backgroundColor: theme.colors.divider }]}>
      <View style={[styles.fill, { width: `${Math.round(part * 100)}%`, backgroundColor: theme.colors.primaryAction }]} />
    </View>
  );
}

/** "New customers · 412", only the counts that are not 0. */
export function Counts({ counts, labels, testID }: { counts: Record<string, unknown>; labels: [string, string][]; testID?: string }) {
  const theme = useTheme();
  const shown = labels.filter(([key]) => Number(counts[key] ?? 0) > 0);
  if (!shown.length) return null;
  return (
    <Card variant="outlined" style={styles.counts} testID={testID}>
      {shown.map(([key, label], i) => (
        <View key={key} style={[styles.count, i > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.divider }]}>
          <Text style={styles.flex}>{label}</Text>
          <Text variant="bodyStrong" tabular testID={testID ? `${testID}-${key}` : undefined}>
            {key === 'value_minor' ? formatMoney(Number(counts[key])) : String(counts[key])}
          </Text>
        </View>
      ))}
    </Card>
  );
}
const COUNTS = ['products_counted', 'gift_cards_added', 'packages_added', 'value_minor', 'customers_added', 'customers_filled', 'services_added', 'bookings_added', 'visits_added', 'already_here', 'left_out'] as const;
export function useCountLabels(): [string, string][] {
  const { t } = useTranslation();
  return COUNTS.map((k) => [k, t(`bring.count.${k}`)]);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  counts: { paddingVertical: 0 },
  count: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
});
