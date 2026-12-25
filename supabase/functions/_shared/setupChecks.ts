/**
 * The 20 setup checks (Help A to Z Part 5; database: help_setup_checks, migrations 180, 195, 225 and 226) and the articles that show them.
 * Shared by the app (article page, Getting Started) and the help service (the chat's "In your salon" line), so both say
 * the same thing. A check only reads the salon's own setup, never a customer.
 */
export const SETUP_CHECKS = [
  'services_none',
  'service_no_price',
  'staff_none',
  'staff_no_branch',
  'staff_no_login',
  'hours_missing',
  'booking_off',
  'tax_unconfirmed',
  'receipt_details',
  'opening_cash',
  'google_review_missing',
  'loyalty_off',
  'package_no_branch',
  'membership_no_branch',
  'nothing_on_sale',
  'plan_inactive',
  'no_closing_yesterday',
  'home_no_pin',
  'home_no_area',
  'home_no_service',
] as const;

export type SetupCheck = (typeof SETUP_CHECKS)[number];

/** Which checks an article shows, in the order they are shown (at most two lines under one article). */
export const ARTICLE_CHECKS: Readonly<Record<string, readonly SetupCheck[]>> = {
  'add-service': ['services_none', 'service_no_price'],
  'change-price': ['service_no_price'],
  'quick-sale': ['services_none'],
  'add-staff': ['staff_none'],
  'staff-branches': ['staff_no_branch'],
  'staff-login': ['staff_no_login'],
  'sign-in-problems': ['staff_no_login'],
  'opening-hours': ['hours_missing'],
  'booking-page': ['booking_off', 'hours_missing'],
  'online-booking-alerts': ['booking_off'],
  tax: ['tax_unconfirmed', 'receipt_details'],
  receipt: ['receipt_details'],
  'opening-cash': ['opening_cash'],
  'google-review': ['google_review_missing'],
  loyalty: ['loyalty_off'],
  'use-reward': ['loyalty_off'],
  'make-package': ['package_no_branch'],
  'sell-package': ['nothing_on_sale', 'package_no_branch'],
  'make-membership': ['membership_no_branch'],
  'sell-membership': ['nothing_on_sale', 'membership_no_branch'],
  'plan-billing': ['plan_inactive'],
  'plan-inactive': ['plan_inactive'],
  'cash-closing': ['no_closing_yesterday'],
  'home-service-setup': ['home_no_pin', 'home_no_area', 'home_no_service'],
  'home-booking': ['home_no_pin', 'home_no_area', 'home_no_service'],
};

/** The failing checks an article shows, given what the database returned. */
export function checksFor(articleId: string, failing: readonly string[]): SetupCheck[] {
  const set = new Set(failing);
  return (ARTICLE_CHECKS[articleId] ?? []).filter((c) => set.has(c)).slice(0, 2);
}

/** Whether a chat answer from an article ends with the "In Your Salon" lines (layer1.ts, articleReply), in any language. */
export const hasSetupLines = (body: string) => /\n\n[^\n]+:(?:\n• [^\n]+){1,2}$/.test(body);
