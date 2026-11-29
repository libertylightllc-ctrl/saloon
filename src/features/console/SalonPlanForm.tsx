import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAdminPlanAction, type AdminSalon } from '@/features/plan/api';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, PillTabs, QueryState, Text, TextField, useToast } from '@/ui';

import { startingAmount, useSalonPrices, type SalonPrices } from './pricesApi';

const MONTHS = [1, 6, 12] as const;

/**
 * Record a plan payment (it runs from today, or from the current end) or end a plan (a note is needed). The amount
 * starts from the price list (Part 2.1): the waiting request's own amount for the months it asked for (new prices apply
 * to new periods only), otherwise the salon's price for that length today.
 */
export function SalonPlanForm({ salon, onDone }: { salon: AdminSalon; onDone: () => void }) {
  const prices = useSalonPrices(salon.business_id);
  return (
    <QueryState query={prices} skeletonRows={2}>
      {(p) => <PlanForm salon={salon} prices={p} onDone={onDone} />}
    </QueryState>
  );
}

function PlanForm({ salon, prices, onDone }: { salon: AdminSalon; prices: SalonPrices; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const action = useAdminPlanAction();
  const [months, setMonths] = useState<number>(salon.requested_months ?? 1);
  const [amount, setAmount] = useState<number | null>(startingAmount(prices, months).amount);
  const currency = startingAmount(prices, months).currency;
  const [note, setNote] = useState('');
  // How the salon paid, for its invoice (console Part 2.2); card payments come from Creem by themselves.
  const [method, setMethod] = useState<'bank' | 'other'>('bank');

  return (
    <View style={styles.sheet}>
      <PillTabs<string>
        items={MONTHS.map((m) => ({ key: String(m), label: t(`plan.monthsOption.${m}` as 'plan.monthsOption.1') }))}
        value={String(months)}
        onChange={(v) => {
          setMonths(Number(v));
          setAmount(startingAmount(prices, Number(v)).amount);
        }}
        testID="admin-months"
      />
      <MoneyInput label={t('admin.amount')} value={amount} onChange={setAmount} currency={currency} testID="admin-amount" />
      <PillTabs<'bank' | 'other'>
        items={[
          { key: 'bank', label: t('admin.method.bank') },
          { key: 'other', label: t('admin.method.other') },
        ]}
        value={method}
        onChange={setMethod}
        testID="admin-method"
      />
      <TextField label={t('admin.note')} placeholder={t('admin.notePlaceholder')} value={note} onChangeText={setNote} testID="admin-note" />
      <FormError error={action.error} />
      <Button
        label={t('admin.recordPayment', { total: formatMoney(amount ?? 0, currency) })}
        loading={action.isPending}
        disabled={amount === null}
        onPress={() =>
          action.mutate(
            { business: salon.business_id, action: 'activate', months, amount_minor: amount ?? 0, note, method },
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
