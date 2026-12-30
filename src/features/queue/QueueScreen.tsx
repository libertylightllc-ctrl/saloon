import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useHoursDays } from '@/features/hours/api';
import { DayHoursNotice } from '@/features/hours/DayHoursNotice';
import { useTerms } from '@/features/mode/useTerms';
import { LateBaths } from '@/features/pets/LateBaths';
import { branchToday } from '@/lib/branchDay';
import { minutesBetween, shiftBusinessDate } from '@/lib/dates';
import { formatDuration } from '@/lib/duration';
import { formatMoney, sum } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { useNow } from '@/lib/useNow';
import { spacing } from '@/theme';
import { Button, Chip, EmptyState, HeaderBand, QueryState, Screen, ScrollRow, SegmentTabs, useTwoPane } from '@/ui';

import { dayRange, useAppointment, useAppointments, useEmployees, type Appointment, type QueueDay } from './api';
import { isWith } from './actions';
import { AlertVisit } from './AlertVisit';
import { AppointmentActions } from './AppointmentActions';
import { CalendarView } from './calendar/CalendarView';
import { useQueueView, type QueueView } from './calendar/useCalendarData';
import { mayMove, type MoveTarget } from './moveApi';
import { EmptyDay } from './EmptyDay';
import { MoveSheet } from './MoveSheet';
import { NotClosedCard } from './NotClosedCard';
import { QueueRow } from './QueueRow';
import { RequestsCard } from './RequestsCard';
import { TeamTimes } from './TeamTimes';
import { useNotClosed } from './useNotClosed';
import { useQueueHandlers } from './useQueueHandlers';
import { VisitPanel } from './VisitPanel';

type Filter = 'all' | Appointment['status'];
const FILTERS: Filter[] = ['all', 'waiting', 'booked', 'in_progress', 'completed', 'no_show', 'cancelled'];

