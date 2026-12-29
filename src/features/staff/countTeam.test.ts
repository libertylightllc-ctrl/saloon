import type { AttendanceStatus } from './api';
import { countTeam } from './countTeam';

const rows = (...s: AttendanceStatus[]) => s.map((status) => ({ status }));

test('everyone is counted once; the four add up to the team', () => {
  const team = rows('on_shift', 'on_shift', 'on_break', 'off', 'on_leave', 'late_not_in', 'not_in', 'absent', 'done', 'no_clock_out');
  const now = countTeam(team);
  expect(now).toEqual({ working: 2, onBreak: 1, off: 1, others: 6 });
  expect(now.working + now.onBreak + now.off + now.others).toBe(team.length);
  expect(countTeam([])).toEqual({ working: 0, onBreak: 0, off: 0, others: 0 });
});
