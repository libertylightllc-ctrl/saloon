/** A birthday as three small boxes. The year is often not known: it is then kept as 1904 and never shown. */
export const NO_YEAR = 1904;

export interface BirthdayText {
  day: string;
  month: string;
  year: string;
}
export const EMPTY_BIRTHDAY: BirthdayText = { day: '', month: '', year: '' };

export function birthdayText(birthday: string | null | undefined): BirthdayText {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(birthday ?? '');
  return m ? { day: String(Number(m[3])), month: String(Number(m[2])), year: Number(m[1]) === NO_YEAR ? '' : m[1]! } : EMPTY_BIRTHDAY;
}

/** The date to keep, null when all three are empty, undefined when it is not a real past date. */
export function birthdayDate(v: BirthdayText, today = new Date().toISOString().slice(0, 10)): string | null | undefined {
  const [d, m, y] = [v.day.trim(), v.month.trim(), v.year.trim()];
  if (!d && !m && !y) return null;
  if (!/^\d{1,2}$/.test(d) || !/^\d{1,2}$/.test(m) || !/^(\d{4})?$/.test(y)) return undefined;
  const year = y ? Number(y) : NO_YEAR;
  const date = new Date(Date.UTC(year, Number(m) - 1, Number(d)));
  if (year < 1900 || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) return undefined;
  const iso = date.toISOString().slice(0, 10);
  return iso <= today ? iso : undefined;
}
/** "23 April 1990", or "23 April" when the year isn't known. */
export const birthdayPattern = (birthday: string) => (birthday.startsWith(`${NO_YEAR}-`) ? 'd MMMM' : 'd MMMM yyyy');

/** "VIP, Bride" as tags: no doubles, whatever the capitals. */
export function tagsOf(text: string): string[] {
  const seen = new Set<string>();
  return text.split(/[,،;\n]/).map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}
export const tagsOk = (tags: readonly string[]) => tags.length <= 20 && tags.every((t) => t.length <= 30);
