import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useVisitSteps } from '@/features/home/useVisitSteps';
import { useGroupStep } from '@/features/pets/arrivalApi';
import { CheckInSheet } from '@/features/pets/CheckInSheet';
import { usePetSettings } from '@/features/pets/api';
import { usePairStep } from '@/features/pets/pairApi';
import { vaccinationState } from '@/features/pets/petRules';
import { ReadySheet, type Ready } from '@/features/pets/ReadySheet';
import { StartSheet, type Starting } from '@/features/pets/StartSheet';
import { takesClients } from '@/features/staff/roles';
import { errorCode } from '@/lib/errors';
import { useToast } from '@/ui';

import { useEmployees, useQueueAction, type Appointment } from './api';
import { isHomeAction, isPairAction, type RowAction } from './actions';
import { useTakesPayment } from './useTakesPayment';

/**
 * Row buttons: check in / start run the RPC; complete opens Quick sale pre-filled. A pet's Ready and Picked Up take every
 * pet of the booking that is at that point; one pet only is in the "…" menu.
 */
export function useQueueHandlers() {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch, business, role } = useWorkspace();
  const action = useQueueAction(branch.id);
  const steps = useVisitSteps();
  const pay = useTakesPayment();
  const petStep = useGroupStep(branch.id, business.id);
  const pairStep = usePairStep(branch.id, business.id);
  const grooming = branch.mode === 'pets';
  const petSettings = usePetSettings(business.id, grooming).data;
  const groomers = (useEmployees(branch.id).data ?? []).some((e) => takesClients(e.role_title));
  const [starting, setStarting] = useState<Starting | null>(null);
  const [arriving, setArriving] = useState<Appointment | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<Appointment | null>(null);

  const onAction = (item: Appointment, kind: RowAction) => {
    if (kind === 'complete') {
      pay.open(item.id);
      return;
    }
    if (isHomeAction(kind)) {
      steps.run({ ...item, staff_name: item.employees?.full_name ?? null }, kind);
      return;
    }
    if (kind === 'checkIn' && item.pet_id) {
      setArriving(item);
      return;
    }
    if (grooming && (kind === 'start' || kind === 'startBath' || kind === 'startGroom')) {
      // Something to see or to choose first; else it starts at once, as everywhere.
      const arrived = kind !== 'startGroom';
      const state = arrived && item.pets && petSettings ? vaccinationState(item.pets, petSettings, item.business_date) : null;
      const nobody = (kind === 'startBath' ? item.bather_id : item.employee_id) === null;
      const askWho = nobody && role !== 'staff' && groomers;
      if (askWho || state?.expired.length || state?.missing.length) {
        setStarting({ item, state, askWho, step: kind });
        return;
      }
    }
    if (busyId) return;
    setBusyId(item.id);
    if (isPairAction(kind)) {
      pairStep.mutate(
        { step: kind, id: item.id },
        {
          onSuccess: () => toast(t(`pets.steps.toast.${kind}`, { name: item.pets?.name ?? t('queue.guest') })),
          onError: (error) => toast(t(`errors.${errorCode(error)}`), 'error'),
          onSettled: () => setBusyId(null),
        },
      );
      return;
    }
    if (kind === 'ready' || kind === 'pickedUp') {
      petStep.mutate(
        { id: item.id, step: kind },
        {
          onSuccess: (names) => {
            const name = names.join(', ') || (item.customer_name ?? t('queue.guest'));
            toast(t(`pets.steps.toast.${kind}`, { name }));
            if (kind === 'ready') setReady({ id: item.id, name, branch_id: item.branch_id, group_id: item.group_id });
          },
          onError: (error) => toast(t(`errors.${errorCode(error)}`), 'error'),
          onSettled: () => setBusyId(null),
        },
      );
      return;
    }
    action.mutate(
      { action: kind, id: item.id },
      {
        onSuccess: () => toast(t(`queue.toast.${kind}`, { name: item.customer_name ?? t('queue.guest') })),
        onError: (error) => toast(t(`errors.${errorCode(error)}`), 'error'),
        onSettled: () => setBusyId(null),
      },
    );
  };

  /**
   * The visit the "…" menu is open for, as it is now: looked up by id in the latest list, so the menu follows changes
   * (marking a no-show turns its options into "Undo no-show") instead of keeping the copy it was opened with.
   */
  const menuItem = (latest: readonly Appointment[] | undefined) =>
    menuFor ? (latest?.find((a) => a.id === menuFor.id) ?? menuFor) : null;

  return {
    onAction,
    busyId: busyId ?? steps.busyId,
    menuFor,
    menuItem,
    openMenu: setMenuFor,
    closeMenu: () => setMenuFor(null),
    canPay: pay.can,
    /** On My Way's message (home visits), pets arriving and a pet that is ready: on the page once. */
    sheet: (
      <>
        {steps.sheet}
        <CheckInSheet item={arriving} onClose={() => setArriving(null)} />
        <StartSheet starting={starting} onClose={() => setStarting(null)} />
        <ReadySheet ready={ready} onClose={() => setReady(null)} />
      </>
    ),
  };
}
