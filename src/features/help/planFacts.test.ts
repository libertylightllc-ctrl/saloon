/** The help assistant quotes today's prices (22 Dec 2026): the three plans once they are on sale, the old price before. */
import { PRICES } from '../../../e2e/support/plansApi';
import { planFacts, PLAN_ARTICLES, type PriceList } from '../../../supabase/functions/support-assistant/planFacts';
import { ALL_HELP_ARTICLES } from './articles/all';

const LIST = PRICES as PriceList;
const name = (code: string) => (code === 'IN' ? 'India' : code);

it('quotes both price lists, before tax, and never the old price', () => {
  const text = planFacts(LIST, true, name);
  expect(text).toContain('Starter (up to 5 people) USD 29.97 / USD 53.95 / USD 95.90, each person above 5 adds USD 8.97 / USD 16.15 / USD 28.70');
  expect(text).toContain('Team (up to 10 people) USD 89.97 / USD 161.95 / USD 287.90, each person above 10 adds USD 8.97 / USD 16.15 / USD 28.70');
  expect(text).toContain('Starter (up to 5 people) USD 17.97 / USD 32.35 / USD 57.50, each person above 5 adds USD 5.97 / USD 10.75 / USD 19.10');
  expect(text).toContain('India, ');
  expect(text).toContain('before any tax');
  expect(text).not.toContain('13.99');
});

it('quotes the one price while the plans are off', () => {
  const text = planFacts({ ...LIST, new_plans: false }, true, name);
  expect(text).toContain('for up to 4 people who sign in: USD 13.99; each extra person USD 2.99');
  expect(text).not.toContain('Starter');
});

it('names only articles that exist', () => {
  const ids = new Set(ALL_HELP_ARTICLES.map((a) => a.id));
  expect([...PLAN_ARTICLES].filter((a) => !ids.has(a))).toEqual([]);
});
