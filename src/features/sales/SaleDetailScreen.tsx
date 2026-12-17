import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { isReceiptSnapshot } from '@/features/tax/printDoc';
import { snapshotOf } from '@/features/tax/snapshot';
import { SnapshotTotals } from '@/features/tax/SnapshotTotals';
import { TaxInvoiceSheet } from '@/features/tax/TaxInvoiceSheet';
import { useShareCreditNote } from '@/features/tax/useTaxDocs';
import { taxDisplayName } from '@/lib/i18n';
import { formatBps, formatMoney } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, HeaderBand, QueryState, Screen, SectionHeader, StatusPill, Text } from '@/ui';

import { staffNames, useSale } from './api';
import { RefundRequest } from './RefundRequest';
import { refundEffect } from './refundEffect';
import { SessionLine } from '@/features/prepaid/ReturnSession';

import { RefundSheet } from './RefundSheet';
import { useShareReceipt } from './useReceipt';
import { useWhatsAppReceipt } from './whatsappReceipt';

const STATUS_PILL = { completed: 'paid', partially_refunded: 'reversed', refunded: 'reversed' } as const;

function Row({ label, value, strong, testID }: { label: string; value: string; strong?: boolean; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? 'h4' : 'body'} color={strong ? 'text' : 'textSecondary'} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'h4' : 'bodyStrong'} tabular testID={testID}>
        {value}
      </Text>
    </View>
  );
}

/** What a refund took from the stylist reading their own sale: commission, and the tip if it was theirs. */
function RefundForMe({ effect }: { effect: ReturnType<typeof refundEffect> }) {
  const { t } = useTranslation();
  return (
    <>
      {effect.commission_minor > 0 ? (
        <Text variant="small" color="textOnTint" testID="refund-my-commission">
          {t('sales.refundMyCommission', { amount: formatMoney(-effect.commission_minor) })}
        </Text>
      ) : null}
      {effect.tip_minor !== null ? (
        <Text variant="small" color="textOnTint" testID="refund-my-tip">
          {effect.tip_minor > 0 ? t('sales.refundMyTip', { amount: formatMoney(-effect.tip_minor) }) : t('sales.refundTipKept')}
        </Text>
      ) : null}
    </>
  );
}

