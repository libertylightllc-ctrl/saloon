import { byInbox, loginMessage, type LoginEvent } from './login';
import { consoleSite, setOwnAddress } from './consoleSite';
import { consoleLink } from './console';

const at = '2026-12-30T04:05:00Z';
const event = (what: string, email = 'a@test.local'): LoginEvent => ({ id: what + email, what, at, email });

test('one email for each inbox, with what happened and when', () => {
  const groups = byInbox([event('backup_code_used'), event('password_changed', 'b@test.local'), event('authenticator_added')]);
  expect(groups.map((g) => g.map((e) => e.what))).toEqual([['backup_code_used', 'authenticator_added'], ['password_changed']]);
  const { subject, text } = loginMessage(groups[0]!);
  expect(subject).toBe('Your Saloqo Console login was changed');
  expect(text).toContain('A backup code was used to sign in. It cannot be used again. 30 Dec 2026, 8:05 AM (Dubai time)');
  expect(text).toContain('An authenticator app was connected.');
});

test('wrong codes have a subject of their own', () => {
  expect(loginMessage([event('codes_wrong')]).subject).toBe('Wrong codes at your Saloqo Console login');
  expect(loginMessage([event('codes_wrong'), event('password_changed')]).subject).toBe('Your Saloqo Console login was changed');
});

test('every change the database writes down has its words', () => {
  for (const what of ['password_changed', 'authenticator_added', 'authenticator_changed', 'authenticator_removed', 'backup_code_used', 'backup_codes_made', 'codes_wrong'])
    expect(loginMessage([event(what)]).text).not.toContain(what);
});

test('the team emails open the Console at its own address once that login is in use', () => {
  const alert = { id: '1', kind: 'new_salon', at, code: 'abc' };
  expect(consoleLink(alert)).toBe('https://www.saloqo.com/console?tab=salons&salon=abc');
  setOwnAddress(true);
  expect(consoleLink(alert)).toBe('https://console.saloqo.com/console?tab=salons&salon=abc');
  setOwnAddress(false);
  expect(consoleSite()).toBe('https://www.saloqo.com');
});
