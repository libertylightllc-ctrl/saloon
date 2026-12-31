/**
 * From the matched table to what is sent, and what the owner is asked first. Nothing is saved here. A row is one of:
 * new, already here, a question, or left out with a reason.
 */
import { isBalance } from './balanceColumns';
import { balanceRow, sameBalance, unknownPackageServices, type BalanceLists, type BalanceOptions } from './balanceRows';
import type { Field, ImportKind } from './columns';
import type { Table } from './readFile';
import { bookingRow, customerRow, sameInFile, serviceRow, type CustomerRow, type RowProblem } from './rows';
import { latinDigits, type DayOrder } from './values';

export interface ImportLists {
  business_id: string;
  country_code: string;
  currency: string;
  timezone: string;
  today: string;
  services: { id: string; name: string; price_minor: number; duration_min: number | null }[];
  categories: string[];
  staff: { id: string; name: string }[];
  /** Stock, gift cards and packages (Release 5B): the owner's own import only. */
  balances?: BalanceLists;
}

/** What the owner chose for the whole file. */
export interface Setup {
  kind: ImportKind;
  fields: (Field | null)[];
  order: DayOrder;
  /** For services without a category column. */
  category: string;
  /** Names in the file that are not in the salon's lists: the salon's own service or person, or leave those rows out. */
  services: Record<string, string | 'leave'>;
  staff: Record<string, string | 'anyone' | 'leave'>;
  /** Opening balances: the answers for the whole file, the costs typed in by product, and what a visit is worth by package. */
  options?: BalanceOptions;
  costs?: Record<string, number>;
  visits?: Record<string, number>;
  /** The day the customers of this file said yes to offers. */
  offersOn?: string;
}

/** What the database says about one row (import_preview, import_rows_add). */
export interface RowResult {
  row: number;
  result: 'added' | 'filled' | 'same' | 'ask' | 'clash' | 'problem' | 'already';
  reason?: string;
  customer_id?: string;
  name?: string;
  /** Kept from the first check: the person this row was asked about. */
  asked?: string;
  price_minor?: number;
  visit?: 'past' | 'coming';
  needs_room?: boolean;
  /** Opening balances: what the row puts in the books. */
  value_minor?: number;
}

/** balance: the same customer already has this very balance from another file. */
export type Topic = 'value' | 'person' | 'price' | 'clash' | 'balance';
export type Answer = 'leave' | 'without' | 'merge' | 'new' | 'keep';
/** By row and topic. */
export type Answers = Record<string, Answer>;
export const answerKey = (row: number, topic: Topic) => `${row}:${topic}`;

export type Reason = RowProblem | 'service_unknown' | 'staff_unknown' | 'left_out' | (string & {});

export interface PlannedRow {
  row: number;
  /** Its line in the file, as Excel counts them. */
  line: number;
  title: string;
  detail: string;
  /** How many digits its phone cell has, to say what is wrong with it. */
  digits: number;
  payload: Record<string, unknown>;
  /** Cannot come in at all. */
  out: Reason | null;
  /** One value cannot be read; the row can come in without it. */
  value: RowProblem | null;
  /** Another row of this file has the same phone or email under another name. */
  twin: string | null;
}

export interface Question {
  row: number;
  line: number;
  topic: Topic;
  title: string;
  detail: string;
  digits: number;
  reason: Reason;
  /** The other person or service it may be. */
  other?: string;
  otherPrice?: number;
  options: Answer[];
}

/** A row can come in without these. A price or a length of a service is not one of them. */
const SOFT: ReadonlySet<string> = new Set<RowProblem>(['phone_excel', 'invalid_phone', 'invalid_email', 'invalid_birthday']);
const fold = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim();
const wanted = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

