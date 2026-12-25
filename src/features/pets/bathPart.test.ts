import { bathMinutes, bathPartOk, bathShare } from './bathPart';

it('the bath takes its part of the minutes, in steps of five', () => {
  expect(bathMinutes([{ minutes: 90, bps: 4000 }])).toBe(35);
  expect(bathMinutes([{ minutes: 60, bps: 5000 }, { minutes: 20, bps: null }])).toBe(30);
});

it('each person has at least five minutes, and a short visit is not shared', () => {
  expect(bathMinutes([{ minutes: 15, bps: 500 }])).toBe(5);
  expect(bathMinutes([{ minutes: 15, bps: 9500 }])).toBe(10);
  expect(bathMinutes([{ minutes: 5, bps: 5000 }])).toBeNull();
  expect(bathMinutes([{ minutes: 60, bps: null }])).toBeNull();
});

it('the bather’s part of the price is rounded down', () => {
  expect(bathShare(20_000, 4000)).toBe(8_000);
  expect(bathShare(9_999, 3300)).toBe(3_299);
});

it('both parts are needed, from 5 to 95 percent', () => {
  expect(bathPartOk(null)).toBe(true);
  expect(bathPartOk({ time: 4000, price: 500 })).toBe(true);
  expect(bathPartOk({ time: 4000, price: null })).toBe(false);
  expect(bathPartOk({ time: 9600, price: 4000 })).toBe(false);
});
