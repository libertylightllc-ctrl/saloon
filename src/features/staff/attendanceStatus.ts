import type { StatusKey } from '@/ui';

import type { AttendanceStatus } from './api';

/** The colour of each state on the attendance board and the Staff page. */
export const ATTENDANCE_STATUS: Record<AttendanceStatus, StatusKey> = {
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
