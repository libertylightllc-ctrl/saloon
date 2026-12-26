import { backupMessage } from './backup';

test('says when the last copy was, in Dubai time, and how long ago', () => {
  const m = backupMessage({ last_copy_at: '2026-12-25T22:31:00Z', set_up_at: '2026-12-20T08:00:00Z', admin_emails: ['a@test.local'] }, new Date('2026-12-27T01:00:00Z'));
  expect(m.subject).toBe('No backup for 26 hours');
  expect(m.text).toContain('is from 26 Dec 2026, 02:31 (Dubai time), 26 hours ago.');
  expect(m.text).toContain('once a day until a new copy is there');
});

test('says that no first copy came, and when the user was set up', () => {
  const m = backupMessage({ last_copy_at: null, set_up_at: '2026-12-26T06:15:00Z', admin_emails: null }, new Date('2026-12-28T06:20:00Z'));
  expect(m.subject).toBe('No first backup after 48 hours');
  expect(m.text).toContain("was set up on 26 Dec 2026, 10:15 (Dubai time), 48 hours ago. No good copy of Saloqo's data has arrived since.");
  expect(m.text).toContain('once a day until a new copy is there');
});

test('says "your private backup store": no store’s name and no link', () => {
  const now = new Date('2026-12-28T06:00:00Z');
  for (const last_copy_at of [null, '2026-12-26T22:30:00Z']) {
    const { subject, text } = backupMessage({ last_copy_at, set_up_at: '2026-12-26T05:00:00Z', admin_emails: [] }, now);
    expect(text).toContain('Open your private backup store on GitHub, then Actions');
    expect(subject + text).not.toMatch(/https?:|github\.com|\w\/\w+-\w+/i);
  }
});
