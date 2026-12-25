/** A Pet Parent's pets on their page: a card each, with the warnings and what is wrong with the vaccinations in sight. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { branchToday } from '@/lib/branchDay';
import type { BusinessDate } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, IconButton, SectionHeader, StatusPill, Text } from '@/ui';

import { useCustomerPets, usePetSettings, usePetVisits, type Pet, type PetWork } from './api';
import { PetAlerts } from './PetAlerts';
import { PetForm } from './PetForm';
import { PetHistory } from './PetHistory';
import { vaccinationState, weightIn, type PetSettings } from './petRules';
import { PetVaccinations } from './PetVaccinations';

type Open = { sheet: 'form'; pet: string | null } | { sheet: 'vaccines'; pet: string };

export function CustomerPets({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const today = branchToday(business.timezone);
  const grooming = branch.mode === 'pets';
  const list = useCustomerPets(business.id, customerId);
  const settings = usePetSettings(business.id, grooming || (list.data?.length ?? 0) > 0);
  const [open, setOpen] = useState<Open | null>(null);
  const pets = list.data ?? [];
  const visits = usePetVisits(branch.id, business.id, customerId, pets.length > 0).data ?? [];
  // Another kind of salon never sees pets, unless its customer has some (a sister branch grooms them).
  if (!settings.data || !list.data || (!grooming && pets.length === 0)) return null;
  const shown = pets.find((p) => p.id === open?.pet) ?? null;
  const mayAdd = grooming && can(role, 'manageCustomers');
  return (
    <View style={styles.stack} testID="customer-pets">
      <SectionHeader
        title={t('pets.title')}
        actionLabel={mayAdd ? t('pets.add') : undefined}
        onAction={mayAdd ? () => setOpen({ sheet: 'form', pet: null }) : undefined}
      />
      {pets.length === 0 ? <Text color="textSecondary">{t('pets.none')}</Text> : null}
      {pets.map((p) => (
        <PetCard
          key={p.id}
          pet={p}
          visits={visits.filter((v) => v.pet_id === p.id)}
          settings={settings.data}
          today={today}
          onEdit={() => setOpen({ sheet: 'form', pet: p.id })}
          onVaccines={() => setOpen({ sheet: 'vaccines', pet: p.id })}
        />
      ))}
      <BottomSheet
        open={open !== null && (open.pet === null || shown !== null)}
        onClose={() => setOpen(null)}
        title={open?.sheet === 'vaccines' ? `${shown?.name ?? ''} · ${t('pets.vaccines.title')}` : t(open?.pet ? 'pets.edit' : 'pets.add')}
        snapPoints={['92%']}
      >
        {open?.sheet === 'form' ? (
          <PetForm key={open.pet ?? 'new'} customerId={customerId} pet={shown} settings={settings.data} onDone={() => setOpen(null)} />
        ) : open && shown ? (
          <PetVaccinations key={shown.id} pet={shown} settings={settings.data} today={today} />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function PetCard({ pet, visits, settings, today, onEdit, onVaccines }: {
  pet: Pet;
  visits: PetWork[];
  settings: PetSettings;
  today: BusinessDate;
  onEdit: () => void;
  onVaccines: () => void;
}) {
  const { t } = useTranslation();
  const gone = pet.gone_at !== null;
  const state = vaccinationState(pet, settings, today);
  const about = [
    pet.breed ?? t(`pets.kind.${pet.kind}`),
    pet.size ? t(`pets.size.${pet.size}`) : null,
    pet.weight_g ? `${weightIn(pet.weight_g, settings.weight_unit)} ${settings.weight_unit}` : null,
    pet.coat ? t(`pets.coat.${pet.coat}`) : null,
  ].filter(Boolean);
  return (
    <Card variant="outlined" style={styles.card} testID={`pet-${pet.name}`}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="h4">{pet.name}</Text>
          <Text variant="small" color="textSecondary">
            {about.join(' · ')}
          </Text>
        </View>
        <IconButton icon="pencil" variant="plain" accessibilityLabel={`${t('pets.edit')}: ${pet.name}`} onPress={onEdit} testID={`pet-edit-${pet.name}`} />
      </View>
      {gone ? (
        <StatusPill tone="neutral" label={t('pets.gone.button')} />
      ) : (
        <>
          <View style={styles.wrap}>
            <PetAlerts warnings={pet.warnings} state={state} />
            {!state.expired.length && !state.missing.length && pet.vaccinations.length ? (
              <StatusPill tone="success" label={t('pets.vaccines.ok')} />
            ) : null}
          </View>
          {pet.allergies ? <Text variant="small">{`${t('pets.fields.allergies')}: ${pet.allergies}`}</Text> : null}
          {pet.notes ? (
            <Text variant="small" color="textSecondary">
              {pet.notes}
            </Text>
          ) : null}
          <Button label={t('pets.vaccines.title')} icon="syringe" size="sm" variant="secondary" onPress={onVaccines} testID={`pet-vaccinations-${pet.name}`} />
        </>
      )}
      <PetHistory name={pet.name} visits={visits} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: spacing.md, alignItems: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
