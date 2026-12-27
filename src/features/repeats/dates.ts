/**
 * Repeat Bookings (Release 7 A-2): the planned visits, and what the team does with a date that does not fit: the nearest
 * free time, or skip it. Nothing is saved until every date has an answer. Pure; tested.
 */
export interface PlannedDate {
  /** When it should be: the same clock time, so many weeks later. */
  at: string;
  state: 'free' | 'busy' | 'closed' | 'day_off';
  /** The nearest free time within three days; null when there is none, or none is needed. */
  nearest: string | null;
}
export type DateAnswer = 'nearest' | 'skip';
export type Answers = Readonly<Record<string, DateAnswer>>;

/** When this visit will be booked; null: skipped, or not answered yet. */
export function visitAt(d: PlannedDate, answers: Answers): string | null {
  const answer = answers[d.at];
  if (answer === 'skip') return null;
  if (d.state === 'free') return d.at;
  return answer === 'nearest' ? d.nearest : null;
}

/** A date that does not fit and that nobody has answered. */
export const isOpen = (d: PlannedDate, answers: Answers) => d.state !== 'free' && !answers[d.at];

/** The visits to book, in order; null while a date still needs an answer. */
export function visitsOf(dates: readonly PlannedDate[] | undefined, answers: Answers): string[] | null {
  if (!dates || dates.some((d) => isOpen(d, answers))) return null;
  return [...new Set(dates.flatMap((d) => visitAt(d, answers) ?? []))].sort((a, b) => Date.parse(a) - Date.parse(b));
}
