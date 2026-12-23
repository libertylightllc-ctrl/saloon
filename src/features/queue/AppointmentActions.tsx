import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { ChangeAddressSheet } from '@/features/home/ChangeAddressSheet';
import { GroupMoveSheet } from '@/features/pets/GroupMoveSheet';
import { PetMenu } from '@/features/pets/PetMenu';
import { visitName, VisitPet } from '@/features/pets/VisitPet';
import { VisitPlace } from '@/features/home/VisitPlace';
import { branchToday } from '@/lib/branchDay';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, TextField, useToast } from '@/ui';

import { useQueueAction, type Appointment } from './api';
import { mayMove } from './moveApi';
import { SendBookingMessage } from './SendBookingMessage';
import { useTakesPayment } from './useTakesPayment';

/** The "…" menu on a queue row: the less common actions, each doing its real job; for a booking, its WhatsApp
 *  message and Move (Release 1). */
export function AppointmentActions({
  item,
  onClose,
  onMove,
}: {
  item: Appointment | null;
  onClose: () => void;
  /** Release 1: offered on the Queue screen, which has the Move sheet. */
  onMove?: (item: Appointment) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  /** A no-show can be undone the same day (a mistaken tap); after that it stays. */
  const today = branchToday(business.timezone);
  const action = useQueueAction(branch.id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const pay = useTakesPayment();
  const [movingAll, setMovingAll] = useState<Appointment | null>(null);
  const [addressOf, setAddressOf] = useState<Appointment | null>(null);

  const close = () => {
    setCancelling(false);
    setReason('');
    action.reset();
    onClose();
  };
  const open = item !== null;
  const active = item && ['booked', 'waiting'].includes(item.status);
  const cutoff = Number((branch.settings as Record<string, unknown>).cancel_cutoff_hours ?? 12);
  const name = item ? visitName(item, t('queue.guest')) : '';

  const run = (kind: 'start' | 'noShow' | 'undoNoShow' | 'cancel', group?: string) => {
    if (!item) return;
    action.mutate(
      { action: kind, id: item.id, reason, group },
      {
        onSuccess: (result) => {
          const outcome = kind === 'cancel' && (result === 'refund' || result === 'forfeit') ? result : null;
          toast(outcome ? t(`queue.toast.cancel_${outcome}`, { name }) : t(`queue.toast.${kind}`, { name }));
          close();
        },
      },
    );
  };

  return (
    <>
      <GroupMoveSheet item={movingAll} onClose={() => setMovingAll(null)} />
      <ChangeAddressSheet item={addressOf} onClose={() => setAddressOf(null)} />
      <BottomSheet open={open} onClose={close} title={name}>
        {item?.deposit_status === 'held' ? (
          <Text variant="small" color="textSecondary">
            {t('queue.depositRule', { amount: formatMoney(item.deposit_minor), hours: cutoff })}
          </Text>
        ) : null}
        {cancelling ? (
          <View style={styles.stack}>
            <TextField
              label={t('queue.cancelReason')}
              value={reason}
              onChangeText={setReason}
              autoFocus
              testID="cancel-reason"
            />
            <FormError error={action.error} />
            <Button
              label={t('queue.confirmCancel')}
              variant="danger"
              loading={action.isPending}
              disabled={reason.trim().length < 3}
              onPress={() => run('cancel')}
              testID="confirm-cancel"
            />
            {item?.group_id ? (
              <Button
                label={t('pets.group.cancel')}
                variant="danger"
                loading={action.isPending}
                disabled={reason.trim().length < 3}
                onPress={() => run('cancel', item.group_id!)}
                testID="confirm-cancel-all"
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.stack}>
            <FormError error={action.error} />
            {item?.status === 'booked' ? <SendBookingMessage appointmentId={item.id} kind="auto" /> : null}
            {item ? <VisitPet item={item} /> : null}
            {item?.pet_id ? <PetMenu item={item} onDone={close} /> : null}
            {item?.home_visits ? <VisitPlace place={item.home_visits} /> : null}
            {item?.home_visits && active && can(role, 'manageCustomers') ? (
              <Button
                label={t('homeVisits.address.change')}
                icon="mapPin"
                variant="outline"
                onPress={() => {
                  setAddressOf(item);
                  close();
                }}
                testID="action-change-address"
              />
            ) : null}
            {/* A home visit starts with On My Way and Arrived, on its row. */}
            {item?.status === 'booked' && !item.home_visits && !item.pet_id ? (
              <Button label={t('queue.actions.start')} variant="secondary" loading={action.isPending} onPress={() => run('start')} />
            ) : null}
            {item && onMove && mayMove(item, { canBook: can(role, 'book', rules), staff: role === 'staff', myEmployeeId: employeeId ?? null }) ? (
              <Button
                label={t('queue.actions.move')}
                icon="calendarClock"
                variant="outline"
                onPress={() => {
                  const moving = item;
                  close();
                  onMove(moving);
                }}
                testID="action-move"
              />
            ) : null}
            {item?.group_id && item.status === 'booked' && role !== 'staff' && can(role, 'book', rules) ? (
              <Button
                label={t('pets.group.move')}
                icon="calendarClock"
                variant="outline"
                onPress={() => {
                  setMovingAll(item);
                  close();
                }}
                testID="action-move-all"
              />
            ) : null}
            {item?.status === 'in_progress' && pay.can(item) ? (
              <Button
                label={t('queue.actions.complete')}
                onPress={() => {
                  close();
                  pay.open(item.id);
                }}
              />
            ) : null}
            {active && can(role, 'noShowOrCancel') ? (
              <>
                <Button
                  label={t('queue.actions.noShow')}
                  variant="outline"
                  loading={action.isPending}
                  onPress={() => run('noShow')}
                  testID="action-no-show"
                />
                {item.group_id ? (
                  <Button
                    label={t('pets.group.noShow')}
                    variant="outline"
                    loading={action.isPending}
                    onPress={() => run('noShow', item.group_id!)}
                    testID="action-no-show-all"
                  />
                ) : null}
                <Button
                  label={t('queue.actions.cancel')}
                  variant="ghost"
                  onPress={() => setCancelling(true)}
                  testID="action-cancel"
                />
              </>
            ) : null}
            {item?.status === 'no_show' && item.business_date === today && can(role, 'noShowOrCancel') ? (
              <Button
                label={t('queue.actions.undoNoShow')}
                icon="rotate"
                variant="outline"
                loading={action.isPending}
                onPress={() => run('undoNoShow')}
                testID="action-undo-no-show"
              />
            ) : null}
            {item?.sale_id && can(role, 'viewSales') ? (
              <Button
                label={t('queue.viewSale')}
                variant="secondary"
                onPress={() => {
                  close();
                  router.push({ pathname: '/sales/[id]', params: { id: item.sale_id! } });
                }}
              />
            ) : null}
          </View>
        )}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.md } });
