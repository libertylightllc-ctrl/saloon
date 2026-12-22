import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { CommissionDays } from '@/features/commission/CommissionDays';
import { useCommissionDays, useCommissionMonth } from '@/features/commission/api';
import { useDashboard } from '@/features/dashboard/api';
<<<<<<< special-hours
import { branchMonth } from '@/lib/branchDay';
=======
import { useLocked } from '@/features/plan/locks';
import { businessMonth, shiftMonth } from '@/lib/dates';
>>>>>>> pricing-plans
import { formatMoney, sum } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, EmptyState, HeaderBand, KpiCard, KpiGrid, ListRow, QueryState, Screen, SectionHeader, StatusPill, Text } from '@/ui';

import { useMyPay, usePayExtras, type Payslip } from './api';
import { PayslipFull } from './PayslipFull';

/** Staff: my commission and tips this month, my advances, bonuses and deductions, and my payslips. */
export function MyPayScreen() {
  const { t } = useTranslation();
  const dates = useDates();
  const { business, branch, employeeId } = useWorkspace();
  const pay = useMyPay(business.id, employeeId);
  const dashboard = useDashboard(branch.id);
  const [open, setOpen] = useState<Payslip | null>(null);
  const month = branchMonth(business.timezone);
  const extras = usePayExtras(employeeId, month);
  const locked = useLocked()('payroll');
  // Last month's commission, once it is marked paid; this month's days.
  const last = useCommissionMonth(business.id, branch.id, shiftMonth(month, -1));
  const mine = last.data?.find((r) => r.employee_id === employeeId);
  const days = useCommissionDays(business.id, branch.id, month);

  return (
    <>
      <Screen
        insetBottom={false}
        refreshing={pay.isRefetching}
        onRefresh={() => {
          void pay.refetch();
          void dashboard.refetch();
          void extras.refetch();
          void last.refetch();
          void days.refetch();
        }}
        header={<HeaderBand title={t('myPay.title')} subtitle={t('myPay.subtitle')} />}
      >
        <QueryState query={pay}>
          {(data) => {
            const thisMonth = data.adjustments.filter((a) => a.status === 'posted' && a.business_date.startsWith(month));
            const total = (kind: string) => sum(thisMonth.filter((a) => a.kind === kind).map((a) => a.amount_minor));
            return (
              <View style={styles.body}>
                <KpiGrid>
                  <KpiCard icon="coins" label={t('myPay.commission')} value={formatMoney(dashboard.data?.me?.commission_month_minor ?? 0)} testID="mypay-commission" />
                  {locked && !total('advance') ? null : <KpiCard icon="wallet" label={t('myPay.advances')} value={formatMoney(total('advance'))} testID="mypay-advances" />}
                  <KpiCard icon="handCoins" label={t('myPay.tips')} value={formatMoney(extras.data?.tips_minor ?? 0)} testID="mypay-tips" />
                </KpiGrid>
                {thisMonth.length ? (
                  <View style={styles.block}>
                    <SectionHeader title={t('myPay.thisMonth')} />
                    {thisMonth.map((a) => (
                      <View key={a.id} style={styles.row} testID={`mypay-${a.kind}`}>
                        <Text style={styles.flex}>
                          {t(`payroll.kinds.${a.kind}`)}
                          {a.note ? ` · ${a.note}` : ''}
                        </Text>
                        <Text variant="bodyStrong" tabular>
                          {a.kind === 'bonus' ? '+' : '−'}
                          {formatMoney(a.amount_minor)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {mine?.payment_id && mine.paid_on ? (
                  <Text testID="mypay-commission-paid">
                    {t('myPay.commissionPaid', { amount: formatMoney(mine.paid_minor), date: dates.day(mine.paid_on, 'd MMM yyyy') })}
                  </Text>
                ) : null}
                {days.data?.length ? (
                  <View style={styles.block}>
                    <SectionHeader title={t('myPay.byDay')} />
                    <CommissionDays rows={days.data} own />
                  </View>
                ) : null}
                {/* Payslips come from the pay run, which Starter does not have; old ones stay. */}
                {locked && data.payslips.length === 0 ? null : <SectionHeader title={t('myPay.payslips')} />}
                {data.payslips.length === 0 && !locked ? <EmptyState illustration="no-results" message={t('myPay.noPayslips')} /> : null}
                {data.payslips.map((s) => (
                  <ListRow
                    key={s.id}
                    testID={`mypay-slip-${s.payroll_runs?.period}`}
                    title={s.payroll_runs ? dates.day(`${s.payroll_runs.period}-01`, 'MMMM yyyy') : ''}
                    badges={<StatusPill status={s.paid_at ? 'paid' : 'due_soon'} label={t(s.paid_at ? 'payroll.paid' : 'payroll.unpaid')} />}
                    trailing={
                      <Text variant="bodyStrong" tabular>
                        {formatMoney(s.net_minor)}
                      </Text>
                    }
                    chevron
                    onPress={() => setOpen(s)}
                  />
                ))}
              </View>
            );
          }}
        </QueryState>
      </Screen>
      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={open?.payroll_runs ? dates.day(`${open.payroll_runs.period}-01`, 'MMMM yyyy') : ''}>
        {open ? <PayslipFull slip={open} /> : null}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  block: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
