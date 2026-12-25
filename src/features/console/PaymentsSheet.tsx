import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isCurrency } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, EmptyState, FormError, ListRow, MoneyInput, PillTabs, QueryState, StatusPill, Text, TextField, useToast } from '@/ui';

import { useMarkPayment, usePayments, useRecordRefund, type PlanPayment } from './api';
import { CONSOLE_ZONE } from './zone';
import { personName } from './people';

export type PaymentPeriod = 'month' | 'all';

const money = (minor: number, currency: string | null) =>
  currency && isCurrency(currency) ? formatMoney(minor, currency) : `${currency ?? ''} ${minor}`.trim();
/** What is left of a payment after its refunds. */
const leftOf = (p: Pick<PlanPayment, 'amount_minor' | 'refunded_minor'>) => Math.max(p.amount_minor - p.refunded_minor, 0);

/** The payments of a period: this month (Dubai's calendar, as the Overview's) or all time. */
export function inPeriod(p: Pick<PlanPayment, 'created_at'>, period: PaymentPeriod, now = new Date()): boolean {
  if (period === 'all') return true;
  const month = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: CONSOLE_ZONE, year: 'numeric', month: '2-digit' }).format(d);
  return month(new Date(p.created_at)) === month(now);
}

/**
 * The plan payments behind the Overview's totals (owner's brief A4), this month or all time. Every payment is listed;
 * those on test salons or marked Test or Void say so and are not counted. A platform owner marks a payment Test or
 * Void, or counts it again, with a reason; the payment itself never changes. A refund (Part 2.4), all that is left or
 * part of it, is recorded with the same reason; the totals then count the payment less its refunds.
 */
