/** Change Address of a home visit still to come (the front desk): the fee is worked out again, or typed. */
import { useTranslation } from 'react-i18next';

import type { Appointment } from '@/features/queue/api';
import { sum } from '@/lib/money';
import { BottomSheet, Button, FormError, useToast } from '@/ui';

import { useChangeVisitAddress } from './api';
import { useWorkspace } from '@/features/auth/session';
import { HomeAddressFields, useHomeChoice } from './HomeAddressFields';

export function ChangeAddressSheet({
  item,
  onClose,
}: {
  item: Appointment | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      open={item !== null}
      onClose={onClose}
      title={t('homeVisits.address.change')}
      snapPoints={['92%']}
    >
      {item ? <ChangeAddress item={item} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function ChangeAddress({ item, onDone }: { item: Appointment; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch } = useWorkspace();
  const change = useChangeVisitAddress(branch.id);
  const prices = [sum(item.appointment_services.map((s) => Number(s.price_minor)))];
  const state = useHomeChoice(item.customer_id, prices, true);
  return (
    <>
      <HomeAddressFields state={state} withTravel={false} />
      <FormError error={change.error} />
      <Button
        label={t('common.save')}
        disabled={!state.ready}
        loading={change.isPending}
        onPress={() => {
          const { travel_min: _keeps, ...home } = state.input;
          change.mutate(
            { id: item.id, home },
            {
              onSuccess: () => {
                toast(t('homeVisits.address.changed'));
                onDone();
              },
            },
          );
        }}
        testID="change-address-save"
      />
    </>
  );
}
