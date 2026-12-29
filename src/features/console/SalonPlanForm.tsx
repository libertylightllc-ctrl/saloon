import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAdminPlanAction, type AdminSalon, type PlanKey } from '@/features/plan/api';
import { firstPlan, PLAN_LENGTHS } from '@/features/plan/offersApi';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, PillTabs, QueryState, Text, TextField, useToast } from '@/ui';

import { planAmount, startingAmount, useSalonPrices, type SalonPrices } from './pricesApi';

const MONTHS = [1, 6, 12] as const;

/**
 * Record a plan payment (it runs from today, or from the current end) or end a plan (a note is needed). The amount that
 * arrived is typed, never filled in (owner, 29 Dec 2026); the list price stands beside it with "Use This Price": the waiting
 * request's own amount for the months it asked for (new prices apply to new periods only), otherwise today's for that length.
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
  const offers = prices.offers ?? null;
  const [plan, setPlan] = useState<PlanKey>(prices.request?.plan ?? (offers ? firstPlan(offers) : 'existing'));
  const [months, setMonths] = useState<number>(salon.requested_months ?? (offers ? 3 : 1));
  const priceOf = (p: PlanKey, m: number) => (offers ? planAmount(prices, p, m).amount : startingAmount(prices, m).amount);
  const [amount, setAmount] = useState<number | null>(null);
  const listed = priceOf(plan, months);
  const currency = offers ? 'USD' : startingAmount(prices, months).currency;
  const problem = offers ? planAmount(prices, plan, months).problem : null;
  const [note, setNote] = useState('');
  // How the salon paid, for its invoice (console Part 2.2); card payments come from Creem by themselves.
  const [method, setMethod] = useState<'bank' | 'other'>('bank');

  return (
    <View style={styles.sheet}>
      {offers ? (
        <PillTabs<PlanKey>
          items={offers.plans.map((p) => ({ key: p.plan, label: t(p.plan === 'existing' ? 'console.plansCard.existing' : `plan.names.${p.plan}`) }))}
          value={plan}
          onChange={(p) => {
            setPlan(p);
            setAmount(null);
          }}
          testID="admin-plan"
        />
      ) : null}
      <PillTabs<string>
        items={(offers ? PLAN_LENGTHS : MONTHS).map((m) => ({ key: String(m), label: offers ? t(`plan.length.${m}` as 'plan.length.3') : t(`plan.monthsOption.${m}` as 'plan.monthsOption.1') }))}
        value={String(months)}
        onChange={(v) => {
          setMonths(Number(v));
          setAmount(null);
        }}
        testID="admin-months"
      />
      <MoneyInput label={t('admin.amount')} value={amount} onChange={setAmount} currency={currency} testID="admin-amount" />
      {listed !== null ? (
        <View style={styles.listed}>
          <Text variant="small" color="textSecondary" testID="admin-list-price">
            {t('admin.listPrice', { amount: formatMoney(listed, currency) })}
          </Text>
          <Button label={t('admin.useListPrice')} size="sm" variant="secondary" onPress={() => setAmount(listed)} testID="admin-use-price" />
        </View>
      ) : null}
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
      {problem ? <Text testID="admin-plan-problem">{t(`errors.${problem}`)}</Text> : null}
      <FormError error={action.error} />
      {amount === null ? (
        <Text variant="small" color="textSecondary">
          {t('admin.typeAmount')}
        </Text>
      ) : null}
      <Button
        label={amount === null ? t('admin.record') : t('admin.recordPayment', { total: formatMoney(amount, currency) })}
        loading={action.isPending}
        disabled={amount === null || problem === 'too_many_people' || problem === 'plan_change_waiting'}
        onPress={() =>
          action.mutate(
            { business: salon.business_id, action: 'activate', months, amount_minor: amount ?? 0, note, method, ...(offers ? { plan } : {}) },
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
  listed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md, marginTop: -spacing.sm },
});
