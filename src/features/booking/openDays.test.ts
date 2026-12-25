import { openDaysText, shownOpenDays } from './openDays';

const t = (key: string, values?: Record<string, unknown>) => (values?.days ? `${key} ${values.days}` : key.replace('common.days.', ''));
const EVERY = [0, 1, 2, 3, 4, 5, 6];

it('says nothing while the hours are not set and every day is still on from the start', () => {
  expect(openDaysText(shownOpenDays({ open_days: EVERY, hours_set: false }), t)).toBeNull();
});

it('keeps the shorter week the owner chose, with or without hours', () => {
  expect(openDaysText(shownOpenDays({ open_days: [1, 2, 3, 4, 5, 6], hours_set: false }), t)).toBe('booking.openDays mon–sat');
  expect(openDaysText(shownOpenDays({ open_days: [1, 2, 3, 4, 5, 6], hours_set: true }), t)).toBe('booking.openDays mon–sat');
});

it('says "Open every day" once the hours are set, and as before when the server does not tell', () => {
  expect(openDaysText(shownOpenDays({ open_days: EVERY, hours_set: true }), t)).toBe('booking.everyDay');
  expect(openDaysText(shownOpenDays({ open_days: EVERY }), t)).toBe('booking.everyDay');
  expect(shownOpenDays({})).toBeNull();
});
