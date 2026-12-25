/**
 * Opening balances (Release 5B): one row of a stock list, a gift card list or a list of packages, and what the owner is
 * asked once for the whole file. Pure; tested in balances.test.ts.
 */
import type { Field } from './columns';
import { isBalance, type BalanceKind } from './balanceColumns';
import type { ImportLists, PlannedRow, RowResult, SendRow, Setup } from './plan';
import type { Table } from './readFile';
import { customerRow, type CustomerRow, type Options, type RowProblem } from './rows';
import { latinDigits, readDay, readPrice } from './values';

/** The salon's side of it (import_balance_lists): the owner's own login only. */
export interface BalanceLists {
  charges_tax: boolean;
  currency: string;
  today: string;
  branches: number;
  stock: boolean;
  gift_cards: boolean;
  packages: boolean;
  /** Each service with its price before tax. */
  services: { id: string; name: string; value_minor: number }[];
}
/** The owner's answers for the whole file, kept with the import. */
export interface BalanceOptions {
  /** Whose name is on the gift cards. */
  names?: 'holder' | 'buyer';
  /** Was tax already charged when they were sold? */
  tax_charged?: boolean;
  /** "I checked this with my accountant". */
  tax_checked?: boolean;
  /** Packages: the file's amounts include tax. */
  with_tax?: boolean;
  /** Packages: used at every branch, or only at this one. */
  all_branches?: boolean;
}

export const fold = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim();
const tidy = (v: string) => v.replace(/\s+/g, ' ').trim();

/** "12", "1,250" or "2.5" as a plain number text with at most `digits` after the point; nothing when it can't be read. */
export function readNumber(raw: string, digits: number): string | null {
  let v = latinDigits(raw).replace(/\u066b/g, '.').replace(/\u066c/g, ',').replace(/^[^\d.,-]+|[^\d.,]+$/g, '').replace(/\s/g, '');
  if (!v || v.startsWith('-') || /[^\d.,]/.test(v)) return null;
  const at = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','));
  const mark = v[at];
  const both = v.includes('.') && v.includes(',');
  // One point is a decimal point ("2.345"); one comma too, unless three digits follow it ("1,250").
  const decimal = at >= 0 && v.split(mark!).length === 2 && (both || mark === '.' || v.length - at - 1 !== 3);
  const whole = (decimal ? v.slice(0, at) : v).replace(/[.,]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const part = (decimal ? v.slice(at + 1) : '').slice(0, digits).replace(/0+$/, '');
  if (whole.length > 9 || /[.,]/.test(part)) return null;
  v = part ? `${whole}.${part}` : whole;
  return v;
}
/** A cost per piece may be finer than a fil: "2.3456" is 234.56, in minor units, moved digit by digit. */
export function readCost(raw: string, decimals: number): string | null {
  const v = readNumber(raw, decimals + 4);
  if (v === null) return null;
  const [whole, part = ''] = v.split('.');
  const minor = `${whole}${part.slice(0, decimals).padEnd(decimals, '0')}`.replace(/^0+(?=\d)/, '');
  const rest = part.slice(decimals).replace(/0+$/, '');
  return rest ? `${minor}.${rest}` : minor;
}
/** "6" or "6 visits"; "4 of 10" is not one number. */
const readCount = (raw: string) => {
  const m = /^(\d{1,4})(?:[.,]0+)?\s*[^\d\s]*$/.exec(latinDigits(raw));
  return m ? Number(m[1]) : null;
};
const NEVER = /^(-+|never|no expiry|no end|none|n\/a|unlimited|بدون|लागू नहीं|کبھی نہیں|jamais|nunca)$/i;
const UNITS: [string, RegExp][] = [
  ['pcs', /^(pcs?|pieces?|units?|each|ea|items?|bottles?|box(es)?|tubes?|packs?|قطعة|حبة|عدد|पीस|پیس|unites?|pieces?|unidades?|piezas?|pecas?)$/],
  ['ml', /^(ml|millilit(er|re)s?|مل|मिली|ملی)$/],
  ['g', /^(g|gr|grams?|grammes?|gramos?|gramas?|غرام|جرام|ग्राम|گرام)$/],
  ['pairs', /^(pairs?|زوج|जोड़ी|جوڑی|paires?|pares?)$/],
];
const FOR_SALE = /(retail|sale|sell|resale|بيع|बिक्री|فروخت|vente|venta|venda)/;
const FOR_WORK = /(consum|professional|supply|supplies|salon use|in service|back ?bar|استهلاك|استخدام|उपयोग|استعمال|consom|consumo|interne|interno)/;

