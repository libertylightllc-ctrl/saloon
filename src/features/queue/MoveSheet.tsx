import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { modeConfig } from '@/features/mode/modeConfig';
import { useTerms } from '@/features/mode/useTerms';
import { businessDate, shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, DateStrip, FormError, QueryState, Text, TimeSlotGrid, useToast } from '@/ui';

import { useEmployees, useRooms, type Appointment } from './api';
import { useMoveAppointment, useMoveSlots, type MoveTarget } from './moveApi';
import { SendBookingMessage } from './SendBookingMessage';

type Step = 'pick' | 'confirm' | 'done';

/**
 * Move a booking (Release 1): pick the day, the free time, the person (or Any) and the room; confirm "From … To …";
 * then offer "Tell The Customer On WhatsApp". The deposit stays with the booking. A stylist moves their own booking
 * to another time only. From the calendar, a drag brings the target and the sheet opens on the confirmation.
 */
export function MoveSheet({
  item,
  target: dropped,
  staffLocked,
  onClose,
}: {
  item: Appointment | null;
  target?: MoveTarget | null;
  /** A stylist: their own column only. */
  staffLocked: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const toast = useToast();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const tz = business.timezone;
  const today = businessDate(new Date(), tz);
  const usesRooms = modeConfig[branch.mode].usesRooms;
  const employees = useEmployees(branch.id);
  const rooms = useRooms(branch.id, usesRooms && item !== null);
  const move = useMoveAppointment(branch.id);

  const [step, setStep] = useState<Step>('pick');
  const [date, setDate] = useState<BusinessDate>(today);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [time, setTime] = useState<string | undefined>();
  const [target, setTarget] = useState<MoveTarget | null>(null);

  // A new booking to move (or a drop on the calendar) starts afresh: reset while rendering, as React suggests, rather
  // than in an effect that would first draw the old choices.
  const key = item ? [item.id, dropped?.at, dropped?.employeeId, dropped?.roomId].join('|') : null;
  const [shown, setShown] = useState<string | null>(null);
  if (key !== shown) {
    setShown(key);
    if (item) {
      setDate(businessDate(new Date(item.scheduled_at), tz) < today ? today : item.business_date);
      setEmployeeId(dropped ? dropped.employeeId : item.employee_id);
      setRoomId(dropped ? dropped.roomId : item.room_id);
      setTime(undefined);
      setTarget(dropped ?? null);
      setStep(dropped ? 'confirm' : 'pick');
    }
  }
  const close = () => {
    move.reset();
    onClose();
  };

  const slots = useMoveSlots(item?.id ?? null, date, employeeId, step === 'pick' && item !== null);
  const startsAt = slots.data?.find((s) => s.slot === time)?.starts_at ?? null;
  const name = item?.customer_name ?? t('queue.guest');
  const staffName = (id: string | null) =>
    (id && employees.data?.find((e) => e.id === id)?.full_name) || (id ? item?.employees?.full_name : null) || terms.anyStaff;
  const when = (iso: string) => dates.at(iso, tz, 'EEE d MMM · HH:mm');
  const same =
    item !== null &&
    startsAt !== null &&
    new Date(startsAt).getTime() === new Date(item.scheduled_at).getTime() &&
    employeeId === item.employee_id &&
    roomId === item.room_id;

  const confirm = () => {
    if (!item || !target) return;
    move.mutate(
      { id: item.id, target },
      {
        onSuccess: () => {
          toast(t('queue.move.done', { name, when: when(target.at) }));
          setStep('done');
        },
      },
    );
  };

  const title =
    step === 'confirm' ? t('queue.move.confirmTitle') : step === 'done' ? name : t('queue.move.title');

  return (
    <BottomSheet open={item !== null} onClose={close} title={title}>
      {item && step === 'pick' ? (
        <View style={styles.stack} testID="move-pick">
          <Text color="textSecondary">
            {t('queue.move.current', { when: when(item.scheduled_at), name: staffName(item.employee_id) })}
          </Text>
          {!staffLocked ? (
            <View style={styles.wrap}>
              <Chip label={terms.anyStaff} selected={employeeId === null} onPress={() => setEmployeeId(null)} />
              {(employees.data ?? []).map((e) => (
                <Chip
                  key={e.id}
                  label={e.full_name}
                  selected={employeeId === e.id}
                  onPress={() => {
                    setEmployeeId(e.id);
                    setTime(undefined);
                  }}
                  testID={`move-staff-${e.full_name}`}
                />
              ))}
            </View>
          ) : null}
          {usesRooms && (rooms.data ?? []).length > 0 ? (
            <View style={styles.wrap}>
              {(rooms.data ?? []).map((r) => (
                <Chip key={r.id} label={r.name} selected={roomId === r.id} onPress={() => setRoomId(r.id)} testID={`move-room-${r.name}`} />
              ))}
            </View>
          ) : null}
          <DateStrip
            dates={Array.from({ length: 30 }, (_, i) => shiftBusinessDate(today, i))}
            value={date}
            onChange={(d) => {
              setDate(d);
              setTime(undefined);
            }}
          />
          <QueryState
            query={slots}
            isEmpty={(data) => data.every((s) => !s.available)}
            empty={<Text color="textSecondary">{t('queue.noSlots')}</Text>}
          >
            {(data) => (
              <TimeSlotGrid slots={data.map((s) => ({ time: s.slot, available: s.available }))} value={time} onChange={setTime} />
            )}
          </QueryState>
          {same ? <Text color="textSecondary">{t('queue.move.same')}</Text> : null}
          <Button
            label={t('queue.actions.move')}
            icon="calendarClock"
            disabled={!startsAt || same}
            onPress={() => {
              setTarget({ at: startsAt!, employeeId, roomId });
              setStep('confirm');
            }}
            testID="move-next"
          />
        </View>
      ) : null}

      {item && step === 'confirm' && target ? (
        <View style={styles.stack} testID="move-confirm">
          <Text>{t('queue.move.from', { when: when(item.scheduled_at), name: staffName(item.employee_id) })}</Text>
          <Text variant="bodyStrong">{t('queue.move.to', { when: when(target.at), name: staffName(target.employeeId) })}</Text>
          <FormError error={move.error} />
          <Button label={t('queue.move.yes')} loading={move.isPending} onPress={confirm} testID="move-yes" />
          <Button
            label={t('common.back')}
            variant="ghost"
            onPress={() => (dropped ? close() : setStep('pick'))}
            testID="move-back"
          />
        </View>
      ) : null}

      {item && step === 'done' && target ? (
        <View style={styles.stack} testID="move-done">
          <Text>{t('queue.move.done', { name, when: when(target.at) })}</Text>
          <SendBookingMessage appointmentId={item.id} kind="changed" label={t('queue.move.tellCustomer')} />
          <Button label={t('common.done')} variant="ghost" onPress={close} testID="move-close" />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
