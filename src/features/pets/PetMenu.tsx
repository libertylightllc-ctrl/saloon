/**
 * The "…" menu's steps for a pet (Release 6): Ready For Pick-up and Picked Up whenever they fit, and taking either back;
 * with several pets in the booking each step is offered for all of them, and for this one only. Release 6B: starting the
 * bath of a pet nobody planned one for, going on to the groom, changing who does it, and moving all pets together.
 */
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import type { Appointment } from '@/features/queue/api';
import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { can } from '@/lib/permissions';
import { Button, FormError, useToast } from '@/ui';

import { useGroupStep, usePetStep } from './arrivalApi';
import { bathMinutes } from './bathPart';
import type { PetSheet } from './PetSheets';
import { useVisitVaccines } from './VisitPet';

export function PetMenu({ item, onDone, onSheet }: { item: Appointment; onDone: () => void; onSheet: (sheet: PetSheet) => void }) {
  const { t } = useTranslation();
  const { business, role, rules, employeeId } = useWorkspace();
  const state = useVisitVaccines(item);
  const services = useCatalog(business.id).data?.services;
  const staff = role === 'staff';
  const waiting = item.status === 'booked' || item.status === 'waiting';
  const van = item.home_visits !== null;
  const open = (sheet: PetSheet) => {
    onDone();
    onSheet(sheet);
  };
  // Nobody was planned for the bath, but its services have one.
  const canBath =
    item.status === 'waiting' &&
    !van &&
    item.bath_min === null &&
    (!staff || item.employee_id === null || item.employee_id === employeeId) &&
    bathMinutes(item.appointment_services.map((s) => ({ minutes: s.duration_min ?? 0, bps: services?.find((x) => x.id === s.service_id)?.bath_time_bps ?? null }))) !== null;
  const bathing = item.status === 'in_progress' && Boolean(item.bath_started_at) && !item.bath_ended_at && !item.groom_started_at && !item.ready_at;
  const mayGroom = !staff || item.employee_id === null || item.employee_id === employeeId;
  const books = !staff && can(role, 'book', rules);
  // The bath has started, the groom has not: a manager or the owner can still give the groom to someone else.
  const groomNext = item.status === 'in_progress' && !van && Boolean(item.bath_started_at) && !item.groom_started_at && !item.ready_at;
  const changes = (waiting && books) || (groomNext && (role === 'owner' || role === 'manager'));
  return (
    <>
      {canBath ? (
        <Button
          label={t('pets.steps.startBath')}
          icon="paw"
          variant="secondary"
          onPress={() => open({ open: 'start', starting: { item, state, askWho: !staff, step: 'startBath' } })}
          testID="pet-start-bath"
        />
      ) : null}
      {bathing && mayGroom ? (
        <Button
          label={t('pets.steps.startGroom')}
          icon="paw"
          variant="secondary"
          onPress={() => open({ open: 'start', starting: { item, state: null, askWho: item.employee_id === null && !staff, step: 'startGroom' } })}
          testID="pet-start-groom"
        />
      ) : null}
      <Steps item={item} onDone={onDone} />
      {item.pet_id && (item.status === 'in_progress' || item.status === 'completed') ? (
        <Button label={t('pets.card.button')} icon="fileText" variant="outline" onPress={() => open({ open: 'card', item })} testID="pet-report-card" />
      ) : null}
      {changes ? (
        <Button
          label={t(van ? 'pets.van.change' : 'pets.pair.change')}
          icon="users"
          variant="outline"
          onPress={() => open({ open: van ? 'driver' : 'people', item })}
          testID="pet-people"
        />
      ) : null}
      {item.group_id && item.status === 'booked' && books ? (
        <Button label={t('pets.group.move')} icon="calendarClock" variant="outline" onPress={() => open({ open: 'moveAll', item })} testID="action-move-all" />
      ) : null}
    </>
  );
}

function Steps({ item, onDone }: { item: Appointment; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch, business } = useWorkspace();
  const step = usePetStep(branch.id, business.id);
  const all = useGroupStep(branch.id, business.id);
  if (!['waiting', 'in_progress', 'completed'].includes(item.status)) return null;
  const name = item.pets?.name ?? item.customer_name ?? t('queue.guest');
  const button = (kind: 'ready' | 'pickedUp', undo: boolean) => (
    <Button
      label={undo ? t(`pets.steps.undo.${kind}`) : item.group_id ? t(`pets.steps.only.${kind}`, { name }) : t(`pets.steps.${kind}`)}
      icon={undo ? 'rotate' : 'paw'}
      variant={undo ? 'outline' : 'secondary'}
      loading={step.isPending && step.variables?.step === kind}
      onPress={() =>
        step.mutate(
          { id: item.id, step: kind, undo },
          {
            onSuccess: () => {
              toast(undo ? t('pets.steps.undone') : t(`pets.steps.toast.${kind}`, { name }));
              onDone();
            },
          },
        )
      }
      testID={`pet-${undo ? 'undo-' : ''}${kind}`}
    />
  );
  const everyone = (kind: 'ready' | 'pickedUp') =>
    item.group_id ? (
      <Button
        label={t(`pets.steps.all.${kind}`)}
        icon="paw"
        variant="secondary"
        loading={all.isPending && all.variables?.step === kind}
        onPress={() =>
          all.mutate(
            { id: item.id, step: kind },
            {
              onSuccess: (names) => {
                toast(t(`pets.steps.toast.${kind}`, { name: names.join(', ') || name }));
                onDone();
              },
            },
          )
        }
        testID={`pet-all-${kind}`}
      />
    ) : null;
  return (
    <>
      <FormError error={step.error ?? all.error} />
      {item.ready_at && !item.picked_up_at ? <SendBookingMessage appointmentId={item.id} kind="ready" /> : null}
      {item.picked_up_at ? null : everyone(item.ready_at ? 'pickedUp' : 'ready')}
      {item.picked_up_at ? button('pickedUp', true) : button('pickedUp', false)}
      {item.picked_up_at ? null : button('ready', item.ready_at !== null)}
    </>
  );
}
