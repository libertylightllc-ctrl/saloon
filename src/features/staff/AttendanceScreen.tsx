import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApprovalPanel } from '@/features/approvals/ApprovalSheet';
import type { ApprovalRequest } from '@/features/approvals/api';
import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { clockText } from '@/lib/clock';
import { formatDuration } from '@/lib/duration';
import { useHoursDays } from '@/features/hours/api';
import { DayHoursNotice } from '@/features/hours/DayHoursNotice';
import { branchDay, branchToday } from '@/lib/branchDay';
import { formatAt, shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { can, levelOf } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  Avatar,
  BottomSheet,
  Button,
  DateStrip,
  EmptyState,
  FormError,
  HeaderBand,
  ListRow,
  QueryState,
  Screen,
  SegmentTabs,
  StatusPill,
  TextField,
  useToast,
  type StatusKey,
} from '@/ui';

import { useAttendanceDay, useClock, type AttendanceRow, type AttendanceStatus, type ClockAction } from './api';
import { TIME } from './labels';
import { MissedClockOuts } from './MissedClockOuts';

const STATUS: Record<AttendanceStatus, StatusKey> = {
  on_shift: 'in_progress',
  on_break: 'pending_approval',
  done: 'completed',
  no_clock_out: 'overdue',
  not_in: 'waiting',
  late_not_in: 'overdue',
  absent: 'expired',
  off: 'cancelled',
  on_leave: 'cancelled',
};

/** What the front desk can record for someone in each state; the first is offered on the row. */
const ACTIONS: Record<AttendanceStatus, ClockAction[]> = {
  not_in: ['in'],
  late_not_in: ['in'],
  absent: ['in'],
  off: ['in'],
  // Someone on leave who comes in after all is clocked in as usual.
  on_leave: ['in'],
  on_shift: ['out', 'break_start'],
  on_break: ['break_end', 'out'],
  done: ['resume'],
  // Only on earlier days, where nothing is recorded from the board (it is fixed under Missed clock-outs).
  no_clock_out: ['resume'],
};

/**
 * The day's attendance board: who is in, who is late, who is off. Owner and managers record for others (the front desk
 * with a PIN), and fix missed clock-outs from earlier days.
 */
export function AttendanceScreen() {
  const { t } = useTranslation();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const today = branchToday(business.timezone);
  const [date, setDate] = useState<BusinessDate>(today);
  const board = useAttendanceDay(branch.id, date);
  const hours = useHoursDays(branch.id, date, date).data?.[0];
  const [recording, setRecording] = useState<AttendanceRow | null>(null);
  const locked = useLocked()('attendance');
  const canRecord = can(role, 'recordAttendance') && date === today;

  return (
    <>
      <Screen
        refreshing={board.isRefetching}
        onRefresh={() => void board.refetch()}
        header={<HeaderBand title={t('attendance.title')} subtitle={dates.day(date, 'EEEE d MMMM')} onBack />}
      >
        <View style={styles.body}>
          <MissedClockOuts />
          <DateStrip dates={Array.from({ length: 14 }, (_, i) => shiftBusinessDate(today, i - 13))} value={date} onChange={setDate} />
          <DayHoursNotice day={hours} now={date === today ? new Date() : null} />
          <QueryState query={board} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="no-results" icon="clock" message={t('attendance.empty')} hint={t('emptyHint.attendance')} />}>
            {(rows) => (
              <View style={styles.list}>
                {rows.map((r) => (
                  <ListRow
                    key={r.employee_id}
                    testID={`attendance-${r.full_name}`}
                    leading={<Avatar name={r.full_name} size={40} />}
                    title={r.full_name}
                    meta={[
                      ...(r.leave === 'day' && !r.shift_start
                        ? []
                        : [r.shift_start ? t('attendance.shift', { from: clockText(r.shift_start), to: clockText(r.shift_end ?? '') }) : r.status === 'off' ? t('staff.off') : t('attendance.noShift')]),
                      ...(r.break_minutes > 0 ? [t('attendance.breaksTotal', { time: formatDuration(t, r.break_minutes) })] : []),
                      ...(r.clock_in
                        ? [
                            t('attendance.inOut', {
                              in: dates.at(r.clock_in, business.timezone, 'HH:mm'),
                              out:
                                r.status === 'no_clock_out'
                                  ? t('attendance.status.no_clock_out')
                                  : r.clock_out
                                    ? dates.at(r.clock_out, business.timezone, 'HH:mm')
                                    : '…',
                            }),
                          ]
                        : []),
                    ]}
                    badges={
                      <View style={styles.badges}>
                        <StatusPill
                          status={STATUS[r.status]}
                          label={r.status === 'on_leave' && r.leave && r.leave !== 'day' ? t(`leave.on.${r.leave}`) : t(`attendance.status.${r.status}`)}
                        />
                        {/* A half day of leave while the other half is worked. */}
                        {r.leave && r.leave !== 'day' && r.status !== 'on_leave' ? <StatusPill tone="neutral" label={t(`leave.on.${r.leave}`)} /> : null}
                        {r.late ? <StatusPill tone="warning" label={t('attendance.lateBy', { time: formatDuration(t, r.late_minutes) })} /> : null}
                      </View>
                    }
                    trailing={
                      // Not in Starter: only someone still clocked in can be clocked out.
                      canRecord && (!locked || (r.clock_in && !r.clock_out)) ? (
                        <Button
                          label={t(`attendance.actions.${ACTIONS[r.status][0]!}`)}
                          size="sm"
                          variant="secondary"
                          onPress={() => setRecording(r)}
                          testID={`attendance-${r.full_name}-${ACTIONS[r.status][0]!}`}
                        />
                      ) : undefined
                    }
                  />
                ))}
              </View>
            )}
          </QueryState>
        </View>
      </Screen>
      <BottomSheet
        open={recording !== null}
        onClose={() => setRecording(null)}
        title={recording ? t('attendance.recordFor', { name: recording.full_name }) : ''}
      >
        {recording ? <RecordForm row={recording} onDone={() => setRecording(null)} /> : null}
      </BottomSheet>
    </>
  );
}

