import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { usePublicPrices } from '@/features/plan/api';
import { isCurrency } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Button, Card, QueryState, Text } from '@/ui';

import { PriceEditor } from './PriceEditor';
import { LIST_MONTHS, useAdminPriceList, type CurrencyPrices } from './pricesApi';
import { useConsoleTime } from './zone';

/**
 * Console → Settings → Prices (still-open brief of 29 Nov 2026, Part 2.1): per currency, what a branch costs (up to
 * the included logins) and each extra login, for 1, 6 and 12 months. A salon pays in its own currency when the list
 * has it, otherwise in USD; card payments are in USD. One currency is edited at a time, with a reason.
 */
export function PricesCard() {
  const { t } = useTranslation();
  const list = useAdminPriceList();
  const included = usePublicPrices().data?.included_people;
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <Card variant="outlined" style={styles.card} testID="console-prices">
      <Text variant="h4">{t('console.prices.title')}</Text>
      <Text color="textSecondary">{t('console.prices.hint', { count: included ?? 4 })}</Text>
      <QueryState query={list}>
        {(rows) => (
          <View style={styles.rows}>
            {rows.map((c) =>
              editing === c.currency ? (
                <PriceEditor key={c.currency} prices={c} onDone={() => setEditing(null)} />
              ) : (
                <CurrencyRow
                  key={c.currency}
                  c={c}
                  onEdit={editing ? undefined : () => setEditing(c.currency)}
                />
              ),
            )}
          </View>
        )}
      </QueryState>
    </Card>
  );
}

/** "AED · 1 month AED 50 a branch, AED 10 each extra login · 6 months … · 3 open salons use AED · changed 29 Nov". */
function CurrencyRow({ c, onEdit }: { c: CurrencyPrices; onEdit?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const time = useConsoleTime();
  const money = (minor: number) =>
    isCurrency(c.currency) ? formatMoney(minor, c.currency) : `${c.currency} ${minor / 100}`;
  return (
    <View
      style={[styles.row, { borderColor: theme.colors.border }]}
      testID={`console-price-${c.currency}`}
    >
      <View style={styles.flex}>
        <Text variant="bodyStrong">{c.currency}</Text>
        {c.lengths ? (
          LIST_MONTHS.map((m) => {
            const l = c.lengths!.find((x) => x.months === m);
            return l ? (
              <Text key={m} variant="small" testID={`console-price-${c.currency}-${m}`}>
                {t('console.prices.line', {
                  length: t(`plan.monthsOption.${m}` as 'plan.monthsOption.1'),
                  branch: money(l.branch_minor),
                  login: money(l.login_minor),
                })}
              </Text>
            ) : null;
          })
        ) : (
          <Text variant="small" color="textSecondary">
            {t('console.prices.notListed')}
          </Text>
        )}
        <Text variant="small" color="textSecondary">
          {[
            t('console.prices.salons', { count: c.salons, currency: c.currency }),
            c.changed_at ? t('console.prices.changed', { date: time.mine(c.changed_at) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {onEdit ? (
        <Button
          label={t(c.lengths ? 'console.prices.edit' : 'console.prices.add')}
          variant="ghost"
          size="sm"
          onPress={onEdit}
          testID={`console-price-edit-${c.currency}`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  rows: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  flex: { flex: 1, gap: 2 },
});
