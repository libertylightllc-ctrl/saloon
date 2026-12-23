/**
 * The one tax calculation (brief B3). The database's tax_compute does exactly the same sums for a sale and is the
 * authority; this copy prices the basket on screen, draws the sample receipt and runs the Part C tests.
 *
 * - Money in minor units. A line's amount is price × quantity less its discount; a discount on the whole sale is spread
 *   over the lines by amount. Tax is always on the amount after discount.
 * - A rate applies when its country matches, its region matches (or it has none), the line's category is listed and
 *   the sale's date (the salon's local date) is within its dates.
 * - Each tax's base is the sum of the lines it applies to. Prices without tax: tax = round_half_up(base × rate ÷ 100),
 *   added to the total. Prices with tax: tax = round_half_up(base × rate ÷ (100 + rate)), inside the total. Taxes never
 *   stack (Quebec's QST is on the price before GST). One rounding per tax per receipt, never per line.
 * - Tips are never taxed. Gift cards sold (voucher) and exempt items carry no tax.
 * - Not registered: no tax at all. Countries not supported yet: a payment record, no tax.
 */
import { allocate, type Minor } from '@/lib/money';

import type { BranchTax, SalesTaxRate, TaxCategory, TaxLine, TaxProfile, TaxRegion } from './types';

/** tax: a tax receipt · no_tax: a receipt without tax (not registered) · payment_record: not a tax receipt. */
export type TaxMode = 'tax' | 'no_tax' | 'payment_record';

export interface TaxLineInput {
  /** Price × quantity, before any discount. */
  gross: Minor;
  /** This line's own discount. */
  discount?: Minor;
  category: TaxCategory;
  /** India: the product's GST rate (0, 5, 18 or 40). */
  gstRate?: number | null;
  /** Takes no share of the sale's discount (a home visit's travel fee, Release 4). */
  outside?: boolean;
}

export interface TaxInput {
  profile: TaxProfile | null;
  region: TaxRegion | null;
  /** The country's rates (any dates; the sale's date picks). */
  rates: readonly SalesTaxRate[];
  branch: BranchTax;
  /** The sale's date in the salon's time zone, yyyy-mm-dd. */
  date: string;
  lines: readonly TaxLineInput[];
  /** A discount on the whole sale. */
  saleDiscount?: Minor;
  tip?: Minor;
}

export interface TaxedLine {
  /** After every discount: the taxable amount. */
  amount: Minor;
  /** This line's share of the taxes. */
  tax: Minor;
  /** What the customer pays for it: the amount, with the tax when it is added. */
  net: Minor;
  /** The taxes on it and its share of each, for the tag under the line ("GST + PST") and India's HSN/SAC summary. */
  codes: { code: string; rate: number; amount: Minor }[];
}

export interface TaxResult {
  mode: TaxMode;
  /** Prices include the tax (most countries) or it is added at the till (Canada, the US, India by default). */
  inclusive: boolean;
  lines: TaxedLine[];
  taxes: TaxLine[];
  /** Σ price × quantity. */
  subtotal: Minor;
  /** Every discount together. */
  discount: Minor;
  /** Σ amounts after discount. */
  taxable: Minor;
  tax: Minor;
  /** The TOTAL printed: before the tip. */
  totalBeforeTip: Minor;
  tip: Minor;
  /** What the customer owes with the tip. */
  total: Minor;
}

/** A rate as thousandths of a percent (9.975 → 9975), exactly. */
export function rateMilli(rate: number): bigint {
  const m = Math.round(rate * 1000);
  if (!Number.isSafeInteger(m) || m < 0 || Math.abs(rate * 1000 - m) > 1e-6) {
    throw new RangeError(`rate must be a percentage with at most 3 decimals, got ${rate}`);
  }
  return BigInt(m);
}

