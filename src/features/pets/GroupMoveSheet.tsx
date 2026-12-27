/** Move all pets of a booking, or all guests of a group (Release 7), by the same time (Release 6). Pets with their own times are moved one by one. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { isGuestVisit } from '@/features/groups/guests';
import type { Appointment } from '@/features/queue/api';
import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { slotAt, StaffSlots } from '@/features/queue/StaffSlots';
import { branchToday } from '@/lib/branchDay';
import { shiftBusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, DateStrip, FormError, QueryState, Text } from '@/ui';

import { useGroupMoveTimes, useMoveGroup } from './arrivalApi';

const PETS = { move: 'pets.group.move', moveTo: 'pets.group.moveTo' } as const;
const GUESTS = { move: 'groups.move', moveTo: 'groups.moveTo' } as const;
const wordsOf = (item: Appointment | null) => (isGuestVisit(item) ? GUESTS : PETS);

export function GroupMoveSheet({ item, onClose }: { item: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={item !== null} onClose={onClose} title={t(wordsOf(item).move)}>
      {item?.group_id ? <Move key={item.id} item={item} groupId={item.group_id} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Move({ item, groupId, onClose }: { item: Appointment; groupId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const words = wordsOf(item);
  const guests = words === GUESTS;
  const { business, branch } = useWorkspace();
  const today = branchToday(business.timezone);
  const [date, setDate] = useState(item.business_date < today ? today : item.business_date);
  const [time, setTime] = useState<string | undefined>();
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const times = useGroupMoveTimes(groupId, date, movedTo === null);
  const move = useMoveGroup(branch.id, business.id);
  const at = slotAt(times.data, time)?.starts_at ?? null;
  const when = (iso: string) => dates.at(iso, business.timezone, 'EEE d MMM · HH:mm');

  if (movedTo)
    return (
      <View style={styles.stack} testID="group-moved">
        <Text>{t('queue.move.done', { name: item.customer_name ?? t('queue.guest'), when: when(movedTo) })}</Text>
        <SendBookingMessage appointmentId={item.id} kind="changed" label={t('queue.move.tellCustomer', guests ? {} : { context: 'pets' })} />
        <Button label={t('common.done')} variant="ghost" onPress={onClose} testID="group-move-close" />
      </View>
    );
  return (
    <View style={styles.stack} testID="group-move">
      <DateStrip
        dates={Array.from({ length: 30 }, (_, i) => shiftBusinessDate(today, i))}
        value={date}
        onChange={(d) => {
          setDate(d);
          setTime(undefined);
        }}
      />
      <QueryState
        query={times}
        isEmpty={(d) => d.length === 0}
        empty={
          <View style={styles.stack}>
            <Text color="textSecondary">{t('queue.noSlots')}</Text>
            {guests ? null : <Text color="textSecondary">{t('pets.group.ownTimes')}</Text>}
          </View>
        }
      >
        {(d) => <StaffSlots slots={d} date={date} value={time} onChange={setTime} />}
      </QueryState>
      <FormError error={move.error} />
      <Button
        label={at ? t(words.moveTo, { when: when(at) }) : t(words.move)}
        icon="calendarClock"
        disabled={!at}
        loading={move.isPending}
        onPress={() => move.mutate({ groupId, at: at! }, { onSuccess: () => setMovedTo(at) })}
        testID="group-move-yes"
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
