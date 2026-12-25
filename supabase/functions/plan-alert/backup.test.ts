import { backupMessage } from './backup';

test('says when the last copy was, in Dubai time, and how long ago', () => {
  const m = backupMessage({ last_copy_at: '2026-12-25T22:31:00Z', admin_emails: ['a@test.local'] }, new Date('2026-12-27T01:00:00Z'));
  expect(m.subject).toBe('No backup for 26 hours');
  expect(m.text).toContain('is from 26 Dec 2026, 02:31 (Dubai time), 26 hours ago.');
  expect(m.text).toContain('once a day until a new copy is there');
});