export function PaymentsSheet({ period, onPeriod, onClose }: { period: PaymentPeriod | null; onPeriod: (p: PaymentPeriod) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const payments = usePayments(period !== null);
  const mark = useMarkPayment();
  const refund = useRecordRefund();
  const [picked, setPicked] = useState<PlanPayment | null>(null);
  const [reason, setReason] = useState('');
  const [back, setBack] = useState<number | null>(null);
  const choose = (p: PlanPayment | null) => {
    setPicked(p);
    setReason('');
    setBack(p ? leftOf(p) : null);
    mark.reset();
    refund.reset();
  };
  const left = picked ? leftOf(picked) : 0;
  const refundOk = reason.trim().length >= 3 && back !== null && back > 0 && back <= left;
  const runRefund = () =>
    picked &&
    back !== null &&
    refund.mutate(
      { id: picked.id, amount: back, reason },
      {
        onSuccess: () => {
          toast(t('console.payments.refunded', { amount: money(back, picked.currency), salon: picked.salon }));
          choose(null);
        },
      },
    );
  const run = (to: 'test' | 'void' | null) =>
    picked &&
    mark.mutate(
      { id: picked.id, mark: to, reason },
      {
        onSuccess: () => {
          toast(t(to ? `console.payments.marked.${to}` : 'console.payments.counted', { salon: picked.salon }));
          choose(null);
        },
      },
    );

  return (
    <BottomSheet open={period !== null} onClose={onClose} title={t('console.payments.title')}>
      <View style={styles.body}>
        <PillTabs<PaymentPeriod>
          items={[
            { key: 'month', label: t('console.payments.month') },
            { key: 'all', label: t('console.payments.all') },
          ]}
          value={period ?? 'month'}
          onChange={(p) => {
            choose(null);
            onPeriod(p);
          }}
          testID="console-payments-period"
        />
        {picked ? (
          <View style={styles.form} testID="console-payment-form">
            <Text variant="bodyStrong">{[picked.salon, money(picked.amount_minor, picked.currency), dates.at(picked.created_at, CONSOLE_ZONE, 'd MMM yyyy')].join(' · ')}</Text>
            {picked.refunded_minor > 0 ? (
              <Text color="textSecondary">
                {t('console.payments.refundedLine', { amount: money(picked.refunded_minor, picked.currency), remaining: money(left, picked.currency) })}
              </Text>
            ) : null}
            <TextField label={t('console.payments.reason')} value={reason} onChangeText={setReason} testID="console-payment-reason" />
            <FormError error={mark.error ?? refund.error} />
            {left > 0 && picked.currency && isCurrency(picked.currency) ? (
              <View style={styles.refund}>
                <View style={styles.flex}>
                  <MoneyInput label={t('console.payments.refundAmount')} value={back} onChange={setBack} currency={picked.currency} testID="console-payment-refund-amount" />
                </View>
                <Button
                  label={t('console.payments.refund')}
                  size="md"
                  variant="danger"
                  disabled={!refundOk}
                  loading={refund.isPending}
                  onPress={runRefund}
                  testID="console-payment-refund"
                />
              </View>
            ) : null}
            <View style={styles.actions}>
              {picked.mark !== 'test' ? (
                <Button label={t('console.payments.markTest')} size="md" variant="secondary" disabled={reason.trim().length < 3} loading={mark.isPending} onPress={() => run('test')} testID="console-payment-test" />
              ) : null}
              {picked.mark !== 'void' ? (
                <Button label={t('console.payments.markVoid')} size="md" variant="danger" disabled={reason.trim().length < 3} loading={mark.isPending} onPress={() => run('void')} testID="console-payment-void" />
              ) : null}
              {picked.mark ? (
                <Button label={t('console.payments.countAgain')} size="md" variant="secondary" disabled={reason.trim().length < 3} loading={mark.isPending} onPress={() => run(null)} testID="console-payment-count" />
              ) : null}
              <Button label={t('common.cancel')} size="md" variant="ghost" onPress={() => choose(null)} />
            </View>
          </View>
        ) : null}
        <QueryState query={payments}>
          {(rows) => {
            const shown = rows.filter((p) => inPeriod(p, period ?? 'month'));
            if (shown.length === 0) return <EmptyState illustration="no-results" message={t('console.payments.none')} />;
            return (
              <View style={styles.list}>
                {shown.map((p) => (
                  <ListRow
                    key={p.id}
                    testID={`console-payment-${p.code}-${p.amount_minor}`}
                    title={`${p.salon} (${p.code})`}
                    meta={[
                      [p.months ? t('console.plans.months', { count: p.months }) : null, money(p.amount_minor, p.currency), dates.at(p.created_at, CONSOLE_ZONE, 'd MMM yyyy')]
                        .filter(Boolean)
                        .join(' · '),
                      ...(p.note ? [p.note] : []),
                      ...(p.refunded_minor > 0
                        ? [t('console.payments.refundedLine', { amount: money(p.refunded_minor, p.currency), remaining: money(leftOf(p), p.currency) })]
                        : []),
                      ...(p.mark && p.mark_reason
                        ? [t('console.payments.markLine', { reason: p.mark_reason, name: personName(p.marked_by_name, t) ?? 'Saloqo', date: dates.at(p.marked_at ?? p.created_at, CONSOLE_ZONE, 'd MMM yyyy') })]
                        : []),
                    ]}
                    badges={
                      <View style={styles.badges}>
                        {p.mark ? <StatusPill status="cancelled" label={t(`console.payments.mark.${p.mark}`)} /> : null}
                        {p.refunded_minor > 0 ? (
                          <StatusPill tone="warning" label={t(leftOf(p) === 0 ? 'console.payments.refundedAll' : 'console.payments.refundedPart')} />
                        ) : null}
                        {p.test_salon ? <StatusPill tone="info" label={t('console.payments.testSalon')} /> : null}
                        {p.closed ? <StatusPill tone="neutral" label={t('console.salons.closed')} /> : null}
                        {!p.counted ? <StatusPill tone="neutral" label={t('console.payments.notCounted')} /> : null}
                      </View>
                    }
                    chevron
                    onPress={() => choose(p)}
                  />
                ))}
              </View>
            );
          }}
        </QueryState>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  form: { gap: spacing.sm },
  refund: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
