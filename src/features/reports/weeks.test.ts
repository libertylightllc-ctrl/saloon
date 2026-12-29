import { weeksOf } from './weeks';

const month = (n: number) => Array.from({ length: n }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, sales_minor: (i + 1) * 100 }));

test('sevens from the 1st, with the days left over last; the parts add up to the month', () => {
  const weeks = weeksOf(month(31));
  expect(weeks.map((w) => [w.from, w.to])).toEqual([[1, 7], [8, 14], [15, 21], [22, 28], [29, 31]]);
  expect(weeks.reduce((n, w) => n + w.total, 0)).toBe((31 * 32 * 100) / 2);
  expect(weeks[0]!.total).toBe(2800);
});

test('28 days are four weeks, one day over is its own; no days, no weeks', () => {
  expect(weeksOf(month(28))).toHaveLength(4);
  expect(weeksOf(month(29))[4]).toEqual({ from: 29, to: 29, total: 2900 });
  expect(weeksOf([])).toEqual([]);
});