export function QueueScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const router = useRouter();
  const now = useNow();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  // Home's "See All" under Tomorrow's Bookings opens tomorrow.
  // Leave's bookings list (Release 2): Move on a booking opens its Move sheet here.
  // Home's "Visits Not Closed" opens the list, whatever this login looked at last.
  // An alert's tap: that booking on top of the list.
  const { day: askedDay, move: moveId, view: askedView, visit } = useLocalSearchParams<{ day?: string; move?: string; view?: string; visit?: string }>();
  const [day, setDay] = useState<QueueDay>(askedDay === 'tomorrow' ? 'tomorrow' : 'today');
  // Release 1: List or Calendar (remembered per login on this device), the calendar's day, and a booking being moved.
  const [lastMode, setLastMode] = useQueueView();
  // A look at another day from the empty day: the calendar, without becoming this login's own choice.
  const [peek, setPeek] = useState(false);
  const mode: QueueView = peek ? 'calendar' : askedView === 'list' || visit ? 'list' : lastMode;
  const setMode = (next: QueueView) => {
    setPeek(false);
    setLastMode(next);
    if (askedView || visit) router.setParams({ view: undefined, visit: undefined });
  };
  const notClosed = useNotClosed().length;
  const [calendarDay, setCalendarDay] = useState(() =>
    shiftBusinessDate(branchToday(business.timezone), askedDay === 'tomorrow' ? 1 : 0),
  );
  const [moving, setMoving] = useState<{ item: Appointment; target?: MoveTarget } | null>(null);
  const toMove = useAppointment(branch.id, moveId || undefined);
  const shownMove = moving ?? (moveId && toMove.data ? { item: toMove.data } : null);
  const calendar = mode === 'calendar';
  const who = { canBook: can(role, 'book', rules), staff: role === 'staff', myEmployeeId: employeeId ?? null };
  const [filter, setFilter] = useState<Filter>('all');
  const [staff, setStaff] = useState<string | null>(null);
  const query = useAppointments(branch.id, business.timezone, day);
  const employees = useEmployees(branch.id);
  const handlers = useQueueHandlers();
  const listDay = dayRange(day, business.timezone)[0];
  const hours = useHoursDays(branch.id, listDay, listDay, !calendar && day !== 'week').data?.[0];
  // A stylist's own bookings (owner's fix list, 16 Nov): "My bookings", no list of every stylist; the rest of the team
  // only as busy or free, without client names.
  const own = levelOf(role, 'viewQueue') === 'own';
  // Tablets and computers: the list on one side, the picked visit on the other (Option B).
  const twoPane = useTwoPane();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const shows = (i: Appointment) => (filter === 'all' || i.status === filter) && (!staff || isWith(i, staff));

  const items = query.data ?? [];
  const count = (status: Appointment['status']) => items.filter((i) => i.status === status).length;
  const longest = Math.max(
    0,
    ...items
      .filter((i) => i.status === 'waiting')
      .map((i) => minutesBetween(new Date(i.checked_in_at ?? i.scheduled_at), now)),
  );
  const held = sum(items.filter((i) => i.deposit_status === 'held').map((i) => i.deposit_minor));
  const visible = items.filter(shows);
  const selected = visible.find((i) => i.id === selectedId) ?? visible[0] ?? null;

  // Nothing at all today: the empty day's own page (design step 2). Without a visit there is nothing to count or to pick from: the counts
  // and the statuses come with the first one (owner, 30 Dec 2026).
  const visits = items.length > 0;
  const emptyDay = day === 'today' && query.data?.length === 0;
  const showDay = (date: string) => {
    setCalendarDay(date);
    setPeek(true);
  };

  const people =
    !own && employees.data && employees.data.length > 0 ? (
    <ScrollRow wraps contentContainerStyle={styles.row} chosen={staff === null ? 0 : employees.data.findIndex((p) => p.id === staff) + 1}>
      <Chip label={terms.anyStaff} selected={staff === null} onPress={() => setStaff(null)} />
      {employees.data.map((person) => (
        <Chip
          key={person.id}
          label={person.full_name}
          selected={staff === person.id}
          onPress={() => setStaff(staff === person.id ? null : person.id)}
        />
      ))}
    </ScrollRow>
  ) : null;

  const listView = (
    <View style={styles.body}>
      {visit ? <AlertVisit key={visit} id={visit} now={now} handlers={handlers} /> : null}
      {day === 'week' ? null : <DayHoursNotice day={hours} now={day === 'today' ? now : null} />}
      {day === 'today' ? <LateBaths /> : null}
      {handlers.onAnswer ? <RequestsCard onAnswer={handlers.onAnswer} busyId={handlers.answering} /> : null}
      <NotClosedCard />
      {visits ? (
        <SegmentTabs<Filter>
          items={FILTERS.map((key) => ({
            key,
            label: key === 'all' ? t('queue.filters.all') : t(`status.${key}`),
            count: key === 'all' ? undefined : count(key),
          }))}
          value={filter}
          onChange={setFilter}
          testID="queue-filter"
        />
      ) : null}
      {emptyDay ? null : people}
      {emptyDay ? <EmptyDay today={listDay} now={now} person={own ? (employeeId ?? null) : staff} onDay={showDay} people={people} /> : null}
      <QueryState
        query={query}
        isEmpty={(data) => data.filter(shows).length === 0}
        empty={
          // Today: nobody waiting, add a walk-in; tomorrow or this week: nothing booked, add a booking (E8).
          emptyDay ? null : day === 'today' ? (
            <EmptyState
              illustration="queue-empty"
              message={t('queue.empty')}
              actionLabel={t('queue.addWalkIn')}
              onAction={() => router.push({ pathname: '/appointment/new', params: { kind: 'walk_in' } })}
            />
          ) : (
            <EmptyState
              illustration="queue-empty"
              message={t(day === 'week' ? 'queue.emptyWeek' : 'queue.emptyTomorrow')}
              actionLabel={can(role, 'book', rules) ? t('queue.newBooking') : undefined}
              onAction={can(role, 'book', rules) ? () => router.push({ pathname: '/appointment/new', params: { kind: 'booking' } }) : undefined}
            />
          )
        }
      >
        {(data) => (
          <View style={styles.list}>
            {data
              .filter(shows)
              .map((item) => (
                <QueueRow
                  key={item.id}
                  item={item}
                  now={now}
                  timeZone={business.timezone}
                  busy={handlers.isBusy(item.id)}
                  onAction={handlers.onAction}
                  canSell={handlers.canPay(item)}
                  onMore={handlers.openMenu}
                  onPress={twoPane ? () => setSelectedId(item.id) : undefined}
                  selected={item.id === selected?.id}
                />
              ))}
          </View>
        )}
      </QueryState>
      {own && day !== 'week' ? <TeamTimes date={listDay} people={employees.data ?? []} /> : null}
    </View>
  );

  return (
    <>
      <Screen
        insetBottom={false}
        width="full"
        scroll={!twoPane && !calendar}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        header={
          <HeaderBand
            title={own ? t('tabs.myBookings') : t('queue.title')}
            right={
              <Button
                label={t('queue.new')}
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={() => router.push('/appointment/new')}
                testID="queue-new"
              />
            }
          >
            <SegmentTabs<QueueView>
              items={[
                { key: 'list', label: t('queue.view.list') },
                { key: 'calendar', label: t('queue.view.calendar') },
              ]}
              value={mode}
              onChange={setMode}
              testID="queue-view"
            />
            {calendar ? null : (
              <SegmentTabs<QueueDay>
                items={[
                  { key: 'today', label: t('queue.days.today') },
                  { key: 'tomorrow', label: t('queue.days.tomorrow') },
                  { key: 'week', label: t('queue.days.week') },
                ]}
                value={day}
                onChange={setDay}
                testID="queue-day"
              />
            )}
            {calendar && notClosed > 0 ? (
              <Button label={t('notClosed.title', { count: notClosed })} size="sm" variant="secondary" onPress={() => setMode('list')} testID="calendar-not-closed" />
            ) : null}
            {/* The day at a glance wraps instead of sliding, so every number is in view. */}
            <View style={[styles.summary, calendar || !visits ? styles.hidden : null]}>
              <Chip tone="warning" icon="hourglass" label={t('queue.summary.waiting', { n: count('waiting'), time: formatDuration(t, longest) })} />
              <Chip tone="primary" icon="calendar" label={t('queue.summary.booked', { n: count('booked') })} />
              <Chip tone="success" icon="circleCheck" label={t('queue.summary.completed', { n: count('completed') })} />
              {held > 0 ? <Chip tone="neutral" icon="coins" label={t('queue.summary.deposits', { amount: formatMoney(held) })} /> : null}
            </View>
          </HeaderBand>
        }
      >
        {calendar ? (
          <CalendarView
            date={calendarDay}
            onDate={setCalendarDay}
            onOpen={handlers.openMenu}
            onMove={(item, target) => setMoving({ item, target })}
          />
        ) : twoPane ? (
          <View style={styles.split}>
            <ScrollView style={styles.listPane} contentContainerStyle={styles.pane} showsVerticalScrollIndicator={false}>
              {listView}
            </ScrollView>
            <ScrollView style={styles.flex} contentContainerStyle={styles.pane} showsVerticalScrollIndicator={false}>
              <VisitPanel
                item={selected}
                now={now}
                timeZone={business.timezone}
                busy={handlers.isBusy(selected?.id)}
                onAction={handlers.onAction}
                onMore={handlers.openMenu}
                canSell={selected !== null && handlers.canPay(selected)}
                onMove={selected && mayMove(selected, who) ? (item) => setMoving({ item }) : undefined}
                onAnswer={handlers.onAnswer}
              />
            </ScrollView>
          </View>
        ) : (
          listView
        )}
      </Screen>
      <AppointmentActions
        item={handlers.menuItem(query.data)}
        onClose={handlers.closeMenu}
        onMove={(item) => setMoving({ item })}
        onAnswer={handlers.onAnswer}
      />
      {handlers.sheet}
      <MoveSheet
        item={shownMove?.item ?? null}
        target={shownMove?.target}
        staffLocked={role === 'staff'}
        onClose={() => {
          setMoving(null);
          if (moveId) router.setParams({ move: undefined });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  row: { gap: spacing.sm },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hidden: { display: 'none' },
  list: { gap: spacing.md },
  flex: { flex: 1 },
  split: { flex: 1, minHeight: 0, flexDirection: 'row', gap: spacing['2xl'] },
  listPane: { width: 440, flexGrow: 0, flexShrink: 0 },
  pane: { paddingBottom: spacing['2xl'] },
});
