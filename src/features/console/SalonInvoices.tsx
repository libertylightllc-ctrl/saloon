import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAdminInvoices } from '@/features/plan/invoiceApi';
import { InvoiceList } from '@/features/plan/InvoiceList';
import { spacing } from '@/theme';
import { QueryState, Text } from '@/ui';

/** The salon sheet's invoices (console Part 2.2): one per plan payment, newest first, each downloadable. */
export function SalonInvoices({ businessId }: { businessId: string }) {
  const { t } = useTranslation();
  const invoices = useAdminInvoices(businessId);
  return (
    <View style={styles.box} testID="console-salon-invoices">
      <Text variant="bodyStrong">{t('plan.invoices.title')}</Text>
      <QueryState
        query={invoices}
        isEmpty={(rows) => rows.length === 0}
        empty={
          <Text variant="small" color="textSecondary">
            {t('console.invoices.none')}
          </Text>
        }
      >
        {(rows) => <InvoiceList invoices={rows} />}
      </QueryState>
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: spacing.sm } });
