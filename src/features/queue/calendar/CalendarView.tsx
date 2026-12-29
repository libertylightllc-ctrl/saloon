import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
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
import { ScrollRow, SegmentTabs, Skeleton, Text, useWide, type RowMover } from '@/ui';
import { OnBandContext } from '@/ui/layoutContext';
import { columnsIn } from '@/ui/scrollMath';

import type { Appointment } from '../api';
import { DayStrip } from '../DayStrip';
import { mayMove, type MoveTarget } from '../moveApi';
import { stripStart } from '../freeTimes';
import { CalendarDayBar } from './CalendarDayBar';
import { CalendarGrid, ColumnHeads, TIME_WIDTH } from './CalendarGrid';
import { bookedFirst, bookingsPer, columnKey, inOrder, nobodyOnShift, opensOn, roomColumns, staffColumns, type CalendarView as View_ } from './columns';
import { DAY, gridBounds, instantAt, minuteOfDay, opensAtMinute, STEP, visitStart, withTravel, type CalItem, type Column } from './layout';
import { PersonButtons } from './PersonButtons';
import { useCalendarData } from './useCalendarData';
import { useOpenAt } from './useOpenAt';

/** Half an hour: 15 minutes still show a name and its start. A whole number of the stripes' tiles (CalendarGrid). */
const ROW = 60;
/** The names on top of the columns: a computer's arrows stay beside them. */
const HEADS = 44;
/** A computer: no person's column is narrower than this. */
const LEAST = 200;