/**
 * What happened and when (defaults to now), for someone without the app: clock in or out, a break, back to work. The
 * front desk clocks someone else only with a manager's or the owner's PIN (brief B2).
 */
function RecordForm({ row, onDone }: { row: AttendanceRow; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch, role, employeeId } = useWorkspace();
  const clock = useClock(business.id, branch.id);
  const [asking, setAsking] = useState<ApprovalRequest | null>(null);
  const needsPin = levelOf(role, 'recordAttendance') === 'pin' && row.employee_id !== employeeId;
  const choices = ACTIONS[row.status];
  const [action, setAction] = useState<ClockAction>(choices[0]!);
  const [time, setTime] = useState(() => formatAt(new Date(), business.timezone, 'HH:mm', dates.language));
  const valid = TIME.test(time);
  const at = () => {
    // The chosen time today, in the branch's time zone.
    const now = new Date();
    const current = formatAt(now, business.timezone, 'HH:mm', dates.language);
    const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
    const chosen = now.getTime() - (minutes(current) - minutes(time)) * 60_000;
    // After midnight on a night still running, "23:30" is half an hour before midnight, not tonight's.
    const before = chosen - 24 * 60 * 60_000;
    const sameNight = chosen > now.getTime() && branchDay(before, business.timezone) === branchToday(business.timezone);
    return new Date(sameNight ? before : chosen).toISOString();
  };
  const record = (approvalId?: string) =>
    clock.mutate(
      { employee_id: row.employee_id, action, at: at(), approval_id: approvalId },
      {
        onSuccess: (r) => {
          toast(
            action === 'out'
              ? t('attendance.clockedOut', { name: row.full_name })
              : action === 'in'
                ? r.late
                  ? t('attendance.clockedInLate', { name: row.full_name, time: formatDuration(t, r.late_minutes) })
                  : t('attendance.clockedIn', { name: row.full_name })
                : t(`attendance.recorded.${action}`, { name: row.full_name }),
          );
          onDone();
        },
      },
    );
  if (asking) {
    return (
      <ApprovalPanel
        request={asking}
        onBack={() => setAsking(null)}
        onApproved={(approved) => {
          setAsking(null);
          record(approved.id);
        }}
      />
    );
  }
  return (
    <>
      {choices.length > 1 ? (
        <SegmentTabs<ClockAction>
          items={choices.map((a) => ({ key: a, label: t(`attendance.actions.${a}`) }))}
          value={action}
          onChange={setAction}
          testID="attendance-action"
        />
      ) : null}
      <TextField label={t('attendance.time')} hint={t('attendance.timeHint')} value={time} onChangeText={setTime} maxLength={5} testID="attendance-time" />
      <FormError error={clock.error} />
      <Button
        label={t(`attendance.actions.${action}`)}
        disabled={!valid}
        loading={clock.isPending}
        onPress={() =>
          needsPin
            ? setAsking({
                action: 'clock_other',
                details: { employee: row.full_name, what: action },
                summary: t('approval.clockOther', { name: row.full_name, action: t(`attendance.actions.${action}`) }),
              })
            : record()
        }
        testID="attendance-confirm"
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
