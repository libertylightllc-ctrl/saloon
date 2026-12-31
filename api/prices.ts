/**
 * The plan prices for one country (owner, 31 Dec 2026): the visitor's own (Vercel's country), or the one chosen on the
 * page with "Change Country" (?country=BR). The answer holds that country's prices and nothing else: not which other
 * countries there are, nor that prices differ. `plans` is null when they are not on sale or cannot be read, and the page
 * then keeps the prices it was built with. Nothing about the visitor is stored.
 */
import { rpc } from './_lib/bookingData';

interface Row {
  list: string;
  plan: string;
  months: number;
  branch_minor: number;
  person_minor: number;
}
interface PriceList {
  new_plans?: boolean;
  plans?: Row[] | null;
  lower_countries?: string[] | null;
}

// The price list, kept for a minute per running copy of this function.
let kept: { list: PriceList; at: number } | null = null;

async function priceList(): Promise<PriceList | null> {
  if (kept && Date.now() - kept.at < 60_000) return kept.list;
  const { value } = await rpc<PriceList>('price_list', {});
  if (value) kept = { list: value, at: Date.now() };
  return value;
}

export type CountryPlans = Record<string, Record<number, { branch: number; person: number }>>;

/** One country's prices, in US cents: plan → months → a branch, and each person above the plan's. */
export function plansOf(list: PriceList | null, country: string): CountryPlans | null {
  if (!list?.new_plans || !list.plans?.length) return null;
  const name = list.lower_countries?.includes(country) ? 'lower' : 'standard';
  const out: CountryPlans = {};
  for (const r of list.plans) {
    if (r.list === name) (out[r.plan] ??= {})[Number(r.months)] = { branch: Number(r.branch_minor), person: Number(r.person_minor) };
  }
  return out;
}

const CODE = /^[A-Z]{2}$/;

export async function GET(request: Request): Promise<Response> {
  const asked = new URL(request.url).searchParams.get('country');
  const country = asked ?? request.headers.get('x-vercel-ip-country');
  const known = country && CODE.test(country) ? country : null;
  return Response.json(
    { country: known, plans: known ? plansOf(await priceList(), known) : null },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
