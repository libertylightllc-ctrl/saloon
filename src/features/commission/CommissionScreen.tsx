import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { branchMonth } from '@/lib/branchDay';
import type { MonthKey } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  Button,
  EmptyState,
  HeaderBand,
  KpiCard,
  KpiGrid,
  ListRow,
  MonthSwitcher,
  QueryState,
  Screen,
  SegmentTabs,
  StatusPill,
  Text,
} from '@/ui';

import { useCommissionDays, useCommissionMonth, type MonthLine } from './api';
import { CommissionDays } from './CommissionDays';
import { CommissionSheet } from './CommissionSheet';

type Tab = 'month' | 'day';

/** Staff commission: each person's month with Mark Paid, and sales and commission by day. */
export function CommissionScreen() {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const thisMonth = branchMonth(business.timezone);
  const [month, setMonth] = useState<MonthKey>(thisMonth);
  const [tab, setTab] = useState<Tab>('month');
  const [open, setOpen] = useState<MonthLine | null>(null);
  const lines = useCommissionMonth(business.id, branch.id, month);
  const days = useCommissionDays(business.id, branch.id, month, tab === 'day');
  const query = tab === 'month' ? lines : days;

  return (
    <>
      <Screen
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        header={
          <HeaderBand title={t('commission.title')} subtitle={t('commission.subtitle')} onBack>
            <SegmentTabs<Tab>
              items={[
                { key: 'month', label: t('commission.byMonth') },
                { key: 'day', label: t('commission.byDay') },
              ]}
              value={tab}
              onChange={setTab}
              testID="commission-tab"
            />
            <MonthSwitcher value={month} onChange={setMonth} />
          </HeaderBand>
        }
      >
        {tab === 'day' ? (
          <QueryState
            query={days}
            isEmpty={(r) => r.length === 0}
            empty={<EmptyState illustration="no-results" icon="percent" message={t('commission.empty')} hint={t('emptyHint.commission')} />}
          >
            {(rows) => <CommissionDays rows={rows} />}
          </QueryState>
        ) : (
          <QueryState
            query={lines}
            isEmpty={(r) => r.length === 0}
            empty={<EmptyState illustration="no-results" icon="percent" message={t('commission.empty')} hint={t('emptyHint.commission')} />}
          >
            {(rows) => (
              <View style={styles.body}>
                <KpiGrid>
                  <KpiCard
                    icon="coins"
                    label={t('commission.total')}
                    value={formatMoney(sum(rows.map((r) => r.commission_minor)))}
                    testID="commission-total"
                  />
                  <KpiCard
                    icon="check"
                    label={t('payroll.paid')}
                    value={formatMoney(sum(rows.map(settled)))}
                    testID="commission-paid"
                  />
                </KpiGrid>
                {month === thisMonth && can(role, 'payPayroll') ? (
                  <Text variant="small" color="textSecondary" testID="commission-month-running">
                    {t('commission.running')}
                  </Text>
                ) : null}
                {rows.map((r) => (
                  <Line
                    key={r.employee_id}
                    line={r}
                    owner={role === 'owner'}
                    onOpen={() => setOpen(r)}
                  />
                ))}
              </View>
            )}
          </QueryState>
        )}
      </Screen>
      <CommissionSheet line={open} month={month} onClose={() => setOpen(null)} />
    </>
  );
}

/** What has been paid of a person's month: marked paid here, or in an approved pay run. */
const settled = (r: MonthLine) =>
  r.in_payroll && !r.payment_id ? r.commission_minor : r.paid_minor;

function Line({ line, owner, onOpen }: { line: MonthLine; owner: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  // Sales added or refunded after it was paid: the difference is shown, not hidden.
  const difference = line.payment_id ? line.commission_minor - line.paid_minor : 0;
  return (
    <ListRow
      testID={`commission-${line.full_name}`}
      title={line.full_name}
      meta={[
        ...(line.payment_id && line.paid_on
          ? [
              t(`commission.paidOn.${line.paid_method ?? 'bank'}`, {
                amount: formatMoney(line.paid_minor),
                date: dates.day(line.paid_on, 'd MMM yyyy'),
              }),
            ]
          : []),
        ...(difference !== 0
          ? [t('commission.changed', { amount: formatMoney(line.commission_minor) })]
          : []),
      ]}
      badges={
        line.payment_id ? (
          <StatusPill status="paid" label={t('payroll.paid')} />
        ) : line.in_payroll ? (
          <StatusPill tone="info" label={t('commission.inPayroll')} />
        ) : (
          <StatusPill tone="neutral" label={t('payroll.unpaid')} />
        )
      }
      trailing={
        <View style={styles.trailing}>
          <Text variant="bodyStrong" tabular>
            {formatMoney(line.commission_minor)}
          </Text>
          {line.can_pay ? (
            <Button
              label={t('commission.markPaid')}
              size="sm"
              variant="secondary"
              onPress={onOpen}
              testID={`commission-mark-${line.full_name}`}
            />
          ) : line.payment_id && owner ? (
            <Button
              label={t('commission.undo')}
              size="sm"
              variant="ghost"
              onPress={onOpen}
              testID={`commission-undo-${line.full_name}`}
            />
          ) : null}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  trailing: { alignItems: 'flex-end', gap: spacing.xs },
});
