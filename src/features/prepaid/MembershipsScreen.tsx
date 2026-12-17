/**
 * Settings → Memberships (owner): a monthly price and one benefit (visits a month, unlimited, or a % off), the services
 * it covers, grace days, carry over, at every branch or the ones picked. Edits apply to new sales only; delete removes
 * one nobody joined, else it stops selling and is hidden while customers' memberships keep working.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatBps, formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, HeaderBand, ListRow, MoneyInput, QueryState, Screen, SectionHeader, SwitchRow, Text, TextField, useToast } from '@/ui';

import { useDeleteMembership, useEverSold, useMemberships, useSaveMembership, type Membership, type MembershipBenefit, type MembershipInput } from './api';
import { BranchesField, Choice, Field, PercentField, ServicesField, WholeField } from './fields';

const EMPTY: MembershipInput = {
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
};

export function useBenefitLabel() {
  const { t, i18n } = useTranslation();
  return (m: Pick<Membership, 'benefit' | 'visits_per_month' | 'percent_bps'>) =>
    m.benefit === 'visits'
      ? labelled(t('prepaid.memberships.visitsPerMonth'), String(m.visits_per_month ?? 0), i18n.language)
      : m.benefit === 'unlimited'
        ? t('prepaid.common.unlimited')
        : // "20% Off" (Arafath, 17 Dec), not "% Off: 20%".
          t('prepaid.common.percentOffValue', { percent: formatBps(m.percent_bps ?? 0) });
}

export function MembershipsScreen() {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const memberships = useMemberships(business.id);
  const benefit = useBenefitLabel();
  const [editing, setEditing] = useState<Membership | 'new' | null>(null);

  return (
    <>
      <Screen header={<HeaderBand title={t('prepaid.memberships.title')} onBack />}>
        <View style={styles.body}>
          <SectionHeader title={t('prepaid.memberships.title')} actionLabel={t('prepaid.memberships.new')} onAction={() => setEditing('new')} testID="membership-add" />
          <QueryState query={memberships}>
            {(rows) => (
              <View style={styles.list}>
                {rows.map((m) => (
                  <ListRow
                    key={m.id}
                    testID={`membership-row-${m.name}`}
                    title={m.name}
                    meta={[benefit(m)]}
                    trailing={<Text variant="bodyStrong">{formatMoney(m.monthly_price_minor)}</Text>}
                    chevron
                    onPress={() => setEditing(m)}
                  />
                ))}
              </View>
            )}
          </QueryState>
        </View>
      </Screen>
      <BottomSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('prepaid.memberships.new') : t('prepaid.memberships.edit')}
      >
        {editing ? (
          <MembershipForm key={editing === 'new' ? 'new' : editing.id} membership={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
        ) : null}
      </BottomSheet>
    </>
  );
}

function MembershipForm({ membership, onDone }: { membership: Membership | null; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const save = useSaveMembership(business.id);
  const [form, setForm] = useState<MembershipInput>(membership ?? EMPTY);
  const [deleting, setDeleting] = useState(false);
  const set = (patch: Partial<MembershipInput>) => setForm((f) => ({ ...f, ...patch }));
  const percent = form.benefit === 'percent_off';
  const ready =
    form.name.trim().length >= 2 &&
    form.monthly_price_minor > 0 &&
    (form.benefit !== 'visits' || (form.visits_per_month ?? 0) > 0) &&
    (form.benefit !== 'unlimited' || (form.value_per_visit_minor ?? 0) > 0) &&
    (!percent || (form.percent_bps ?? 0) > 0) &&
    ((percent && form.all_services) || form.service_ids.length > 0) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !save.isPending;

  if (deleting && membership) return <DeleteMembership membership={membership} onBack={() => setDeleting(false)} onDone={onDone} />;
  return (
    <View style={styles.form}>
      {membership ? (
        <Text variant="small" color="textSecondary">
          {t('prepaid.packages.newSalesOnly')}
        </Text>
      ) : null}
      <TextField label={t('prepaid.memberships.name')} value={form.name} onChangeText={(name) => set({ name })} maxLength={60} testID="membership-name" />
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
          onChange={(benefit) => set({ benefit, all_services: benefit === 'percent_off' ? form.all_services : false })}
          testID="membership-benefit"
        />
      </Field>
      {form.benefit === 'visits' ? (
        <WholeField
          label={t('prepaid.memberships.numberOfVisits')}
          value={form.visits_per_month}
          max={100}
          onChange={(visits_per_month) => set({ visits_per_month })}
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
        <PercentField label={t('prepaid.common.percentOff')} value={form.percent_bps} onChange={(percent_bps) => set({ percent_bps })} testID="membership-percent" />
      ) : null}
      {percent ? (
        <SwitchRow label={t('prepaid.memberships.allServices')} value={form.all_services} onChange={(all_services) => set({ all_services })} testID="membership-all-services" />
      ) : null}
      {percent && form.all_services ? null : (
        <ServicesField
          businessId={business.id}
          label={t('prepaid.memberships.servicesItCovers')}
          value={form.service_ids}
          onChange={(service_ids) => set({ service_ids })}
          testID="membership-service"
        />
      )}
      <WholeField label={t('prepaid.memberships.graceDays')} value={form.grace_days} max={31} onChange={(v) => set({ grace_days: v ?? 0 })} testID="membership-grace" />
      {form.benefit === 'visits' ? (
        <SwitchRow label={t('prepaid.memberships.carryOver')} value={form.carry_over} onChange={(carry_over) => set({ carry_over })} testID="membership-carry" />
      ) : null}
      <BranchesField businessId={business.id} value={form} onChange={(b) => set(b)} testID="membership-branches" />
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={!ready}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            {
              ...form,
              name: form.name.trim(),
              visits_per_month: form.benefit === 'visits' ? form.visits_per_month : null,
              value_per_visit_minor: form.benefit === 'unlimited' ? form.value_per_visit_minor : null,
              percent_bps: percent ? form.percent_bps : null,
              all_services: percent && form.all_services,
              carry_over: form.benefit === 'visits' && form.carry_over,
            },
            {
              onSuccess: () => {
                toast(t('compliance.saved'));
                onDone();
              },
            },
          )
        }
        testID="membership-save"
      />
      {membership ? <Button label={t('compliance.delete')} icon="trash" variant="ghost" onPress={() => setDeleting(true)} testID="membership-delete" /> : null}
    </View>
  );
}

function DeleteMembership({ membership, onBack, onDone }: { membership: Membership; onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const sold = useEverSold('membership', membership.id);
  const remove = useDeleteMembership(business.id);
  return (
    <View style={styles.form}>
      <Text variant="bodyStrong">{t('prepaid.memberships.deleteTitle')}</Text>
      <QueryState query={sold}>
        {(was) => <Text>{was ? t('prepaid.memberships.deleteJoined') : t('prepaid.memberships.deleteNeverJoined')}</Text>}
      </QueryState>
      <FormError error={remove.error} />
      <Button
        label={sold.data ? t('prepaid.common.stopSelling') : t('compliance.delete')}
        variant="danger"
        disabled={sold.data === undefined}
        loading={remove.isPending}
        onPress={() =>
          remove.mutate(membership.id, {
            onSuccess: () => {
              toast(t('compliance.saved'));
              onDone();
            },
          })
        }
        testID="membership-delete-confirm"
      />
      <Button label={t('common.cancel')} variant="ghost" onPress={onBack} testID="membership-delete-cancel" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
  form: { gap: spacing.md },
});
