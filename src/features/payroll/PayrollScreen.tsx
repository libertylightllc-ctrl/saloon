import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { branchMonth, branchToday } from '@/lib/branchDay';
import { shiftBusinessDate, shiftMonth, type BusinessDate, type MonthKey } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, EmptyState, FormError, HeaderBand, ListRow, MonthSwitcher, QueryState, Screen, StatusPill, Text, useToast, useWide, type StatusKey } from '@/ui';

import { useApprovePayroll, useGeneratePayroll, usePayrollChanges, usePayrollRun, type Payslip, type RunStatus } from './api';
import { ApprovePayroll } from './ApprovePayroll';
import { PayrollChangesNote, PayrollStaleBox } from './PayrollChanges';
import { PayslipSheet } from './PayslipSheet';
import { SlipRow } from './SlipBreakdown';

const RUN_STATUS: Record<RunStatus, StatusKey> = { generated: 'pending_approval', approved: 'due_soon', paid: 'paid' };

/** The month's payroll: generate (a draft), approve (posts it), pay each person, WPS proof. */
export function PayrollScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const { business, branch, role } = useWorkspace();
  const dates = useDates();
  const thisMonth = branchMonth(business.timezone);
  const [month, setMonth] = useState<MonthKey>(thisMonth);
  // The month is not over before its last day (owner's brief A10): working it out is fine, approving needs a reason.
  const early = branchToday(business.timezone) < shiftBusinessDate(`${shiftMonth(month, 1)}-01` as BusinessDate, -1);
  const run = usePayrollRun(business.id, month);
  const changes = usePayrollChanges(business.id, run.data?.id ?? null);
  const stale = changes.data?.stale === true;
  const generate = useGeneratePayroll(business.id, branch.id);
  const approve = useApprovePayroll(business.id, branch.id);
  const [open, setOpen] = useState<Payslip | null>(null);
  const owner = can(role, 'runPayroll');
  const locked = useLocked()('payroll');
  const wide = useWide();
  // Only the owner approves (C4): the accountant works the month out and the owner is asked to approve it.
  const approver = can(role, 'approvePayroll');

  const workOut = (label: string, look: 'outline' | 'primary') => (
    <Button
      label={label}
      variant={look}
      size="md"
      loading={generate.isPending}
      onPress={() => generate.mutate(month, { onSuccess: () => toast(t('payroll.generated')) })}
      testID="payroll-generate"
    />
  );

  const adjustments = owner ? (
    <Button
      label={t('payroll.adjustments')}
      icon="sliders"
      size="sm"
      variant="secondary"
      onPress={() => router.push({ pathname: '/payroll/adjustments', params: { month } })}
      testID="payroll-adjustments"
    />
  ) : null;

  return (
    <>
      <Screen
        refreshing={run.isRefetching}
        onRefresh={() => {
          void run.refetch();
          void changes.refetch();
        }}
        header={
          <HeaderBand
            title={t('payroll.title')}
            onBack
            right={wide ? adjustments : undefined}
          >
            <MonthSwitcher value={month} onChange={setMonth} />
            {/* Beside the title it pushed the help button off a phone's screen (22 Dec 2026). */}
            {wide ? null : adjustments}
          </HeaderBand>
        }
      >
        <QueryState query={run}>
          {(r) => {
            const lines = r?.payroll_lines ?? [];
            const total = (pick: (l: Payslip) => number) => sum(lines.map(pick));
            return (
              <View style={styles.body}>
                {r && changes.data && stale ? (
                  <PayrollStaleBox changes={changes.data} timezone={business.timezone} action={owner ? workOut(t('payroll.regenerate'), 'primary') : undefined} />
                ) : null}
                <Card variant="outlined" style={styles.card}>
                  <View style={styles.row}>
                    <Text variant="h4" style={styles.flex}>
                      {t('payroll.monthTotal')}
                    </Text>
                    {r ? <StatusPill status={RUN_STATUS[r.status]} label={t(`payroll.status.${r.status}`)} /> : <StatusPill tone="neutral" label={t('payroll.status.none')} />}
                  </View>
                  {r ? (
                    <>
                      <SlipRow label={t('payroll.base')} value={total((l) => l.base_minor + l.leave_minor)} />
                      {total((l) => l.leave_minor) > 0 ? <SlipRow label={t('payroll.leaveDeduction')} value={-total((l) => l.leave_minor)} /> : null}
                      <SlipRow label={t('payroll.commission')} value={total((l) => l.commission_minor)} />
                      <SlipRow label={t('payroll.bonus')} value={total((l) => l.bonus_minor)} />
                      <SlipRow label={t('payroll.deductions')} value={-total((l) => l.deductions_minor)} />
                      <SlipRow label={t('payroll.advances')} value={-total((l) => l.advances_minor)} />
                      <SlipRow label={t('payroll.net')} value={total((l) => l.net_minor)} strong testID="payroll-net" />
                    </>
                  ) : (
                    <Text color="textSecondary">{t('payroll.noneYet')}</Text>
                  )}
                  {r && changes.data ? <PayrollChangesNote changes={changes.data} timezone={business.timezone} /> : null}
                  <FormError error={generate.error ?? approve.error} />
                  {owner && (!r || r.status === 'generated') && month <= thisMonth ? (
                    <View style={styles.actions}>
                      {/* Out of date: the button is in the warning on top. */}
                      {(locked && !r) || (r && stale) ? null : workOut(t(r ? 'payroll.regenerate' : 'payroll.generate'), r ? 'outline' : 'primary')}
                      {r && approver ? <ApprovePayroll runId={r.id} early={early} disabled={lines.length === 0 || stale || changes.isLoading} approve={approve} /> : null}
                    </View>
                  ) : null}
                  {owner && early && (!r || r.status === 'generated') ? (
                    <Text variant="small" color="text" testID="payroll-early-warning">
                      {t('payroll.early.warning', { month: dates.day(`${month}-01`, 'MMMM') })}
                    </Text>
                  ) : null}
                  {r?.status === 'generated' ? (
                    <Text variant="small" color="textSecondary" testID="payroll-draft-hint">
                      {t(approver ? 'payroll.draftHint' : 'payroll.draftHintOwnerApproves')}
                    </Text>
                  ) : null}
                </Card>
                {r && lines.length === 0 ? <EmptyState illustration="no-results" message={t('payroll.noLines')} /> : null}
                {lines
                  .slice()
                  .sort((a, b) => (a.employees?.full_name ?? '').localeCompare(b.employees?.full_name ?? ''))
                  .map((l) => (
                    <ListRow
                      key={l.id}
                      testID={`slip-${l.employees?.full_name}`}
                      title={l.employees?.full_name ?? ''}
                      meta={[
                        // Every part of the pay, so the line adds up to the amount on the right (C3).
                        [
                          t('payroll.slipMeta', { base: formatMoney(l.base_minor + l.leave_minor), commission: formatMoney(l.commission_minor) }),
                          ...(l.leave_minor ? [t('payroll.metaLeave', { amount: formatMoney(l.leave_minor) })] : []),
                          ...(l.bonus_minor ? [t('payroll.metaBonus', { amount: formatMoney(l.bonus_minor) })] : []),
                          ...(l.deductions_minor ? [t('payroll.metaDeductions', { amount: formatMoney(l.deductions_minor) })] : []),
                          ...(l.advances_minor ? [t('payroll.metaAdvances', { amount: formatMoney(l.advances_minor) })] : []),
                        ].join(' · '),
                        // Part of the month only (joined or left): the days the base pay was worked out on (C1).
                        ...(l.days_employed !== null && l.days_in_month !== null && l.days_employed < l.days_in_month
                          ? [t('payroll.days', { days: l.days_employed, total: l.days_in_month })]
                          : []),
                      ]}
                      badges={
                        <View style={styles.badges}>
                          {r?.status !== 'generated' ? (
                            <StatusPill status={l.paid_at ? 'paid' : 'due_soon'} label={t(l.paid_at ? 'payroll.paid' : 'payroll.unpaid')} />
                          ) : null}
                          {l.wps_status !== 'na' ? (
                            <StatusPill status={l.wps_status === 'proven' ? 'valid' : 'pending_approval'} label={t(`payroll.wps.${l.wps_status}`)} />
                          ) : null}
                        </View>
                      }
                      trailing={
                        <Text variant="bodyStrong" tabular>
                          {formatMoney(l.net_minor)}
                        </Text>
                      }
                      chevron
                      onPress={() => setOpen(l)}
                    />
                  ))}
              </View>
            );
          }}
        </QueryState>
      </Screen>
      <PayslipSheet
        slip={open ? (run.data?.payroll_lines.find((l) => l.id === open.id) ?? open) : null}
        period={month}
        status={run.data?.status ?? 'generated'}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
