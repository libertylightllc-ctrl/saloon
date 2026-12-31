/** A birthday is a day and a month. The year is never asked or kept: the date has 1904, which has a 29 February. */
export const NO_YEAR = 1904;

export interface BirthdayText {
  day: string;
  month: string;
}
export const EMPTY_BIRTHDAY: BirthdayText = { day: '', month: '' };

export function birthdayText(birthday: string | null | undefined): BirthdayText {
  const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(birthday ?? '');
  return m ? { day: String(Number(m[2])), month: String(Number(m[1])) } : EMPTY_BIRTHDAY;
}

/** The date to keep, null when both are empty, undefined when it is not a real day. */
export function birthdayDate(v: BirthdayText): string | null | undefined {
  const [d, m] = [v.day.trim(), v.month.trim()];
  if (!d && !m) return null;
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m)) return undefined;
  const at = new Date(Date.UTC(NO_YEAR, Number(m) - 1, Number(d)));
  if (at.getUTCMonth() !== Number(m) - 1 || at.getUTCDate() !== Number(d)) return undefined;
  return at.toISOString().slice(0, 10);
}
/** "23 April 1990", or "23 April" when the year isn't known. */
export const birthdayPattern = (birthday: string) => (birthday.startsWith(`${NO_YEAR}-`) ? 'd MMMM' : 'd MMMM yyyy');

/** "VIP, Bride" as tags: no doubles, whatever the capitals. */
export function tagsOf(text: string): string[] {
  const seen = new Set<string>();
  return text.split(/[,،;\n]/).map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}
export const tagsOk = (tags: readonly string[]) => tags.length <= 20 && tags.every((t) => t.length <= 30);
