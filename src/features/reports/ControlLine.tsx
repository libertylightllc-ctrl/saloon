import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Card, Text } from '@/ui';

import type { DayNoteRow, OwnerControl } from './api';

/** Days without a close of their own shown before "Show All Days". */
const FIRST_DAYS = 3;

interface Fact {
  text: string;
  warn: boolean;
  /** Neither good nor bad: a grey dot ("No cash close yet"; owner, 30 Dec 2026). */
  quiet?: boolean;
}

/** The control facts, each with whether it needs a look (a warning dot on screen). */
function useControlFacts() {
  const { t } = useTranslation();
  const dates = useDates();
  return (c: OwnerControl): { days: Fact[]; before: Fact[]; after: Fact[] } => {
    const close =
      c.last_close_date === null
        ? t('reports.control.noClose')
        : t(
            c.last_close_variance_minor ? (c.last_close_variance_minor < 0 ? 'reports.control.closeShort' : 'reports.control.closeOver') : 'reports.control.closeBalanced',
            { date: dates.day(c.last_close_date, 'EEE d MMM'), amount: formatMoney(Math.abs(c.last_close_variance_minor ?? 0)) },
          );
    // Every day still waiting for a close, oldest first (owner's A–Z check of 25 Dec 2026: all of them).
    const list = (days: string[]) => [...days].reverse().map((d) => dates.day(d, 'd MMM')).join(', ');
    const unclosed = c.unclosed_days.length
      ? [{ text: t('reports.control.notClosed', { count: c.unclosed_days.length, dates: list(c.unclosed_days) }), warn: true }]
      : [];
    const before = [{ text: close, warn: (c.last_close_variance_minor ?? 0) !== 0, quiet: c.last_close_date === null }, ...unclosed];
    const after = [
      { text: t('reports.control.suppliers', { amount: formatMoney(c.supplier_owed_minor) }), warn: c.supplier_owed_minor > 0 },
      { text: t('reports.control.lowItems', { count: c.low_items }), warn: c.low_items > 0 },
      ...(c.compliance_issues === null
        ? []
        : [{ text: t('reports.control.compliance', { count: c.compliance_issues }), warn: c.compliance_issues > 0 }]),
    ];
    // Days counted with a later day, together; a day without cash by itself, with how it was paid.
    const together = new Map<string, string[]>();
    const days: Fact[] = [];
    for (const n of c.day_notes) {
      if (n.state === 'counted_with' && n.counted_with) together.set(n.counted_with, [...(together.get(n.counted_with) ?? []), n.day]);
      else days.push({ text: [t('reports.control.noCash', { days: dates.day(n.day, 'd MMM') }), ...paidWith(n)].join(' · '), warn: false });
    }
    for (const [date, with_] of together) days.push({ text: t('reports.control.countedWith', { days: list(with_), date: dates.day(date, 'd MMM') }), warn: false });
    return { before, days, after };
  };

  function paidWith(n: DayNoteRow): string[] {
    const ways = [
      [t('sale.methods.card'), n.card_minor],
      [t('sale.methods.wallet'), n.wallet_minor],
      [t('sale.methods.gift_card'), n.gift_card_minor],
      [t('sale.methods.deposit'), n.deposit_minor],
    ] as const;
    return ways.filter(([, amount]) => amount > 0).map(([label, amount]) => `${label} ${formatMoney(amount)}`);
  }
}

/** The control facts as short sentences (also printed on every report PDF). */
export function useControlWords() {
  const facts = useControlFacts();
  return (c: OwnerControl): string[] => {
    const { before, days, after } = facts(c);
    return [...before, ...days, ...after].map((f) => f.text);
  };
}

/**
 * The control summary: latest close difference, days not closed and days that need no close, supplier balances, low items, compliance issues.
 * "Owner control summary" for the owner; "Control summary" for the manager and the accountant (E8).
 */
export function ControlLine({ query }: { query: UseQueryResult<OwnerControl> }) {
  const { t } = useTranslation();
  const { role } = useWorkspace();
  const facts = useControlFacts();
  const { colors } = useTheme();
  const [all, setAll] = useState(false);
  if (!query.data) return null;
  const { before, days, after } = facts(query.data);
  const shown = all ? days : days.slice(0, FIRST_DAYS);
  return (
    <Card variant="outlined" style={styles.card} testID="report-control">
      <Text variant="small" color="textSecondary">
        {t(role === 'owner' ? 'reports.control.title' : 'reports.control.titleTeam')}
      </Text>
      <View style={styles.items}>
        {[...before, ...shown, ...after].map((f) => (
          <View key={f.text} style={styles.item}>
            <View style={[styles.dot, { backgroundColor: f.warn ? semantic.warning.main : f.quiet ? colors.textSecondary : semantic.success.main }]} testID={f.quiet ? 'report-control-quiet' : undefined} />
            <Text variant="small" style={styles.flex}>
              {f.text}
            </Text>
          </View>
        ))}
      </View>
      {days.length > shown.length ? (
        <Button label={t('reports.control.showAll')} variant="ghost" size="sm" onPress={() => setAll(true)} testID="report-control-all" />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  items: { gap: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1 },
});
