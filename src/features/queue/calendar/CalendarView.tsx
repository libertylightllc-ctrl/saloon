import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useWorkspace } from '@/features/auth/session';
import { useHoursDays } from '@/features/hours/api';
import { DayHoursNotice } from '@/features/hours/DayHoursNotice';
import { closedDay } from '@/features/hours/dayHours';
import { modeConfig } from '@/features/mode/modeConfig';
import { useTerms } from '@/features/mode/useTerms';
import { LateBaths } from '@/features/pets/LateBaths';
import { branchToday } from '@/lib/branchDay';
import type { BusinessDate } from '@/lib/dates';
import { can, levelOf } from '@/lib/permissions';
import { useNow } from '@/lib/useNow';
import { spacing, useIsRTL } from '@/theme';
import { IconButton, SegmentTabs, Skeleton, Text, useWide } from '@/ui';

import type { Appointment } from '../api';
import { mayMove, type MoveTarget } from '../moveApi';
import { CalendarDayBar } from './CalendarDayBar';
import { CalendarGrid, ColumnHeads, TIME_WIDTH } from './CalendarGrid';
import { nobodyOnShift, roomColumns, staffColumns, type CalendarView as View_ } from './columns';
import { DAY, gridBounds, instantAt, minuteOfDay, visitStart, withTravel, type CalItem, type Column } from './layout';
import { useCalendarData } from './useCalendarData';

const ROW = 44;

/**
 * Queue → Calendar (Release 1): the day as a time grid. Computers: every person (or room) side by side, bookings
 * dragged to move them. Phones: one column at a time, the person's name on top, swipe or tap to switch.
 */
