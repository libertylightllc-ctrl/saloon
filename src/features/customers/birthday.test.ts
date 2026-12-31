import { birthdayDate, birthdayPattern, birthdayText, tagsOf, tagsOk } from './birthday';

test('a birthday is a day and a month, never a year', () => {
  expect(birthdayDate({ day: '23', month: '4' })).toBe('1904-04-23');
  expect(birthdayDate({ day: '29', month: '2' })).toBe('1904-02-29');
  expect(birthdayText('1904-02-29')).toEqual({ day: '29', month: '2' });
  expect(birthdayText('1990-04-23')).toEqual({ day: '23', month: '4' });
  expect(birthdayPattern('1904-02-29')).toBe('d MMMM');
  expect(birthdayDate({ day: '', month: '' })).toBeNull();
});
test.each([['31', '4'], ['30', '2'], ['1', ''], ['', '1'], ['x', '1'], ['1', '13']])('%s/%s is not a birthday', (day, month) => {
  expect(birthdayDate({ day, month })).toBeUndefined();
});
test('tags', () => {
  expect(tagsOf('VIP, Bride،vip ;  ')).toEqual(['VIP', 'Bride']);
  expect(tagsOk(['x'.repeat(31)])).toBe(false);
});
