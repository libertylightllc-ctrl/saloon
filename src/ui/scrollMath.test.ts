import { columnsIn, more, reveal, revealWhole, settle, step, stepWhole, type RowSize } from './scrollMath';

const row = (at: number, view = 300, whole = 900): RowSize => ({ at, view, whole });

it('shows the sign only on a side that has more', () => {
  expect(more(row(0))).toEqual({ before: false, after: true });
  expect(more(row(300))).toEqual({ before: true, after: true });
  expect(more(row(600))).toEqual({ before: true, after: false });
  expect(more(row(599))).toEqual({ before: true, after: false });
  expect(more(row(0, 300, 301))).toEqual({ before: false, after: false });
  expect(more(row(0, 0, 900))).toEqual({ before: false, after: false });
});

it('moves nearly a page, skips nothing and stops at both ends', () => {
  expect(step(row(0), 1)).toBe(188);
  expect(step(row(500), 1)).toBe(600);
  expect(step(row(100), -1)).toBe(0);
  // A very narrow row still moves.
  expect(step(row(0, 100), 1)).toBe(80);
});

it('brings the chosen item fully into view, clear of the arrows', () => {
  // Already in full view: the row stays.
  expect(reveal(row(0), 20, 100)).toBe(0);
  expect(reveal(row(300), 400, 80)).toBe(300);
  // Under the arrow at the end, beyond it, and the last one.
  expect(reveal(row(0), 200, 90)).toBe(46);
  expect(reveal(row(0), 500, 100)).toBe(356);
  expect(reveal(row(0), 800, 100)).toBe(600);
  // Under the arrow at the start, and the first one.
  expect(reveal(row(300), 310, 80)).toBe(254);
  expect(reveal(row(300), 0, 80)).toBe(0);
  // Wider than the row: its beginning shows.
  expect(reveal(row(0), 200, 400)).toBe(144);
});

it('a table stops at whole columns only', () => {
  // Three of eight columns of 200 show.
  const table = (at: number) => row(at, 600, 1600);
  expect(settle(table(130), 200)).toBe(200);
  expect(settle(table(90), 200)).toBe(0);
  expect(settle(table(2000), 200)).toBe(1000);
  expect(stepWhole(table(0), 200, 1)).toBe(600);
  expect(stepWhole(table(600), 200, 1)).toBe(1000);
  expect(stepWhole(table(1000), 200, -1)).toBe(400);
  // Already in full view it stays; else it comes first.
  expect(revealWhole(table(200), 200, 600, 200)).toBe(200);
  expect(revealWhole(table(0), 200, 800, 200)).toBe(800);
  expect(revealWhole(table(0), 200, 1400, 200)).toBe(1000);
});

it('few columns fill the place; many are as wide as makes whole ones fit', () => {
  expect(columnsIn(1000, 3, 200)).toEqual({ width: 1000 / 3, all: true });
  expect(columnsIn(1000, 5, 200)).toEqual({ width: 200, all: true });
  expect(columnsIn(950, 8, 200)).toEqual({ width: 237.5, all: false });
  expect(columnsIn(150, 4, 200)).toEqual({ width: 150, all: false });
});
