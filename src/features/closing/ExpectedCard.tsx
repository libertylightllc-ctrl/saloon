import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLedgerLabels } from '@/features/accounts/labels';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Card, FitText, Icon, StatusPill, Text } from '@/ui';

import type { ClosingPreview } from './api';
import { varianceKind } from './count';

export function MoneyLine({ label, value, strong, testID }: { label: string; value: number; strong?: boolean; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? 'text' : 'textSecondary'} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'h4' : 'bodyStrong'} tabular testID={testID}>
        {formatMoney(value)}
      </Text>
    </View>
  );
}

/**
 * "Expected cash · Tue 22 Sep": opening, each kind of cash in and out that day, and the total. With the blind count on,
 * the front desk sees only that the figures come after their count.
 */
export function ExpectedCard({ preview }: { preview: ClosingPreview }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const labels = useLedgerLabels();
  if (preview.blind || preview.expected_cash_minor === null) {
    return (
      <Card variant="outlined" style={styles.card} testID="closing-blind">
        <View style={styles.row}>
          <Icon name="lock" size={20} color={theme.colors.textSecondary} />
          <Text variant="h4" style={styles.flex}>
            {t('closing.blind.title')}
          </Text>
        </View>
        <Text color="textSecondary">{t('closing.blind.body')}</Text>
      </Card>
    );
  }
  return (
    <View style={[styles.dark, { backgroundColor: theme.colors.band, borderRadius: theme.radius.card }]}>
      <Text variant="small" weight="semibold" color="onBandMuted" accessibilityRole="header">
        {t('closing.expectedOn', { date: dates.day(preview.business_date, 'EEE d MMM') })}
      </Text>
      <FitText variant="h1" weight="bold" color="onBand" tabular testID="closing-expected">
        {formatMoney(preview.expected_cash_minor)}
      </FitText>
      <BandLine label={t('closing.opening')} value={preview.opening_cash_minor ?? 0} testID="closing-opening" />
      {preview.lines.map((l) => (
        <BandLine
          key={l.kind}
          label={t('accounts.kindCount', { kind: labels.source(l.kind), n: l.entries })}
          value={l.amount_minor}
          testID={`closing-line-${l.kind}`}
        />
      ))}
      {preview.lines.length === 0 ? <Text color="onBandMuted">{t('closing.noCashMoves')}</Text> : null}
    </View>
  );
}

function BandLine({ label, value, testID }: { label: string; value: number; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text color="onBandMuted" style={styles.flex}>
        {label}
      </Text>
      <Text weight="semibold" color="onBand" tabular testID={testID}>
        {formatMoney(value)}
      </Text>
    </View>
  );
}

/** Short by … in error colours, Over by … in warning, Balanced in success. */
export function VarianceChip({ counted, expected }: { counted: number; expected: number }) {
  const { t } = useTranslation();
  const kind = varianceKind(counted, expected);
  const amount = formatMoney(Math.abs(counted - expected));
  return (
    <View testID="closing-variance" style={styles.chip}>
      <StatusPill
        tone={kind === 'short' ? 'error' : kind === 'over' ? 'warning' : 'success'}
        label={t(`closing.variance.${kind}`, { amount })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  dark: { gap: spacing.sm, padding: spacing.lg },
  chip: { flexDirection: 'row' },
});
