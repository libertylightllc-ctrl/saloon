/** Today's plan prices for the AI, from price_list(): only the ones for the salon's own country, as the website shows them
 *  there (owner, 31 Dec 2026). No salon is ever sent. */
export interface PriceList {
  billing_enabled?: boolean;
  public_free_days: number;
  included_people: number;
  currency?: string;
  new_plans?: boolean;
  prices?: { currency: string; months: number; branch_minor: number; login_minor: number }[];
  plans?: {
    list: string;
    plan: string;
    months: number;
    branch_minor: number;
    person_minor: number;
    included_people: number;
  }[];
  lower_countries?: string[];
}

const NAMES: Record<string, string> = { starter: 'Starter', advanced: 'Advanced', team: 'Team' };
const amount = (minor: number, currency = 'USD') => `${currency} ${(minor / 100).toFixed(2)}`;

/** The articles about the Saloqo plan: only with these does the AI get today's prices. */
export const PLAN_ARTICLES: ReadonlySet<string> = new Set([
  'plan-billing',
  'plan-inactive',
  'plans-prices',
  'billing-periods',
  'starter-includes',
  'upgrade-plan',
  'price-country',
]);

function list(p: PriceList, which: string): string {
  return ['starter', 'advanced', 'team']
    .map((plan) => {
      const of = (months: number) =>
        p.plans!.find((x) => x.list === which && x.plan === plan && x.months === months);
      const [a, b, c] = [of(3), of(6), of(12)];
      if (!a || !b || !c) return '';
      const extra = a.person_minor
        ? `, each person above ${a.included_people} adds ${amount(a.person_minor)} / ${amount(b.person_minor)} / ${amount(c.person_minor)}`
        : '';
      return `${NAMES[plan]} (up to ${a.included_people} people) ${amount(a.branch_minor)} / ${amount(b.branch_minor)} / ${amount(c.branch_minor)}${extra}`;
    })
    .filter(Boolean)
    .join('; ');
}

export function planFacts(p: PriceList, billingOn: boolean, country: string | null): string {
  const lines = [
    `Plan settings now: billing is ${billingOn ? 'on' : 'off (nobody pays; no prices show in the app)'}. New salons are free for ${p.public_free_days} days.`,
  ];
  if (p.new_plans && p.plans?.length) {
    lines.push(
      `Price per branch for 3 / 6 / 12 months, before any tax${country ? ", for this salon's country" : ''}: ${list(p, country && p.lower_countries?.includes(country) ? 'lower' : 'standard')}.`,
      "The price follows the salon's country. Quote only the prices above. If they ask about another country, say that www.saloqo.com shows the price for each country under Change Country; never say that a country pays more or less, and never name such countries.",
      'Salons that already paid before these plans keep their earlier price; Plan & Billing shows it and the final price before paying.',
    );
  } else {
    const usd = p.prices?.find((x) => x.currency === 'USD' && x.months === 1);
    if (usd)
      lines.push(
        `Price per branch a month, for up to ${p.included_people} people who sign in: ${amount(usd.branch_minor)}; each extra person ${amount(usd.login_minor)}.`,
      );
  }
  return lines.join('\n');
}
