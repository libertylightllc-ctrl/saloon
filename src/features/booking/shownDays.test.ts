import { shownDays } from './shownDays';

const days = Array.from({ length: 14 }, (_, i) => i + 1);

test('seven days first, all after More Days or when a later one is chosen', () => {
  expect(shownDays(days, null, false)).toEqual({ shown: [1, 2, 3, 4, 5, 6, 7], more: true });
  expect(shownDays(days, 3, false).more).toBe(true);
  expect(shownDays(days, 9, false)).toEqual({ shown: days, more: false });
  expect(shownDays(days, null, true).shown).toHaveLength(14);
});

test('no button for one day more, and none without days', () => {
  expect(shownDays(days.slice(0, 8), null, false)).toEqual({ shown: days.slice(0, 8), more: false });
  expect(shownDays([], null, false)).toEqual({ shown: [], more: false });
});
