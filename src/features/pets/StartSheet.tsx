/**
 * Start at a pet salon: opened only when there is something to say or to choose. A vaccination that ended or is missing is
 * shown (and stops the visit when the salon asked for that, unless a manager or the owner writes why); and who grooms, when
 * nobody was picked, so the sale and the commission are theirs.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { useEmployees, type Appointment } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, FormError, Text, TextField, useToast } from '@/ui';

import { useStartPetVisit } from './arrivalApi';
import { hasAlerts, PetAlerts } from './PetAlerts';
import type { VaccinationState } from './petRules';

export interface Starting {
  item: Appointment;
  state: VaccinationState | null;
  /** Nobody was picked and this login may say who. */
  askGroomer: boolean;
}

export function StartSheet({ starting, onClose }: { starting: Starting | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={starting !== null} onClose={onClose} title={t('queue.actions.start')}>
      {starting ? <Form key={starting.item.id} {...starting} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ item, state, askGroomer, onClose }: Starting & { onClose: () => void }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const toast = useToast();
  const { branch, business, role } = useWorkspace();
  const people = (useEmployees(branch.id).data ?? []).filter((e) => takesClients(e.role_title));
  const start = useStartPetVisit(branch.id, business.id);
  const [groomer, setGroomer] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const mayLetIn = role === 'owner' || role === 'manager';
  // Let in at check-in already: seen again, not asked again.
  const stopped = Boolean(state?.stop) && !item.let_in_reason;
  const name = item.pets?.name ?? item.customer_name ?? t('queue.guest');
  return (
    <View style={styles.stack} testID="pet-start">
      <Text variant="h4">{name}</Text>
      {hasAlerts([], state) ? (
        <View style={styles.wrap}>
          <PetAlerts state={state} />
        </View>
      ) : null}
      {stopped ? (
        <>
          <Text color="primaryText">{t('errors.vaccination_needed')}</Text>
          {mayLetIn ? <TextField label={t('pets.visit.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="start-reason" /> : null}
        </>
      ) : null}
      {askGroomer && people.length ? (
        <>
          <Text variant="bodyStrong">{t('pets.start.who')}</Text>
          <View style={styles.wrap}>
            {people.map((e) => (
              <Chip key={e.id} label={e.full_name} selected={groomer === e.id} onPress={() => setGroomer(groomer === e.id ? null : e.id)} testID={`start-groomer-${e.full_name}`} />
            ))}
            <Chip label={t('pets.start.later')} selected={groomer === null} onPress={() => setGroomer(null)} testID="start-groomer-later" />
          </View>
          <Text variant="small" color="textSecondary">
            {t('pets.start.laterHint', { staff: terms.staff })}
          </Text>
        </>
      ) : null}
      <FormError error={start.error} />
      <Button
        label={t('queue.actions.start')}
        loading={start.isPending}
        disabled={stopped && (!mayLetIn || reason.trim().length < 3)}
        onPress={() =>
          start.mutate(
            { id: item.id, employee_id: groomer, let_in_reason: stopped ? reason.trim() : null },
            {
              onSuccess: () => {
                toast(t('queue.toast.start', { name }));
                onClose();
              },
            },
          )
        }
        testID="pet-start-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
