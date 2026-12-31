/** /api/prices (owner, 31 Dec 2026): one country's prices and nothing about any other. */
import { PRICES } from '../e2e/support/plansApi';
import { GET } from './prices';

const ask = async (query = '', connection: string | null = null) => {
  const headers = { get: (name: string) => (name === 'x-vercel-ip-country' ? connection : null) };
  return (await (await GET({ url: `https://www.saloqo.com/api/prices${query}`, headers } as unknown as Request)).json()) as {
    country: string | null;
    plans: Record<string, Record<string, { branch: number; person: number }>> | null;
  };
};

const before = { ...process.env };
beforeAll(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'public';
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => PRICES })) as unknown as typeof fetch;
});
afterAll(() => {
  process.env = before;
});

it.each([
  ['AE', 2997, 8997],
  ['GB', 2997, 8997],
  ['IN', 1797, 4197],
  ['PK', 1797, 4197],
])('a visitor from %s gets that country, by connection or by choice', async (country, starter, team) => {
  for (const g of [await ask('', country), await ask(`?country=${country}`, 'FR')]) {
    expect(g.country).toBe(country);
    expect(g.plans!.starter!['3']!.branch).toBe(starter);
    expect(g.plans!.team!['3']!.branch).toBe(team);
    // Nothing but the country asked for: no list of countries, no second price list, no name of a list.
    expect(Object.keys(g).sort()).toEqual(['country', 'plans']);
    expect(Object.keys(g.plans!).sort()).toEqual(['advanced', 'starter', 'team']);
    expect(JSON.stringify(g)).not.toMatch(/lower|standard/);
  }
});

it('an unknown country, or something that is no country, gets no prices: the page keeps the standard ones', async () => {
  for (const g of [await ask(), await ask('?country=lower'), await ask('?country=in')]) expect(g).toEqual({ country: null, plans: null });
});
