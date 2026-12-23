/** A pet's vaccinations: each with the day it is good until, and a short form to add one. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { BusinessDate } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Chip, DateField, FormError, IconButton, StatusPill, Text, TextField, useToast } from '@/ui';

import { useRemoveVaccination, useSaveVaccination, type Pet } from './api';
import { COMMON_VACCINATIONS, type PetSettings } from './petRules';

export function PetVaccinations({ pet, settings, today }: { pet: Pet; settings: PetSettings; today: BusinessDate }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const { business, role } = useWorkspace();
  const save = useSaveVaccination(business.id);
  const remove = useRemoveVaccination(business.id);
  const [name, setName] = useState('');
  const [given, setGiven] = useState('');
  const [until, setUntil] = useState('');
  const required = pet.kind === 'dog' ? settings.required_dog : pet.kind === 'cat' ? settings.required_cat : [];
  const offered = [...new Set([...required, ...COMMON_VACCINATIONS[pet.kind]])];
  const backwards = Boolean(given && until && given > until);

  return (
    <View style={styles.stack} testID="pet-vaccinations">
      {pet.vaccinations.length === 0 ? (
        <Text color="textSecondary">{t('pets.vaccines.none')}</Text>
      ) : (
        pet.vaccinations.map((v) => (
          <View key={v.id} style={styles.row}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{v.name}</Text>
              <Text variant="small" color="textSecondary">
                {t('pets.vaccines.untilDay', { date: dates.day(v.expires_on, 'd MMM yyyy') })}
              </Text>
            </View>
            {v.expires_on < today ? <StatusPill status="expired" /> : null}
            {can(role, 'manageCustomers') ? (
              <IconButton
                icon="trash"
                variant="plain"
                accessibilityLabel={t('pets.vaccines.remove', { name: v.name })}
                onPress={() => remove.mutate(v.id, { onSuccess: () => toast(t('pets.vaccines.removed')) })}
                testID={`vaccination-remove-${v.name}`}
              />
            ) : null}
          </View>
        ))
      )}
      <FormError error={remove.error} />
      <Text variant="h4">{t('pets.vaccines.add')}</Text>
      <View style={styles.wrap}>
        {offered.map((n) => (
          <Chip key={n} label={n} selected={name === n} onPress={() => setName(n)} testID={`vaccination-${n}`} />
        ))}
      </View>
      <TextField label={t('pets.vaccines.name')} value={name} onChangeText={setName} maxLength={60} testID="vaccination-name" />
      <DateField label={t('pets.vaccines.given')} value={given} onChange={setGiven} clearable testID="vaccination-given" />
      <DateField
        label={t('pets.vaccines.until')}
        value={until}
        onChange={setUntil}
        error={backwards ? t('pets.vaccines.order') : undefined}
        testID="vaccination-until"
      />
      <FormError error={save.error} />
      <Button
        label={t('pets.vaccines.add')}
        variant="secondary"
        disabled={!name.trim() || !until || backwards}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            { pet_id: pet.id, name: name.trim(), given_on: given, expires_on: until },
            {
              onSuccess: () => {
                toast(t('pets.vaccines.saved'));
                setName('');
                setGiven('');
                setUntil('');
              },
            },
          )
        }
        testID="vaccination-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