/** "Cut + Beard" is one service of that name, or two; nothing when a part is unknown. */
export function findServices(what: string, lists: Pick<ImportLists, 'services'>, chosen: Setup['services'] = {}): string[] | null {
  const byName = new Map(lists.services.map((s) => [fold(s.name), s.id]));
  const one = (name: string) => byName.get(fold(name)) ?? (chosen[name] && chosen[name] !== 'leave' ? chosen[name] : undefined);
  const whole = one(what);
  if (whole) return [whole];
  const parts = what.split(/\s*[,;+&|\n]\s*/).filter(Boolean).map(one);
  return parts.length > 1 && parts.every((p): p is string => Boolean(p)) ? [...new Set(parts)] : null;
}
export const findStaff = (name: string, lists: Pick<ImportLists, 'staff'>) => {
  const all = lists.staff.filter((s) => fold(s.name) === fold(name));
  if (all.length) return all[0]!.id;
  // "Sara" when only one Sara works here.
  const first = lists.staff.filter((s) => fold(s.name).split(' ')[0] === fold(name));
  return first.length === 1 ? first[0]!.id : null;
};

/** `now`: "2027-01-05 14:30" on the salon's clock. A booking later than that goes on the calendar. */
export function planRows(table: Table, setup: Setup, lists: ImportLists, now: string, decimals = 2): PlannedRow[] {
  const options = { country: lists.country_code, order: setup.order, decimals };
  const phoneAt = setup.fields.indexOf('phone');
  const people: (CustomerRow & { row: number })[] = [];
  const planned = table.rows.map((values, i): PlannedRow => {
    const row = i + 1;
    const line = table.lines[i] ?? row;
    const digits = latinDigits(values[phoneAt] ?? '').replace(/\D/g, '').length;
    const base = { row, line, detail: '', digits, value: null, twin: null };
    const split = (problems: RowProblem[]) => ({
      out: problems.find((p) => !SOFT.has(p)) ?? null,
      value: problems.find((p) => SOFT.has(p)) ?? null,
    });
    const person = (c: CustomerRow & { row?: number }) => {
      const { row: _row, problems: _problems, ...rest } = c as CustomerRow & { row?: number; problems?: unknown };
      return wanted({ ...rest, ...(rest.offers && setup.offersOn ? { offers_on: setup.offersOn } : {}) });
    };
    const kind = setup.kind;
    if (isBalance(kind)) {
      const b = balanceRow(row, { ...setup, kind }, values, options, lists);
      const at = split(b.problems);
      if (b.customer?.name && !at.out) people.push({ ...b.customer, row });
      return { ...base, title: b.title, detail: b.detail, ...at, payload: wanted({ row, ...b.payload, ...(b.customer ? { customer: person(b.customer) } : {}) }) };
    }
    if (setup.kind === 'services') {
      const s = serviceRow(row, setup.fields, values, options, setup.category.trim());
      return { ...base, title: s.name, detail: s.category, ...split(s.problems),
        payload: wanted({ row, name: s.name, category: s.category, price_minor: s.price_minor, duration_min: s.duration_min }) };
    }
    if (setup.kind === 'customers') {
      const c = customerRow(row, setup.fields, values, options);
      if (c.name) people.push(c);
      return { ...base, title: c.name, detail: c.phone ?? c.email ?? '', ...split(c.problems), payload: { row, ...person(c) } };
    }
    const b = bookingRow(row, setup.fields, values, options);
    const { out, value } = split(b.problems);
    if (b.customer.name && !out) people.push({ ...b.customer, row });
    const coming = b.at > now;
    const services = coming ? findServices(b.what, lists, setup.services) : null;
    const staff = coming && b.staff ? (findStaff(b.staff, lists) ?? setup.staff[b.staff] ?? null) : 'anyone';
    const reason: Reason | null = out ?? (!coming ? null
      : !b.timed ? 'time_required'
        : !services ? (setup.services[b.what] === 'leave' ? 'left_out' : b.what ? 'service_unknown' : 'services_required')
          : staff === 'leave' ? 'left_out' : staff === null ? 'staff_unknown' : null);
    return { ...base, title: b.customer.name, detail: [b.at.slice(0, coming ? 16 : 10), b.what].filter(Boolean).join(' · '), out: reason, value,
      payload: wanted({ row, at: b.at, customer: person(b.customer), price_minor: b.price_minor, ...(coming
        ? { service_ids: services ?? [], employee_id: staff === 'anyone' ? undefined : staff, duration_min: b.duration_min, notes: b.notes }
        : { what: b.what, staff: b.staff }) }) };
  });
  for (const s of sameBalance(setup.kind, planned)) planned[s.row - 1]!.out = s.reason;
  // One person booked ten times under one name is no question; two names on one number are.
  const names = new Map(planned.map((p) => [p.row, p.title]));
  for (const s of sameInFile(people)) if (!s.sameName) planned[s.row - 1]!.twin = names.get(s.first) ?? '';
  return planned;
}

