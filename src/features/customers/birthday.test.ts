import { birthdayDate, birthdayPattern, birthdayText, tagsOf, tagsOk } from './birthday';

test('a birthday with and without its year', () => {
  expect(birthdayDate({ day: '23', month: '4', year: '1990' })).toBe('1990-04-23');
  expect(birthdayDate({ day: '29', month: '2', year: '' })).toBe('1904-02-29');
  expect(birthdayText('1904-02-29')).toEqual({ day: '29', month: '2', year: '' });
  expect(birthdayText('1990-04-23')).toEqual({ day: '23', month: '4', year: '1990' });
  expect([birthdayPattern('1904-02-29'), birthdayPattern('1990-04-23')]).toEqual(['d MMMM', 'd MMMM yyyy']);
  expect(birthdayDate({ day: '', month: '', year: '' })).toBeNull();
});
test.each([['31', '4', ''], ['29', '2', '1991'], ['1', '', ''], ['1', '1', '90'], ['1', '1', '1899'], ['1', '1', '2999'], ['x', '1', '']])('%s/%s/%s is not a birthday', (day, month, year) => {
  expect(birthdayDate({ day, month, year })).toBeUndefined();
});
test('tags', () => {
  expect(tagsOf('VIP, Bride،vip ;  ')).toEqual(['VIP', 'Bride']);
  expect(tagsOk(['x'.repeat(31)])).toBe(false);
});
