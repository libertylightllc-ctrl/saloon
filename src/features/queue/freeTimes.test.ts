import { freeTimes, stripStart } from './freeTimes';

const slot = (time: string, available = true) => ({ slot: time, starts_at: `2026-12-29T${time}:00+04:00`, available });

test('the next free half-hours, never a taken or past one, six at most', () => {
  const day = ['09:00', '09:15', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00'].map((x) => slot(x, x !== '10:30'));
  expect(freeTimes(day, new Date('2026-12-29T09:10:00+04:00')).map((s) => s.slot)).toEqual(['09:30', '10:00', '11:00', '11:30', '12:00', '12:30']);
  expect(freeTimes(day, new Date('2026-12-29T13:00:00+04:00'))).toEqual([]);
});

test('the strip holds the chosen day, and stays put while a day in it is chosen', () => {
  const today = '2026-12-29';
  expect(stripStart(today, today)).toBe('2026-12-27');
  expect(stripStart('2027-01-02', today)).toBe('2026-12-27');
  expect(stripStart('2027-01-03', today)).toBe('2027-01-03');
  expect(stripStart('2026-12-26', today)).toBe('2026-12-20');
});
