import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { isGuestVisit } from '@/features/groups/guests';
import { VisitGuests } from '@/features/groups/VisitGuests';
import { ChangeAddressSheet } from '@/features/home/ChangeAddressSheet';
import { PetMenu } from '@/features/pets/PetMenu';
import { PetSheets, type PetSheet } from '@/features/pets/PetSheets';
import { visitName, VisitPet } from '@/features/pets/VisitPet';
import { VisitPlace } from '@/features/home/VisitPlace';
import { useCancelSeries } from '@/features/repeats/api';
import { branchToday } from '@/lib/branchDay';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, TextField, useToast } from '@/ui';

import { useQueueAction, type Appointment } from './api';
import { CloseButtons, useCloseVisit } from './CloseVisit';
import { mayMove } from './moveApi';
import { isNotClosed } from './notClosed';
import { AnswerButtons, type OnAnswer } from './RequestsCard';
import { SendBookingMessage } from './SendBookingMessage';
import { startedWays } from './startedVisit';
import { UndoNoShow } from './UndoNoShow';
import { useTakesPayment } from './useTakesPayment';
import { isRequest } from './visitServices';
import { VisitPolicy } from './VisitPolicy';
import { asksWhoCancels, WhoCancels, type CancelledBy } from './WhoCancels';

/** The "…" menu on a queue row: the less common actions, each doing its real job; for a booking, its WhatsApp
 *  message and Move (Release 1). */
