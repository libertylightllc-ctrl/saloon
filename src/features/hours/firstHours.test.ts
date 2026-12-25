import { FIRST_HOURS, firstWeek } from './firstHours';

it('a new salon starts from 9 AM to 9 PM on its open days', () => {
  expect(firstWeek([1, 2], FIRST_HOURS)).toEqual({
    week_hours: [{ weekday: 1, hours: [[540, 1260]] }, { weekday: 2, hours: [[540, 1260]] }],
    day_end_min: 0,
  });
});

it('hours past midnight move the end of the day too; hours that do not fit are not sent', () => {
  const late = firstWeek([5], [[840, 1560]]);
  expect(late!.week_hours).toHaveLength(1);
  expect(late!.day_end_min).toBeGreaterThanOrEqual(120);
  expect(firstWeek([5], [[540, 1260], [600, 700]])).toBeNull();
});
