/**
 * Settings → Pet Settings (Release 6): what weight makes a dog small, medium or large, kilograms or pounds, the
 * vaccinations asked for, and whether check-in stops without them.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Choice, Field } from '@/features/leave/parts';
import { WholeField } from '@/features/prepaid/fields';
import { spacing } from '@/theme';
import { Button, Chip, FormError, HeaderBand, QueryState, Screen, SectionHeader, SwitchRow, Text, TextField, useToast } from '@/ui';

import { usePetSettings, useSavePetSettings } from './api';
import { COMMON_VACCINATIONS, gramsOf, limitsOk, weightIn, type PetSettings } from './petRules';

const LIMITS = [
  ['small', 'small_max_g'],
  ['medium', 'medium_max_g'],
  ['large', 'large_max_g'],
] as const;

export function PetSettingsScreen() {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const settings = usePetSettings(business.id);
  if (settings.data) return <SettingsForm saved={settings.data} />;
  return (
    <Screen header={<HeaderBand title={t('pets.settings.title')} onBack />}>
      <QueryState query={settings}>{() => null}</QueryState>
    </Screen>
  );
}

function SettingsForm({ saved }: { saved: PetSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const save = useSavePetSettings(business.id);
  const [form, setForm] = useState(saved);
  const set = (patch: Partial<PetSettings>) => setForm((f) => ({ ...f, ...patch }));
  const [wrong, setWrong] = useState<readonly string[]>([]);
  const inOrder = limitsOk(form);
  return (
    <Screen
      header={<HeaderBand title={t('pets.settings.title')} onBack />}
      footer={
        <View style={styles.stack}>
          <FormError error={save.error} />
          <Button
            label={t('common.save')}
            disabled={wrong.length > 0 || !inOrder}
            loading={save.isPending}
            onPress={() => save.mutate(form, { onSuccess: () => toast(t('pets.settings.saved')) })}
            testID="pet-settings-save"
          />
        </View>
      }
    >
      <View style={styles.body}>
        <View style={styles.stack}>
          <SectionHeader title={t('pets.settings.sizes')} />
          <Field label={t('pets.settings.unit')}>
            <Choice
              options={(['kg', 'lb'] as const).map((key) => ({ key, label: key }))}
              value={form.weight_unit}
              onChange={(weight_unit) => {
                setWrong([]);
                set({ weight_unit });
              }}
              testID="pet-unit"
            />
          </Field>
          {LIMITS.map(([size, key]) => (
            <LimitField
              // A new unit starts the field again, in that unit.
              key={`${key}-${form.weight_unit}`}
              label={t('pets.settings.upTo', { size: t(`pets.size.${size}`), unit: form.weight_unit })}
              grams={form[key]}
              unit={form.weight_unit}
              onChange={(grams) => {
                setWrong((w) => (grams === null ? [...w.filter((x) => x !== key), key] : w.filter((x) => x !== key)));
                if (grams !== null) set({ [key]: grams });
              }}
              testID={`pet-limit-${size}`}
            />
          ))}
          <Text variant="small" color="textSecondary">
            {t('pets.settings.giant')}
          </Text>
          {inOrder ? null : (
            <Text variant="small" color="primaryText" accessibilityLiveRegion="polite" testID="pet-limits-wrong">
              {t('pets.settings.order')}
            </Text>
          )}
        </View>
        <View style={styles.stack}>
          <SectionHeader title={t('pets.rebook.title')} />
          <WholeField
            label={t('pets.rebook.usual')}
            hint={t('pets.rebook.usualHint')}
            value={form.rebook_days}
            min={1}
            max={730}
            onChange={(days) => {
              setWrong((w) => (days === null ? [...w.filter((x) => x !== 'rebook'), 'rebook'] : w.filter((x) => x !== 'rebook')));
              if (days !== null) set({ rebook_days: days });
            }}
            testID="pet-rebook-usual"
          />
        </View>
        <View style={styles.stack}>
          <SectionHeader title={t('pets.vaccines.title')} />
          <Required kind="dog" value={form.required_dog} onChange={(required_dog) => set({ required_dog })} />
          <Required kind="cat" value={form.required_cat} onChange={(required_cat) => set({ required_cat })} />
          <SwitchRow
            label={t('pets.settings.block')}
            hint={t('pets.settings.blockHint')}
            value={form.vaccination_block}
            onChange={(vaccination_block) => set({ vaccination_block })}
            testID="pet-block"
          />
          {form.vaccination_block && !form.required_dog.length && !form.required_cat.length ? (
            <Text variant="small" color="primaryText" accessibilityLiveRegion="polite" testID="pet-block-nothing">
              {t('pets.settings.blockNothing')}
            </Text>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

function LimitField({ label, grams, unit, onChange, testID }: {
  label: string;
  grams: number;
  unit: 'kg' | 'lb';
  onChange: (grams: number | null) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(weightIn(grams, unit));
  const typed = gramsOf(text, unit);
  return (
    <TextField
      label={label}
      value={text}
      onChangeText={(v) => {
        setText(v);
        onChange(gramsOf(v, unit) ?? null);
      }}
      keyboardType="decimal-pad"
      maxLength={7}
      error={typed === undefined ? t('pets.weightWrong') : undefined}
      testID={testID}
    />
  );
}

/** The vaccinations asked for: tap the usual ones, or type another. */
function Required({ kind, value, onChange }: { kind: 'dog' | 'cat'; value: string[]; onChange: (names: string[]) => void }) {
  const { t } = useTranslation();
  const [other, setOther] = useState('');
  const offered = [...new Set([...COMMON_VACCINATIONS[kind], ...value])];
  const name = other.trim();
  const has = offered.some((n) => n.toLowerCase() === name.toLowerCase());
  return (
    <Field label={t(kind === 'dog' ? 'pets.settings.requiredDog' : 'pets.settings.requiredCat')}>
      <View style={styles.wrap}>
        {offered.map((n) => (
          <Chip
            key={n}
            label={n}
            selected={value.includes(n)}
            onPress={() => onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n])}
            testID={`required-${kind}-${n}`}
          />
        ))}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField accessibilityLabel={t('pets.typeOwn')} placeholder={t('pets.typeOwn')} value={other} onChangeText={setOther} maxLength={40} testID={`required-${kind}-other`} />
        </View>
        <Button
          label={t('pets.settings.add')}
          variant="secondary"
          disabled={!name || has}
          onPress={() => {
            onChange([...value, name]);
            setOther('');
          }}
          testID={`required-${kind}-add`}
        />
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  stack: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
