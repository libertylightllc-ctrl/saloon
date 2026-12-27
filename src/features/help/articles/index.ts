/** Every help article, in the order of the groups. */
import type { HelpArticle, HelpLanguage, HelpTexts } from '../model';
import { BALANCES_ARTICLES } from './balances';
import { BOOKINGS_ARTICLES } from './bookings';
import { RULES_ARTICLES } from './bookingRules';
import { GROUP_ARTICLES } from './groupBookings';
import { FLAGS_ARTICLES } from './flagsPolicy';
import { REMIND_ARTICLES } from './remindMe';
import { CUSTOMERS_ARTICLES } from './customers';
import { IMPORT_ARTICLES } from './import';
import { MONEY_ARTICLES } from './money';
import { PAY_ARTICLES } from './pay';
import { PET_CARE_ARTICLES } from './petCare';
import { PETS_ARTICLES } from './pets';
import { PLAN_ARTICLES } from './plan';
import { PREPAID_ARTICLES } from './prepaid';
import { REPORTS_ARTICLES } from './reports';
import { SALES_ARTICLES } from './sales';
import { SERVICES_ARTICLES } from './services';
import { STAFF_ARTICLES } from './staff';
import { START_ARTICLES } from './start';
import { STOCK_ARTICLES } from './stock';

/** Every help article with its English text; the other languages are added when a reader needs them (useHelp). */
export const HELP_ARTICLES: readonly HelpArticle[] = [
  ...START_ARTICLES,
  ...IMPORT_ARTICLES,
  ...BALANCES_ARTICLES,
  ...STAFF_ARTICLES,
  ...SERVICES_ARTICLES,
  ...BOOKINGS_ARTICLES,
  ...RULES_ARTICLES,
  ...GROUP_ARTICLES,
  ...FLAGS_ARTICLES,
  ...REMIND_ARTICLES,
  ...PETS_ARTICLES,
  ...PET_CARE_ARTICLES,
  ...SALES_ARTICLES,
  ...CUSTOMERS_ARTICLES,
  ...PREPAID_ARTICLES,
  ...MONEY_ARTICLES,
  ...STOCK_ARTICLES,
  ...PAY_ARTICLES,
  ...REPORTS_ARTICLES,
  ...PLAN_ARTICLES,
];

/** The articles with one more language's text added, by article id. */
export function withLanguage(
  articles: readonly HelpArticle[],
  lang: Exclude<HelpLanguage, 'en'>,
  texts: HelpTexts,
): readonly HelpArticle[] {
  return articles.map((a) =>
    texts[a.id] ? { ...a, text: { ...a.text, [lang]: texts[a.id] } } : a,
  );
}

export const helpArticle = (articles: readonly HelpArticle[], id: string) =>
  articles.find((a) => a.id === id);
