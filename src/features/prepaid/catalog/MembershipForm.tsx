/**
 * A membership plan's form, a page of its own (Release 3.1, part C): Name → Services → Monthly Price → what it gives
 * (with the live summary) → Branches → grace days, carry over and the plan's rules (H 31); Cancel and Save fixed at the
 * bottom, with the reason while Save is off. New, Edit and Duplicate ("Name (Copy)", saved only with Save) open it.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import { HeaderBand, MoneyInput, Screen, SwitchRow, Text, TextField, useToast } from '@/ui';

import { useSaveMembership, type MembershipBenefit, type MembershipInput } from '../api';
import { BranchesField, Choice, Field, PercentField, WholeField } from '../fields';
import { AtHomeSwitch } from './AtHomeSwitch';
import { MembershipRules } from './MembershipRules';
import { SaveBar } from './SaveBar';
import { ServiceTickPicker, usePickerServices } from './ServicePicker';
import { MembershipSummaryCard } from './SummaryCard';
import { useFieldErrors } from './useFieldErrors';

export const NEW_MEMBERSHIP: MembershipInput = {
  name: '',
  monthly_price_minor: 0,
  benefit: 'visits',
  visits_per_month: 4,
  value_per_visit_minor: null,
  percent_bps: null,
  all_services: false,
  service_ids: [],
  grace_days: 3,
  carry_over: false,
  all_branches: true,
  branch_ids: [],
  terms: null,
  // One visit a day unless the owner changes it (Unlimited only).
  daily_limit: 1,
  joining_fee_minor: null,
  min_months: null,
  max_pause_days: null,
  at_home: true,
};

export function MembershipForm({
  initial,
  onClose,
}: {
  initial: MembershipInput;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const { services } = usePickerServices(business.id);
  const save = useSaveMembership(business.id);
  const fields = useFieldErrors();
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<MembershipInput>) => setForm((f) => ({ ...f, ...patch }));
  const percent = form.benefit === 'percent_off';
  const every = percent && form.all_services;
  // Only services still on the menu can be saved (save_membership refuses an archived one).
  const chosen = form.service_ids.filter((id) => services.some((s) => s.id === id));
  const why =
    form.name.trim().length < 2
      ? t('prepaid.form.needName')
      : !every && chosen.length === 0
        ? t('prepaid.form.needService')
        : form.monthly_price_minor <= 0
          ? t('prepaid.form.needPrice')
          : null;
  const ready =
    why === null &&
    (form.benefit !== 'visits' || (form.visits_per_month ?? 0) > 0) &&
    (form.benefit !== 'unlimited' || (form.value_per_visit_minor ?? 0) > 0) &&
    (!percent || (form.percent_bps ?? 0) > 0) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !fields.any &&
    !save.isPending;

  const submit = () =>
    save.mutate(
      {
        ...form,
        name: form.name.trim(),
        visits_per_month: form.benefit === 'visits' ? form.visits_per_month : null,
        value_per_visit_minor: form.benefit === 'unlimited' ? form.value_per_visit_minor : null,
        percent_bps: percent ? form.percent_bps : null,
        all_services: every,
        service_ids: every ? [] : chosen,
        carry_over: form.benefit === 'visits' && form.carry_over,
        terms: form.terms?.trim() || null,
        at_home: form.at_home ?? true,
        daily_limit: form.benefit === 'unlimited' ? (form.daily_limit ?? null) : null,
        joining_fee_minor: form.joining_fee_minor ?? null,
        min_months: form.min_months ?? null,
        max_pause_days: form.max_pause_days ?? null,
      },
      {
        onSuccess: () => {
          toast(t('compliance.saved'));
          onClose();
        },
      },
    );

  return (
    <Screen
      header={
        <HeaderBand
          title={form.id ? t('prepaid.memberships.edit') : t('prepaid.memberships.new')}
          onBack={onClose}
        />
      }
      footer={
        <SaveBar
          why={why}
          error={save.error}
          disabled={!ready}
          loading={save.isPending}
          onSave={submit}
          onCancel={onClose}
          testID="membership"
        />
      }
    >
      <View style={styles.form}>
        {form.id ? (
          <Text variant="small" color="textSecondary">
            {t('prepaid.packages.newSalesOnly')}
          </Text>
        ) : null}
        <TextField
          label={t('prepaid.memberships.name')}
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={80}
          testID="membership-name"
        />
        {every ? null : (
          <ServiceTickPicker
            businessId={business.id}
            label={t('prepaid.memberships.servicesItCovers')}
            value={form.service_ids}
            onChange={(service_ids) => set({ service_ids })}
            testID="membership"
          />
        )}
        <MoneyInput
          label={t('prepaid.memberships.monthlyPrice')}
          value={form.monthly_price_minor || null}
          onChange={(v) => set({ monthly_price_minor: v ?? 0 })}
          testID="membership-price"
        />
        <Field label={t('prepaid.memberships.whatItGives')}>
          <Choice<MembershipBenefit>
            options={[
              { key: 'visits', label: t('prepaid.memberships.visitsPerMonth') },
              { key: 'unlimited', label: t('prepaid.common.unlimited') },
              { key: 'percent_off', label: t('prepaid.common.percentOff') },
            ]}
            value={form.benefit}
            onChange={(benefit) =>
              set({ benefit, all_services: benefit === 'percent_off' ? form.all_services : false })
            }
            testID="membership-benefit"
          />
        </Field>
        {form.benefit === 'visits' ? (
          <WholeField
            label={t('prepaid.memberships.numberOfVisits')}
            value={form.visits_per_month}
            min={1}
            max={100}
            onChange={(visits_per_month) => set({ visits_per_month })}
            onWrong={fields.report('visits')}
            testID="membership-visits"
          />
        ) : null}
        {form.benefit === 'unlimited' ? (
          <MoneyInput
            label={t('prepaid.memberships.valuePerVisit')}
            hint={t('prepaid.memberships.valuePerVisitHint')}
            value={form.value_per_visit_minor}
            onChange={(value_per_visit_minor) => set({ value_per_visit_minor })}
            testID="membership-visit-value"
          />
        ) : null}
        {percent ? (
          <PercentField
            label={t('prepaid.common.percentOff')}
            value={form.percent_bps}
            onChange={(percent_bps) => set({ percent_bps })}
            onWrong={fields.report('percent')}
            testID="membership-percent"
          />
        ) : null}
        {percent ? (
          <SwitchRow
            label={t('prepaid.memberships.allServices')}
            value={form.all_services}
            onChange={(all_services) => set({ all_services })}
            testID="membership-all-services"
          />
        ) : null}
        <MembershipSummaryCard
          benefit={form.benefit}
          visits={form.visits_per_month}
          percentBps={form.percent_bps}
          monthly={form.monthly_price_minor}
          service={every ? services[0] : services.find((s) => s.id === chosen[0])}
        />
        <BranchesField
          businessId={business.id}
          value={form}
          onChange={(b) => set(b)}
          testID="membership-branches"
        />
        <WholeField
          label={t('prepaid.memberships.graceDays')}
          value={form.grace_days}
          max={31}
          onChange={(v) => set({ grace_days: v ?? 0 })}
          onWrong={fields.report('grace')}
          testID="membership-grace"
        />
        {form.benefit === 'visits' ? (
          <SwitchRow
            label={t('prepaid.memberships.carryOver')}
            value={form.carry_over}
            onChange={(carry_over) => set({ carry_over })}
            testID="membership-carry"
          />
        ) : null}
        <AtHomeSwitch value={form.at_home} onChange={(at_home) => set({ at_home })} testID="membership-at-home" />
        <MembershipRules form={form} onChange={set} report={fields.report} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
});
