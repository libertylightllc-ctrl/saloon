/**
 * Start, Start Bath and Start Groom at a pet salon: opened only when there is something to say or to choose. A vaccination
 * that ended or is missing is shown (and stops the visit when the salon asked for that, unless a manager or the owner writes
 * why); and who does it, when nobody was picked, so the sale and the commission are theirs.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { actionText } from '@/features/queue/actions';
import { useEmployees, type Appointment } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, FormError, Text, TextField, useToast } from '@/ui';

import { useStartPetVisit } from './arrivalApi';
import { bathPeople, groomPeople } from './pair';
import { usePairStep } from './pairApi';
import { hasAlerts, PetAlerts } from './PetAlerts';
import type { VaccinationState } from './petRules';

export interface Starting {
  item: Appointment;
  state: VaccinationState | null;
  /** Nobody was picked and this login may say who. */
  askWho: boolean;
  /** The whole visit, or one part of it (Release 6B): then someone has to be chosen. */
  step: 'start' | 'startBath' | 'startGroom';
}

export function StartSheet({ starting, onClose }: { starting: Starting | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={starting !== null} onClose={onClose} title={t(actionText(starting?.step ?? 'start'))}>
      {starting ? <Form key={`${starting.item.id}-${starting.step}`} {...starting} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ item, state, askWho, step, onClose }: Starting & { onClose: () => void }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const toast = useToast();
  const { branch, business, role } = useWorkspace();
  const staff = (useEmployees(branch.id).data ?? []).filter((e) => takesClients(e.role_title));
  const people = step === 'startBath' ? bathPeople(staff) : groomPeople(staff);
  const visit = useStartPetVisit(branch.id, business.id);
  const part = usePairStep(branch.id, business.id);
  const start = step === 'start' ? visit : part;
  const [who, setWho] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const mayLetIn = role === 'owner' || role === 'manager';
  // Let in at check-in already: seen again, not asked again.
  const stopped = Boolean(state?.stop) && !item.let_in_reason;
  const asks = askWho && people.length > 0;
  const name = item.pets?.name ?? item.customer_name ?? t('queue.guest');
  const done = {
    onSuccess: () => {
      toast(step === 'start' ? t('queue.toast.start', { name }) : t(`pets.steps.toast.${step}`, { name }));
      onClose();
    },
  };
  const save = () => {
    const let_in_reason = stopped ? reason.trim() : null;
    if (step === 'start') visit.mutate({ id: item.id, employee_id: who, let_in_reason }, done);
    else if (step === 'startBath') part.mutate({ step, id: item.id, employee_id: who, let_in_reason }, done);
    else part.mutate({ step, id: item.id, employee_id: who }, done);
  };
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
      {asks ? (
        <>
          <Text variant="bodyStrong">{t(step === 'startBath' ? 'pets.start.whoBaths' : 'pets.start.who')}</Text>
          <View style={styles.wrap}>
            {people.map((e) => (
              <Chip key={e.id} label={e.full_name} selected={who === e.id} onPress={() => setWho(who === e.id ? null : e.id)} testID={`start-groomer-${e.full_name}`} />
            ))}
            {step === 'start' ? <Chip label={t('pets.start.later')} selected={who === null} onPress={() => setWho(null)} testID="start-groomer-later" /> : null}
          </View>
          {step === 'start' ? (
            <Text variant="small" color="textSecondary">
              {t('pets.start.laterHint', { staff: terms.staff })}
            </Text>
          ) : null}
        </>
      ) : null}
      <FormError error={start.error} />
      <Button
        label={t(actionText(step))}
        loading={start.isPending}
        disabled={(stopped && (!mayLetIn || reason.trim().length < 3)) || (asks && step !== 'start' && who === null)}
        onPress={save}
        testID="pet-start-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
