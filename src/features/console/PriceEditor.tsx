import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isCurrency, type CurrencyCode } from '@/lib/currencies';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, Text, TextField, useToast } from '@/ui';

import {
  LIST_MONTHS,
  REQUIRED_CURRENCIES,
  useSetPrice,
  type CurrencyPrices,
  type LengthPrice,
} from './pricesApi';

type Row = { branch: number | null; login: number | null };

/**
 * One currency's prices (Part 2.1): a branch and each extra login for 1, 6 and 12 months, with "Fill from the monthly
 * price" (6 months at 10% off, 12 for the price of 10, as before the list); a reason for Changes; take a currency other
 * than AED or USD off the list (its salons are then billed in USD).
 */
export function PriceEditor({ prices, onDone }: { prices: CurrencyPrices; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useSetPrice();
  const currency = prices.currency;
  const [rows, setRows] = useState<Record<number, Row>>(() =>
    Object.fromEntries(
      LIST_MONTHS.map((m) => {
        const l = prices.lengths?.find((x) => x.months === m);
        return [m, { branch: l?.branch_minor ?? null, login: l?.login_minor ?? null }];
      }),
    ),
  );
  const [reason, setReason] = useState('');
  const put = (m: number, part: Partial<Row>) =>
    setRows((r) => ({ ...r, [m]: { ...r[m]!, ...part } }));
  const lengths: LengthPrice[] | null = LIST_MONTHS.every(
    (m) => (rows[m]!.branch ?? 0) > 0 && rows[m]!.login !== null,
  )
    ? LIST_MONTHS.map((m) => ({
        months: m,
        branch_minor: rows[m]!.branch!,
        login_minor: rows[m]!.login!,
      }))
    : null;
  const reasonOk = reason.trim().length >= 3;
  const month = rows[1]!;
  const fill = () => {
    if (month.branch === null || month.login === null) return;
    put(6, { branch: Math.round(month.branch * 5.4), login: Math.round(month.login * 5.4) });
    put(12, { branch: month.branch * 10, login: month.login * 10 });
  };
  const save = (next: LengthPrice[] | null) =>
    set.mutate(
      { currency, lengths: next, reason },
      {
        onSuccess: () => {
          toast(t(next ? 'console.prices.saved' : 'console.prices.removed', { currency }));
          onDone();
        },
      },
    );
  const code: CurrencyCode | undefined = isCurrency(currency) ? currency : undefined;

  return (
    <View style={styles.box} testID={`console-price-form-${currency}`}>
      <Text variant="bodyStrong">{t('console.prices.editing', { currency })}</Text>
      {LIST_MONTHS.map((m) => (
        <View key={m} style={styles.length}>
          <Text variant="small" color="textSecondary">
            {t(`plan.monthsOption.${m}` as 'plan.monthsOption.1')}
          </Text>
          <View style={styles.pair}>
            <View style={styles.flex}>
              <MoneyInput
                label={t('console.prices.branch')}
                value={rows[m]!.branch}
                onChange={(v) => put(m, { branch: v })}
                currency={code}
                testID={`console-price-${m}-branch`}
              />
            </View>
            <View style={styles.flex}>
              <MoneyInput
                label={t('console.prices.login')}
                value={rows[m]!.login}
                onChange={(v) => put(m, { login: v })}
                currency={code}
                testID={`console-price-${m}-login`}
              />
            </View>
          </View>
        </View>
      ))}
      <Button
        label={t('console.prices.fill')}
        variant="ghost"
        size="sm"
        disabled={month.branch === null || month.login === null}
        onPress={fill}
        testID="console-price-fill"
      />
      <TextField
        label={t('console.prices.reason')}
        value={reason}
        onChangeText={setReason}
        testID="console-price-reason"
      />
      <FormError error={set.error} />
      <View style={styles.actions}>
        <Button
          label={t('console.prices.save', { currency })}
          disabled={!lengths || !reasonOk}
          loading={set.isPending}
          onPress={() => save(lengths)}
          testID="console-price-save"
        />
        <Button
          label={t('common.cancel')}
          variant="ghost"
          onPress={onDone}
          testID="console-price-cancel"
        />
      </View>
      {prices.lengths && !REQUIRED_CURRENCIES.includes(currency) ? (
        <View style={styles.remove}>
          <Button
            label={t('console.prices.remove', { currency })}
            variant="ghost"
            size="sm"
            disabled={!reasonOk || set.isPending}
            onPress={() => save(null)}
            testID="console-price-remove"
          />
          <Text variant="small" color="textSecondary">
            {t('console.prices.removeHint')}
          </Text>
        </View>
      ) : null}
      {REQUIRED_CURRENCIES.includes(currency) ? (
        <Text variant="small" color="textSecondary">
          {t('console.prices.required')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, paddingTop: spacing.sm },
  length: { gap: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 140 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  remove: { gap: spacing.xs },
});
