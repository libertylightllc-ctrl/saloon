/** Cash Closing: tips nobody was chosen for, so Pay Out Tips cannot pay them yet. The owner gives each to someone. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useUnnamedTips } from '@/features/sales/nameTip';
import { NameTipSheet, type TipToName } from '@/features/sales/NameTipSheet';
import { saleTitle } from '@/features/sales/saleNumber';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, Text } from '@/ui';

export function UnnamedTips() {
  const { t } = useTranslation();
  const dates = useDates();
  const { branch, role } = useWorkspace();
  const tips = useUnnamedTips(branch.id);
  const [naming, setNaming] = useState<TipToName | null>(null);
  const owner = role === 'owner';
  if (!tips.data?.length) return null;
  return (
    <View style={styles.block} testID="unnamed-tips">
      <SectionHeader title={t('closing.unnamed.title')} />
      <Card variant="outlined" style={styles.card}>
        <Text color="textSecondary">{t(owner ? 'closing.unnamed.hint' : 'closing.unnamed.hintTeam')}</Text>
        {tips.data.map((tip) => {
          const title = saleTitle({ receipt_no: tip.receipt_no, number: tip.number }, t);
          return (
            <View key={tip.sale_id} style={styles.row} testID={`unnamed-tip-${title}`}>
              <View style={styles.flex}>
                <Text variant="bodyStrong" tabular>
                  {formatMoney(tip.left_minor)}
                </Text>
                <Text variant="small" color="textSecondary">{`${title} · ${dates.day(tip.business_date, 'EEE d MMM')}`}</Text>
              </View>
              {owner ? (
                <Button
                  label={t('closing.unnamed.choose')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setNaming({ saleId: tip.sale_id, title, day: tip.business_date, amount: tip.left_minor, suggestedId: tip.suggested_id })}
                  testID={`unnamed-choose-${title}`}
                />
              ) : null}
            </View>
          );
        })}
      </Card>
      <NameTipSheet tip={naming} onClose={() => setNaming(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
