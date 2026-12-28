import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isCurrency } from '@/lib/currencies';
import { sharePdf } from '@/lib/exportFile';
import { isLanguage, isRtlLanguage } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, FormError, ListRow, StatusPill } from '@/ui';

import type { Invoice } from './invoiceApi';
import { invoiceHtml } from './invoicePrint';

/** Downloads an invoice as a PDF in the reader's language (the print dialog on the web). */
export function useInvoicePdf() {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const theme = useTheme();
  return useMutation({
    mutationFn: (inv: Invoice) =>
      sharePdf(
        invoiceHtml(inv, {
          t: t as unknown as (key: string, values?: Record<string, unknown>) => string,
          day: (d) => dates.day(d, 'd MMM yyyy'),
          rtl: isLanguage(i18n.language) && isRtlLanguage(i18n.language),
          language: i18n.language,
          arabic: i18n.language === 'ar',
          ink: theme.colors.text,
          muted: theme.colors.textSecondary,
          line: theme.colors.gridLine,
          danger: semantic.error.main,
        }),
        t('invoice.fileTitle', { number: inv.number }),
      ),
  });
}

/**
 * Plan payment invoices, newest first (console Part 2.2): number, date, amount and length, "Void" or "Test" when it
 * is one, and Download. Used in Plan & billing and on the console's salon sheet.
 */
export function InvoiceList({ invoices, salon = false }: { invoices: Invoice[]; salon?: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const pdf = useInvoicePdf();
  return (
    <View style={styles.list}>
      {invoices.map((inv) => (
        <ListRow
          key={inv.id}
          title={inv.number}
          testID={`invoice-${inv.number}`}
          meta={[
            [
              dates.day(inv.issued_on, 'd MMM yyyy'),
              isCurrency(inv.currency) ? formatMoney(inv.amount_minor, inv.currency) : `${inv.currency} ${inv.amount_minor / 100}`,
              inv.months ? t('console.plans.months', { count: inv.months }) : null,
              salon ? inv.buyer.salon : null,
            ]
              .filter(Boolean)
              .join(' · '),
          ]}
          badges={
            inv.void || inv.series === 'TEST' ? (
              <View style={styles.badges}>
                {inv.void ? <StatusPill status="expired" label={t('plan.invoices.void')} /> : null}
                {inv.series === 'TEST' ? <StatusPill tone="info" label={t('plan.invoices.test')} /> : null}
              </View>
            ) : undefined
          }
          trailing={
            <Button
              label={t('plan.invoices.download')}
              icon="download"
              variant="ghost"
              size="sm"
              loading={pdf.isPending && pdf.variables?.id === inv.id}
              onPress={() => pdf.mutate(inv)}
              testID={`invoice-download-${inv.number}`}
            />
          }
        />
      ))}
      <FormError error={pdf.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  badges: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
});