export function AppointmentActions({
  item,
  onClose,
  onMove,
  onAnswer,
}: {
  item: Appointment | null;
  onClose: () => void;
  /** Release 1: offered on the Queue screen, which has the Move sheet. */
  onMove?: (item: Appointment) => void;
  /** Release 7: Confirm and Decline a booking request; left out for a stylist. */
  onAnswer?: OnAnswer;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  /** A no-show can be undone the same day (a mistaken tap); later by the owner and managers, with a reason (UndoNoShow). */
  const today = branchToday(business.timezone);
  const action = useQueueAction(branch.id);
  const cancelRest = useCancelSeries(branch.id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [by, setBy] = useState<CancelledBy | null>(null);
  const pay = useTakesPayment();
  const [petSheet, setPetSheet] = useState<PetSheet | null>(null);
  const [addressOf, setAddressOf] = useState<Appointment | null>(null);

  const close = () => {
    setCancelling(false);
    setReason('');
    setBy(null);
    action.reset();
    cancelRest.reset();
    onClose();
  };
  const open = item !== null;
  const request = isRequest(item);
  // From an earlier day and never finished: the same buttons as in "Not Closed".
  const old = item !== null && isNotClosed(item, today);
  const closing = useCloseVisit();
  const active = item && ['booked', 'waiting'].includes(item.status) && !request;
  const cutoff = Number((branch.settings as Record<string, unknown>).cancel_cutoff_hours ?? 12);
  const started = startedWays(item, role);
  const guests = isGuestVisit(item);
  const asksWho = !started && asksWhoCancels(item);
  const notReady = reason.trim().length < 3 || (asksWho && !by);
  const name = item ? visitName(item, t('queue.guest')) : '';

  const run = (kind: 'start' | 'noShow' | 'undoNoShow' | 'cancel' | 'putBack' | 'cancelStarted', group?: string) => {
    if (!item) return;
    action.mutate(
      { action: kind, id: item.id, reason, group, by: by ?? undefined },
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
      <PetSheets sheet={petSheet} onClose={() => setPetSheet(null)} />
      {closing.sheet}
      <ChangeAddressSheet item={addressOf} onClose={() => setAddressOf(null)} />
      <BottomSheet open={open} onClose={close} title={name}>
        {item?.deposit_status === 'held' ? (
          <Text variant="small" color="textSecondary">
            {t('queue.depositRule', { amount: formatMoney(item.deposit_minor), hours: cutoff })}
          </Text>
        ) : null}
        {cancelling ? (
          <View style={styles.stack}>
            {started ? <Text testID="cancel-sure">{t('queue.sureCancelVisit')}</Text> : null}
            {asksWho && item ? <WhoCancels item={item} value={by} onChange={setBy} /> : null}
            <TextField
              label={t('queue.cancelReason')}
              value={reason}
              onChangeText={setReason}
              autoFocus={!asksWho}
              testID="cancel-reason"
            />
            <FormError error={action.error ?? cancelRest.error} />
            <Button
              label={t(started ? 'queue.actions.cancelVisit' : 'queue.confirmCancel')}
              variant="danger"
              loading={action.isPending}
              disabled={notReady}
              onPress={() => run(started ? 'cancelStarted' : 'cancel')}
              testID="confirm-cancel"
            />
            {item?.group_id && !started ? (
              <Button
                label={t(guests ? 'groups.cancel' : 'pets.group.cancel')}
                variant="danger"
                loading={action.isPending}
                disabled={notReady}
                onPress={() => run('cancel', item.group_id!)}
                testID="confirm-cancel-all"
              />
            ) : null}
            {item?.series_id && !started ? (
              <Button
                label={t('repeat.cancelRest')}
                variant="danger"
                loading={cancelRest.isPending}
                disabled={notReady}
                onPress={() =>
                  cancelRest.mutate(
                    { id: item.id, reason: reason.trim(), by: by ?? undefined },
                    {
                      onSuccess: ({ cancelled, deposit }) => {
                        toast([t('repeat.cancelled', { count: cancelled }), deposit === 'none' ? null : t(`queue.toast.cancel_${deposit}`, { name })].filter(Boolean).join(' · '));
                        close();
                      },
                    },
                  )
                }
                testID="confirm-cancel-rest"
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.stack}>
            <FormError error={action.error} />
            {request && item && onAnswer ? (
              <AnswerButtons
                item={item}
                busy={false}
                onAnswer={(asked, yes) => {
                  close();
                  onAnswer(asked, yes);
                }}
              />
            ) : null}
            {item?.status === 'booked' && !request ? <SendBookingMessage appointmentId={item.id} kind="auto" /> : null}
            {item ? <VisitPet item={item} /> : null}
            {item ? <VisitGuests item={item} /> : null}
            {item ? <VisitPolicy item={item} /> : null}
            {item?.pet_id ? <PetMenu item={item} onDone={close} onSheet={setPetSheet} /> : null}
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
            {old && item ? (
              <CloseButtons
                item={item}
                onClose={(visit, way) => {
                  close();
                  closing.onClose(visit, way);
                }}
              />
            ) : null}
            {item?.status === 'booked' && !old && !item.home_visits && !item.pet_id ? (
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
            {item && guests && item.status === 'booked' && role !== 'staff' && can(role, 'book', rules) ? (
              <Button
                label={t('groups.move')}
                icon="calendarClock"
                variant="outline"
                onPress={() => {
                  setPetSheet({ open: 'moveAll', item });
                  close();
                }}
                testID="action-move-all"
              />
            ) : null}
            {item?.status === 'in_progress' && !old && pay.can(item) ? (
              <Button
                label={t('queue.actions.complete')}
                onPress={() => {
                  close();
                  pay.open(item.id);
                }}
              />
            ) : null}
            {started?.putBack ? (
              <Button
                label={t('queue.actions.putBack')}
                icon="rotate"
                variant="outline"
                loading={action.isPending}
                onPress={() => run('putBack')}
                testID="action-put-back"
              />
            ) : null}
            {started?.cancel && !old ? (
              <Button label={t('queue.actions.cancelVisit')} variant="ghost" onPress={() => setCancelling(true)} testID="action-cancel-visit" />
            ) : null}
            {started?.why ? (
              <Text variant="small" color="textSecondary" testID="started-why">
                {t(`errors.${started.why}`)}
              </Text>
            ) : null}
            {active && !old && can(role, 'noShowOrCancel') ? (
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
                    label={t(guests ? 'groups.noShow' : 'pets.group.noShow')}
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
            {item?.status === 'no_show' && item.business_date < today ? <UndoNoShow item={item} onDone={close} /> : null}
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
