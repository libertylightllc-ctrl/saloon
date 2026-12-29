import { otherClock } from './salonClock';

const at = new Date('2026-12-29T16:30:00Z');

it('says the salon’s time only when this phone’s clock is another one', () => {
  expect(otherClock('Asia/Qatar', at, 'Asia/Dubai')).toBe(true);
  expect(otherClock('Asia/Qatar', at, 'Asia/Qatar')).toBe(false);
  // Another name, the same time.
  expect(otherClock('Asia/Qatar', at, 'Asia/Riyadh')).toBe(false);
  expect(otherClock('Asia/Qatar', at, null)).toBe(false);
});

it('looks at the day of the visit: the same in summer, an hour apart in winter', () => {
  expect(otherClock('Europe/Istanbul', new Date('2027-07-01T09:00:00Z'), 'Europe/Athens')).toBe(false);
  expect(otherClock('Europe/Istanbul', new Date('2027-01-10T09:00:00Z'), 'Europe/Athens')).toBe(true);
});