/**
 * Queue → Calendar (Release 1): the day as a time grid. Computers: every person (or room) side by side, bookings
 * dragged to move them. Phones: one column at a time, a button for each person on top, swipe or tap to switch.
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
  const { height } = useWindowDimensions();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  const tz = business.timezone;
  const own = levelOf(role, 'viewQueue') === 'own';
  const data = useCalendarData(date, own);
  const [view, setView] = useState<View_>('staff');
  // Whose column a phone shows; kept when the day changes.
  const [person, setPerson] = useState<string | null>(null);
  // The order of the name buttons, made once for a day: a booking that comes in does not move them.
  const [ordered, setOrdered] = useState<{ of: string; keys: string[] } | null>(null);
  const [width, setWidth] = useState(0);
  const mover = useRef<RowMover>(null);
  const [moved] = useState(() => new Animated.Value(0));
  const rooms = modeConfig[branch.mode].usesRooms && !own && data.rooms.length > 0;

  const today = branchToday(tz, now);
  const hoursDays = useHoursDays(branch.id, date, date);
  const day = hoursDays.data?.[0];
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Date(y!, m! - 1, d!).getDay();
  const hours = (branch.opening_hours ?? {}) as { days?: number[] };
  // Special Hours come before the open weekdays.
  const closed = day?.special ? closedDay(day) : Array.isArray(hours.days) && !hours.days.includes(weekday);
  const inRooms = view === 'rooms' && rooms;
  const items = inRooms ? data.roomItems : data.items;
  const usual =
    inRooms
      ? roomColumns(data.rooms, items, t('queue.calendar.noRoom'), day)
      : staffColumns(data.people, data.shifts, weekday, items, terms.anyStaff, own ? employeeId : null, data.leaves, day);
  const bookings = bookingsPer(items, inRooms ? 'rooms' : 'staff');
  const orderOf = `${date} ${inRooms} ${wide}`;
  if (!data.loading && ordered?.of !== orderOf) setOrdered({ of: orderOf, keys: wide ? usual.map((c) => c.key) : bookedFirst(usual, bookings) });
  const columns = ordered?.of !== orderOf ? usual : inOrder(usual, ordered.keys);
  const stylist = role === 'staff' ? (employeeId ?? null) : null;
  const kept = columns.findIndex((c) => c.key === person);
  const first = opensOn(columns, bookings, stylist);
  const at = kept >= 0 ? kept : Math.max(0, columns.findIndex((c) => c.key === first?.key));
  const shownColumn = columns[at];
  // Opened on someone with a booking: that person stays when the day changes, as one who was picked.
  if (!wide && !data.loading && kept < 0 && first && bookings.get(first.key)) setPerson(first.key);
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
  const shown = wide ? columns : columns.slice(at, at + 1);
  // Few people fill the width; more than fit: whole columns only, and the arrows in the bar bring the others.
  const fitted = columnsIn(width - TIME_WIDTH, columns.length, LEAST);
  const columnWidth = wide ? fitted.width : Math.max(120, width - TIME_WIDTH);

  // Today opens near the time now, another day at its first booking (a phone: of the person shown).
  const starts = (list: readonly CalItem[]) => list.map((i) => span(i)[0]);
  const theirs = wide ? [] : starts(items.filter((i) => shown[0] && columnKey(i, inRooms ? 'rooms' : 'staff') === shown[0].key));
  const opening = opensAtMinute(bounds, nowMinute, theirs.length ? theirs : starts(items));
  const scroll = useOpenAt(`${date} ${view} ${wide}`, ((opening - bounds.start) / STEP) * ROW, !data.loading && !hoursDays.isPending && width > 0);

  // Phones: a sideways swipe on the grid shows the next or previous person (the other way round right to left).
  const pick = (to: number) => setPerson(columns[Math.max(0, Math.min(columns.length - 1, to))]?.key ?? null);
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((e) => {
      if (Math.abs(e.translationX) >= 48) pick(at + ((e.translationX < 0) !== rtl ? 1 : -1));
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
      moved={wide ? moved : undefined}
      mover={wide ? mover : undefined}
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
      {/* A low screen keeps its room for the times. */}
      {height >= 640 ? <DayStrip first={stripStart(date, today)} chosen={date} today={today} onChoose={onDate} /> : null}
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
      {/* On a phone, whose column is showing: a button for each, with their bookings that day. */}
      {!wide && columns.length > 0 && !data.loading ? (
        <View style={styles.person}>
          <PersonButtons columns={columns} bookings={bookings} chosen={at} onChoose={pick} />
          {shownColumn?.leave ? (
            <Text variant="small" color="textSecondary" testID="calendar-person-leave">
              {t(`leave.on.${shownColumn.leave}`)}
            </Text>
          ) : shownColumn?.shift === 'off' && !shownColumn.closed ? (
            <Text variant="small" color="textSecondary">
              {t('queue.calendar.dayOff')}
            </Text>
          ) : stylist && shownColumn?.id === stylist && !shownColumn.closed && !bookings.get(shownColumn.key) ? (
            <Text variant="small" color="textSecondary" testID="calendar-none-mine">
              {t('queue.calendar.noneMine')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {data.loading || width === 0 ? (
        <Skeleton height={320} />
      ) : (
        <GestureDetector gesture={swipe.enabled(!wide)}>
          <View style={styles.flex}>
            {wide ? (
              // Not all people fit side by side: the arrow beside their names. It opens on the same person as a phone does.
              <OnBandContext.Provider value={true}>
              <ScrollRow key={view} opensAt={{ start: Math.max(0, first ? columns.indexOf(first) : 0) * columnWidth, width: columnWidth }} style={styles.flex} fills headHeight={HEADS} pinned={{ width: TIME_WIDTH, moved }} whole={columnWidth} mover={mover}>
                <ScrollView {...scroll} style={styles.flex} stickyHeaderIndices={[0]} testID="calendar-scroll">
                  <ColumnHeads columns={shown} columnWidth={columnWidth} moved={moved} arrows={!fitted.all} />
                  {grid}
                </ScrollView>
              </ScrollRow>
              </OnBandContext.Provider>
            ) : (
              <ScrollView {...scroll} style={styles.flex} testID="calendar-scroll">
                {grid}
              </ScrollView>
            )}
          </View>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.md },
  flex: { flex: 1 },
  person: { gap: spacing.xs },
});
