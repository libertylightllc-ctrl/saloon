import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BILLING_LENGTHS, lengthTotal } from '@/config/pricing';
import { useAdminPlanAction, type AdminSalon } from '@/features/plan/api';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, PillTabs, Text, TextField, useToast } from '@/ui';

const MONTHS = [1, 6, 12] as const;

/** Record a plan payment (it runs from today, or from the current end) or end a plan (a note is needed). */
export function SalonPlanForm({ salon, onDone }: { salon: AdminSalon; onDone: () => void }) {
  // The salon's own monthly price (by its people): AED in the UAE, USD elsewhere.
  const price = salon.monthly_minor;
  const currency = salon.plan_currency;
  const { t } = useTranslation();
  const toast = useToast();
  const action = useAdminPlanAction();
  const [months, setMonths] = useState<number>(salon.requested_months ?? 1);
  // A length's price with its discount (6 at 10% off, 12 for the price of 10), as the owner's plan page shows it.
  const priceFor = (m: number) => lengthTotal(price, BILLING_LENGTHS.find((l) => l.months === m) ?? { months: m, payTenths: m * 10 });
  const [amount, setAmount] = useState<number | null>(priceFor(salon.requested_months ?? 1));
  const [note, setNote] = useState('');

  return (
    <View style={styles.sheet}>
      <PillTabs<string>
        items={MONTHS.map((m) => ({ key: String(m), label: t(`plan.monthsOption.${m}` as 'plan.monthsOption.1') }))}
        value={String(months)}
        onChange={(v) => {
          setMonths(Number(v));
          setAmount(priceFor(Number(v)));
        }}
        testID="admin-months"
      />
      <MoneyInput label={t('admin.amount')} value={amount} onChange={setAmount} currency={currency} testID="admin-amount" />
      <TextField label={t('admin.note')} placeholder={t('admin.notePlaceholder')} value={note} onChangeText={setNote} testID="admin-note" />
      <FormError error={action.error} />
      <Button
        label={t('admin.recordPayment', { total: formatMoney(amount ?? 0, currency) })}
        loading={action.isPending}
        disabled={amount === null}
        onPress={() =>
          action.mutate(
            { business: salon.business_id, action: 'activate', months, amount_minor: amount ?? 0, note },
            {
              onSuccess: () => {
                toast(t('admin.activated', { name: salon.name }));
                onDone();
              },
            },
          )
        }
        testID="admin-activate"
      />
      {salon.active ? (
        <Button
          label={t('admin.endPlan')}
          variant="ghost"
          disabled={note.trim().length < 3}
          onPress={() =>
            action.mutate(
              { business: salon.business_id, action: 'end', note },
              {
                onSuccess: () => {
                  toast(t('admin.ended', { name: salon.name }));
                  onDone();
                },
              },
            )
          }
          testID="admin-end"
        />
      ) : null}
      <Text variant="small" color="textSecondary">
        {t('admin.hint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.lg },
});
