/** The "…" menu's steps for a pet (Release 6): Ready For Pick-up and Picked Up whenever they fit, and taking either back. */
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import type { Appointment } from '@/features/queue/api';
import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { Button, FormError, useToast } from '@/ui';

import { usePetStep } from './arrivalApi';

export function PetMenu({ item, onDone }: { item: Appointment; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch, business } = useWorkspace();
  const step = usePetStep(branch.id, business.id);
  if (!['waiting', 'in_progress', 'completed'].includes(item.status)) return null;
  const name = item.pets?.name ?? item.customer_name ?? t('queue.guest');
  const button = (kind: 'ready' | 'pickedUp', undo: boolean) => (
    <Button
      label={t(undo ? `pets.steps.undo.${kind}` : `pets.steps.${kind}`)}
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
  return (
    <>
      <FormError error={step.error} />
      {item.ready_at && !item.picked_up_at ? <SendBookingMessage appointmentId={item.id} kind="ready" /> : null}
      {item.picked_up_at ? button('pickedUp', true) : button('pickedUp', false)}
      {item.picked_up_at ? null : button('ready', item.ready_at !== null)}
    </>
  );
}
