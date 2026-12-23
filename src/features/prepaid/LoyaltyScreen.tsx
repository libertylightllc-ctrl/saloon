/**
 * Settings → Loyalty (owner): a stamp card, points, both or off, one setting per salon. Stamps come from the services
 * picked; points from money paid. Changes apply from now on: stamps and points already earned stay. Release 3.1 (part
 * D): a line under each type, "What The Customer Sees", the points rule in the salon's own numbers ("Earn 200 points
 * for every QAR 200", whole numbers) with a live example, and Save fixed at the bottom.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { activeCurrency, decimalsOf } from '@/lib/money';
import { spacing } from '@/theme';
import { HeaderBand, MoneyInput, QueryState, Screen, Text, useToast } from '@/ui';

import {
  useLoyaltySettings,
  useSaveLoyalty,
  type LoyaltySettings,
  type RewardCommission,
  type StampReward,
} from './api';
import { maxEarn } from './catalog/loyaltyMaths';
import { KindChoice, LoyaltyPreview, type Kind } from './catalog/LoyaltyParts';
import { SaveBar } from './catalog/SaveBar';
import { ServiceTickPicker } from './catalog/ServicePicker';
import { useFieldErrors } from './catalog/useFieldErrors';
import { BranchesField, Choice, Field, PercentField, WholeField } from './fields';

const kindOf = (s: LoyaltySettings): Kind =>
  s.stamps_on && s.points_on ? 'both' : s.stamps_on ? 'stamps' : s.points_on ? 'points' : 'off';

export function LoyaltyScreen() {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const settings = useLoyaltySettings(business.id);
  if (settings.data) return <LoyaltyForm initial={settings.data} />;
  return (
    <Screen header={<HeaderBand title={t('prepaid.loyalty.title')} onBack />}>
      <QueryState query={settings}>{() => null}</QueryState>
    </Screen>
  );
}

function LoyaltyForm({ initial }: { initial: LoyaltySettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const save = useSaveLoyalty(business.id);
  const fields = useFieldErrors();
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<LoyaltySettings>) => setForm((f) => ({ ...f, ...patch }));
  const kind = kindOf(form);
  const stamps = form.stamps_on;
  const points = form.points_on;
  const why = stamps && form.stamp_service_ids.length === 0 ? t('prepaid.form.needService') : null;
  const locked = useLocked()('loyalty');
  const ready =
    why === null &&
    (!stamps ||
      (form.stamps_needed >= 2 &&
        form.stamp_expiry_months > 0 &&
        (form.stamp_reward === 'free_service' || (form.stamp_reward_bps ?? 0) > 0))) &&
    (!points ||
      (form.points_earn > 0 &&
        form.points_earn_minor > 0 &&
        form.points_reward_points > 0 &&
        form.points_reward_minor > 0 &&
        form.points_expiry_months > 0)) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !fields.any &&
    !save.isPending;

  return (
    <Screen
      header={<HeaderBand title={t('prepaid.loyalty.title')} onBack />}
      footer={
        locked ? undefined : <SaveBar
          why={why}
          error={save.error}
          disabled={!ready}
          loading={save.isPending}
          onSave={() => save.mutate(form, { onSuccess: () => toast(t('compliance.saved')) })}
          testID="loyalty"
        />
      }
    >
      <View style={styles.form}>
        <Field label={t('prepaid.loyalty.type')}>
          <KindChoice
            value={kind}
            onChange={(k) =>
              set({
                stamps_on: k === 'stamps' || k === 'both',
                points_on: k === 'points' || k === 'both',
              })
            }
          />
        </Field>

        {stamps ? (
          <View style={styles.form}>
            <Text variant="h3">{t('prepaid.loyalty.stampCard')}</Text>
            <WholeField
              label={t('prepaid.loyalty.stampsForReward')}
              value={form.stamps_needed || null}
              min={2}
              max={100}
              onChange={(v) => set({ stamps_needed: v ?? 0 })}
              onWrong={fields.report('stampsNeeded')}
              testID="loyalty-stamps-needed"
            />
            <Field
              label={t('prepaid.loyalty.reward')}
              hint={
                form.stamp_reward === 'free_service'
                  ? t('prepaid.loyalty.freeServiceText')
                  : undefined
              }
            >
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
                onWrong={fields.report('stampPercent')}
                testID="loyalty-stamp-percent"
              />
            ) : null}
            <ServiceTickPicker
              businessId={business.id}
              label={t('prepaid.loyalty.servicesThatEarn')}
              value={form.stamp_service_ids}
              onChange={(stamp_service_ids) => set({ stamp_service_ids })}
              testID="loyalty-stamp"
            />
            <WholeField
              label={t('prepaid.loyalty.stampsExpire')}
              value={form.stamp_expiry_months || null}
              min={1}
              max={60}
              onChange={(v) => set({ stamp_expiry_months: v ?? 0 })}
              onWrong={fields.report('stampsExpire')}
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

        {points ? <PointsFields form={form} set={set} report={fields.report} /> : null}

        <LoyaltyPreview form={form} />
        {kind !== 'off' ? (
          <BranchesField
            businessId={business.id}
            value={form}
            onChange={(b) => set(b)}
            testID="loyalty-branches"
          />
        ) : null}
        <Text variant="small" color="textSecondary">
          {t('prepaid.loyalty.changesFromNow')}
        </Text>
      </View>
    </Screen>
  );
}

/** The points rule in the salon's own numbers, the reward, the minimum and the expiry. */
function PointsFields({
  form,
  set,
  report,
}: {
  form: LoyaltySettings;
  set: (patch: Partial<LoyaltySettings>) => void;
  report: (name: string) => (isWrong: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.form}>
      <Text variant="h3">{t('prepaid.loyalty.points')}</Text>
      <WholeField
        label={t('prepaid.loyalty.earnPoints')}
        value={form.points_earn || null}
        min={1}
        max={maxEarn(form.points_earn_minor, decimalsOf(activeCurrency()))}
        onChange={(v) => set({ points_earn: v ?? 0 })}
        onWrong={report('earn')}
        testID="loyalty-points-earn"
      />
      <MoneyInput
        label={t('prepaid.loyalty.forEvery')}
        value={form.points_earn_minor || null}
        onChange={(v) => set({ points_earn_minor: v ?? 0 })}
        testID="loyalty-points-every"
      />
      <WholeField
        label={t('prepaid.loyalty.pointsForReward')}
        value={form.points_reward_points || null}
        min={1}
        max={100_000}
        onChange={(v) => set({ points_reward_points: v ?? 0 })}
        onWrong={report('rewardPoints')}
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
        max={100_000}
        onChange={(v) => set({ points_min: v ?? 0 })}
        onWrong={report('min')}
        testID="loyalty-points-min"
      />
      <WholeField
        label={t('prepaid.loyalty.pointsExpire')}
        value={form.points_expiry_months || null}
        min={1}
        max={60}
        onChange={(v) => set({ points_expiry_months: v ?? 0 })}
        onWrong={report('pointsExpire')}
        testID="loyalty-points-expire"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
