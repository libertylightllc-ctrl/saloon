/** The table and its matched columns as the rows the database takes (import_preview, import_rows_add). */
import type { Field } from './columns';
import { latinDigits, readBirthday, readDay, readEmail, readMinutes, readPhone, readPrice, readTags, readTime, readYes, timePart, type DayOrder, type ValueProblem } from './values';

export const BATCH = 200;

export type RowProblem = ValueProblem | 'name_required' | 'category_required' | 'price_required' | 'date_required' | 'time_required' | 'cancelled'
  | 'invalid_qty' | 'invalid_date' | 'nothing_left' | 'already_ended' | 'balance_required' | 'cost_required' | 'code_too_long' | 'unit_unknown'
  | 'services_required' | 'service_unknown' | 'left_out';
export interface CustomerRow {
  name: string;
  phone?: string;
  email?: string;
  birthday?: string;
  notes?: string;
  allergies?: string;
  tags?: string[];
  offers?: boolean;
}
export type Built<T> = T & { row: number; problems: RowProblem[] };
export interface Options {
  country: string | null;
  order: DayOrder;
  /** Digits after the point in the salon's currency: 2, or 3 for the dinars and the Omani rial. */
  decimals?: number;
}

/** Cut by whole letters, so a smiley at the end is never halved. */
const cut = (v: string, max: number) => (v.length > max ? [...v].slice(0, max).join('').trimEnd() : v);
const cells = (fields: readonly (Field | null)[], row: readonly string[]) => (f: Field) => (row[fields.indexOf(f)] ?? '').trim();

export function customerRow(row: number, fields: readonly (Field | null)[], values: readonly string[], o: Options): Built<CustomerRow> {
  const at = cells(fields, values);
  const problems: RowProblem[] = [];
  const take = <T,>(r: { value: T | null; problem?: ValueProblem }) => {
    if (r.problem) problems.push(r.problem);
    return r.value ?? undefined;
  };
  const name = (at('name') || [at('firstName'), at('lastName')].filter(Boolean).join(' ')).replace(/\s+/g, ' ');
  if (!name) problems.push('name_required');
  const tags = readTags(at('tags'));
  return {
    row, name: cut(name, 80), phone: take(readPhone(at('phone'), o.country, at('dialCode'))), email: take(readEmail(at('email'))),
    birthday: take(readBirthday(at('birthday'), o.order)), notes: cut(at('notes'), 2000) || undefined,
    allergies: /^(no|none|n\/a|nil|-|لا|لا يوجد)$/i.test(at('allergies')) ? undefined : cut(at('allergies'), 300) || undefined,
    tags: tags.length ? tags : undefined, offers: readYes(at('offers')) || undefined, problems,
  };
}

export interface ServiceRow {
  name: string;
  category: string;
  price_minor?: number;
  duration_min?: number;
}
export function serviceRow(row: number, fields: readonly (Field | null)[], values: readonly string[], o: Options, category = ''): Built<ServiceRow> {
  const at = cells(fields, values);
  const problems: RowProblem[] = [];
  const price = readPrice(at('price'), o.decimals);
  const minutes = readMinutes(at('duration'));
  const name = at('service').replace(/\s+/g, ' ');
  const group = at('category').replace(/\s+/g, ' ') || category;
  if (!name) problems.push('name_required');
  if (!group) problems.push('category_required');
  if (price.problem) problems.push(price.problem);
  else if (price.value === null) problems.push('price_required');
  if (minutes.problem) problems.push(minutes.problem);
  return { row, name, category: group, price_minor: price.value ?? undefined, duration_min: minutes.value ?? undefined, problems };
}

export interface BookingRow {
  at: string;
  /** The file gave a time, not only a day. */
  timed: boolean;
  customer: CustomerRow;
  what: string;
  staff: string;
  price_minor?: number;
  duration_min?: number;
  notes?: string;
}
/** what and staff are matched to the salon's own lists by the owner; the database takes their ids for bookings to come. */
export function bookingRow(row: number, fields: readonly (Field | null)[], values: readonly string[], o: Options): Built<BookingRow> {
  const at = cells(fields, values);
  const person = customerRow(row, fields.map((f) => (f === 'notes' ? null : f)), values, o);
  const { row: _row, problems: found, ...customer } = person;
  const problems = [...found];
  const day = readDay(at('date'), o.order);
  const time = at('time') ? readTime(at('time')) : timePart(at('date'));
  if (!at('date')) problems.push('date_required');
  else if (!day || (!time && at('time'))) problems.push('invalid_time');
  // A cancelled or missed booking is not a visit and not a booking to come.
  if (/cancel|no.?show|declined|rejected|ملغي|ملغى|रद्द|منسوخ|annule|cancelad/i.test(latinDigits(at('status')))) problems.push('cancelled');
  const price = readPrice(at('price'), o.decimals);
  if (price.problem) problems.push(price.problem);
  const minutes = readMinutes(at('duration'));
  if (minutes.problem) problems.push(minutes.problem);
  return {
    row, at: day ? `${day} ${time ?? '00:00'}` : '', timed: Boolean(time), customer, what: cut(at('service'), 200), staff: cut(at('staff'), 80),
    price_minor: price.value ?? undefined, duration_min: minutes.value ?? undefined, notes: cut(at('notes'), 500) || undefined, problems,
  };
}

/** Rows of one file that share a phone or an email. Another name on the same number is a question before anything is saved. */
export function sameInFile(rows: readonly (CustomerRow & { row: number })[]): { row: number; first: number; sameName: boolean }[] {
  const seen = new Map<string, { row: number; name: string }>();
  const out: { row: number; first: number; sameName: boolean }[] = [];
  for (const r of rows) {
    const keys = [r.phone && `p${r.phone.replace(/\D/g, '')}`, r.email && `e${r.email}`].filter((k): k is string => !!k);
    const first = keys.map((k) => seen.get(k)).find(Boolean);
    const name = r.name.toLowerCase();
    if (first) out.push({ row: r.row, first: first.row, sameName: first.name === name });
    for (const k of keys) if (!seen.has(k)) seen.set(k, { row: r.row, name });
  }
  return out;
}

/** The first ten numbers before and after, for the owner to check the country code. */
export const phoneSamples = (raw: readonly string[], country: string | null) =>
  raw.filter((v) => v.trim()).slice(0, 10).map((before) => ({ before, after: readPhone(before, country).value }));

/** At most 200 rows at a time, from the row the database says is next. */
export function batches<T extends { row: number }>(rows: readonly T[], next = 1): T[][] {
  const left = rows.filter((r) => r.row >= next);
  return Array.from({ length: Math.ceil(left.length / BATCH) }, (_, i) => left.slice(i * BATCH, (i + 1) * BATCH));
}