export interface BalanceRow {
  title: string;
  detail: string;
  problems: RowProblem[];
  /** Whom the balance is for; null when the file says nothing about it, or only who bought it. */
  customer: CustomerRow | null;
  payload: Record<string, unknown>;
}
/** The package's service by its name in the salon's list, or as the owner chose; 'leave' is left out. */
export const packageService = (name: string, lists: ImportLists, chosen: Setup['services']): string | null =>
  lists.balances?.services.find((s) => fold(s.name) === fold(name))?.id ?? chosen[name] ?? null;
/** One question for each package, and for each service in it when a package has several. */
export const visitKey = (name: string, service: string) => `${fold(name)}|${service}`;
export const costKey = fold;

export function balanceRow(row: number, setup: Setup & { kind: BalanceKind }, values: readonly string[], o: Options, lists: ImportLists): BalanceRow {
  const at = (f: Field) => (values[setup.fields.indexOf(f)] ?? '').trim();
  const decimals = o.decimals ?? 2;
  const problems: RowProblem[] = [];
  const money = (f: Field) => {
    const r = readPrice(at(f), decimals);
    if (r.problem) problems.push(r.problem);
    return r.value ?? undefined;
  };
  const ends = () => {
    const raw = at('ends');
    if (!raw || NEVER.test(raw)) return undefined;
    const day = readDay(raw, o.order);
    if (!day) problems.push('invalid_date');
    else if (day < lists.today) problems.push('already_ended');
    return day ?? undefined;
  };

  if (setup.kind === 'stock') {
    const name = tidy(at('product'));
    const qty = readNumber(at('qty'), 3);
    const unit = fold(latinDigits(at('unit')));
    const use = fold(at('use'));
    if (!name) problems.push('name_required');
    if (qty === null) problems.push('invalid_qty');
    const known = unit ? UNITS.find(([, words]) => words.test(unit))?.[0] : undefined;
    if (unit && !known) problems.push('unit_unknown');
    let cost = at('cost') ? readCost(at('cost'), decimals) : undefined;
    if (cost === null) problems.push('invalid_amount');
    const typed = setup.costs?.[costKey(name)];
    if (cost === undefined && typed !== undefined) cost = String(typed);
    if (cost === undefined && qty !== null && qty !== '0') problems.push('cost_required');
    const reorder = at('reorder') ? readNumber(at('reorder'), 3) : undefined;
    if (reorder === null) problems.push('invalid_amount');
    return {
      title: name, detail: qty ?? '', problems, customer: null,
      payload: { name, qty: qty ?? '', cost_minor: cost ?? undefined, sell_price_minor: money('sellPrice'), reorder_level: reorder ?? undefined, unit: known,
        kind: FOR_WORK.test(use) ? 'consumable' : FOR_SALE.test(use) ? 'retail' : undefined },
    };
  }

  const who = customerRow(row, setup.fields, values, o);
  const { row: _row, problems: found, ...customer } = who;

  if (setup.kind === 'gift_cards') {
    const balance = money('balance');
    if (balance === undefined && !problems.length) problems.push('balance_required');
    else if (balance === 0) problems.push('nothing_left');
    const code = tidy(at('code')).toUpperCase();
    if (code.length > 40) problems.push('code_too_long');
    const until = ends();
    const buyer = setup.options?.names === 'buyer';
    const someone = Boolean(customer.name || at('phone') || at('email'));
    // The buyer is kept as "From" on the card; the buyer's phone is not used, so nothing is asked about it.
    if (someone && !buyer) problems.push(...found);
    return {
      title: customer.name || code, detail: [customer.name ? code : '', until].filter(Boolean).join(' · '), problems,
      customer: someone && !buyer ? customer : null,
      payload: { balance_minor: balance, code, expires_on: until, ...(buyer && customer.name ? { customer: { name: customer.name } } : {}) },
    };
  }

  problems.push(...found);
  const what = tidy(at('service')) || tidy(at('packageName'));
  const service = packageService(what, lists, setup.services);
  const visits = readCount(at('visits'));
  if (visits === null) problems.push('invalid_qty');
  else if (visits === 0) problems.push('nothing_left');
  const until = ends();
  if (!what) problems.push('services_required');
  else if (service === 'leave') problems.push('left_out');
  else if (!service) problems.push('service_unknown');
  const listed = lists.balances?.services.find((s) => s.id === service);
  const name = tidy(at('packageName')) || listed?.name || what;
  const value = money('value');
  return {
    title: customer.name, detail: [name, visits === null ? '' : `× ${visits}`].filter(Boolean).join(' '), problems, customer,
    payload: { name, service_id: service ?? undefined, sessions: visits ?? undefined, value_minor: value, valid_until: until,
      ...(value === undefined && service ? { visit_minor: setup.visits?.[visitKey(name, service)] ?? listed?.value_minor } : {}) },
  };
}

