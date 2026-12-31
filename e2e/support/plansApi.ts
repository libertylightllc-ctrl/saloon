/** A stand-in for the database's public functions with Starter, Advanced and Team on sale (the brief's prices), for the
 *  website build: the switch in the test database belongs to every test, so it stays off there. */
import { createServer, type Server } from 'node:http';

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
    res.writeHead(200, cors).end(JSON.stringify(req.url?.endsWith('/price_list') ? PRICES : (more[req.url?.split('/').pop() ?? ''] ?? null)));
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}

/** What /api/prices (api/prices.ts, which only Vercel serves) answers, for the website's tests. */
export function pricesFor(country: string | null) {
  if (!country) return { country: null, plans: null };
  const name = LOWER.includes(country) ? 'lower' : 'standard';
  const plans: Record<string, Record<number, { branch: number; person: number }>> = {};
  for (const r of PRICES.plans) if (r.list === name) (plans[r.plan] ??= {})[r.months] = { branch: r.branch_minor!, person: r.person_minor! };
  return { country, plans };
}
