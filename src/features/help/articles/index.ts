/** Every help article, in the order of the groups. */
import type { HelpArticle } from '../model';
import { BOOKINGS_ARTICLES } from './bookings';
import { CUSTOMERS_ARTICLES } from './customers';
import { MONEY_ARTICLES } from './money';
import { PAY_ARTICLES } from './pay';
import { PLAN_ARTICLES } from './plan';
import { PREPAID_ARTICLES } from './prepaid';
import { REPORTS_ARTICLES } from './reports';
import { SALES_ARTICLES } from './sales';
import { SERVICES_ARTICLES } from './services';
import { STAFF_ARTICLES } from './staff';
import { START_ARTICLES } from './start';
import { STOCK_ARTICLES } from './stock';
import { HELP_TRANSLATIONS } from './translations';

const ENGLISH: readonly HelpArticle[] = [
  ...START_ARTICLES,
  ...STAFF_ARTICLES,
  ...SERVICES_ARTICLES,
  ...BOOKINGS_ARTICLES,
  ...SALES_ARTICLES,
  ...CUSTOMERS_ARTICLES,
  ...PREPAID_ARTICLES,
  ...MONEY_ARTICLES,
  ...STOCK_ARTICLES,
  ...PAY_ARTICLES,
  ...REPORTS_ARTICLES,
  ...PLAN_ARTICLES,
];

/** Each article with its text in every language that has it. */
export const HELP_ARTICLES: readonly HelpArticle[] = ENGLISH.map((a) => {
  const text = { ...a.text };
  for (const [lang, texts] of Object.entries(HELP_TRANSLATIONS))
    if (texts[a.id]) text[lang as keyof typeof HELP_TRANSLATIONS] = texts[a.id];
  return { ...a, text };
});

export const helpArticle = (id: string) => HELP_ARTICLES.find((a) => a.id === id);
