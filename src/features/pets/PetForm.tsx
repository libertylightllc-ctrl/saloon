/** One pet: added or changed. A groomer changes only what they see on the table (weight, size, coat, warnings, notes). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { WholeField } from '@/features/prepaid/fields';
import { businessDate } from '@/lib/dates';
import { normalizeDigits } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Chip, DateField, FormError, Text, TextField, useToast } from '@/ui';

import { usePetGone, useSavePet, type Pet } from './api';
import {
  COATS,
  COMMON_BREEDS,
  COMMON_WARNINGS,
  gramsOf,
  KINDS,
  sizeFor,
  SIZES,
  weightIn,
  type Coat,
  type Kind,
  type PetSettings,
  type Size,
} from './petRules';
import { asKeys, useWarningText } from './warnings';

export function PetForm({
  customerId,
  pet,
  settings,
  onDone,
}: {
  customerId: string;
  pet: Pet | null;
  settings: PetSettings;
  /** Saved: which pet, and its size as saved. */
  onDone: (id: string, size: Size | null) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, role } = useWorkspace();
  const groomer = role === 'staff';
  const save = useSavePet(business.id);
  const [tried, setTried] = useState(false);
  const [name, setName] = useState(pet?.name ?? '');
  const [kind, setKind] = useState<Kind>(pet?.kind ?? 'dog');
  const [breed, setBreed] = useState(pet?.breed ?? '');
  const [weight, setWeight] = useState(pet?.weight_g ? weightIn(pet.weight_g, settings.weight_unit) : '');
  // The size follows a dog's weight until someone picks one; a saved size that differs from the weight was picked.
  const [picked, setPicked] = useState<Size | null>(
    pet?.size && (pet.kind !== 'dog' || pet.size !== sizeFor(pet.weight_g, settings)) ? pet.size : null,
  );
  const [coat, setCoat] = useState<Coat | null>(pet?.coat ?? null);
  const [born, setBorn] = useState(pet?.born_on ?? '');
  const [allergies, setAllergies] = useState(pet?.allergies ?? '');
  const [warnings, setWarnings] = useState<string[]>(asKeys(pet?.warnings ?? []));
  const [other, setOther] = useState('');
  const [notes, setNotes] = useState(pet?.notes ?? '');
  const [rebook, setRebook] = useState(pet?.rebook_days ?? null);
  const [rebookWrong, setRebookWrong] = useState(false);

  // An untouched weight keeps its exact grams (30 lb shown as "30" is not 13,608 g to the gram).
  const typed = gramsOf(normalizeDigits(weight), settings.weight_unit);
  const grams = pet?.weight_g && weight === weightIn(pet.weight_g, settings.weight_unit) ? pet.weight_g : typed;
  const size = picked ?? (kind === 'dog' ? sizeFor(grams ?? null, settings) : null);
  const sayWarning = useWarningText();
  const offered = [...new Set<string>([...COMMON_WARNINGS, ...warnings])];
  const toggle = (w: string) => setWarnings((all) => (all.includes(w) ? all.filter((x) => x !== w) : [...all, w].slice(0, 10)));

  const submit = () => {
    setTried(true);
    if (!name.trim() || grams === undefined || rebookWrong) return;
    const extra = other.trim();
    save.mutate(
      {
        ...(pet ? { id: pet.id } : {}),
        customer_id: customerId,
        name: name.trim(),
        kind,
        breed: breed.trim(),
        size,
        weight_g: grams,
        coat,
        born_on: born,
        allergies: allergies.trim(),
        warnings: asKeys(extra ? [...warnings, extra] : warnings),
        notes: notes.trim(),
        ...(groomer ? {} : { rebook_days: rebook }),
      },
      {
        onSuccess: (id) => {
          toast(t('pets.saved'));
          onDone(id, size);
        },
      },
    );
  };

  return (
    <View style={styles.form}>
      {groomer ? null : (
        <>
          <TextField
            label={t('pets.fields.name')}
            value={name}
            onChangeText={setName}
            maxLength={40}
            error={tried && !name.trim() ? t('errors.name_required') : undefined}
            testID="pet-name"
          />
          <Choice label={t('pets.fields.kind')} options={KINDS} value={kind} say={(k) => t(`pets.kind.${k}`)} onPick={setKind} testID="pet-kind" />
          <TextField label={t('pets.fields.breed')} value={breed} onChangeText={setBreed} maxLength={60} testID="pet-breed" />
          {COMMON_BREEDS[kind].length && !breed ? (
            <View style={styles.wrap}>
              {COMMON_BREEDS[kind].map((b) => (
                <Chip key={b} label={b} onPress={() => setBreed(b)} />
              ))}
            </View>
          ) : null}
        </>
      )}
      <TextField
        label={t('pets.fields.weight', { unit: settings.weight_unit })}
        value={weight}
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        maxLength={7}
        error={grams === undefined ? t('pets.weightWrong') : undefined}
        testID="pet-weight"
      />
      <Choice
        label={t('pets.fields.size')}
        hint={kind === 'dog' ? t('pets.sizeHint') : undefined}
        options={SIZES}
        value={size}
        say={(s) => t(`pets.size.${s}`)}
        onPick={(s) => setPicked(s === picked ? null : s)}
        testID="pet-size"
      />
      <Choice
        label={t('pets.fields.coat')}
        options={COATS}
        value={coat}
        say={(c) => t(`pets.coat.${c}`)}
        onPick={(c) => setCoat(c === coat ? null : c)}
        testID="pet-coat"
      />
      {groomer ? null : (
        <DateField label={t('pets.fields.born')} value={born} onChange={(d) => setBorn(d > businessDate() ? '' : d)} clearable testID="pet-born" />
      )}
      <View style={styles.group}>
        <Text variant="bodyStrong">{t('pets.fields.warnings')}</Text>
        <Text variant="small" color="textSecondary">
          {t('pets.staffOnly')}
        </Text>
        <View style={styles.wrap}>
          {offered.map((w) => (
            <Chip key={w} label={sayWarning(w)} selected={warnings.includes(w)} onPress={() => toggle(w)} testID={`pet-warning-${w}`} />
          ))}
        </View>
        <TextField accessibilityLabel={t('pets.typeOwn')} placeholder={t('pets.typeOwn')} value={other} onChangeText={setOther} maxLength={40} testID="pet-warning-other" />
      </View>
      <TextField label={t('pets.fields.allergies')} value={allergies} onChangeText={setAllergies} maxLength={300} testID="pet-allergies" />
      <TextField label={t('pets.fields.notes')} hint={t('pets.staffOnly')} value={notes} onChangeText={setNotes} maxLength={1000} multiline testID="pet-notes" />
      {groomer ? null : (
        <WholeField
          label={t('pets.rebook.every')}
          hint={t('pets.rebook.everyHint', { n: settings.rebook_days })}
          value={rebook}
          min={0}
          max={730}
          onChange={setRebook}
          onWrong={setRebookWrong}
          testID="pet-rebook"
        />
      )}
      <FormError error={save.error} />
      <Button label={t('common.save')} loading={save.isPending} onPress={submit} testID="pet-save" />
      {pet && !groomer ? <Gone pet={pet} onDone={() => onDone(pet.id, pet.size)} /> : null}
    </View>
  );
}

