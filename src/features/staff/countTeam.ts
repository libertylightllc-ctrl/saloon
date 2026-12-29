import type { AttendanceRow } from './api';

/**
 * How many are working, on a break and off, from the day's attendance. `others`: on leave, late, not in yet, absent or
 * already done, so that the four add up to the team.
 */
export function countTeam(rows: readonly Pick<AttendanceRow, 'status'>[]) {
  const of = (status: AttendanceRow['status']) => rows.filter((r) => r.status === status).length;
  const working = of('on_shift');
  const onBreak = of('on_break');
  const off = of('off');
  return { working, onBreak, off, others: rows.length - working - onBreak - off };
}
