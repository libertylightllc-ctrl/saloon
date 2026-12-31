/** The help assistant quotes today's prices (22 Dec 2026): the three plans once they are on sale, the old price before. */
import { PRICES } from '../../../e2e/support/plansApi';
import { planFacts, PLAN_ARTICLES, type PriceList } from '../../../supabase/functions/support-assistant/planFacts';
import { ALL_HELP_ARTICLES } from './articles/all';

const LIST = PRICES as PriceList;

it('quotes only the prices of the salon’s own country, before tax, and never the old price', () => {
  const uk = planFacts(LIST, true, 'GB');
  expect(uk).toContain('Starter (up to 5 people) USD 29.97 / USD 53.95 / USD 95.90, each person above 5 adds USD 8.97 / USD 16.15 / USD 28.70');
  expect(uk).toContain('Team (up to 10 people) USD 89.97 / USD 161.95 / USD 287.90, each person above 10 adds USD 8.97 / USD 16.15 / USD 28.70');
  expect(uk).toContain('before any tax');
  expect(uk).not.toMatch(/17\.97|13\.99/);
  const india = planFacts(LIST, true, 'IN');
  expect(india).toContain('Starter (up to 5 people) USD 17.97 / USD 32.35 / USD 57.50, each person above 5 adds USD 5.97 / USD 10.75 / USD 19.10');
  expect(india).not.toContain('89.97');
  // Not known (a visitor): no amount at all, the website has it. No text names a country, a second list or a choice of country.
  const visitor = planFacts(LIST, true, null);
  expect(visitor).not.toMatch(/USD|\d\.\d\d/);
  expect(visitor).toContain('www.saloqo.com');
  for (const text of [uk, india, visitor]) expect(text).not.toMatch(/India|Pakistan|Egypt|Brazil|lower price|20 countries|Change Country/i);
});

it('quotes the one price while the plans are off', () => {
  const text = planFacts({ ...LIST, new_plans: false }, true, null);
  expect(text).toContain('for up to 4 people who sign in: USD 13.99; each extra person USD 2.99');
  expect(text).not.toContain('Starter');
});

it('names only articles that exist', () => {
  const ids = new Set(ALL_HELP_ARTICLES.map((a) => a.id));
  expect([...PLAN_ARTICLES].filter((a) => !ids.has(a))).toEqual([]);
});
