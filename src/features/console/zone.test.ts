import { formatAt } from '@/lib/dates';

import { CONSOLE_ZONE } from './zone';

it('the console has one clock: Dubai', () => {
  expect(CONSOLE_ZONE).toBe('Asia/Dubai');
  expect(formatAt('2026-12-25T21:30:00Z', CONSOLE_ZONE, 'yyyy-MM-dd HH:mm')).toBe('2026-12-26 01:30');
});