/** Services of packages with visits left that the salon's list doesn't have under that name. */
export function unknownPackageServices(table: Table, setup: Setup, lists: ImportLists): string[] {
  const names = new Set<string>();
  table.rows.forEach((values, i) => {
    const { problems } = balanceRow(i + 1, { ...setup, kind: 'packages', services: {} }, values, { country: lists.country_code, order: setup.order }, lists);
    if (!problems.includes('service_unknown') || problems.some((p) => p === 'name_required' || p === 'nothing_left' || p === 'already_ended' || p === 'invalid_qty')) return;
    const at = (f: Field) => tidy((values[setup.fields.indexOf(f)] ?? '').trim());
    names.add(at('service') || at('packageName'));
  });
  return [...names].sort();
}

/** Rows that have everything but a cost: each product once. */
export function missingCosts(table: Table, setup: Setup, lists: ImportLists, o: Options): { key: string; name: string }[] {
  if (setup.kind !== 'stock') return [];
  const found = new Map<string, string>();
  table.rows.forEach((values, i) => {
    const b = balanceRow(i + 1, { ...setup, kind: 'stock', costs: {} }, values, o, lists);
    if (b.problems.length === 1 && b.problems[0] === 'cost_required') found.set(costKey(b.title), found.get(costKey(b.title)) ?? b.title);
  });
  return [...found].map(([key, name]) => ({ key, name }));
}

/** Packages without an amount in the file: what one visit is worth, asked once for each, with the service's price filled in. */
export function visitValues(table: Table, setup: Setup, lists: ImportLists, o: Options): { key: string; name: string; service: string; suggested: number; visits: number }[] {
  if (setup.kind !== 'packages') return [];
  const found = new Map<string, { key: string; name: string; service: string; suggested: number; visits: number }>();
  table.rows.forEach((values, i) => {
    const { problems, payload: p } = balanceRow(i + 1, { ...setup, kind: 'packages', visits: {} }, values, o, lists);
    if (p.value_minor !== undefined || p.visit_minor === undefined || problems.some((x) => x !== 'invalid_phone' && x !== 'phone_excel' && x !== 'invalid_email')) return;
    const service = lists.balances!.services.find((s) => s.id === p.service_id)!;
    const key = visitKey(p.name as string, service.id);
    found.set(key, { key, name: p.name as string, service: service.name, suggested: service.value_minor, visits: (found.get(key)?.visits ?? 0) + (p.sessions as number) });
  });
  return [...found.values()];
}

