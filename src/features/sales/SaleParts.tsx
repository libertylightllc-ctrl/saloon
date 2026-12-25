/**
 * The sale's page: its lines and its totals. Release 3.1 (brief part E): each line says how it was paid ("Joining
 * Fee", "Points Reward"…), a package session or membership visit has a clear Return button, and the discount is named
 * by what it was (points, a membership's % off, the stamp card's reward, the typed discount).
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SessionLine } from '@/features/prepaid/ReturnSession';
import { isReceiptSnapshot } from '@/features/tax/printDoc';
import {
  discountLabel,
  discountParts,
  lineBenefit,
  lineName,
  type Say,
} from '@/features/tax/receiptBenefits';
import type { Translate } from '@/features/tax/receiptDoc';
import type { DocumentSnapshot } from '@/features/tax/snapshot';
import { SnapshotTotals } from '@/features/tax/SnapshotTotals';
import { taxDisplayName } from '@/lib/i18n';
import { formatBps, formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import type { SaleDetail } from './api';

/** Words whose keys are chosen at run time (a benefit, a discount's kind). */
function useSay(): Say {
  const { t } = useTranslation();
  return (key, values) => (t as unknown as Translate)(key, values?.(false));
}

export function SaleRow({
  label,
  value,
  strong,
  testID,
}: {
  label: string;
  value: string;
  strong?: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.row}>
      <Text
        variant={strong ? 'h4' : 'body'}
        color={strong ? 'text' : 'textSecondary'}
        style={styles.flex}
      >
        {label}
      </Text>
      <Text variant={strong ? 'h4' : 'bodyStrong'} tabular testID={testID}>
        {value}
      </Text>
    </View>
  );
}

export function SaleLines({ sale, onReturned }: { sale: SaleDetail; onReturned: () => void }) {
  const { t } = useTranslation();
  const say = useSay();
  return (
    <Card variant="outlined" style={styles.card}>
      {sale.sale_lines.map((l) => {
        // A package session or a membership visit says so in its own row (with Return).
        const benefit =
          l.kind === 'package_use' || l.kind === 'membership_use' ? null : lineBenefit(l, say);
        return (
          <View key={l.id} style={styles.line}>
            <SaleRow
              label={`${Number(l.qty)} × ${lineName(l, say)}`}
              value={formatMoney(Math.round(l.unit_price_minor * Number(l.qty)))}
            />
            {benefit ? (
              <Text variant="small" color="textSecondary" testID="sale-line-benefit">
                {benefit}
              </Text>
            ) : null}
            {l.sale_line_shares ? (
              <Text variant="small" color="textSecondary" testID="sale-line-staff">
                {`${t('pets.pair.bath')}: ${l.sale_line_shares.employees?.full_name ?? '…'} (${formatBps(l.sale_line_shares.share_bps)}) · ${t('pets.pair.groom')}: ${l.employees?.full_name ?? '…'}`}
              </Text>
            ) : l.employees?.full_name ? (
              <Text variant="small" color="textSecondary" testID="sale-line-staff">
                {t('sales.by', { name: l.employees.full_name })}
              </Text>
            ) : null}
            <SessionLine line={l} branchId={sale.branch_id} onReturned={onReturned} />
          </View>
        );
      })}
    </Card>
  );
}

function Payments({ sale }: { sale: SaleDetail }) {
  const { t } = useTranslation();
  return (
    <>
      {sale.sale_payments.map((p) => (
        <SaleRow
          key={p.id}
          label={t('sales.paidBy', {
            method: t(`sale.methods.${p.method}` as 'sale.methods.cash'),
          })}
          value={formatMoney(p.amount_minor)}
        />
      ))}
    </>
  );
}

/** Sales with tax by country show what their receipt printed (the frozen copy); older sales their own columns. */
export function SaleTotals({ sale, snap }: { sale: SaleDetail; snap: DocumentSnapshot | null }) {
  const { t } = useTranslation();
  const say = useSay();
  if (isReceiptSnapshot(snap)) {
    return (
      <Card variant="outlined" style={styles.card}>
        <SnapshotTotals snap={snap} lines={sale.sale_lines} />
        <Payments sale={sale} />
      </Card>
    );
  }
  const tax1 = sale.vat_minor - sale.tax2_minor;
  return (
    <Card variant="outlined" style={styles.card}>
      <SaleRow label={t('sale.subtotal')} value={formatMoney(sale.subtotal_minor)} />
      {discountParts({
        total: sale.discount_minor,
        subtotal: sale.subtotal_minor,
        lines: sale.sale_lines,
      }).map((d, i) => (
        <SaleRow
          key={`${d.kind}-${i}`}
          label={discountLabel(d, say)}
          value={formatMoney(-d.amount)}
          testID={`sale-discount-${d.kind}`}
        />
      ))}
      <SaleRow
        label={
          sale.vat_mode === 'on'
            ? t('tax.withRate', { rate: formatBps(sale.tax_rate_bps) })
            : t('sale.vat')
        }
        value={
          sale.vat_mode !== 'on'
            ? t('sale.vatNotApplied')
            : sale.tax_inclusive
              ? t('sale.vatIncluded', { amount: formatMoney(tax1) })
              : formatMoney(tax1)
        }
        testID="sale-vat"
      />
      {sale.vat_mode === 'on' && sale.tax2_name && sale.tax2_rate_bps > 0 ? (
        <SaleRow
          label={`${taxDisplayName(sale.tax2_name)} ${formatBps(sale.tax2_rate_bps)}`}
          value={
            sale.tax_inclusive
              ? t('sale.vatIncluded', { amount: formatMoney(sale.tax2_minor) })
              : formatMoney(sale.tax2_minor)
          }
          testID="sale-tax2"
        />
      ) : null}
      {sale.tip_minor ? (
        <SaleRow label={t('sale.tip')} value={formatMoney(sale.tip_minor)} />
      ) : null}
      <SaleRow
        label={t('receipt.total')}
        value={formatMoney(sale.total_minor)}
        strong
        testID="sale-total"
      />
      {sale.deposit_applied_minor ? (
        <SaleRow
          label={t('sale.depositApplied')}
          value={formatMoney(-sale.deposit_applied_minor)}
        />
      ) : null}
      <Payments sale={sale} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  line: { gap: 2 },
});
