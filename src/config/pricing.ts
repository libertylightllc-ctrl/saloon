/**
 * How Saloqo is priced (full update brief, Phase 2, 2026-10-25): the website, the app, the FAQ, the terms and the
 * structured data all work from this. The prices themselves are the price list in the database (Console → Settings →
 * Prices, still-open brief Part 2.1, the one billing reads): per currency and billing length (1, 6 and 12 months), a
 * price per branch for up to `included_people` people who sign in there, then a price per extra login. What a longer
 * length saves is worked out from the list (lengthOffer). The lengths themselves are in pricing.json (the website's
 * build reads it too). No auto-renewal.
 */
import values from './pricing.json';

export interface BillingLength {
  months: number;
  bestValue?: boolean;
}

/** One row of the price list: a currency's price per branch and per extra login for a whole billing length. */
export interface ListPrice {
  currency: string;
  months: number;
  branch_minor: number;
  login_minor: number;
}

export const BILLING_LENGTHS: readonly BillingLength[] = values.lengths;
/**
 * Whether an owner can run more than one branch. False until "Add a branch" ships (owner, 2026-10-25: the app has one
 * branch per salon today): the website then leaves out the second-branch question, "Every branch in one owner login",
 * the calculator's branch count and its two-branch example. Prices are still per branch.
 */
export const MULTI_BRANCH: boolean = values.multiBranch;
export const PER_DAY_UNDER: Readonly<Record<string, number>> = values.perDayUnder;

/** The list's row for a currency and length (undefined when the list does not have it). */
export function listPrice(list: readonly ListPrice[], currency: string, months: number): ListPrice | undefined {
  return list.find((p) => p.currency === currency && p.months === months);
}

/**
 * What a longer length saves against paying month by month: whole months free when it costs an exact number of
 * months ("12 months · 2 months free"), otherwise the share saved in basis points ("6 months · save 10%"); nothing
 * when it saves nothing.
 */
export function lengthOffer(monthlyMinor: number, months: number, totalMinor: number): { saveBps?: number; freeMonths?: number } {
  const full = monthlyMinor * months;
  if (months <= 1 || monthlyMinor <= 0 || totalMinor >= full) return {};
  if (totalMinor % monthlyMinor === 0) return { freeMonths: months - totalMinor / monthlyMinor };
  return { saveBps: Math.round(((full - totalMinor) * 10000) / full) };
}

/** "Under AED 2 a day": the config's line while the monthly price is under it, otherwise the monthly price ÷ 30. */
export function perDayUnder(monthlyMinor: number, currency: string): number {
  const under = PER_DAY_UNDER[currency];
  return under !== undefined && monthlyMinor <= under * 30 ? under : Math.ceil(monthlyMinor / 30);
}

export interface PriceTerms {
  /** Per branch, per month, for up to `includedPeople`. */
  baseMinor: number;
  extraMinor: number;
  includedPeople: number;
}

/** One branch's monthly price for this many people who sign in there. */
export function branchMonthly(people: number, terms: PriceTerms): number {
  return terms.baseMinor + Math.max(0, people - terms.includedPeople) * terms.extraMinor;
}

/** A salon's monthly price: the sum over its branches (each with its own people). */
export function salonMonthly(peoplePerBranch: readonly number[], terms: PriceTerms): number {
  return peoplePerBranch.reduce((total, people) => total + branchMonthly(people, terms), 0);
}

/**
 * Who counts at which branch: everyone who signs in counts at their own branch; the owner and an accountant (who see
 * every branch) count once, at the first branch. `branchOf` is null for those who belong to the whole salon.
 */
export function peoplePerBranch(branchIds: readonly string[], people: readonly { branchOf: string | null }[]): number[] {
  return branchIds.map((id, i) => people.filter((p) => (p.branchOf === null ? i === 0 : p.branchOf === id)).length);
}

/** "AED 50", "AED 10", "USD 13.99": whole amounts without ".00" (prices only; the app's money keeps two decimals). */
export function priceText(minor: number, currency: string): string {
  const digits = minor % 100 === 0 ? 0 : 2;
  return `${currency}\u00a0${(minor / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