/** n ÷ d rounded half up, for n ≥ 0 and d > 0. */
export function divHalfUp(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** The tax on a base: added on top, or contained in it. */
export function taxOn(base: Minor, rate: number, inclusive: boolean): Minor {
  const r = rateMilli(rate);
  const b = BigInt(base);
  return Number(inclusive ? divHalfUp(b * r, 100_000n + r) : divHalfUp(b * r, 100_000n));
}

export function taxMode(profile: TaxProfile | null, registered: boolean): TaxMode {
  if (!profile || profile.support_level === 'not_yet') return 'payment_record';
  if (profile.support_level === 'unregistered_only') return registered ? 'payment_record' : 'no_tax';
  return registered ? 'tax' : 'no_tax';
}

/** The rate rows in force for this place and date. */
export function ratesInForce(
  rates: readonly SalesTaxRate[],
  where: { country: string; region: string | null; date: string },
): SalesTaxRate[] {
  return rates.filter(
    (r) =>
      r.country_code === where.country &&
      (r.region_code === null || r.region_code === where.region) &&
      r.valid_from <= where.date &&
      (r.valid_to === null || where.date <= r.valid_to),
  );
}

/** The old single tax (and second tax) as rate rows, for a branch that hasn't picked its province or state yet. */
function legacyRows(country: string, legacy: BranchTax['legacy']): SalesTaxRate[] {
  if (!legacy) return [];
  const row = (name: string, rateBps: number, ledger: 'tax1' | 'tax2'): SalesTaxRate => ({
    country_code: country,
    region_code: null,
    tax_code: name.replace(/[^A-Za-z]/g, '').slice(0, 10).toUpperCase(),
    label: { en: name },
    rate: rateBps / 100,
    rate_source: 'fixed',
    applies_to: ['hair_service', 'other_service', 'product'],
    valid_from: '2000-01-01',
    valid_to: null,
    ledger,
    office: null,
  });
  return [row(legacy.name, legacy.rateBps, 'tax1'), ...(legacy.name2 ? [row(legacy.name2, legacy.rate2Bps, 'tax2')] : [])];
}

/** The rate a row charges on a line, or null when it doesn't apply. */
function lineRate(row: SalesTaxRate, line: TaxLineInput, branch: BranchTax): number | null {
  if (!row.applies_to.includes(line.category)) return null;
  let rate: number | null;
  if (row.rate_source === 'us_combined') {
    rate = line.category === 'product' || branch.usServicesTaxed ? branch.usCombinedRate : null;
  } else if (row.rate_source === 'item_gst_half') {
    rate = line.gstRate == null ? null : line.gstRate / 2;
  } else {
    rate = row.rate;
  }
  return rate && rate > 0 ? rate : null;
}

export function computeTax(input: TaxInput): TaxResult {
  const { profile, branch } = input;
  const mode = taxMode(profile, branch.registered);
  const inclusive = mode === 'tax' ? branch.pricesIncludeTax : true;
  const gross = input.lines.map((l) => l.gross);
  const own = input.lines.map((l) => Math.min(Math.max(l.discount ?? 0, 0), l.gross));
  const afterOwn = gross.map((g, i) => g - own[i]!);
  const discounted = afterOwn.map((a, i) => (input.lines[i]!.outside ? 0 : a));
  const before = discounted.reduce((a, b) => a + b, 0);
  const saleDiscount = Math.min(Math.max(input.saleDiscount ?? 0, 0), before);
  const spread = input.lines.length ? allocate(saleDiscount, discounted) : [];
  const amounts = afterOwn.map((a, i) => a - spread[i]!);

  const groups = new Map<string, TaxLine & { idx: number[] }>();
  if (mode === 'tax' && profile) {
    // A branch that must pick a province or state and hasn't yet keeps its old single tax until it does.
    const legacy = profile.needs_region && !input.region;
    const rows = legacy
      ? legacyRows(profile.country_code, branch.legacy)
      : ratesInForce(input.rates, { country: profile.country_code, region: branch.regionCode, date: input.date });
    rows.forEach((row) =>
      input.lines.forEach((line, i) => {
        const rate = lineRate(row, line, branch);
        if (rate === null) return;
        const code = input.region?.code_swap?.[row.tax_code] ?? row.tax_code;
        const key = `${code}|${rateMilli(rate)}`;
        const g =
          groups.get(key) ??
          { code, label: code === row.tax_code ? row.label : { en: code }, rate, base_minor: 0, amount_minor: 0, ledger: row.ledger, office: row.office, idx: [] };
        if (g.idx.includes(i)) return;
        g.base_minor += amounts[i]!;
        g.idx.push(i);
        groups.set(key, g);
      }),
    );
  }
  // Main tax first (GST, CGST), then the second (PST, QST, SGST); lower rates first within each (as tax_compute).
  const sorted = [...groups.values()].sort((a, b) =>
    a.ledger !== b.ledger ? (a.ledger === 'tax1' ? -1 : 1) : a.rate !== b.rate ? a.rate - b.rate : a.code < b.code ? -1 : a.code > b.code ? 1 : 0,
  );
  const lineTax = amounts.map(() => 0);
  const codes: { code: string; rate: number; amount: Minor }[][] = amounts.map(() => []);
  const taxes: TaxLine[] = sorted.map(({ idx, ...g }) => {
    const amount = taxOn(g.base_minor, g.rate, inclusive);
    const shares = allocate(amount, idx.map((i) => amounts[i]!));
    idx.forEach((i, k) => {
      lineTax[i] = lineTax[i]! + shares[k]!;
      codes[i]!.push({ code: g.code, rate: g.rate, amount: shares[k]! });
    });
    return { ...g, amount_minor: amount };
  });
  const tax = taxes.reduce((a, t) => a + t.amount_minor, 0);
  const taxable = amounts.reduce((a, b) => a + b, 0);
  const totalBeforeTip = inclusive ? taxable : taxable + tax;
  const tip = Math.max(input.tip ?? 0, 0);
  return {
    mode,
    inclusive,
    lines: amounts.map((amount, i) => ({ amount, tax: lineTax[i]!, net: inclusive ? amount : amount + lineTax[i]!, codes: codes[i]! })),
    taxes,
    subtotal: gross.reduce((a, b) => a + b, 0),
    discount: own.reduce((a, b) => a + b, 0) + saleDiscount,
    taxable,
    tax,
    totalBeforeTip,
    tip,
    total: totalBeforeTip + tip,
  };
}

/**
 * Cash rounding (Canada and Australia to 0.05, New Zealand to 0.10): only when paying in cash, on what is due, shown as
 * its own line and never part of the tax. 80.48 → +0.02 (80.50); 80.47 → −0.02 (80.45).
 */
export function cashRounding(due: Minor, step: number | null | undefined): Minor {
  if (!step || step <= 1 || due <= 0) return 0;
  return Number(divHalfUp(BigInt(due), BigInt(step))) * step - due;
}

/**
 * A credit note's tax lines (brief B9): negative, at the original sale's rates, never today's. The part refunded
 * without the tip is spread over the sale's revenue and each of its taxes, so a full refund gives back every tax exactly.
 */
export function creditNoteTaxes(
  sale: { taxes: readonly TaxLine[]; totalBeforeTip: Minor },
  refundWithoutTip: Minor,
): TaxLine[] {
  if (sale.taxes.length === 0 || refundWithoutTip <= 0) return [];
  const tax = sale.taxes.reduce((a, t) => a + t.amount_minor, 0);
  const parts = allocate(refundWithoutTip, [Math.max(sale.totalBeforeTip - tax, 0), ...sale.taxes.map((t) => t.amount_minor)]);
  const whole = BigInt(Math.max(sale.totalBeforeTip, 1));
  return sale.taxes.map((t, i) => ({
    ...t,
    base_minor: -Number(divHalfUp(BigInt(t.base_minor) * BigInt(refundWithoutTip), whole)),
    amount_minor: -parts[i + 1]!,
  }));
}
