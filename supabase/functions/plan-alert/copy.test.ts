import { copyMessage, type CopyWarning } from './copy';

const w = (kind: CopyWarning['kind'], data: Partial<CopyWarning['data']> = {}): CopyWarning => ({
  kind,
  data: { last_good: '2027-01-05T01:16:00Z', since: '2027-01-04T10:00:00Z', why: null, key_ends_on: null, mb: 77, ...data },
  admin_emails: ['a@test.local'],
});

it('no good copy: since when and what went wrong', () => {
  const m = copyMessage(w('missed', { why: 'the store answered 401 (open)' }));
  expect(m.subject).toBe('No good nightly copy');
  expect(m.text).toContain('from 5 Jan 2027, 5:16 AM (Dubai time).');
  expect(m.text).toContain('What went wrong last: the store answered 401 (open).');
});

it('none at all yet', () => {
  expect(copyMessage(w('missed', { last_good: null })).text).toContain('There is no good copy yet. The nightly copy was switched on 4 Jan 2027, 2:00 PM (Dubai time).');
});

it('the key and the space', () => {
  expect(copyMessage(w('key', { key_ends_on: '2028-01-04' })).subject).toBe('The key for the nightly copies ends on 4 Jan 2028');
  expect(copyMessage(w('space', { mb: 214 })).text).toContain('holds 214 MB');
});