export function CalendarView({
  date,
  onDate,
  onOpen,
  onMove,
}: {
  date: BusinessDate;
  onDate: (date: BusinessDate) => void;
  onOpen: (item: Appointment) => void;
  onMove: (item: Appointment, target: MoveTarget) => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const router = useRouter();
  const now = useNow();
  const rtl = useIsRTL();
  const wide = useWide();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  const tz = business.timezone;
  const own = levelOf(role, 'viewQueue') === 'own';
  const data = useCalendarData(date, own);
  const [view, setView] = useState<View_>('staff');
  const [active, setActive] = useState(0);
  const [width, setWidth] = useState(0);
  const rooms = modeConfig[branch.mode].usesRooms && !own && data.rooms.length > 0;

  const today = branchToday(tz, now);
  const day = useHoursDays(branch.id, date, date).data?.[0];
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Date(y!, m! - 1, d!).getDay();
  const hours = (branch.opening_hours ?? {}) as { days?: number[] };
  // Special Hours come before the open weekdays.
  const closed = day?.special ? closedDay(day) : Array.isArray(hours.days) && !hours.days.includes(weekday);
  const inRooms = view === 'rooms' && rooms;
  const items = inRooms ? data.roomItems : data.items;
  const columns =
    inRooms
      ? roomColumns(data.rooms, items, t('queue.calendar.noRoom'), day)
      : staffColumns(data.people, data.shifts, weekday, items, terms.anyStaff, own ? employeeId : null, data.leaves, day);
  const shownColumn = columns[Math.min(active, columns.length - 1)];
  const span = (i: CalItem): [number, number] => {
    const s = minuteOfDay(i.scheduled_at, date, tz);
    return [s, s + i.duration_min];
  };
  const dayEnd = day?.end_min ?? DAY;
  const bounds = gridBounds(day?.open, columns.map((c) => c.shift), items.map((i) => withTravel(i, span(i))), { start: day?.start_min ?? 0, end: dayEnd });
  const nowMinute = date === today ? minuteOfDay(now.toISOString(), date, tz) : null;
  const appointment = (item: CalItem) => data.appointments.find((a) => a.id === (item.visit ?? item.id));
  const who = { canBook: can(role, 'book', rules), staff: role === 'staff', myEmployeeId: employeeId ?? null };
  const dragging = wide && Platform.OS === 'web';
  const shown = wide ? columns : columns.slice(Math.min(active, columns.length - 1), Math.min(active, columns.length - 1) + 1);
  const columnWidth = wide
    ? Math.max(150, Math.floor((width - TIME_WIDTH) / Math.max(1, columns.length)))
    : Math.max(120, width - TIME_WIDTH);

  // Phones: a sideways swipe on the grid shows the next or previous person (the other way round right to left).
  const pick = (to: number) => setActive(Math.max(0, Math.min(columns.length - 1, to)));
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((e) => {
      if (Math.abs(e.translationX) >= 48) pick(active + ((e.translationX < 0) !== rtl ? 1 : -1));
    });

  const grid = (
    <CalendarGrid
      columns={shown}
      items={items}
      view={inRooms ? 'rooms' : 'staff'}
      bounds={bounds}
      span={span}
      pastUntil={date < today ? dayEnd + 1 : nowMinute}
      nowMinute={nowMinute}
      columnWidth={columnWidth}
      row={ROW}
      rtl={rtl}
      dragging={dragging}
      mayMove={(item) => {
        const a = appointment(item);
        return Boolean(a && mayMove(a, who));
      }}
      lockColumn={() => role === 'staff'}
      canNew={(c: Column) =>
        !closed && who.canBook && view === 'staff' && (c.kind === 'staff' || c.kind === 'any') && (!own || c.id === employeeId)
      }
      onNew={(c, start) =>
        router.push({
          pathname: '/appointment/new',
          params: { kind: 'booking', date, at: instantAt(date, start, tz), ...(c.id ? { employee: c.id } : {}) },
        })
      }
      onOpen={(item) => {
        const a = appointment(item);
        if (a) onOpen(a);
      }}
      onMove={(item, c, start) => {
        const a = appointment(item);
        if (!a) return;
        const at = instantAt(date, item.visit ? visitStart(minuteOfDay(a.scheduled_at, date, tz), span(item)[0], start) : start, tz);
        // The bath dropped in another column: another bather; the groom: another groomer.
        if (item.part === 'bath') return onMove(a, { at, employeeId: a.employee_id, roomId: a.room_id, batherId: c.id ?? a.bather_id });
        onMove(a, {
          at,
          employeeId: inRooms ? a.employee_id : c.id,
          roomId: inRooms ? c.id : a.room_id,
        });
      }}
    />
  );

  return (
    <View style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="queue-calendar">
      <CalendarDayBar date={date} today={today} onDate={onDate} />
      {rooms ? (
        // A plain wrapper: the tab strip scrolls sideways and would otherwise grow to share the grid's height.
        <View>
          <SegmentTabs<View_>
            items={[
              { key: 'staff', label: terms.staffPlural },
              { key: 'rooms', label: t('queue.calendar.rooms') },
            ]}
            value={view}
            onChange={setView}
            testID="calendar-view"
          />
        </View>
      ) : null}
      {dragging && who.canBook ? (
        <Text variant="small" color="textSecondary">
          {t('queue.calendar.dragHint')}
        </Text>
      ) : null}
      <DayHoursNotice day={day} now={date === today ? now : null} />
      {date === today ? <LateBaths short /> : null}
      {closed && day?.special ? null : closed ? (
        <Text color="textSecondary" testID="calendar-closed">
          {t('queue.calendar.closed')}
        </Text>
      ) : view === 'staff' && nobodyOnShift(columns) ? (
        <Text color="textSecondary" testID="calendar-nobody">
          {t('queue.calendar.nobody')}
        </Text>
      ) : null}
      {/* On a phone, whose column is showing; the arrows only when there is someone else to show. */}
      {!wide && columns.length > 0 ? (
        <View style={styles.person}>
          {columns.length > 1 ? (
            <IconButton
              icon="chevronLeft"
              accessibilityLabel={t('queue.calendar.show', { name: columns[active - 1]?.name ?? '' })}
              onPress={() => pick(active - 1)}
              disabled={active === 0}
              testID="calendar-prev-person"
            />
          ) : null}
          <View style={styles.flex}>
            <Text variant="h4" align="center" numberOfLines={1} testID="calendar-person">
              {columns[Math.min(active, columns.length - 1)]?.name}
            </Text>
            {shownColumn?.leave ? (
              <Text variant="small" color="textSecondary" align="center" testID="calendar-person-leave">
                {t(`leave.on.${shownColumn.leave}`)}
              </Text>
            ) : shownColumn?.shift === 'off' && !shownColumn.closed ? (
              <Text variant="small" color="textSecondary" align="center">
                {t('queue.calendar.dayOff')}
              </Text>
            ) : null}
          </View>
          {columns.length > 1 ? (
            <IconButton
              icon="chevronRight"
              accessibilityLabel={t('queue.calendar.show', { name: columns[active + 1]?.name ?? '' })}
              onPress={() => pick(active + 1)}
              disabled={active >= columns.length - 1}
              testID="calendar-next-person"
            />
          ) : null}
        </View>
      ) : null}
      {data.loading || width === 0 ? (
        <Skeleton height={320} />
      ) : (
        <GestureDetector gesture={swipe.enabled(!wide)}>
          <ScrollView horizontal={wide} style={styles.flex} contentContainerStyle={wide ? null : styles.flexGrow}>
            <ScrollView style={styles.flex} stickyHeaderIndices={wide ? [0] : undefined} testID="calendar-scroll">
              {wide ? <ColumnHeads columns={shown} columnWidth={columnWidth} /> : null}
              {grid}
            </ScrollView>
          </ScrollView>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.md },
  flex: { flex: 1 },
  flexGrow: { flexGrow: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
