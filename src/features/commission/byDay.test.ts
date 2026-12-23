import { byDay, type DayLine } from './api';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const line = (day: string, full_name: string): DayLine => ({ employee_id: full_name, full_name, day: day as DayLine['day'], sales_minor: 1000, commission_minor: 100 });

test('days are grouped under their date, in the order the database gives', () => {
  const groups = byDay([line('2026-12-21', 'A'), line('2026-12-21', 'B'), line('2026-12-20', 'A')]);
  expect(groups.map((g) => [g.day, g.rows.length])).toEqual([['2026-12-21', 2], ['2026-12-20', 1]]);
  expect(byDay([])).toEqual([]);
});
