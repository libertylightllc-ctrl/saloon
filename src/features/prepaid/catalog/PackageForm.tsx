/**
 * A package's form, a page of its own (Release 3.1, part C), in the order Name → Services → Price (with the live
 * summary) → Validity → Branches → Sharing → Terms; Cancel and Save fixed at the bottom, with the reason while Save is off.
 * New, Edit and Duplicate (filled in as "Name (Copy)", saved only with Save) open it.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import { HeaderBand, MoneyInput, Screen, SwitchRow, Text, TextField, useToast } from '@/ui';

import { useSavePackage, type PackageInput } from '../api';
import { BranchesField } from '../fields';
import { AtHomeSwitch } from './AtHomeSwitch';
import { SaveBar } from './SaveBar';
import { ServicePicker, usePickerServices } from './ServicePicker';
import { PackageSummaryCard } from './SummaryCard';
import { useFieldErrors } from './useFieldErrors';
import { ValidityField } from './ValidityField';

export const NEW_PACKAGE: PackageInput = {
  name: '',
  price_minor: 0,
  valid_months: 3,
  shareable: false,
  terms: null,
  items: [],
  at_home: true,
  all_branches: true,
  branch_ids: [],
};

export function PackageForm({ initial, onClose }: { initial: PackageInput; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const { services } = usePickerServices(business.id);
  const save = useSavePackage(business.id);
  const fields = useFieldErrors();
  const [form, setForm] = useState(initial);
  const set = (patch: Partial<PackageInput>) => setForm((f) => ({ ...f, ...patch }));
  const active = new Set(services.map((s) => s.id));
  // Only services still on the menu can be saved (save_package refuses an archived one).
  const items = form.items.filter((i) => active.has(i.service_id) && i.sessions > 0);
  const why =
    form.name.trim().length < 2
      ? t('prepaid.form.needName')
      : items.length === 0
        ? t('prepaid.form.needService')
        : form.price_minor <= 0
          ? t('prepaid.form.needPrice')
          : null;
  const ready =
    why === null &&
    (form.valid_months === null || (form.valid_months >= 1 && form.valid_months <= 60)) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !fields.any &&
    !save.isPending;

  const submit = () =>
    save.mutate(
      {
        id: form.id,
        name: form.name.trim(),
        price_minor: form.price_minor,
        valid_months: form.valid_months,
        shareable: form.shareable,
        terms: form.terms?.trim() || null,
        at_home: form.at_home ?? true,
        items,
        all_branches: form.all_branches,
        branch_ids: form.branch_ids,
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
          title={form.id ? t('prepaid.packages.edit') : t('prepaid.packages.new')}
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
          testID="package"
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
          label={t('prepaid.packages.name')}
          value={form.name}
          onChangeText={(name) => set({ name })}
          maxLength={80}
          testID="package-name"
        />
        <ServicePicker
          businessId={business.id}
          label={t('prepaid.packages.servicesAndSessions')}
          value={form.items}
          onChange={(next) => set({ items: next })}
          withSessions
          testID="package"
        />
        <MoneyInput
          label={t('services.fields.price')}
          value={form.price_minor || null}
          onChange={(v) => set({ price_minor: v ?? 0 })}
          testID="package-price"
        />
        <PackageSummaryCard items={items} services={services} price={form.price_minor} />
        <ValidityField
          value={form.valid_months}
          onChange={(valid_months) => set({ valid_months })}
          onWrong={fields.report('months')}
          testID="package-validity"
        />
        <BranchesField
          businessId={business.id}
          value={form}
          onChange={(b) => set(b)}
          testID="package-branches"
        />
        <SwitchRow
          label={t('prepaid.packages.allowSharing')}
          hint={t('prepaid.packages.allowSharingHint')}
          value={form.shareable}
          onChange={(shareable) => set({ shareable })}
          testID="package-sharing"
        />
        <AtHomeSwitch value={form.at_home} onChange={(at_home) => set({ at_home })} testID="package-at-home" />
        <TextField
          label={t('prepaid.memberships.terms')}
          hint={t('prepaid.memberships.termsHint')}
          value={form.terms ?? ''}
          onChangeText={(terms) => set({ terms })}
          maxLength={200}
          multiline
          testID="package-terms"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
});