/** The services and people of bookings to come that the salon's lists don't have: asked once each, never guessed. */
export function unknownNames(table: Table, setup: Setup, lists: ImportLists, now: string): { services: string[]; staff: string[] } {
  const services = new Set<string>();
  const staff = new Set<string>();
  if (setup.kind === 'packages') return { services: unknownPackageServices(table, setup, lists), staff: [] };
  if (setup.kind !== 'bookings') return { services: [], staff: [] };
  table.rows.forEach((values, i) => {
    const b = bookingRow(i + 1, setup.fields, values, { country: lists.country_code, order: setup.order });
    if (!b.at || b.at <= now || b.problems.includes('cancelled')) return;
    if (b.what && !findServices(b.what, lists)) services.add(b.what);
    if (b.staff && !findStaff(b.staff, lists)) staff.add(b.staff);
  });
  return { services: [...services].sort(), staff: [...staff].sort() };
}

const answered = (answers: Answers, row: number, topic: Topic) => answers[answerKey(row, topic)];

/** Everything to ask, in the order of the file. */
export function questions(rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, answers: Answers): Question[] {
  return rows.flatMap((p): Question[] => {
    if (p.out) return [];
    const at = { row: p.row, line: p.line, title: p.title, detail: p.detail, digits: p.digits };
    const out: Question[] = [];
    if (p.value) out.push({ ...at, topic: 'value', reason: p.value, options: ['leave', 'without'] });
    // Left out for its value: nothing more to ask about it.
    if (p.value && (answered(answers, p.row, 'value') ?? 'leave') === 'leave') return out;
    const r = results.get(p.row);
    if (p.twin !== null) out.push({ ...at, topic: 'person', reason: 'same_phone', other: p.twin, options: ['merge', 'new'] });
    else if (r && (r.asked !== undefined || (r.result === 'ask' && r.customer_id))) out.push({ ...at, topic: 'person', reason: 'same_phone', other: r.asked ?? r.name, options: ['merge', 'new'] });
    else if (r?.result === 'ask') out.push({ ...at, topic: 'price', reason: 'other_price', other: r.name, otherPrice: r.price_minor, options: ['keep', 'new'] });
    if (r?.reason === 'balance_here' || answered(answers, p.row, 'balance')) out.push({ ...at, topic: 'balance', reason: 'balance_here', options: ['keep', 'new'] });
    if (r?.result === 'clash') out.push({ ...at, topic: 'clash', reason: r.reason ?? 'slot_taken', options: ['keep', 'leave'] });
    return out;
  });
}

export const isOpen = (q: Question, answers: Answers) => q.topic !== 'value' && q.topic !== 'balance' && !answered(answers, q.row, q.topic);

