/**
 * Settings → Loyalty (owner): a stamp card, points, both or off, one setting per salon. Stamps come from the services
 * picked; points from money paid. Changes apply from now on: stamps and points already earned stay.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { activeCurrency } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, FormError, HeaderBand, MoneyInput, QueryState, Screen, Text, useToast } from '@/ui';

import { useLoyaltySettings, useSaveLoyalty, type LoyaltySettings, type RewardCommission, type StampReward } from './api';
import { BranchesField, Choice, Field, PercentField, ServicesField, WholeField } from './fields';

type Kind = 'stamps' | 'points' | 'both' | 'off';

const kindOf = (s: LoyaltySettings): Kind =>
  s.stamps_on && s.points_on ? 'both' : s.stamps_on ? 'stamps' : s.points_on ? 'points' : 'off';

export function LoyaltyScreen() {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const settings = useLoyaltySettings(business.id);
  return (
    <Screen header={<HeaderBand title={t('prepaid.loyalty.title')} onBack />}>
      <QueryState query={settings}>{(s) => <LoyaltyForm initial={s} />}</QueryState>
    </Screen>
  );
}

function LoyaltyForm({ initial }: { initial: LoyaltySettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const save = useSaveLoyalty(business.id);
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<LoyaltySettings>) => setForm((f) => ({ ...f, ...patch }));
  const kind = kindOf(form);
  const stamps = form.stamps_on;
  const points = form.points_on;
  const ready =
    (!stamps ||
      (form.stamps_needed >= 2 &&
        form.stamp_service_ids.length > 0 &&
        form.stamp_expiry_months > 0 &&
        (form.stamp_reward === 'free_service' || (form.stamp_reward_bps ?? 0) > 0))) &&
    (!points || (form.points_per_unit > 0 && form.points_reward_points > 0 && form.points_reward_minor > 0 && form.points_expiry_months > 0)) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !save.isPending;

  return (
    <View style={styles.form}>
      <Field label={t('prepaid.loyalty.type')}>
        <Choice<Kind>
          options={[
            { key: 'stamps', label: t('prepaid.loyalty.stampCard') },
            { key: 'points', label: t('prepaid.loyalty.points') },
            { key: 'both', label: t('prepaid.loyalty.stampsAndPoints') },
            { key: 'off', label: t('prepaid.loyalty.off') },
          ]}
          value={kind}
          onChange={(k) => set({ stamps_on: k === 'stamps' || k === 'both', points_on: k === 'points' || k === 'both' })}
          testID="loyalty-kind"
        />
      </Field>

      {stamps ? (
        <View style={styles.form}>
          <Text variant="h3">{t('prepaid.loyalty.stampCard')}</Text>
          <WholeField
            label={t('prepaid.loyalty.stampsForReward')}
            value={form.stamps_needed || null}
            max={100}
            onChange={(v) => set({ stamps_needed: v ?? 0 })}
            testID="loyalty-stamps-needed"
          />
          <Field label={t('prepaid.loyalty.reward')}>
            <Choice<StampReward>
              options={[
                { key: 'free_service', label: t('prepaid.loyalty.freeService') },
                { key: 'percent_off', label: t('prepaid.common.percentOff') },
              ]}
              value={form.stamp_reward}
              onChange={(stamp_reward) => set({ stamp_reward })}
              testID="loyalty-stamp-reward"
            />
          </Field>
          {form.stamp_reward === 'percent_off' ? (
            <PercentField
              label={t('prepaid.common.percentOff')}
              value={form.stamp_reward_bps}
              onChange={(stamp_reward_bps) => set({ stamp_reward_bps })}
              testID="loyalty-stamp-percent"
            />
          ) : null}
          <ServicesField
            businessId={business.id}
            label={t('prepaid.loyalty.servicesThatEarn')}
            value={form.stamp_service_ids}
            onChange={(stamp_service_ids) => set({ stamp_service_ids })}
            testID="loyalty-stamp-service"
          />
          <WholeField
            label={t('prepaid.loyalty.stampsExpire')}
            value={form.stamp_expiry_months || null}
            max={60}
            onChange={(v) => set({ stamp_expiry_months: v ?? 0 })}
            testID="loyalty-stamps-expire"
          />
          <Field label={t('prepaid.loyalty.commissionOnFree')}>
            <Choice<RewardCommission>
              options={[
                { key: 'none', label: t('prepaid.loyalty.commissionNone') },
                { key: 'normal', label: t('prepaid.loyalty.normalPrice') },
              ]}
              value={form.free_reward_commission}
              onChange={(free_reward_commission) => set({ free_reward_commission })}
              testID="loyalty-free-commission"
            />
          </Field>
        </View>
      ) : null}

      {points ? (
        <View style={styles.form}>
          <Text variant="h3">{t('prepaid.loyalty.points')}</Text>
          <WholeField
            label={t('prepaid.loyalty.pointsPer', { amount: `${activeCurrency()} 1` })}
            value={form.points_per_unit || null}
            max={1000}
            onChange={(v) => set({ points_per_unit: v ?? 0 })}
            testID="loyalty-points-per"
          />
          <WholeField
            label={t('prepaid.loyalty.pointsForReward')}
            value={form.points_reward_points || null}
            max={100000}
            onChange={(v) => set({ points_reward_points: v ?? 0 })}
            testID="loyalty-points-reward"
          />
          <MoneyInput
            label={t('prepaid.loyalty.rewardValue')}
            value={form.points_reward_minor || null}
            onChange={(v) => set({ points_reward_minor: v ?? 0 })}
            testID="loyalty-reward-value"
          />
          <WholeField
            label={t('prepaid.loyalty.minimumPoints')}
            value={form.points_min}
            max={100000}
            onChange={(v) => set({ points_min: v ?? 0 })}
            testID="loyalty-points-min"
          />
          <WholeField
            label={t('prepaid.loyalty.pointsExpire')}
            value={form.points_expiry_months || null}
            max={60}
            onChange={(v) => set({ points_expiry_months: v ?? 0 })}
            testID="loyalty-points-expire"
          />
        </View>
      ) : null}

      {kind !== 'off' ? <BranchesField businessId={business.id} value={form} onChange={(b) => set(b)} testID="loyalty-branches" /> : null}
      <Text variant="small" color="textSecondary">
        {t('prepaid.loyalty.changesFromNow')}
      </Text>
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={!ready}
        loading={save.isPending}
        onPress={() => save.mutate(form, { onSuccess: () => toast(t('compliance.saved')) })}
        testID="loyalty-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
