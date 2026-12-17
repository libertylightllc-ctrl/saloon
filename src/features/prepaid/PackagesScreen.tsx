/**
 * Settings → Packages (owner): services with a number of sessions each, one price, months it lasts or no end, shared
 * or not, at every branch or the ones picked. Edits apply to new sales only; delete removes one never sold, else it
 * stops selling and is hidden while customers' sessions keep working.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, FormError, HeaderBand, ListRow, MoneyInput, QueryState, Screen, SectionHeader, Stepper, SwitchRow, Text, TextField, useToast } from '@/ui';

import { useDeletePackage, useEverSold, usePackages, useSavePackage, type Package, type PackageInput } from './api';
import { BranchesField, Field, WholeField, useActiveServices } from './fields';

export function PackagesScreen() {
  const { t, i18n } = useTranslation();
  const { business } = useWorkspace();
  const packages = usePackages(business.id);
  const services = useActiveServices(business.id);
  const name = (id: string) => services.find((s) => s.id === id)?.name ?? '';
  const [editing, setEditing] = useState<Package | 'new' | null>(null);

  return (
    <>
      <Screen header={<HeaderBand title={t('prepaid.packages.title')} onBack />}>
        <View style={styles.body}>
          <SectionHeader title={t('prepaid.packages.title')} actionLabel={t('prepaid.packages.new')} onAction={() => setEditing('new')} testID="package-add" />
          <QueryState query={packages}>
            {(rows) => (
              <View style={styles.list}>
                {rows.map((k) => (
                  <ListRow
                    key={k.id}
                    testID={`package-row-${k.name}`}
                    title={k.name}
                    meta={[
                      k.items.map((i) => `${name(i.service_id)} × ${i.sessions}`).join(' · '),
                      k.valid_months === null ? t('prepaid.common.noExpiry') : labelled(t('prepaid.packages.validFor'), String(k.valid_months), i18n.language),
                    ]}
                    trailing={<Text variant="bodyStrong">{formatMoney(k.price_minor)}</Text>}
                    chevron
                    onPress={() => setEditing(k)}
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
        title={editing === 'new' ? t('prepaid.packages.new') : t('prepaid.packages.edit')}
      >
        {editing ? <PackageForm key={editing === 'new' ? 'new' : editing.id} pkg={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </BottomSheet>
    </>
  );
}

function PackageForm({ pkg, onDone }: { pkg: Package | null; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const services = useActiveServices(business.id);
  const save = useSavePackage(business.id);
  const [form, setForm] = useState<PackageInput>(
    pkg ?? { name: '', price_minor: 0, valid_months: 3, shareable: false, items: [], all_branches: true, branch_ids: [] },
  );
  const [deleting, setDeleting] = useState(false);
  const set = (patch: Partial<PackageInput>) => setForm((f) => ({ ...f, ...patch }));
  const notAdded = services.filter((s) => !form.items.some((i) => i.service_id === s.id));
  const ready =
    form.name.trim().length >= 2 &&
    form.price_minor > 0 &&
    form.items.length > 0 &&
    (form.valid_months === null || form.valid_months > 0) &&
    (form.all_branches || form.branch_ids.length > 0) &&
    !save.isPending;

  if (deleting && pkg) return <DeletePackage pkg={pkg} onBack={() => setDeleting(false)} onDone={onDone} />;
  return (
    <View style={styles.form}>
      {pkg ? (
        <Text variant="small" color="textSecondary">
          {t('prepaid.packages.newSalesOnly')}
        </Text>
      ) : null}
      <TextField label={t('prepaid.packages.name')} value={form.name} onChangeText={(name) => set({ name })} maxLength={60} testID="package-name" />
      <MoneyInput label={t('services.fields.price')} value={form.price_minor || null} onChange={(v) => set({ price_minor: v ?? 0 })} testID="package-price" />
      <Field label={t('prepaid.packages.servicesAndSessions')}>
        {form.items.map((item) => (
          <View key={item.service_id} style={styles.item}>
            <Text style={styles.itemName}>{services.find((s) => s.id === item.service_id)?.name ?? ''}</Text>
            <Stepper
              value={item.sessions}
              min={0}
              max={100}
              itemLabel={t('prepaid.common.sessions')}
              onChange={(n) =>
                set({
                  items:
                    n === 0
                      ? form.items.filter((i) => i.service_id !== item.service_id)
                      : form.items.map((i) => (i.service_id === item.service_id ? { ...i, sessions: n } : i)),
                })
              }
              testID={`package-sessions-${services.find((s) => s.id === item.service_id)?.name ?? ''}`}
            />
          </View>
        ))}
        {notAdded.length > 0 ? (
          <View style={styles.chips}>
            {notAdded.map((s) => (
              <Chip
                key={s.id}
                icon="plus"
                label={s.name}
                onPress={() => set({ items: [...form.items, { service_id: s.id, sessions: 10 }] })}
                testID={`package-add-service-${s.name}`}
              />
            ))}
          </View>
        ) : null}
      </Field>
      <SwitchRow
        label={t('prepaid.common.noExpiry')}
        value={form.valid_months === null}
        onChange={(on) => set({ valid_months: on ? null : 3 })}
        testID="package-no-expiry"
      />
      {form.valid_months !== null ? (
        <WholeField label={t('prepaid.packages.validFor')} value={form.valid_months} max={60} onChange={(v) => set({ valid_months: v ?? 0 })} testID="package-months" />
      ) : null}
      <SwitchRow
        label={t('prepaid.packages.allowSharing')}
        hint={t('prepaid.packages.allowSharingHint')}
        value={form.shareable}
        onChange={(shareable) => set({ shareable })}
        testID="package-sharing"
      />
      <BranchesField businessId={business.id} value={form} onChange={(b) => set(b)} testID="package-branches" />
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={!ready}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            { ...form, name: form.name.trim() },
            {
              onSuccess: () => {
                toast(t('compliance.saved'));
                onDone();
              },
            },
          )
        }
        testID="package-save"
      />
      {pkg ? <Button label={t('compliance.delete')} icon="trash" variant="ghost" onPress={() => setDeleting(true)} testID="package-delete" /> : null}
    </View>
  );
}

function DeletePackage({ pkg, onBack, onDone }: { pkg: Package; onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const sold = useEverSold('package', pkg.id);
  const remove = useDeletePackage(business.id);
  return (
    <View style={styles.form}>
      <Text variant="bodyStrong">{t('prepaid.packages.deleteTitle')}</Text>
      <QueryState query={sold}>
        {(was) => <Text>{was ? t('prepaid.packages.deleteSold') : t('prepaid.packages.deleteNeverSold')}</Text>}
      </QueryState>
      <FormError error={remove.error} />
      <Button
        label={sold.data ? t('prepaid.common.stopSelling') : t('compliance.delete')}
        variant="danger"
        disabled={sold.data === undefined}
        loading={remove.isPending}
        onPress={() =>
          remove.mutate(pkg.id, {
            onSuccess: () => {
              toast(t('compliance.saved'));
              onDone();
            },
          })
        }
        testID="package-delete-confirm"
      />
      <Button label={t('common.cancel')} variant="ghost" onPress={onBack} testID="package-delete-cancel" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
  form: { gap: spacing.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemName: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
