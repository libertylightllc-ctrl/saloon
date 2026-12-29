/** Where a sideways row is and where it goes next (ScrollRow), pure and tested. Distances count from the side it starts on. */

/** The round button on an edge, and the fade beside it. */
export const ARROW = 32;
export const EDGE = ARROW + 4;
export const FADE = 20;

export interface RowSize {
  /** How far the row has moved from its start. */
  at: number;
  /** The width that shows, and the whole width. */
  view: number;
  whole: number;
}

const last = (s: RowSize) => Math.max(0, s.whole - s.view);
const within = (s: RowSize, at: number) => Math.max(0, Math.min(last(s), Math.round(at)));

/** The sides that have more. A pixel or two of rounding is not "more". */
export function more(s: RowSize): { before: boolean; after: boolean } {
  if (s.view === 0 || last(s) <= 2) return { before: false, after: false };
  return { before: s.at > 2, after: s.at < last(s) - 2 };
}

/** One tap on an arrow: a page on, less what the two edges hide, so nothing is skipped. */
export function step(s: RowSize, way: 1 | -1): number {
  return within(s, s.at + way * Math.max(80, s.view - 2 * (EDGE + FADE)));
}

/**
 * A table whose arrows stand in its head (the calendar on a computer, owner, 29 Dec 2026): it stops only at whole columns, so
 * nobody is cut in half. `s` is the part that moves; `column` one column's width.
 */
export const settle = (s: RowSize, column: number): number => Math.min(last(s), Math.max(0, Math.round(s.at / column) * column));

/** One tap: on by as many whole columns as show, so nobody is skipped or shown twice. */
export const stepWhole = (s: RowSize, column: number, way: 1 | -1): number =>
  settle({ ...s, at: settle(s, column) + way * Math.max(1, Math.floor(s.view / column + 0.01)) * column }, column);

/** The place where this column shows in full; it stays put when it does already. */
export const revealWhole = (s: RowSize, column: number, start: number, width: number): number =>
  start >= s.at - 1 && start + width <= s.at + s.view + 1 ? s.at : settle({ ...s, at: start }, column);

/** How wide the columns are: all of them fill the place, or as many whole ones as fit. */
export const columnsIn = (place: number, count: number, least: number) => {
  const fit = Math.max(1, Math.floor(place / least));
  return { width: place / Math.min(Math.max(1, count), fit), all: count <= fit };
};

/** Where the row must be for this item to show in full, clear of the arrows. */
export function reveal(s: RowSize, start: number, width: number): number {
  const clear = EDGE + FADE;
  if (start < s.at + (s.at > 0 ? clear : 0)) return within(s, start - clear);
  const end = start + width;
  if (end > s.at + s.view - (s.at < last(s) ? clear : 0)) return within(s, Math.min(end - s.view + clear, start - clear));
  return s.at;
}