/** "No longer with us": said once more before it is saved, and it can be taken back. */
function Gone({ pet, onDone }: { pet: Pet; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const gone = usePetGone(business.id);
  const [sure, setSure] = useState(false);
  const away = pet.gone_at === null;
  const set = () =>
    gone.mutate({ id: pet.id, gone: away }, { onSuccess: () => { toast(t('pets.gone.done')); onDone(); } });
  return (
    <View style={styles.group}>
      {sure ? <Text color="textSecondary">{t('pets.gone.text', { name: pet.name })}</Text> : null}
      <FormError error={gone.error} />
      <Button
        label={t(away ? 'pets.gone.button' : 'pets.gone.back')}
        variant={sure ? 'secondary' : 'ghost'}
        loading={gone.isPending}
        onPress={() => (away && !sure ? setSure(true) : set())}
        testID="pet-gone"
      />
    </View>
  );
}

function Choice<T extends string>({ label, hint, options, value, say, onPick, testID }: {
  label: string;
  hint?: string;
  options: readonly T[];
  value: T | null;
  say: (option: T) => string;
  onPick: (option: T) => void;
  testID: string;
}) {
  return (
    <View style={styles.group}>
      <Text variant="bodyStrong">{label}</Text>
      {hint ? (
        <Text variant="small" color="textSecondary">
          {hint}
        </Text>
      ) : null}
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => (
          <Chip key={o} label={say(o)} selected={o === value} onPress={() => onPick(o)} testID={`${testID}-${o}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  group: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
