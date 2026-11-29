import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { spacing } from '@/theme';
import { Card, QueryState, Text } from '@/ui';

import { useMyInvoices } from './invoiceApi';
import { InvoiceList } from './InvoiceList';

/** Plan & billing → Invoices (console Part 2.2): one per plan payment, newest first, each downloadable as a PDF. */
export function InvoicesCard({ businessId }: { businessId: string }) {
  const { t } = useTranslation();
  const invoices = useMyInvoices(businessId);
  return (
    <Card variant="outlined" style={styles.card} testID="plan-invoices">
      <Text variant="h4">{t('plan.invoices.title')}</Text>
      <QueryState
        query={invoices}
        isEmpty={(rows) => rows.length === 0}
        empty={
          <Text color="textSecondary" testID="plan-invoices-empty">
            {t('plan.invoices.empty')}
          </Text>
        }
      >
        {(rows) => <InvoiceList invoices={rows} />}
      </QueryState>
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.md } });
