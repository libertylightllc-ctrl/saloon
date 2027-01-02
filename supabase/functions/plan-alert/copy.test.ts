import { copyMessage, type CopyWarning } from './copy';

const w = (kind: CopyWarning['kind'], data: Partial<CopyWarning['data']> = {}): CopyWarning => ({
  kind,
  data: { last_good: '2027-01-05T01:16:00Z', since: '2027-01-04T10:00:00Z', goes_on: null, why: null, key_ends_on: null, mb: 77, top_mb: 90, stop_mb: 400, traffic_mb: 350, ...data },
  admin_emails: ['a@test.local'],
});

it('no good copy: since when and what went wrong', () => {
  const m = copyMessage(w('missed', { why: 'the store answered 401 (open)' }));
  expect(m.subject).toBe('No good nightly copy');
  expect(m.text).toContain('from 5 Jan 2027, 5:16 AM (Dubai time).');
  expect(m.text).toContain('What went wrong last: the store answered 401 (open).');
});

it('from day 20 on: the day the last good copy is deleted', () => {
  expect(copyMessage(w('missed')).text).not.toContain('will be deleted');
  expect(copyMessage(w('missed', { goes_on: '2027-02-04' })).text).toContain('Your last good copy will be deleted on 4 Feb 2027. Make a copy by hand before that');
});

it('none at all yet', () => {
  expect(copyMessage(w('missed', { last_good: null })).text).toContain('There is no good copy yet. The nightly copy was switched on 4 Jan 2027, 2:00 PM (Dubai time).');
});

it('the key and the space', () => {
  expect(copyMessage(w('key', { key_ends_on: '2028-01-04' })).subject).toBe('The key for the nightly copies ends on 4 Jan 2028');
  const space = copyMessage(w('space', { mb: 140, top_mb: 214 }));
  expect(space.subject).toBe('The database reached 214 MB');
  expect(space.text).toContain('holds 140 MB. Its highest size, for a moment during the nightly copy, was 214 MB.');
  expect(space.text).toContain('could pass 400 MB does not start');
});

it('the traffic, and an old copy', () => {
  expect(copyMessage(w('traffic', { traffic_mb: 2600 })).text).toContain('about 2600 MB of traffic');
  expect(copyMessage(w('old')).text).toContain('older than 30 days');
});