/** Which rows stay out, and why: shown before the import and again after it. */
export function leftOut(rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, answers: Answers): { row: PlannedRow; reason: Reason }[] {
  return rows.flatMap((p) => {
    if (p.out) return [{ row: p, reason: p.out }];
    if (p.value && (answered(answers, p.row, 'value') ?? 'leave') === 'leave') return [{ row: p, reason: p.value }];
    const r = results.get(p.row);
    if (r?.result === 'problem') return [{ row: p, reason: r.reason ?? 'not_saved' }];
    // A product with stock here already: a stock count changes it, never a file.
    if (r?.result === 'same' && r.reason === 'in_stock_list') return [{ row: p, reason: r.reason }];
    if (r?.result === 'clash' && answered(answers, p.row, 'clash') === 'leave') return [{ row: p, reason: r.reason ?? 'slot_taken' }];
    return [];
  });
}

export interface SendRow {
  row: number;
  payload: Record<string, unknown>;
  /** The same person as an earlier row of this file: her record is known only once that row is in. */
  mergeOnAsk: boolean;
}

/** The rows to send, with the owner's answers in them. */
export function toSend(rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, answers: Answers): SendRow[] {
  const out = new Set(leftOut(rows, results, answers).map((o) => o.row.row));
  return rows.filter((p) => !out.has(p.row)).map((p) => {
    const person = answered(answers, p.row, 'person');
    const known = p.twin === null ? results.get(p.row)?.customer_id : undefined;
    const decided = person === 'new' ? { decision: 'new' } : person === 'merge' && known ? { decision: 'merge', customer_id: known } : {};
    const own = answered(answers, p.row, 'price') ?? answered(answers, p.row, 'balance') ?? (answered(answers, p.row, 'clash') === 'keep' ? 'keep' : undefined);
    const customer = p.payload.customer as Record<string, unknown> | undefined;
    return {
      row: p.row,
      mergeOnAsk: person === 'merge' && !known,
      payload: { ...p.payload, ...(customer ? { customer: { ...customer, ...decided } } : decided), ...(own ? { decision: own } : {}) },
    };
  });
}

/** What the preview says at the top. */
export function tally(rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, answers: Answers) {
  const out = leftOut(rows, results, answers).length;
  const open = new Set(questions(rows, results, answers).filter((q) => isOpen(q, answers)).map((q) => q.row)).size;
  let here = 0;
  for (const s of toSend(rows, results, answers)) {
    const r = results.get(s.row)?.result;
    // A balance of someone who is already here is still a new balance.
    const customers = !('sessions' in s.payload || 'balance_minor' in s.payload) && ('name' in s.payload || 'customer' in s.payload);
    if (r === 'same' || r === 'filled' || (customers && answers[answerKey(s.row, 'person')] === 'merge') || s.payload.decision === 'keep' && 'category' in s.payload) here++;
  }
  return { fresh: rows.length - out - open - here, here, open, out };
}

/** The rows the database has not seen yet as they would be sent now. An answer about a person can bring up a clash. */
export function toCheck(rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, answers: Answers, checked: ReadonlyMap<number, string>): { row: number; payload: Record<string, unknown>; mark: string }[] {
  const twins = new Set(rows.filter((p) => p.twin !== null).map((p) => p.row));
  return toSend(rows, results, answers).flatMap((s) => {
    const mark = JSON.stringify(s.payload);
    const seen = checked.get(s.row);
    if (seen === mark || (seen && !('customer' in s.payload))) return [];
    // Her earlier row is only in the file so far, so she is checked as a person of her own.
    const customer = s.payload.customer as object | undefined;
    const alone = !twins.has(s.row) ? s.payload : customer ? { ...s.payload, customer: { ...customer, decision: 'new' } } : { ...s.payload, decision: 'new' };
    return [{ row: s.row, payload: alone, mark }];
  });
}
/** A later answer never loses whom the row was first asked about. */
export const keepAsked = (before: RowResult | undefined, now: RowResult): RowResult =>
  before && before.customer_id && (before.asked !== undefined || before.result === 'ask') ? { ...now, customer_id: before.customer_id, asked: before.asked ?? before.name ?? '' } : now;