export type AboutQuestion = 'names' | 'tax' | 'with_tax' | 'branches';
/** What is asked about the whole file: only what matters for this salon and this file. */
export function aboutQuestions(kind: BalanceKind, fields: Setup['fields'], lists: ImportLists): AboutQuestion[] {
  const b = lists.balances;
  if (!b || kind === 'stock') return [];
  if (kind === 'gift_cards') return [...(fields.some((f) => f === 'name' || f === 'firstName' || f === 'lastName') ? ['names' as const] : []), ...(b.charges_tax ? ['tax' as const] : [])];
  return [...(b.charges_tax ? ['tax' as const] : []), ...(b.charges_tax && fields.includes('value') ? ['with_tax' as const] : []), ...(b.branches > 1 ? ['branches' as const] : [])];
}
/** Tax on a package is charged when it is sold, on a gift card when it is used. The other answer needs the owner's tick. */
export const needsTick = (kind: BalanceKind, o: BalanceOptions) => o.tax_charged !== undefined && o.tax_charged === (kind === 'gift_cards');
export function aboutOpen(kind: BalanceKind, asked: readonly AboutQuestion[], o: BalanceOptions): number {
  return asked.filter((q) => (q === 'tax' ? o.tax_charged === undefined || (needsTick(kind, o) && !o.tax_checked) : q === 'with_tax' ? o.with_tax === undefined : false)).length;
}
/** Only the answers that were asked for go with the import. */
export function optionsToSend(kind: Setup['kind'], fields: Setup['fields'], lists: ImportLists, o: BalanceOptions): BalanceOptions | undefined {
  if (!isBalance(kind) || kind === 'stock') return undefined;
  const asked = aboutQuestions(kind, fields, lists);
  return {
    ...(kind === 'gift_cards' ? { names: asked.includes('names') ? (o.names ?? 'holder') : 'holder' } : { with_tax: asked.includes('with_tax') ? o.with_tax : false, all_branches: asked.includes('branches') ? (o.all_branches ?? true) : true }),
    ...(asked.includes('tax') ? { tax_charged: o.tax_charged, tax_checked: needsTick(kind, o) ? Boolean(o.tax_checked) : false } : {}),
  };
}

type Twice = 'code_twice' | 'counts_differ' | 'twice_in_file';
/**
 * Twice in one file. The same old code, or one product with different counts: nobody knows which row is right, so all of
 * them stay out until the file is corrected. The same product with the same count again: the first counts.
 */
export function sameBalance(kind: Setup['kind'], rows: readonly PlannedRow[]): { row: number; reason: Twice }[] {
  if (kind !== 'stock' && kind !== 'gift_cards') return [];
  const groups = new Map<string, PlannedRow[]>();
  for (const p of rows) {
    const key = kind === 'stock' ? fold(p.title) : String(p.payload.code ?? '');
    if (key) groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const all = (rowsOut: readonly PlannedRow[], reason: Twice) => rowsOut.map((p) => ({ row: p.row, reason }));
  return [...groups.values()].filter((g) => g.length > 1).flatMap((g) => {
    if (kind === 'gift_cards') return all(g, 'code_twice');
    if (new Set(g.map((p) => p.payload.qty)).size > 1) return all(g, 'counts_differ');
    return all(g.filter((p) => !p.out).slice(1), 'twice_in_file');
  });
}

export interface BalanceTotal {
  /** Products, gift cards or packages. */
  count: number;
  visits: number;
  value: number;
  largest: { title: string; value: number } | null;
}
/** What will be booked, from the database's own answers: shown before anything is saved. */
export function balanceTotal(kind: BalanceKind, rows: readonly PlannedRow[], results: ReadonlyMap<number, RowResult>, sending: readonly SendRow[]): BalanceTotal {
  const packages = new Set<string>();
  const total: BalanceTotal = { count: 0, visits: 0, value: 0, largest: null };
  for (const s of sending) {
    const r = results.get(s.row);
    if (r?.result !== 'added') continue;
    const value = Number(r.value_minor ?? 0);
    const title = rows[s.row - 1]?.title ?? '';
    const c = s.payload.customer as CustomerRow | undefined;
    // One customer's rows of the same package and last day are one package with several services.
    if (kind === 'packages') packages.add([c?.phone ?? c?.email ?? fold(c?.name ?? ''), fold(String(s.payload.name)), s.payload.valid_until ?? ''].join('|'));
    else total.count += 1;
    total.visits += Number(s.payload.sessions ?? 0);
    total.value += value;
    if (!total.largest || value > total.largest.value) total.largest = { title, value };
  }
  return { ...total, count: kind === 'packages' ? packages.size : total.count };
}