export function SaleDetailScreen() {
  const { t } = useTranslation();
  const dates = useDates();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business, role, employeeId } = useWorkspace();
  // A stylist sees what each refund on their own sale took from them (E7).
  const forMe = levelOf(role, 'viewSales') === 'own' && employeeId ? employeeId : null;
  const query = useSale(id);
  const share = useShareReceipt();
  const whatsapp = useWhatsAppReceipt();
  const creditNote = useShareCreditNote();
  const [refunding, setRefunding] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  const time = (iso: string) => dates.at(new Date(iso), business.timezone, 'd MMM yyyy · HH:mm');

  return (
    <>
      <Screen
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        header={
          <HeaderBand
            title={query.data ? (query.data.receipt_no ?? t('sales.number', { number: query.data.number })) : t('sales.title')}
            subtitle={query.data ? time(query.data.created_at) : undefined}
            onBack
          />
        }
      >
        <QueryState query={query}>
          {(sale) => {
            const left = sale.total_minor - sale.refunded_minor;
            // Sales with tax by country show what their receipt printed (the frozen copy).
            const snap = snapshotOf(sale.tax_snapshot);
            return (
              <View style={styles.body}>
                <View style={styles.head}>
                  <StatusPill
                    status={STATUS_PILL[sale.status]}
                    label={t(`sales.status.${sale.status}`)}
                  />
                  <Text color="textSecondary" style={styles.flex}>
                    {[sale.customer_name ?? t('queue.guest'), staffNames(sale)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Card variant="outlined" style={styles.card}>
                  {sale.sale_lines.map((l) => (
                    <View key={l.id} style={styles.line}>
                      <Row label={`${Number(l.qty)} × ${l.name_snapshot}`} value={formatMoney(Math.round(l.unit_price_minor * Number(l.qty)))} />
                      {l.employees?.full_name ? (
                        <Text variant="small" color="textSecondary" testID="sale-line-staff">
                          {t('sales.by', { name: l.employees.full_name })}
                        </Text>
                      ) : null}
                      <SessionLine line={l} branchId={sale.branch_id} onReturned={() => void query.refetch()} />
                    </View>
                  ))}
                </Card>
                {isReceiptSnapshot(snap) ? (
                  <Card variant="outlined" style={styles.card}>
                    <SnapshotTotals snap={snap} />
                    {sale.sale_payments.map((p) => (
                      <Row key={p.id} label={t('sales.paidBy', { method: t(`sale.methods.${p.method}` as 'sale.methods.cash') })} value={formatMoney(p.amount_minor)} />
                    ))}
                  </Card>
                ) : (
                <Card variant="outlined" style={styles.card}>
                  <Row label={t('sale.subtotal')} value={formatMoney(sale.subtotal_minor)} />
                  {sale.discount_minor ? <Row label={t('sale.discount')} value={formatMoney(-sale.discount_minor)} /> : null}
                  <Row
                    label={sale.vat_mode === 'on' ? t('tax.withRate', { rate: formatBps(sale.tax_rate_bps) }) : t('sale.vat')}
                    value={
                      sale.vat_mode !== 'on'
                        ? t('sale.vatNotApplied')
                        : sale.tax_inclusive
                          ? t('sale.vatIncluded', { amount: formatMoney(sale.vat_minor - sale.tax2_minor) })
                          : formatMoney(sale.vat_minor - sale.tax2_minor)
                    }
                    testID="sale-vat"
                  />
                  {sale.vat_mode === 'on' && sale.tax2_name && sale.tax2_rate_bps > 0 ? (
                    <Row
                      label={`${taxDisplayName(sale.tax2_name)} ${formatBps(sale.tax2_rate_bps)}`}
                      value={sale.tax_inclusive ? t('sale.vatIncluded', { amount: formatMoney(sale.tax2_minor) }) : formatMoney(sale.tax2_minor)}
                      testID="sale-tax2"
                    />
                  ) : null}
                  {sale.tip_minor ? <Row label={t('sale.tip')} value={formatMoney(sale.tip_minor)} /> : null}
                  <Row label={t('receipt.total')} value={formatMoney(sale.total_minor)} strong testID="sale-total" />
                  {sale.deposit_applied_minor ? (
                    <Row label={t('sale.depositApplied')} value={formatMoney(-sale.deposit_applied_minor)} />
                  ) : null}
                  {sale.sale_payments.map((p) => (
                    <Row key={p.id} label={t('sales.paidBy', { method: t(`sale.methods.${p.method}` as 'sale.methods.cash') })} value={formatMoney(p.amount_minor)} />
                  ))}
                </Card>
                )}
                {sale.refunds.length ? (
                  <View style={styles.card}>
                    <SectionHeader title={t('sales.refunds')} />
                    {sale.refunds.map((r) => (
                      <Card key={r.id} variant="tinted" style={styles.card}>
                        <Row
                          label={`${t(`sale.methods.${r.method}` as 'sale.methods.cash')} · ${time(r.created_at)}`}
                          value={formatMoney(-r.amount_minor)}
                        />
                        <Text variant="small" color="textOnTint">
                          {r.reason}
                        </Text>
                        {forMe ? <RefundForMe effect={refundEffect(sale, r, forMe)} /> : null}
                        {r.tax_snapshot ? (
                          <Button
                            label={t('receipt.creditNote')}
                            icon={Platform.OS === 'web' ? 'printer' : 'share'}
                            variant="ghost"
                            size="sm"
                            loading={creditNote.isPending}
                            onPress={() => creditNote.mutate(r)}
                            testID="refund-credit-note"
                          />
                        ) : null}
                      </Card>
                    ))}
                  </View>
                ) : null}
                <FormError error={share.error ?? whatsapp.error ?? creditNote.error} />
                <Button
                  label={t(Platform.OS === 'web' ? 'sale.printReceipt' : 'sale.shareReceipt')}
                  icon={Platform.OS === 'web' ? 'printer' : 'share'}
                  variant="secondary"
                  loading={share.isPending}
                  onPress={() => share.mutate(sale.id)}
                  testID="sale-print"
                />
                {/* Send the receipt again, e.g. when the customer did not get it (owner, 2026-10-19). */}
                <Button
                  label={t('sale.sendWhatsApp')}
                  icon="messageCircle"
                  variant="secondary"
                  loading={whatsapp.isPending}
                  onPress={() => whatsapp.mutate(sale.id)}
                  testID="sale-whatsapp"
                />
                {isReceiptSnapshot(snap) && snap.mode === 'tax' ? (
                  <Button label={t('taxInvoice.title')} icon="fileText" variant="secondary" onPress={() => setInvoicing(true)} testID="sale-tax-invoice" />
                ) : null}
                <RefundRequest sale={sale} />
                {can(role, 'refund') && left > 0 ? (
                  <Button label={t('sales.refund')} icon="rotate" variant="ghost" onPress={() => setRefunding(true)} testID="sale-refund" />
                ) : null}
              </View>
            );
          }}
        </QueryState>
      </Screen>
      {query.data && can(role, 'refund') ? (
        <RefundSheet sale={query.data} open={refunding} onClose={() => setRefunding(false)} />
      ) : null}
      {query.data ? (
        <TaxInvoiceSheet saleId={query.data.id} customerName={query.data.customer_name} open={invoicing} onClose={() => setInvoicing(false)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  line: { gap: 2 },
});
