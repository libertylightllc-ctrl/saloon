/** A stand-in for the database's public functions with Starter, Advanced and Team on sale (the brief's prices), for the
 *  website build: the switch in the test database belongs to every test, so it stays off there. */
import { createServer, type Server } from 'node:http';

import type { Page } from '@playwright/test';

export const LOWER = ['IN', 'PK', 'BD', 'NP', 'LK', 'EG', 'MA', 'JO', 'TR', 'ZA', 'KE', 'NG', 'ID', 'MY', 'PH', 'VN', 'BR', 'MX', 'CO', 'AR'];

const row = (list: string, plan: string, included_people: number, branch: number[], person: number[]) =>
  [3, 6, 12].map((months, i) => ({ list, plan, months, branch_minor: branch[i], person_minor: person[i], included_people }));

export const PRICES = {
  included_people: 4,
  public_free_days: 30,
  new_plans: true,
  prices: [1, 6, 12].map((months, i) => ({ currency: 'USD', months, branch_minor: [1399, 7555, 13990][i], login_minor: [299, 1615, 2990][i] })),
  plans: [
    ...row('standard', 'starter', 5, [2997, 5395, 9590], [897, 1615, 2870]),
    ...row('standard', 'advanced', 5, [5997, 10795, 19190], [0, 0, 0]),
    ...row('standard', 'team', 10, [8997, 16195, 28790], [897, 1615, 2870]),
    ...row('lower', 'starter', 5, [1797, 3235, 5750], [597, 1075, 1910]),
    ...row('lower', 'advanced', 5, [2997, 5395, 9590], [0, 0, 0]),
    ...row('lower', 'team', 10, [4197, 7555, 13430], [597, 1075, 1910]),
  ],
  lower_countries: LOWER,
};

/** `more`: other public functions' answers, by name. */
export function plansApi(port: number, more: Record<string, unknown> = {}): Promise<Server> {
  const server = createServer((req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    res.writeHead(200, cors).end(JSON.stringify(req.url?.endsWith('/public_prices') ? ownPrices(null) : (more[req.url?.split('/').pop() ?? ''] ?? null)));
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}

/** What the database's public_prices() (migration 249) answers to a connection from `here`, for the country `chosen` at sign-up. */
export function ownPrices(here: string | null, chosen?: string | null) {
  const country = chosen ?? here;
  const list = !country || !LOWER.includes(country) ? 'standard' : country === here ? 'lower' : null;
  const { included_people, public_free_days, new_plans, prices } = PRICES;
  const plans = list && PRICES.plans.filter((r) => r.list === list).map(({ list: _, ...r }) => r);
  return { known: here !== null, included_people, public_free_days, new_plans, prices, plans };
}

/** A visitor whose connection is in this country (null: it cannot be told). `asked`: what the page sent, to check it. */
export async function visitorFrom(page: Page, country: string | null, asked: string[] = []) {
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));
  await page.route('**/rest/v1/rpc/public_prices*', (route) => {
    const body = route.request().postData() ?? '{}';
    asked.push(new URL(route.request().url()).search + body);
    return route.fulfill({ json: ownPrices(country, (JSON.parse(body) as { p_country?: string }).p_country) });
  });
}
